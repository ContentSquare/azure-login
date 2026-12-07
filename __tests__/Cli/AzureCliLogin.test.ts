import { AzureCliLogin } from '../../src/Cli/AzureCliLogin';
import { LoginConfig } from '../../src/common/LoginConfig';

describe('AzureCliLogin OIDC login', () => {
    const baseArgs = () => ['--service-principal', '--username', 'client-id', '--tenant', 'tenant-id'];

    function createCliLogin(refreshFederatedToken: boolean, helpOutput = '') {
        const loginConfig = new LoginConfig();
        loginConfig.refreshFederatedToken = refreshFederatedToken;
        loginConfig.getFederatedToken = jest.fn().mockImplementation(async () => {
            loginConfig.federatedToken = 'github-id-token';
        });

        const cliLogin = new AzureCliLogin(loginConfig);
        cliLogin.azVersion = '2.95.0';
        const callCliLogin = jest.spyOn(cliLogin, 'callCliLogin').mockResolvedValue();
        const executeAzCliCommand = jest.spyOn(cliLogin, 'executeAzCliCommand')
            .mockImplementation(async (_args: string[], _silent?: boolean, execOptions: any = {}) => {
                execOptions.listeners?.stdout?.(Buffer.from(helpOutput));
            });
        return { loginConfig, cliLogin, callCliLogin, executeAzCliCommand };
    }

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('logs in with --federated-token by default', async () => {
        const { loginConfig, cliLogin, callCliLogin, executeAzCliCommand } = createCliLogin(false);

        await cliLogin.loginWithOIDC(baseArgs());

        expect(loginConfig.getFederatedToken).toHaveBeenCalledTimes(1);
        expect(executeAzCliCommand).not.toHaveBeenCalled();
        expect(callCliLogin).toHaveBeenCalledWith([...baseArgs(), '--federated-token', 'github-id-token'], 'OIDC');
    });

    test('logs in with --federated-credential-provider github when refresh-federated-token is true', async () => {
        const help = '--federated-credential-provider --fed-cred-provider : Request GitHub Actions ID tokens on demand.';
        const { loginConfig, cliLogin, callCliLogin, executeAzCliCommand } = createCliLogin(true, help);

        await cliLogin.loginWithOIDC(baseArgs());

        expect(executeAzCliCommand).toHaveBeenCalledWith(['login', '--help'], true, expect.anything());
        // A token is fetched once to log its details, but it isn't passed to Azure CLI.
        expect(loginConfig.getFederatedToken).toHaveBeenCalledTimes(1);
        expect(callCliLogin).toHaveBeenCalledWith(
            [...baseArgs(), '--federated-credential-provider', 'github'],
            'OIDC with refreshed federated tokens');
        expect(callCliLogin.mock.calls[0][0]).not.toContain('github-id-token');
    });

    test('fails instead of falling back when Azure CLI does not support --federated-credential-provider', async () => {
        const { loginConfig, cliLogin, callCliLogin } = createCliLogin(true, '--federated-token : Federated token.');

        await expect(cliLogin.loginWithOIDC(baseArgs())).rejects.toThrow(
            "'refresh-federated-token' requires an Azure CLI version that supports '--federated-credential-provider'. The installed version is '2.95.0'.");
        expect(loginConfig.getFederatedToken).not.toHaveBeenCalled();
        expect(callCliLogin).not.toHaveBeenCalled();
    });
});

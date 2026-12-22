import axios from 'axios';
import nock from 'nock';
import { apiGenerateToken } from '@/api/authorise';
import { KeezApi } from '@/keezApi';
import { KeezAuthError } from '@/errors/KeezError';
import { noopLogger } from '@/helpers/keezLogger';

const DOMAIN = 'https://staging.keez.ro';
const TOKEN_PATH = '/idp/connect/token';
const ITEMS_PATH = /^\/api\/v1\.0\/public-api\/.*\/items/;
const START = Date.parse('2026-01-15T10:00:00Z');

const validBody = { access_token: 'secret-token', expires_in: 3600, token_type: 'Bearer', scope: 'public-api' };

describe('token response', () => {
    let now: number;
    let authorizations: (string | null)[];
    let tokenRequests: number;
    const log = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

    /** Answers every token request with the same body, and counts them. */
    const mockToken = (body: nock.Body, status = 200) =>
        nock(DOMAIN)
            .persist()
            .post(TOKEN_PATH)
            .reply(() => {
                tokenRequests += 1;
                return [status, body];
            });

    const createApi = () =>
        new KeezApi({
            applicationId: 'app',
            clientEid: 'client',
            secret: 'secret',
            live: false,
            maxRetries: 0,
            logger: log,
        });

    beforeAll(() => nock.disableNetConnect());
    beforeEach(() => {
        now = START;
        authorizations = [];
        tokenRequests = 0;
        jest.clearAllMocks();
        jest.spyOn(Date, 'now').mockImplementation(() => now);
        nock(DOMAIN)
            .persist()
            .get(ITEMS_PATH)
            .reply((request: Request) => {
                authorizations.push(request.headers.get('authorization'));
                return [200, []];
            });
    });
    afterEach(() => {
        jest.restoreAllMocks();
        nock.cleanAll();
    });
    afterAll(() => nock.enableNetConnect());

    const without = (field: keyof typeof validBody) => ({ ...validBody, [field]: undefined });

    it.each<[string, nock.Body, string]>([
        ['an HTML page', '<html>Proxy error</html>', 'access_token'],
        ['an empty body', '', 'access_token'],
        ['a null body', 'null', 'access_token'],
        ['no access_token', without('access_token'), 'access_token'],
        ['an empty access_token', { ...validBody, access_token: '' }, 'access_token'],
        ['an access_token that is not a string', { ...validBody, access_token: 42 }, 'access_token'],
        ['no expires_in', without('expires_in'), 'expires_in'],
        ['a null expires_in', { ...validBody, expires_in: null }, 'expires_in'],
        ['an expires_in that is not a number', { ...validBody, expires_in: 'soon' }, 'expires_in'],
        ['a zero expires_in', { ...validBody, expires_in: 0 }, 'expires_in'],
        ['a negative expires_in', { ...validBody, expires_in: -1 }, 'expires_in'],
        ['another token_type', { ...validBody, token_type: 'DPoP' }, 'token_type'],
    ])('rejects %s with a KeezAuthError and does not send the call', async (_name, body, field) => {
        mockToken(body);

        const error = await createApi()
            .getAllItems()
            .catch((e: unknown) => e);

        expect(error).toBeInstanceOf(KeezAuthError);
        expect(error).toMatchObject({
            message: expect.stringMatching(new RegExp(`^Unexpected token response: ${field} .*\\(HTTP 200\\)$`)),
            statusCode: 200,
        });
        expect(log.error).toHaveBeenCalledWith((error as Error).message);
        expect(authorizations).toEqual([]);
    });

    it('does not show the token when another field is invalid', async () => {
        mockToken(without('expires_in'));

        const error = (await createApi()
            .getAllItems()
            .catch((e: unknown) => e)) as KeezAuthError;

        expect(error).toBeInstanceOf(KeezAuthError);
        expect(`${error.stack} ${JSON.stringify(error)}`).not.toContain('secret-token');
        expect(JSON.stringify(log.error.mock.calls)).not.toContain('secret-token');
    });

    it('throws a KeezAuthError when an interceptor of the application swallows the response', async () => {
        mockToken({ error: 'invalid_client' }, 401);
        const interceptor = axios.interceptors.response.use(undefined, () => undefined);

        try {
            await expect(
                apiGenerateToken({
                    baseDomain: DOMAIN,
                    appId: 'app',
                    apiSecret: 'secret',
                    httpClient: axios,
                    logger: noopLogger,
                })
            ).rejects.toThrow(
                'Unexpected token response: access_token is missing or not a string (HTTP status unknown)'
            );
        } finally {
            axios.interceptors.response.eject(interceptor);
        }
    });

    it('recovers on the next call after an unusable response', async () => {
        const api = createApi();
        nock(DOMAIN).post(TOKEN_PATH).reply(200, '<html></html>');
        await expect(api.getAllItems()).rejects.toThrow(KeezAuthError);

        mockToken(validBody);
        await api.getAllItems();

        expect(authorizations).toEqual(['Bearer secret-token']);
    });

    it.each([
        ['lowercase', 'bearer'],
        ['missing', undefined],
    ])('accepts a %s token_type', async (_name, tokenType) => {
        mockToken({ ...validBody, token_type: tokenType });

        await createApi().getAllItems();

        expect(authorizations).toEqual(['Bearer secret-token']);
    });

    it.each([
        ['5 minutes before the end of a long lifetime', 3600, 3300],
        ['after 90% of a lifetime equal to the 5 minute buffer', 300, 270],
        ['after 90% of a very short lifetime', 10, 9],
    ])('refreshes the token %s', async (_name, expiresIn, refreshAfter) => {
        mockToken({ ...validBody, expires_in: expiresIn });
        const api = createApi();

        await api.getAllItems();
        now = START + refreshAfter * 1000 - 1;
        await api.getAllItems();
        expect(tokenRequests).toBe(1);

        now = START + refreshAfter * 1000;
        await api.getAllItems();
        expect(tokenRequests).toBe(2);
    });

    it('counts the lifetime from the token request, not from a slow response', async () => {
        nock(DOMAIN)
            .persist()
            .post(TOKEN_PATH)
            .reply(() => {
                tokenRequests += 1;
                now += 20_000;
                return [200, { ...validBody, expires_in: 60 }];
            });
        const api = createApi();

        await api.getAllItems();
        now = START + 54_000 - 1;
        await api.getAllItems();
        expect(tokenRequests).toBe(1);

        now = START + 54_000;
        await api.getAllItems();
        expect(tokenRequests).toBe(2);
    });

    it('treats an expiry that is not finite as expired', async () => {
        // Finite in seconds, but overflows to Infinity in milliseconds
        mockToken({ ...validBody, expires_in: 1e306 });
        const api = createApi();

        await api.getAllItems();
        await api.getAllItems();

        expect(tokenRequests).toBe(2);
    });
});

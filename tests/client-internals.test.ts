import { inspect } from 'util';
import nock from 'nock';
import { KeezApi } from '@/keezApi';

const BASE_DOMAIN = 'https://staging.keez.ro';
const SECRET = 'SUPER_SECRET_VALUE';
const TOKEN = 'BEARER_TOKEN_VALUE';
const config = { applicationId: 'app', clientEid: 'client', secret: SECRET, live: false };

describe('Client internals', () => {
    beforeEach(() => {
        nock(BASE_DOMAIN).post('/idp/connect/token').reply(200, { access_token: TOKEN, expires_in: 3600 });
        nock(BASE_DOMAIN)
            .get('/api/v1.0/public-api/client/invoices')
            .matchHeader('Authorization', `Bearer ${TOKEN}`)
            .reply(200, { data: [], recordsCount: 0 });
    });

    afterEach(() => nock.cleanAll());

    it('does not show the secret or the token when a client is logged', async () => {
        const api = new KeezApi(config);
        const request = api.invoices.getAll();
        const whileRefreshing = inspect(api, { depth: null });
        await request;

        for (const output of [whileRefreshing, ...[api, api.invoices].map(value => inspect(value, { depth: null }))]) {
            expect(output).toContain('KeezApi');
            expect(output).not.toContain(SECRET);
            expect(output).not.toContain(TOKEN);
        }
    });

    it('does not copy the secret or the token with the enumerable properties', async () => {
        const api = new KeezApi(config);
        await api.invoices.getAll();

        const values = Object.values({ ...api });
        expect(values).not.toContain(SECRET);
        expect(values).not.toContain(TOKEN);
    });

    // The typings do not mention these methods, so TypeScript cannot warn about the name clash
    it('is not affected by a subclass that reuses the name of an internal method', async () => {
        const Subclass = class extends (KeezApi as unknown as new (params: typeof config) => object) {
            async ensureValidToken() {
                return 'token of the subclass';
            }

            async getCommonParams() {
                return {};
            }
        };
        const api = new Subclass(config) as unknown as KeezApi;

        await expect(api.invoices.getAll()).resolves.toMatchObject({ data: [] });
    });
});

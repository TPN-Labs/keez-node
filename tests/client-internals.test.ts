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

        // `showHidden` lists non-enumerable properties too, so hiding them that way would not be enough
        const hidden = [api, api.invoices].map(value => inspect(value, { depth: null, showHidden: true }));
        const shown = [api, api.invoices].map(value => inspect(value, { depth: null }));
        for (const output of [whileRefreshing, ...shown, ...hidden]) {
            expect(output).toContain('KeezApi');
            expect(output).not.toContain(SECRET);
            expect(output).not.toContain(TOKEN);
        }
    });

    // `KeezApi` used to have these methods. They are not in the typings, so a subclass can reuse the names.
    it('is not affected by a subclass that reuses the name of a former internal method', async () => {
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

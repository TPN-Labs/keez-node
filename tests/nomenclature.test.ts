import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { KeezApiError } from '@/errors/KeezError';

const DOMAIN = 'https://staging.keez.ro';
const API_BASE = '/api/v1.0/public-api';

const MEASURE_UNIT = {
    id: 1,
    shortName: 'Buc',
    description: 'Bucata',
    isAdvanced: false,
    shortNameEn: 'Pcs',
    descriptionEn: 'Piece',
    unCode: 'H87',
    displayOrder: 1,
};
const PAYMENT_TYPE = {
    id: 3,
    code: 'Bank',
    description: 'Transfer bancar',
    isAdvanced: false,
    codeEn: 'Bank',
    descriptionEn: 'Bank payment',
    unCode: '42',
    displayOrder: 1,
};

const createApi = () =>
    new KeezApi({ applicationId: 'app', clientEid: 'client', secret: 'secret', live: false, maxRetries: 0 });

describe.each([
    {
        name: 'measure units',
        path: `${API_BASE}/items/measure-unit`,
        entry: MEASURE_UNIT,
        viaSubClient: (api: KeezApi) => api.nomenclature.measureUnits(),
        viaFlatMethod: (api: KeezApi) => api.getMeasureUnits(),
    },
    {
        name: 'payment types',
        path: `${API_BASE}/invoices/payment-type`,
        entry: PAYMENT_TYPE,
        viaSubClient: (api: KeezApi) => api.nomenclature.paymentTypes(),
        viaFlatMethod: (api: KeezApi) => api.getPaymentTypes(),
    },
])('nomenclature: $name', ({ name, path, entry, viaSubClient, viaFlatMethod }) => {
    beforeAll(() => nock.disableNetConnect());
    beforeEach(() => {
        nock.cleanAll();
        nock(DOMAIN)
            .post('/idp/connect/token')
            .reply(200, { access_token: 'token', expires_in: 3600, token_type: 'Bearer', scope: 'public-api' });
    });
    afterAll(() => {
        nock.cleanAll();
        nock.enableNetConnect();
    });

    it.each([
        ['sub-client', viaSubClient],
        ['flat method', viaFlatMethod],
    ])('are fetched with the token and without the client EID in the path (%s)', async (_, call) => {
        nock(DOMAIN).get(path).matchHeader('authorization', 'Bearer token').reply(200, [entry]);

        await expect(call(createApi())).resolves.toEqual([entry]);
    });

    it('reports what Keez answered when the request fails', async () => {
        nock(DOMAIN).get(path).reply(403, { Message: 'Forbidden' });

        const error = await viaSubClient(createApi()).catch(e => e);

        expect(error).toBeInstanceOf(KeezApiError);
        expect(error.statusCode).toBe(403);
        expect(error.message).toContain(`Failed to get ${name}`);
        expect(error.message).toContain('Forbidden');
    });

    it.each([
        ['is not an array', { data: [] }],
        ['has an entry that is not an object', [entry, null]],
    ])('rejects a successful response that %s', async (_, body) => {
        nock(DOMAIN).get(path).reply(200, body);

        const error = await viaSubClient(createApi()).catch(e => e);

        expect(error).toBeInstanceOf(KeezApiError);
        expect(error.statusCode).toBe(200);
        expect(error.message).toContain(`Failed to get ${name}: Keez returned a list`);
    });
});

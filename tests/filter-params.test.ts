import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { ItemFilterParams } from '@/dto/items';

describe('Filter Parameters Tests', () => {
    let keezApi: KeezApi;
    const baseDomain = 'https://staging.keez.ro';
    const clientEid = 'test-client-eid';

    beforeAll(() => {
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: clientEid,
            secret: 'test-secret',
            live: false,
        });
    });

    beforeEach(() => {
        nock(baseDomain)
            .post('/idp/connect/token')
            .reply(200, {
                access_token: 'test-token',
                expires_in: 3600,
                token_type: 'Bearer',
                scope: 'public-api',
            });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    describe('Invoice Filter Parameters', () => {
        const mockInvoicesResponse = {
            first: 0,
            last: 0,
            recordsCount: 1,
            data: [
                {
                    externalId: 'inv-1',
                    series: 'INV',
                    number: 1,
                    documentDate: 20230101,
                    dueDate: 20230115,
                    status: 'VALIDATED',
                    clientName: 'Test Client',
                    partnerName: 'Test Partner',
                    currencyCode: 'RON',
                    referenceCurrencyCode: 'RON',
                    netAmount: 100,
                    vatAmount: 19,
                    grossAmount: 119,
                },
            ],
        };

        it('should filter invoices by fromDate', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/invoices`)
                .query({ fromDate: '20230101' })
                .reply(200, mockInvoicesResponse);

            const result = await keezApi.getAllInvoices({ fromDate: 20230101 });
            expect(result.data).toHaveLength(1);
        });

        it('should filter invoices by toDate', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/invoices`)
                .query({ toDate: '20231231' })
                .reply(200, mockInvoicesResponse);

            const result = await keezApi.getAllInvoices({ toDate: 20231231 });
            expect(result.data).toHaveLength(1);
        });

        it('should filter invoices by series', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/invoices`)
                .query({ series: 'INV' })
                .reply(200, mockInvoicesResponse);

            const result = await keezApi.getAllInvoices({ series: 'INV' });
            expect(result.data).toHaveLength(1);
        });

        it('should filter invoices by partnerName', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/invoices`)
                .query({ partnerName: 'Test Partner' })
                .reply(200, mockInvoicesResponse);

            const result = await keezApi.getAllInvoices({ partnerName: 'Test Partner' });
            expect(result.data).toHaveLength(1);
        });

        it('should filter invoices by date range', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/invoices`)
                .query({ fromDate: '20230101', toDate: '20231231' })
                .reply(200, mockInvoicesResponse);

            const result = await keezApi.getAllInvoices({ fromDate: 20230101, toDate: 20231231 });
            expect(result.data).toHaveLength(1);
        });

        it('should combine multiple invoice filters', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/invoices`)
                .query({
                    status: 'VALIDATED',
                    series: 'INV',
                    partnerName: 'Test Partner',
                    fromDate: '20230101',
                    toDate: '20231231',
                    offset: '0',
                    count: '10',
                })
                .reply(200, mockInvoicesResponse);

            const result = await keezApi.getAllInvoices({
                status: 'VALIDATED',
                series: 'INV',
                partnerName: 'Test Partner',
                fromDate: 20230101,
                toDate: 20231231,
                offset: 0,
                count: 10,
            });
            expect(result.data).toHaveLength(1);
        });
    });

    describe('Item Filter Parameters', () => {
        const mockItemsResponse = [
            {
                externalId: 'item-1',
                name: 'Test Item',
                code: 'TI001',
                categoryExternalId: 'MISCSRV',
                currencyCode: 'RON',
                measureUnitId: 1,
                isActive: true,
            },
        ];

        // Keez takes a single `filter` expression: {property}[{operator}]:{value} [AND ...]
        it.each([
            [{ name: 'Test Item' }, 'name[eq]:Test Item'],
            [{ code: 'TI001' }, 'code[eq]:TI001'],
            [{ currencyCode: 'RON' }, 'currencyCode[eq]:RON'],
            [{ categoryExternalId: 'MISCSRV' as const }, 'categoryExternalId[eq]:MISCSRV'],
            [{ isActive: true }, 'isActive[eq]:true'],
            [{ isActive: false }, 'isActive[eq]:false'],
        ])('should translate %j into a Keez filter expression', async (params, filter) => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/items`)
                .query({ filter })
                .reply(200, mockItemsResponse);

            const result = await keezApi.getAllItems(params);
            expect(result.data).toHaveLength(1);
        });

        it('should join multiple item filters with AND and keep pagination separate', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/items`)
                .query({
                    offset: '0',
                    count: '10',
                    filter: 'name[eq]:Test Item AND code[eq]:TI001 AND isActive[eq]:true',
                })
                .reply(200, mockItemsResponse);

            const result = await keezApi.getAllItems({
                name: 'Test Item',
                code: 'TI001',
                isActive: true,
                offset: 0,
                count: 10,
            });
            expect(result.data).toHaveLength(1);
        });

        it('should ignore null filters passed by untyped callers', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/items`)
                .query({ filter: 'isActive[eq]:true' })
                .reply(200, mockItemsResponse);

            const params = { name: null, code: '', isActive: true } as unknown as ItemFilterParams;
            await expect(keezApi.getAllItems(params)).resolves.toMatchObject({ recordsCount: 1 });
        });

        it.each(['Design and Development', 'x AND isActive[eq]:false', 'Design And', 'a\tand\tb'])(
            'should reject the filter value %j because Keez would split it',
            async name => {
                const listRequest = nock(baseDomain)
                    .get(`/api/v1.0/public-api/${clientEid}/items`)
                    .query(true)
                    .reply(200, mockItemsResponse);

                await expect(keezApi.getAllItems({ name })).rejects.toThrow(/"name" filter.*the word "and"/);
                expect(listRequest.isDone()).toBe(false);
            }
        );

        it('should accept filter values that contain "and" only inside a word', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/items`)
                .query({ filter: 'name[eq]:Brand Andrei' })
                .reply(200, mockItemsResponse);

            await expect(keezApi.getAllItems({ name: 'Brand Andrei' })).resolves.toMatchObject({ recordsCount: 1 });
        });
    });
});

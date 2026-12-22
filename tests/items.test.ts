import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { MeasureUnit } from '@/config/measureUnit';
import { PatchItemRequest } from '@/dto/items';

describe('Keez API Items', () => {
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
        // Mock the auth token generation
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

    // Shape returned by Keez staging for both the list and the single item.
    const apiItem = {
        externalId: 'item-1',
        name: 'Test Item 1',
        code: 'TI001',
        categoryExternalId: 'ITSRV',
        categoryName: 'Servicii it si similare',
        currencyCode: 'RON',
        measureUnitId: 1,
        lastPrice: 100,
        isActive: true,
        isStockable: false,
    };
    const expectedItem = {
        externalId: 'item-1',
        itemName: 'Test Item 1',
        itemCode: 'TI001',
        categoryExternalId: 'ITSRV',
        categoryName: 'Servicii it si similare',
        currencyCode: 'RON',
        measureUnitId: 1,
        unitPrice: 100,
        isActive: true,
        isStockable: false,
    };

    describe('getAllItems', () => {
        it('should map the bare array returned by Keez', async () => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/items`)
                .reply(200, [apiItem, { ...apiItem, externalId: 'item-2', hasExcise: true, exciseValue: 1.5 }]);

            const result = await keezApi.getAllItems();

            expect(result).toEqual({
                first: 0,
                last: 1,
                recordsCount: 2,
                data: [expectedItem, { ...expectedItem, externalId: 'item-2', hasExcise: true, exciseValue: 1.5 }],
            });
        });

        it('should leave unitPrice undefined for items that were never invoiced', async () => {
            const { lastPrice: _lastPrice, ...neverInvoiced } = apiItem;
            nock(baseDomain).get(`/api/v1.0/public-api/${clientEid}/items`).reply(200, [neverInvoiced]);

            const result = await keezApi.getAllItems();

            expect(result.data[0].itemName).toBe('Test Item 1');
            expect(result.data[0].unitPrice).toBeUndefined();
        });

        it('should return an empty list', async () => {
            nock(baseDomain).get(`/api/v1.0/public-api/${clientEid}/items`).reply(200, []);

            await expect(keezApi.getAllItems()).resolves.toEqual({ first: 0, last: -1, recordsCount: 0, data: [] });
        });

        it.each([{ offset: 10, count: 1 }, { offset: 10 }, { count: 1 }])(
            'should not report a total for the paginated request %j',
            async pagination => {
                nock(baseDomain)
                    .get(`/api/v1.0/public-api/${clientEid}/items`)
                    .query(pagination)
                    .reply(200, [apiItem]);

                const result = await keezApi.getAllItems(pagination);

                const first = pagination.offset ?? 0;
                expect(result).toEqual({ first, last: first, recordsCount: undefined, data: [expectedItem] });
            }
        );
    });

    describe('getItemByExternalId', () => {
        it('should map a single item', async () => {
            nock(baseDomain).get(`/api/v1.0/public-api/${clientEid}/items/item-1`).reply(200, apiItem);

            await expect(keezApi.getItemByExternalId('item-1')).resolves.toEqual(expectedItem);
        });
    });

    describe('createItem', () => {
        it('should send the properties Keez expects', async () => {
            nock(baseDomain)
                .post(`/api/v1.0/public-api/${clientEid}/items`, {
                    name: 'New Item',
                    code: 'NI001',
                    categoryExternalId: 'MISCSRV',
                    currencyCode: 'RON',
                    measureUnitId: 1,
                    isActive: false,
                })
                .reply(200, { externalId: 'new-item-id' });

            const result = await keezApi.createItem({
                itemName: 'New Item',
                itemCode: 'NI001',
                categoryExternalId: 'MISCSRV',
                currencyCode: 'RON',
                measureUnitId: MeasureUnit.PIECE,
                isActive: false,
            });

            expect(result).toBe('new-item-id');
        });

        it('should create active items by default', async () => {
            nock(baseDomain)
                .post(`/api/v1.0/public-api/${clientEid}/items`, {
                    name: 'New Item',
                    categoryExternalId: 'MISCSRV',
                    currencyCode: 'RON',
                    measureUnitId: 1,
                    isActive: true,
                })
                .reply(200, { externalId: 'new-item-id' });

            await expect(
                keezApi.createItem({
                    itemName: 'New Item',
                    categoryExternalId: 'MISCSRV',
                    currencyCode: 'RON',
                    measureUnitId: MeasureUnit.PIECE,
                })
            ).resolves.toBe('new-item-id');
        });
    });

    describe('updateItem', () => {
        it('should send the properties Keez expects', async () => {
            nock(baseDomain)
                .put(`/api/v1.0/public-api/${clientEid}/items/item-1`, {
                    name: 'Updated Item',
                    code: 'UI001',
                    categoryExternalId: 'ITSRV',
                    currencyCode: 'EUR',
                    measureUnitId: 1,
                    isActive: false,
                })
                .reply(200, { Message: '' });

            await expect(
                keezApi.updateItem('item-1', {
                    itemName: 'Updated Item',
                    itemCode: 'UI001',
                    categoryExternalId: 'ITSRV',
                    currencyCode: 'EUR',
                    measureUnitId: MeasureUnit.PIECE,
                    isActive: false,
                })
            ).resolves.toBeUndefined();
        });
    });

    describe('patchItem', () => {
        // Keez rejects a patch without measureUnitId, so the item's current unit is sent along.
        it.each<[PatchItemRequest, Record<string, unknown>]>([
            [{ itemName: 'New Name' }, { name: 'New Name' }],
            [{ itemCode: 'CODE001' }, { code: 'CODE001' }],
            [{ categoryExternalId: 'ITSRV' }, { categoryExternalId: 'ITSRV' }],
            [{ currencyCode: 'EUR' }, { currencyCode: 'EUR' }],
            [{ isActive: false }, { isActive: false }],
            [
                { itemName: 'New Name', isActive: true },
                { name: 'New Name', isActive: true },
            ],
        ])('should patch %j', async (patch, expectedBody) => {
            nock(baseDomain)
                .get(`/api/v1.0/public-api/${clientEid}/items/item-1`)
                .reply(200, { ...apiItem, measureUnitId: 5 })
                .patch(`/api/v1.0/public-api/${clientEid}/items/item-1`, { ...expectedBody, measureUnitId: 5 })
                .reply(200, { Message: '' });

            await expect(keezApi.patchItem('item-1', patch)).resolves.toBeUndefined();
        });
    });
});

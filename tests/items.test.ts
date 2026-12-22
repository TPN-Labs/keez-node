import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { ItemCategory } from '@/config/itemCategory';
import { MeasureUnit } from '@/config/measureUnit';
import { CreateItemRequest, UpdateItemRequest } from '@/dto/items';

// Payloads follow the public Keez item model, not recorded staging traffic:
// https://app.keez.ro/help/api/data_models_item.html
describe('Keez API Items', () => {
    let keezApi: KeezApi;
    const baseDomain = 'https://staging.keez.ro';
    const clientEid = 'test-client-eid';
    const itemsPath = `/api/v1.0/public-api/${clientEid}/items`;

    const keezItem = {
        externalId: '2eeba2d170d049f691b4b145edaac94a',
        name: 'Haina rosie',
        code: 'HN_ROS001',
        categoryExternalId: 'GOODS_NONFOOD',
        currencyCode: 'RON',
        isActive: true,
        measureUnitId: 1,
        lastPrice: 100,
        hasExcise: false,
        exciseValue: 0,
        isStockable: false,
    };

    /** Replies to a write and captures the JSON body that was actually sent. */
    function captureBody(method: 'post' | 'put' | 'patch', path: string, reply?: object) {
        const captured: { body?: unknown } = {};
        nock(baseDomain)
            [method](path, body => {
                captured.body = body;
                return true;
            })
            .reply(200, reply);
        return captured;
    }

    beforeEach(() => {
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: clientEid,
            secret: 'test-secret',
            live: false,
        });
        nock(baseDomain).post('/idp/connect/token').reply(200, {
            access_token: 'test-token',
            expires_in: 3600,
            token_type: 'Bearer',
            scope: 'public-api',
        });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    describe('getAllItems', () => {
        it('should return every documented item field', async () => {
            nock(baseDomain)
                .get(itemsPath)
                .reply(200, { first: 0, last: 1, recordsCount: 1, data: [keezItem] });

            const result = await keezApi.getAllItems();

            expect(result).toEqual({ first: 0, last: 1, recordsCount: 1, data: [keezItem] });
        });

        it('should fetch items with pagination', async () => {
            nock(baseDomain)
                .get(itemsPath)
                .query({ offset: '10', count: '10' })
                .reply(200, { first: 10, last: 19, recordsCount: 50, data: [] });

            const result = await keezApi.getAllItems({ offset: 10, count: 10 });

            expect(result.first).toBe(10);
        });
    });

    describe('getItemByExternalId', () => {
        it('should return every documented item field', async () => {
            nock(baseDomain).get(`${itemsPath}/${keezItem.externalId}`).reply(200, keezItem);

            await expect(keezApi.getItemByExternalId(keezItem.externalId)).resolves.toEqual(keezItem);
        });
    });

    describe('createItem', () => {
        const minimalItem: CreateItemRequest = {
            name: 'Servicii',
            currencyCode: 'RON',
            categoryExternalId: ItemCategory.MISCSRV,
        };

        it('should post the documented body and default isActive to true', async () => {
            const captured = captureBody('post', itemsPath, { externalId: 'new-item-id' });

            const result = await keezApi.createItem({ ...minimalItem, measureUnitId: MeasureUnit.PIECE });

            expect(result).toBe('new-item-id');
            expect(captured.body).toEqual({
                name: 'Servicii',
                currencyCode: 'RON',
                measureUnitId: 1,
                isActive: true,
                categoryExternalId: 'MISCSRV',
            });
        });

        it('should send all optional fields', async () => {
            const captured = captureBody('post', itemsPath, { externalId: 'new-item-id' });
            const item: CreateItemRequest = {
                name: 'Vin rosu',
                code: 'VIN001',
                currencyCode: 'RON',
                categoryExternalId: 'GOODS_ALCO',
                isActive: false,
                measureUnitId: MeasureUnit.PIECE,
                hasExcise: true,
                exciseValue: 1.25,
                isStockable: true,
            };

            await keezApi.createItem(item);

            expect(captured.body).toEqual(item);
        });

        it('should create through PUT when the caller supplies an externalId', async () => {
            const captured = captureBody('put', `${itemsPath}/my%2Fitem`);

            const result = await keezApi.createItem({ ...minimalItem, externalId: 'my/item' });

            expect(result).toBe('my/item');
            expect(captured.body).toEqual({
                name: 'Servicii',
                currencyCode: 'RON',
                isActive: true,
                categoryExternalId: 'MISCSRV',
            });
        });
    });

    describe('updateItem', () => {
        it('should put the documented body', async () => {
            const captured = captureBody('put', `${itemsPath}/item-123`);
            const item: UpdateItemRequest = {
                name: 'Servicii lunare',
                code: 'SRV001',
                currencyCode: 'RON',
                categoryExternalId: ItemCategory.GOODS_NONFOOD,
                isActive: false,
                measureUnitId: MeasureUnit.PIECE,
                hasExcise: true,
                exciseValue: 2,
                isStockable: true,
            };

            await expect(keezApi.updateItem('item-123', item)).resolves.toBeUndefined();

            expect(captured.body).toEqual(item);
        });

        it('should not send read-only fields when replacing with a fetched item', async () => {
            nock(baseDomain).get(`${itemsPath}/${keezItem.externalId}`).reply(200, keezItem);
            const captured = captureBody('put', `${itemsPath}/${keezItem.externalId}`);

            const fetched = await keezApi.getItemByExternalId(keezItem.externalId);
            await keezApi.updateItem(fetched.externalId, { ...fetched, name: 'Haina verde' });

            const { externalId: _externalId, lastPrice: _lastPrice, ...writable } = keezItem;
            expect(captured.body).toEqual({ ...writable, name: 'Haina verde' });
        });
    });

    describe('patchItem', () => {
        it.each([
            { name: 'Servicii zilnice' },
            { code: 'NEW001' },
            { currencyCode: 'EUR' },
            { categoryExternalId: ItemCategory.ITSRV },
            { isActive: false },
            { measureUnitId: MeasureUnit.PIECE },
            { hasExcise: false },
            { exciseValue: 0 },
            { isStockable: false },
        ])('should send only the changed field: %j', async patch => {
            const captured = captureBody('patch', `${itemsPath}/item-123`);

            await expect(keezApi.patchItem('item-123', patch)).resolves.toBeUndefined();

            expect(captured.body).toEqual(patch);
        });
    });
});

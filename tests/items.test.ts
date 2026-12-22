import nock from 'nock';
import recordedItems from './fixtures/staging/item-list.json';
import recordedItem from './fixtures/staging/item.json';
import { KeezApi } from '@/keezApi';
import { ItemCategory } from '@/config/itemCategory';
import { MeasureUnit } from '@/config/measureUnit';
import { CreateItemRequest, ItemResponse, PatchItemRequest, UpdateItemRequest } from '@/dto/items';

// Fields follow the public Keez item model. The list is a bare array and a patch needs
// measureUnitId, as observed on staging (see PR #159):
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
        categoryName: 'Bunuri non-alimentare',
        currencyCode: 'RON',
        isActive: true,
        measureUnitId: 1,
        lastPrice: 100,
        hasExcise: false,
        exciseValue: 0,
        isStockable: false,
    };

    const keezItemResponse: ItemResponse = { ...keezItem, categoryExternalId: ItemCategory.GOODS_NONFOOD };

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
        it('should map the bare array returned by Keez', async () => {
            nock(baseDomain).get(itemsPath).reply(200, recordedItems);

            await expect(keezApi.getAllItems()).resolves.toEqual({
                first: 0,
                last: 0,
                recordsCount: 1,
                data: recordedItems,
            });
        });

        it('should return an empty list', async () => {
            nock(baseDomain).get(itemsPath).reply(200, []);

            await expect(keezApi.getAllItems()).resolves.toEqual({ first: 0, last: -1, recordsCount: 0, data: [] });
        });

        it.each([{ offset: 10, count: 1 }, { offset: 10 }, { count: 1 }, { count: 0 }, { offset: 0 }])(
            'should not report a total for the page %j',
            async page => {
                nock(baseDomain).get(itemsPath).query(page).reply(200, [keezItem]);

                const result = await keezApi.getAllItems(page);

                const first = page.offset ?? 0;
                expect(result).toEqual({ first, last: first, recordsCount: undefined, data: [keezItem] });
            }
        );
    });

    describe('getItemByExternalId', () => {
        it('should return an item as staging sends it', async () => {
            nock(baseDomain).get(`${itemsPath}/item-1`).reply(200, recordedItem);

            await expect(keezApi.getItemByExternalId('item-1')).resolves.toEqual(recordedItem);
        });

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
            measureUnitId: MeasureUnit.PIECE,
        };

        it('should post the documented body and default isActive to true', async () => {
            const captured = captureBody('post', itemsPath, { externalId: 'new-item-id' });

            const result = await keezApi.createItem(minimalItem);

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

        it('should create a new item when copying a fetched one', async () => {
            const captured = captureBody('post', itemsPath, { externalId: 'copy-id' });

            await expect(keezApi.createItem({ ...keezItemResponse, name: 'Copy' })).resolves.toBe('copy-id');

            const {
                externalId: _externalId,
                lastPrice: _lastPrice,
                categoryName: _categoryName,
                ...writable
            } = keezItem;
            expect(captured.body).toEqual({ ...writable, name: 'Copy' });
        });

        it('should read fields exposed as getters', async () => {
            const captured = captureBody('post', itemsPath, { externalId: 'new-item-id' });
            class ItemDocument implements CreateItemRequest {
                get name() {
                    return minimalItem.name;
                }
                get currencyCode() {
                    return minimalItem.currencyCode;
                }
                get categoryExternalId() {
                    return minimalItem.categoryExternalId;
                }
                get measureUnitId() {
                    return minimalItem.measureUnitId;
                }
            }

            await keezApi.createItem(new ItemDocument());

            expect(captured.body).toEqual({ ...minimalItem, isActive: true });
        });

        it.each([{}, ''])('should fail when Keez returns no ID: %j', async reply => {
            nock(baseDomain).post(itemsPath).reply(200, reply);

            await expect(keezApi.createItem(minimalItem)).rejects.toThrow('did not return its external ID');
        });
    });

    describe('createItemWithId', () => {
        const item: CreateItemRequest = {
            name: 'Servicii',
            currencyCode: 'RON',
            categoryExternalId: ItemCategory.MISCSRV,
            measureUnitId: MeasureUnit.PIECE,
        };

        it('should create through PUT with the ID in the path and the body', async () => {
            const captured = captureBody('put', `${itemsPath}/my%3Fitem`);

            await expect(keezApi.items.createWithId('my?item', item)).resolves.toBe('my?item');

            expect(captured.body).toEqual({ ...item, isActive: true, externalId: 'my?item' });
        });

        it('should report a rejected request', async () => {
            nock(baseDomain).put(`${itemsPath}/SKU-1`).reply(400, { Message: 'Invalid' });

            await expect(keezApi.createItemWithId('SKU-1', item)).rejects.toMatchObject({ statusCode: 400 });
        });

        it('should reject an empty ID', async () => {
            await expect(keezApi.createItemWithId('', item)).rejects.toThrow('Invalid external ID');
        });
    });

    it('should encode reserved characters in item IDs', async () => {
        const path = `${itemsPath}/SKU%231%3F`;
        nock(baseDomain).get(path).times(2).reply(200, keezItem);
        captureBody('put', path);
        captureBody('patch', path);

        await keezApi.getItemByExternalId('SKU#1?');
        await keezApi.updateItem('SKU#1?', keezItemResponse);
        await keezApi.patchItem('SKU#1?', { name: 'x' });

        expect(nock.isDone()).toBe(true);
    });

    it.each(['', '.', '..'])('should reject the ID %j, which would target another resource', async id => {
        const message = 'Invalid external ID';
        await expect(keezApi.getItemByExternalId(id)).rejects.toThrow(message);
        await expect(keezApi.updateItem(id, keezItemResponse)).rejects.toThrow(message);
        await expect(keezApi.patchItem(id, { name: 'x' })).rejects.toThrow(message);
        await expect(keezApi.getInvoiceByExternalId(id)).rejects.toThrow(message);
        await expect(keezApi.downloadInvoicePdf(id)).rejects.toThrow(message);
    });

    it('should report the cause when Keez answers with an unexpected body', async () => {
        nock(baseDomain).get(itemsPath).reply(200, '<html></html>');

        await expect(keezApi.getAllItems()).rejects.toThrow(
            'Failed to get all items: Keez returned an item list that is not an array (HTTP 200): <html></html>'
        );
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

            const {
                externalId: _externalId,
                lastPrice: _lastPrice,
                categoryName: _categoryName,
                ...writable
            } = keezItem;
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
            { hasExcise: false },
            { exciseValue: 0 },
            { isStockable: false },
        ])('should send the change with the current measure unit: %j', async patch => {
            nock(baseDomain)
                .get(`${itemsPath}/item-123`)
                .reply(200, { ...keezItem, measureUnitId: MeasureUnit.HOUR });
            const captured = captureBody('patch', `${itemsPath}/item-123`);

            await expect(keezApi.patchItem('item-123', patch)).resolves.toBeUndefined();

            expect(captured.body).toEqual({ ...patch, measureUnitId: MeasureUnit.HOUR });
        });

        it('should send a placeholder unit for an item without one', async () => {
            nock(baseDomain)
                .get(`${itemsPath}/item-123`)
                .reply(200, { ...keezItem, measureUnitId: undefined });
            const captured = captureBody('patch', `${itemsPath}/item-123`);

            await keezApi.patchItem('item-123', { isActive: false });

            expect(captured.body).toEqual({ isActive: false, measureUnitId: MeasureUnit.PIECE });
        });

        it.each([{}, { name: undefined }, { unitPrice: 175 }, { itemName: 'Old field' }, { measureUnitId: 2 }])(
            'should reject a patch without supported fields before any item request: %j',
            async patch => {
                const read = nock(baseDomain).get(`${itemsPath}/item-123`).reply(200, keezItem);

                await expect(keezApi.patchItem('item-123', patch as PatchItemRequest)).rejects.toThrow(
                    'no supported fields'
                );
                expect(read.isDone()).toBe(false);
            }
        );
    });
});

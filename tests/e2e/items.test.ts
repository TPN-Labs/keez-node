import { ItemCategory } from '@/config/itemCategory';
import { MeasureUnit } from '@/config/measureUnit';
import { CreateItemRequest } from '@/dto/items';
import { expectRecordedShape } from './support/contract';
import { expectOnlyRecord, fetchRawList, fetchRawRecord, keezApi, runId } from './support/staging';

// Keez has no call that deletes an item, so the suite deactivates its items instead.
describe('Items on Keez staging', () => {
    const newItem: CreateItemRequest = {
        name: `Contract test item ${runId}`,
        code: `CT_${runId}`,
        categoryExternalId: ItemCategory.MISCSRV,
        currencyCode: 'RON',
        measureUnitId: MeasureUnit.PIECE,
    };
    const patchedName = `Contract test item ${runId} patched`;
    const replacement = {
        ...newItem,
        name: `Contract test item ${runId} replaced`,
        code: `CT_${runId}_R`,
        measureUnitId: MeasureUnit.HOUR,
        isActive: true,
    };
    let itemId = '';

    afterAll(async () => {
        if (itemId) {
            await keezApi.patchItem(itemId, { isActive: false });
        }
    });

    it('creates an item and returns it', async () => {
        itemId = await keezApi.createItem(newItem);

        await expect(keezApi.getItemByExternalId(itemId)).resolves.toMatchObject({
            ...newItem,
            externalId: itemId,
            isActive: true,
        });
    });

    it('returns the recorded item fields', async () => {
        const sentValues = new Map([
            [itemId, 'ITEM_EXTERNAL_ID'],
            [newItem.name, 'Contract test item'],
            [`CT_${runId}`, 'CT_ITEM'],
        ]);

        expectRecordedShape('item', await fetchRawRecord('items', itemId), sentValues);
        const list = await fetchRawList('items', `code[eq]:${newItem.code}`, itemId);
        expectRecordedShape('item-list', list, sentValues);
    });

    it('patches only the given field', async () => {
        await keezApi.patchItem(itemId, { name: patchedName });

        await expect(keezApi.getItemByExternalId(itemId)).resolves.toMatchObject({ ...newItem, name: patchedName });
    });

    it('replaces the item', async () => {
        await keezApi.updateItem(itemId, replacement);

        await expect(keezApi.getItemByExternalId(itemId)).resolves.toMatchObject(replacement);
    });

    it('lists only the items that match the filter', async () => {
        const byCode = await keezApi.getAllItems({ code: replacement.code });
        const byOldCode = await keezApi.getAllItems({ code: newItem.code });

        expectOnlyRecord(byCode.data, itemId);
        // Only the count: a failure must not print the items of the account
        expect(byOldCode.data.length).toBe(0);
    });
});

import { PatchItemRequest } from '@/dto/items';
import { MeasureUnit } from '@/config/measureUnit';
import { KeezValidationError } from '@/errors/KeezError';
import { SendRequest } from '@/http/keezTransport';
import { apiGetItemById } from './getById';
import { toItemBody } from './itemMapper';

export async function apiPatchItem(send: SendRequest, itemId: string, item: PatchItemRequest): Promise<void> {
    const changes = toItemBody(item);
    // Untyped callers can still pass measureUnitId, but Keez ignores it in a patch.
    if (Object.entries(changes).every(([field, value]) => field === 'measureUnitId' || value === undefined)) {
        throw new KeezValidationError('The item patch contains no supported fields to change');
    }

    // Keez rejects a patch without measureUnitId but ignores its value. Sending the
    // current one keeps the item unchanged even if Keez starts to apply it. Items without
    // a unit need a placeholder.
    const { measureUnitId } = await apiGetItemById(send, itemId);
    await send({
        method: 'patch',
        path: ['items', itemId],
        body: { ...changes, measureUnitId: measureUnitId ?? MeasureUnit.PIECE },
        operation: 'items.patch',
        failure: 'Failed to patch item',
        logPrefix: `Error patching item (${itemId})`,
    });
}

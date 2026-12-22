import { UpdateItemRequest } from '@/dto/items';
import { SendRequest } from '@/http/keezTransport';
import { toItemBody } from './itemMapper';

export async function apiUpdateItem(send: SendRequest, itemId: string, item: UpdateItemRequest): Promise<void> {
    await send({
        method: 'put',
        path: ['items', itemId],
        body: toItemBody(item),
        operation: 'items.update',
        failure: 'Failed to update item',
        logPrefix: `Error updating item (${itemId})`,
    });
}

import { ItemResponse } from '@/dto/items';
import { SendRequest } from '@/http/keezTransport';
import { toItemResponse } from './itemMapper';

export async function apiGetItemById(send: SendRequest, itemId: string): Promise<ItemResponse> {
    const response = await send<ItemResponse>({
        method: 'get',
        path: ['items', itemId],
        operation: 'items.getById',
        failure: 'Failed to get item by ID',
        logPrefix: `Error getting item by ID (${itemId})`,
        findProblem: ({ data }) =>
            data && typeof data === 'object' && !Array.isArray(data) ? undefined : 'an item that is not an object',
    });
    return toItemResponse(response.data);
}

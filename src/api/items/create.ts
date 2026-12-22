import { CreateItemRequest } from '@/dto/items';
import { KeezApiError } from '@/errors/KeezError';
import { SendRequest } from '@/http/keezTransport';
import { toItemBody } from './itemMapper';

const CREATE_ERROR = { failure: 'Failed to create item', logPrefix: 'Error creating item' };

export async function apiCreateItem(send: SendRequest, item: CreateItemRequest): Promise<string> {
    const operation = 'items.create';
    const { data } = await send<{ externalId?: string } | null>({
        method: 'post',
        path: ['items'],
        body: toCreateBody(item),
        operation,
        ...CREATE_ERROR,
    });

    if (!data?.externalId) {
        throw new KeezApiError('Keez accepted the item but did not return its external ID', undefined, undefined, {
            operation,
        });
    }
    return data.externalId;
}

/** Keez only accepts a caller-chosen ID through its replace endpoint, which does not echo it back. */
export async function apiCreateItemWithId(
    send: SendRequest,
    externalId: string,
    item: CreateItemRequest
): Promise<string> {
    await send({
        method: 'put',
        path: ['items', externalId],
        // The Keez usage page asks for the ID in the body, the replace page for it in the path
        body: { ...toCreateBody(item), externalId },
        operation: 'items.createWithId',
        ...CREATE_ERROR,
    });
    return externalId;
}

function toCreateBody(item: CreateItemRequest) {
    return { ...toItemBody(item), isActive: item.isActive ?? true };
}

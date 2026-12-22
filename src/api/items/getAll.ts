import { AllItemsResponse, ItemFilterParams, ItemResponse } from '@/dto/items';
import { buildListQuery } from '@/helpers/buildListQuery';
import { findListProblem } from '@/helpers/findListProblem';
import { SendRequest } from '@/http/keezTransport';
import { toItemResponse } from './itemMapper';

export async function apiGetAllItems(send: SendRequest, filterParams?: ItemFilterParams): Promise<AllItemsResponse> {
    const { name, code, categoryExternalId, currencyCode, isActive, offset, count } = filterParams ?? {};
    const response = await send<ItemResponse[]>({
        method: 'get',
        path: ['items'],
        query: buildListQuery(
            filterParams ?? {},
            Object.entries({ name, code, categoryExternalId, currencyCode, isActive }).map(([property, value]) => ({
                option: property,
                target: `${property}[eq]`,
                value,
            }))
        ),
        operation: 'items.getAll',
        failure: 'Failed to get all items',
        logPrefix: 'Error getting all items',
        // Unlike invoices, items come as a bare array without any paging details
        findProblem: ({ data }) => findListProblem(data, 'an item list'),
    });

    const data = response.data.map(toItemResponse);
    const first = offset ?? 0;
    const isPaginated = offset != null || count != null;

    return {
        first,
        last: first + data.length - 1,
        recordsCount: isPaginated ? undefined : data.length,
        data,
    };
}

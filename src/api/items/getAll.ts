import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { AllItemsResponse, ItemFilterParams, ItemResponse } from '@/dto/items';
import { KeezApiError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { getErrorMessage, toUnexpectedResponseError } from '@/helpers/errorMessage';
import { buildListQuery } from '@/helpers/buildListQuery';
import { encodeClientEid } from '@/helpers/encodePathId';
import { toItemResponse } from './itemMapper';

interface GetAllItemsParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly filterParams?: ItemFilterParams;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiGetAllItems(params: GetAllItemsParams): Promise<AllItemsResponse> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    let url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/items`;

    const { filterParams } = params;
    if (filterParams) {
        const { name, code, categoryExternalId, currencyCode, isActive } = filterParams;
        url += buildListQuery(
            filterParams,
            Object.entries({ name, code, categoryExternalId, currencyCode, isActive }).map(([property, value]) => ({
                option: property,
                target: `${property}[eq]`,
                value,
            }))
        );
    }

    let response: AxiosResponse<ItemResponse[]>;
    try {
        response = await client.get<ItemResponse[]>(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = getErrorMessage(error);
            log.error(`Error getting all items: ${errorMessage}`);
            throw new KeezApiError(`Failed to get all items: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezApiError(`Failed to get all items: ${getErrorMessage(error)}`, undefined, error);
    }

    // Unlike invoices, items come as a bare array without any paging details
    if (!Array.isArray(response.data)) {
        throw toUnexpectedResponseError('Failed to get all items', 'an item list that is not an array', response, log);
    }
    if (response.data.some(item => !item || typeof item !== 'object')) {
        throw toUnexpectedResponseError(
            'Failed to get all items',
            'an item list with an entry that is not an object',
            response,
            log
        );
    }
    const data = response.data.map(toItemResponse);
    const first = filterParams?.offset ?? 0;
    const isPaginated = filterParams?.offset != null || filterParams?.count != null;

    return {
        first,
        last: first + data.length - 1,
        recordsCount: isPaginated ? undefined : data.length,
        data,
    };
}

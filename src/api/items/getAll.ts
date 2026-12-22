import axios, { AxiosInstance } from 'axios';
import { AllItemsResponse, ItemFilterParams, ItemResponse } from '@/dto/items';
import { KeezApiError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { safeStringify } from '@/helpers/safeStringify';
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

    try {
        const response = await client.get<ItemResponse[]>(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });

        // Unlike invoices, items come as a bare array without any paging details
        const data = response.data.map(toItemResponse);
        const first = filterParams?.offset ?? 0;
        const isPaginated = filterParams?.offset != null || filterParams?.count != null;

        return {
            first,
            last: first + data.length - 1,
            recordsCount: isPaginated ? undefined : data.length,
            data,
        };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = error.response?.data || error.message;
            log.error(`Error getting all items: ${safeStringify(errorMessage)}`);
            throw new KeezApiError(
                `Failed to get all items: ${safeStringify(errorMessage)}`,
                error.response?.status,
                error
            );
        }
        throw new KeezApiError(`Failed to get all items: ${safeStringify(error)}`, undefined, error);
    }
}

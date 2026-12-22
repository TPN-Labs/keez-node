import axios, { AxiosInstance } from 'axios';
import { AllItemsResponse, ItemFilterParams, ItemResponse } from '@/dto/items';
import { KeezApiError, KeezError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { safeStringify } from '@/helpers/safeStringify';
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

/** Builds a Keez filter expression: `{property}[{operator}]:{value}` terms joined by AND */
function buildFilter(params: ItemFilterParams): string {
    const { name, code, categoryExternalId, currencyCode, isActive } = params;
    return Object.entries({ name, code, categoryExternalId, currencyCode, isActive })
        .filter(([, value]) => value != null && value !== '')
        .map(([property, value]) => {
            // Keez splits on "and" in any letter case, documents no way to escape it, and
            // silently drops the part after it, so the call would return wrong items.
            if (/\sand(\s|$)/i.test(String(value))) {
                throw new KeezError(`Invalid "${property}" filter: Keez filter values cannot contain the word "and"`);
            }
            return `${property}[eq]:${value}`;
        })
        .join(' AND ');
}

export async function apiGetAllItems(params: GetAllItemsParams): Promise<AllItemsResponse> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    let url = `${params.baseDomain}/api/v1.0/public-api/${params.appClientId}/items`;

    if (params.filterParams) {
        const queryParams = new URLSearchParams();
        if (params.filterParams.offset !== undefined) {
            queryParams.append('offset', params.filterParams.offset.toString());
        }
        if (params.filterParams.count !== undefined) {
            queryParams.append('count', params.filterParams.count.toString());
        }
        const filter = buildFilter(params.filterParams);
        if (filter) {
            queryParams.append('filter', filter);
        }
        const queryString = queryParams.toString();
        if (queryString) {
            url += `?${queryString}`;
        }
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
        const first = params.filterParams?.offset ?? 0;
        const isPaginated = Boolean(params.filterParams?.offset || params.filterParams?.count);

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

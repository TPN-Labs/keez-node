import axios, { AxiosInstance } from 'axios';
import { AllItemsResponse, ItemFilterParams } from '@/dto/items';
import { KeezApiError } from '@/errors/KeezError';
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
        .filter(([, value]) => value !== undefined && value !== '')
        .map(([property, value]) => `${property}[eq]:${value}`)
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
        const response = await client.get<AllItemsResponse>(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });

        const responseObject = response.data;
        return {
            first: responseObject.first,
            last: responseObject.last,
            recordsCount: responseObject.recordsCount,
            data: responseObject.data.map(toItemResponse),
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

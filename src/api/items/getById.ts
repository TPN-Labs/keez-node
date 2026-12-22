import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { ItemResponse } from '@/dto/items';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { toApiError } from '@/helpers/apiError';
import { toUnexpectedResponseError } from '@/helpers/errorMessage';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';
import { toItemResponse } from './itemMapper';

interface GetItemByIdParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly itemId: string;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiGetItemById(params: GetItemByIdParams): Promise<ItemResponse> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/items/${encodePathId(params.itemId)}`;

    let response: AxiosResponse<ItemResponse>;
    try {
        response = await client.get<ItemResponse>(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        throw toApiError(error, {
            operation: 'items.getById',
            failure: 'Failed to get item by ID',
            logPrefix: `Error getting item by ID (${params.itemId})`,
            log,
        });
    }

    if (!response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
        throw toUnexpectedResponseError(
            'items.getById',
            'Failed to get item by ID',
            'an item that is not an object',
            response,
            log
        );
    }
    return toItemResponse(response.data);
}

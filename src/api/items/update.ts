import axios, { AxiosInstance } from 'axios';
import { UpdateItemRequest } from '@/dto/items';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { toApiError } from '@/helpers/apiError';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';
import { toItemBody } from './itemMapper';

interface UpdateItemParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly itemId: string;
    readonly item: UpdateItemRequest;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiUpdateItem(params: UpdateItemParams): Promise<void> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/items/${encodePathId(params.itemId)}`;

    const body = toItemBody(params.item);

    try {
        await client.put(url, body, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        throw toApiError(error, {
            operation: 'items.update',
            failure: 'Failed to update item',
            logPrefix: `Error updating item (${params.itemId})`,
            log,
        });
    }
}

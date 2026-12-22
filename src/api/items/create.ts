import axios, { AxiosInstance } from 'axios';
import { CreateItemRequest } from '@/dto/items';
import { KeezApiError, KeezError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { toApiError } from '@/helpers/apiError';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';
import { toItemBody } from './itemMapper';

interface CreateItemParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly item: CreateItemRequest;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

interface CreateItemWithIdParams extends CreateItemParams {
    readonly externalId: string;
}

interface CreateItemResponse {
    externalId?: string;
}

export async function apiCreateItem(params: CreateItemParams): Promise<string> {
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/items`;

    let externalId: string | undefined;
    try {
        const response = await client.post<CreateItemResponse>(url, toCreateBody(params.item), requestConfig(params));
        externalId = response.data?.externalId;
    } catch (error) {
        throw toCreateError(params, error, 'items.create');
    }

    if (!externalId) {
        throw new KeezApiError('Keez accepted the item but did not return its external ID', undefined, undefined, {
            operation: 'items.create',
        });
    }
    return externalId;
}

/** Keez only accepts a caller-chosen ID through its replace endpoint, which does not echo it back. */
export async function apiCreateItemWithId(params: CreateItemWithIdParams): Promise<string> {
    const { externalId } = params;
    if (!externalId) {
        throw new KeezError('An external ID is required to create an item with a chosen ID');
    }

    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/items/${encodePathId(externalId)}`;

    try {
        // The Keez usage page asks for the ID in the body, the replace page for it in the path
        await client.put(url, { ...toCreateBody(params.item), externalId }, requestConfig(params));
        return externalId;
    } catch (error) {
        throw toCreateError(params, error, 'items.createWithId');
    }
}

function toCreateBody(item: CreateItemRequest) {
    return { ...toItemBody(item), isActive: item.isActive ?? true };
}

function requestConfig(params: CreateItemParams) {
    return {
        headers: {
            Authorization: `Bearer ${params.bearerToken}`,
            'Content-Type': 'application/json',
        },
        timeout: HTTP_REQUEST_TIMEOUT_MS,
    };
}

function toCreateError(params: CreateItemParams, error: unknown, operation: string): KeezApiError {
    return toApiError(error, {
        operation,
        failure: 'Failed to create item',
        logPrefix: 'Error creating item',
        log: params.logger ?? noopLogger,
    });
}

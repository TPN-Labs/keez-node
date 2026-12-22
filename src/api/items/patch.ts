import axios, { AxiosInstance } from 'axios';
import { PatchItemRequest } from '@/dto/items';
import { KeezApiError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { safeStringify } from '@/helpers/safeStringify';
import { apiGetItemById } from './getById';
import { toItemBody } from './itemMapper';

interface PatchItemParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly itemId: string;
    readonly item: PatchItemRequest;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiPatchItem(params: PatchItemParams): Promise<void> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${params.appClientId}/items/${encodeURIComponent(params.itemId)}`;

    // Keez rejects a patch without measureUnitId but ignores its value. Sending the
    // current one keeps the item unchanged even if Keez starts to apply it.
    const { measureUnitId } = await apiGetItemById(params);
    const body = { ...toItemBody(params.item), measureUnitId };

    try {
        await client.patch(url, body, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = error.response?.data || error.message;
            log.error(`Error patching item (${params.itemId}): ${safeStringify(errorMessage)}`);
            throw new KeezApiError(
                `Failed to patch item: ${safeStringify(errorMessage)}`,
                error.response?.status,
                error
            );
        }
        throw new KeezApiError(`Failed to patch item: ${safeStringify(error)}`, undefined, error);
    }
}

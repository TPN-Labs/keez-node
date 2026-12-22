import axios, { AxiosInstance } from 'axios';
import { PatchItemRequest } from '@/dto/items';
import { MeasureUnit } from '@/config/measureUnit';
import { KeezApiError, KeezError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { safeStringify } from '@/helpers/safeStringify';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';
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
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/items/${encodePathId(params.itemId)}`;

    const changes = toItemBody(params.item);
    // Untyped callers can still pass measureUnitId, but Keez ignores it in a patch.
    if (Object.entries(changes).every(([field, value]) => field === 'measureUnitId' || value === undefined)) {
        throw new KeezError('The item patch contains no supported fields to change');
    }

    // Keez rejects a patch without measureUnitId but ignores its value. Sending the
    // current one keeps the item unchanged even if Keez starts to apply it. Items without
    // a unit need a placeholder.
    const { measureUnitId } = await apiGetItemById(params);
    const body = { ...changes, measureUnitId: measureUnitId ?? MeasureUnit.PIECE };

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

import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { toApiError } from '@/helpers/apiError';
import { toUnexpectedResponseError } from '@/helpers/errorMessage';

export interface NomenclatureParams {
    readonly baseDomain: string;
    readonly bearerToken: string;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

/**
 * Nomenclatures are the same for every client, so unlike the other endpoints they have no
 * client EID in the path. `name` completes "Failed to get ...".
 */
export async function getNomenclature<T>(
    params: NomenclatureParams,
    path: string,
    name: string,
    operation: string
): Promise<T[]> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const action = `Failed to get ${name}`;

    let response: AxiosResponse<T[]>;
    try {
        response = await client.get<T[]>(`${params.baseDomain}/api/v1.0/public-api/${path}`, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        throw toApiError(error, { operation, failure: action, logPrefix: `Error getting ${name}`, log });
    }

    if (!Array.isArray(response.data)) {
        throw toUnexpectedResponseError(operation, action, 'a list that is not an array', response, log);
    }
    if (response.data.some(entry => !entry || typeof entry !== 'object')) {
        throw toUnexpectedResponseError(operation, action, 'a list with an entry that is not an object', response, log);
    }
    return response.data;
}

import axios, { AxiosError } from 'axios';
import { decodeBody } from '@/helpers/decodeBody';

/**
 * Axios errors carry the whole request: the token call has the API secret in its body, and
 * every other call has the bearer token in its headers. Keep only fields that hold neither.
 * They are picked rather than redacted, so nothing new in axios can leak.
 */
export function sanitizeError(error: unknown): unknown {
    const axiosError = findAxiosError(error);
    if (!axiosError) {
        return error;
    }
    return {
        status: axiosError.response?.status,
        code: axiosError.code,
        method: axiosError.config?.method?.toUpperCase(),
        url: axiosError.config?.url,
        responseData: decodeBody(axiosError.response?.data),
    };
}

/**
 * Also looks inside other errors: a call made without `httpClient` uses the global axios instance, so an
 * interceptor of the application can wrap the axios error in its own, as `cause` or any other property.
 */
function findAxiosError(error: unknown, visited = new Set<unknown>()): AxiosError | undefined {
    if (axios.isAxiosError(error)) {
        return error;
    }
    if (!(error instanceof Error) || visited.has(error)) {
        return undefined;
    }
    visited.add(error);
    // `cause` is not enumerable, so Object.values would miss it
    for (const { value } of Object.values(Object.getOwnPropertyDescriptors(error))) {
        const found = findAxiosError(value, visited);
        if (found) {
            return found;
        }
    }
    return undefined;
}

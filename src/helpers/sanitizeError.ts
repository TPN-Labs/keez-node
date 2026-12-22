import axios from 'axios';

/**
 * Axios errors carry the whole request: the token call has the API secret in its body, and
 * every other call has the bearer token in its headers. Keep only fields that hold neither.
 * They are picked rather than redacted, so nothing new in axios can leak.
 */
export function sanitizeError(error: unknown): unknown {
    if (!axios.isAxiosError(error)) {
        return error;
    }
    return {
        status: error.response?.status,
        code: error.code,
        method: error.config?.method?.toUpperCase(),
        url: error.config?.url,
        responseData: error.response?.data,
    };
}

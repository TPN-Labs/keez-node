import { AxiosResponse } from 'axios';
import { MILLISECONDS_IN_SECOND } from '@/config/constants';

const RETRY_AFTER_STATUS_CODES = [429, 503];

interface RetryDelayParams {
    /** 1 for the first retry. */
    readonly attempt: number;
    readonly baseDelayMs: number;
    readonly maxDelayMs: number;
    readonly response?: AxiosResponse;
}

/**
 * A random delay up to `baseDelayMs`, doubled on every retry, so that requests that failed together do not
 * retry together. It is added to the time the server asks for in `Retry-After`. Never above `maxDelayMs`.
 */
export function getRetryDelay({ attempt, baseDelayMs, maxDelayMs, response }: RetryDelayParams): number {
    const longestBackoff = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
    const backoff = Math.random() * longestBackoff;
    return Math.round(Math.min(maxDelayMs, getRetryAfterMs(response) + backoff));
}

/** `Retry-After` is a number of seconds or an HTTP date (RFC 9110, section 10.2.3). 0 if missing or unusable. */
function getRetryAfterMs(response?: AxiosResponse): number {
    if (!response || !RETRY_AFTER_STATUS_CODES.includes(response.status)) {
        return 0;
    }
    const value = String(response.headers['retry-after'] ?? '').trim();
    const delay = /^\d+$/.test(value) ? Number(value) * MILLISECONDS_IN_SECOND : Date.parse(value) - Date.now();
    return Number.isNaN(delay) ? 0 : Math.max(0, delay);
}

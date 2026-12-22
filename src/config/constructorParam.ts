import { KeezLogger } from '@/helpers/keezLogger';

export interface KeezConstructor {
    readonly applicationId: string;
    readonly clientEid: string;
    readonly secret: string;
    readonly live: boolean;
    readonly logger?: KeezLogger;
    /** Maximum number of retries for transient failures (429, 502, 503, 504, network errors). Defaults to 3. Set to 0 to disable. */
    readonly maxRetries?: number;
    /**
     * Longest possible delay before the first retry, in milliseconds. It doubles on every retry, and the
     * actual delay is random between 0 and that value. Defaults to 1000.
     */
    readonly retryBaseDelayMs?: number;
    /** Upper limit of any delay before a retry, including one asked for by `Retry-After`, in milliseconds. Defaults to 30000. */
    readonly retryMaxDelayMs?: number;
    /**
     * Timeout of a single request attempt, in milliseconds. Defaults to 30000. Set to 0 for no timeout.
     * PDF downloads always get at least 60000.
     */
    readonly timeoutMs?: number;
    /**
     * Also retry POST/PATCH requests on 502/503/504 and network errors. Defaults to false
     * because such a request may already have been applied by the server (e.g. an
     * invoice created) even though the client saw a failure, so retrying can
     * duplicate side effects. Regardless of this flag, POST/PATCH are retried on
     * 429, since a rate-limited request was never processed.
     */
    readonly retryNonIdempotentRequests?: boolean;
}

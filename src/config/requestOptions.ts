/** Options for a single call, passed as its last argument. */
export interface KeezRequestOptions {
    /**
     * Cancels the call, including any wait before a retry. The call is then rejected with a `KeezApiError`
     * whose `originalError.code` is `'ERR_CANCELED'`. Keez may already have applied a request that was sent.
     */
    readonly signal?: AbortSignal;
}

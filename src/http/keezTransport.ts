import { KeezApiError } from '@/errors/KeezError';
import { toApiError } from '@/helpers/apiError';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';
import { toUnexpectedResponseError } from '@/helpers/errorMessage';
import { KeezLogger } from '@/helpers/keezLogger';
import { ApiResponse, HttpClient, sendRequest } from '@/http/sendRequest';

const API_PATH = '/api/v1.0/public-api';
const UNAUTHORIZED_STATUS = 401;

export interface ApiRequest<T> {
    readonly method: 'get' | 'post' | 'put' | 'patch' | 'delete';
    /** Path segments, not encoded yet. They follow the client EID, unless the request `isShared`. */
    readonly path: readonly string[];
    /** For endpoints that are the same for every client, so they have no client EID in the path. */
    readonly isShared?: boolean;
    /** Query string, including the leading `?`. */
    readonly query?: string;
    readonly body?: unknown;
    readonly responseType?: 'arraybuffer';
    /** For requests that take longer than others, so a shorter timeout of the client does not apply to them. */
    readonly minTimeoutMs?: number;
    /** Method of the resource client, e.g. `invoices.create`. */
    readonly operation: string;
    /** Start of the error message, e.g. `Failed to create invoice`. */
    readonly failure: string;
    /** Start of the logged message, which can name the record, e.g. `Error deleting invoice (id-1)`. */
    readonly logPrefix: string;
    /** How to describe a failed request, if not by the whole body of the response. */
    readonly describeError?: (error: unknown) => string;
    /** Says why a successful response cannot be used. Completes "Keez returned ...". */
    readonly findProblem?: (response: ApiResponse<T>) => string | undefined;
}

/** Sends the requests of one call. */
export type SendRequest = <T>(request: ApiRequest<T>) => Promise<ApiResponse<T>>;

/** The current environment and its token. */
export interface TokenSource {
    getBaseDomain(): string;
    getToken(signal?: AbortSignal): Promise<string>;
    /** Forgets a token that Keez rejected, so that the next `getToken` returns another one. */
    discardToken(token: string): void;
}

interface KeezTransportOptions {
    readonly clientEid: string;
    readonly httpClient: HttpClient;
    readonly logger: KeezLogger;
    readonly tokens: TokenSource;
}

/** Everything the requests to the Keez API have in common, except for the retries, which the HTTP client does. */
export class KeezTransport {
    constructor(private readonly options: KeezTransportOptions) {}

    /**
     * Starts a call, which can take several requests. They all go to the environment the call started on, even
     * if `setLive` is called in the meantime, and use the same token.
     *
     * Keez can reject a token before it expires locally, so on the first 401 of a call the request is repeated
     * with a new token. This is safe for every method, because an unauthorized request was never processed.
     * A second 401 is thrown.
     */
    startCall(signal?: AbortSignal): SendRequest {
        const { tokens, logger } = this.options;
        const baseDomain = tokens.getBaseDomain();
        let token: string | undefined;
        let isTokenRenewed = false;

        return async request => {
            // Built first, so that an invalid ID does not even request a token
            const url = `${baseDomain}${this.buildPath(request)}`;
            token ??= await tokens.getToken(signal);
            try {
                return await this.send(request, url, token, signal);
            } catch (error) {
                const isUnauthorized = error instanceof KeezApiError && error.statusCode === UNAUTHORIZED_STATUS;
                // After setLive, a new token would be for the other environment
                if (!isUnauthorized || isTokenRenewed || baseDomain !== tokens.getBaseDomain()) throw error;

                logger.warn('Keez rejected the token, repeating the request once with a new one');
                isTokenRenewed = true;
                tokens.discardToken(token);
                token = await tokens.getToken(signal);
                return this.send(request, url, token, signal);
            }
        };
    }

    private buildPath({ path, isShared, query = '' }: ApiRequest<never>): string {
        const client = isShared ? [] : [encodeClientEid(this.options.clientEid)];
        return `${[API_PATH, ...client, ...path.map(segment => encodePathId(segment))].join('/')}${query}`;
    }

    private async send<T>(
        request: ApiRequest<T>,
        url: string,
        token: string,
        signal?: AbortSignal
    ): Promise<ApiResponse<T>> {
        const { httpClient, logger: log } = this.options;
        const { method, body, responseType, operation, failure, logPrefix, describeError, findProblem } = request;
        const response = await sendRequest<T>(
            httpClient,
            {
                method,
                url,
                headers: {
                    Authorization: `Bearer ${token}`,
                    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
                },
                data: body,
                responseType,
                timeout: this.getTimeout(request.minTimeoutMs),
                signal,
            },
            error => toApiError(error, { operation, failure, logPrefix, log, describe: describeError })
        );

        const problem = findProblem?.(response);
        if (problem) {
            throw toUnexpectedResponseError(operation, failure, problem, response, log);
        }
        return response;
    }

    /** 0 is no timeout. */
    private getTimeout(minTimeoutMs = 0): number | undefined {
        const clientTimeout = this.options.httpClient.defaults?.timeout;
        return clientTimeout ? Math.max(clientTimeout, minTimeoutMs) : clientTimeout;
    }
}

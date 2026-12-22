import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { AuthResponse } from '@/dto/authResponse';
import { KeezAuthError } from '@/errors/KeezError';
import {
    HTTP_REQUEST_TIMEOUT_MS,
    MILLISECONDS_IN_SECOND,
    TOKEN_EXPIRY_BUFFER_MS,
    TOKEN_EXPIRY_BUFFER_RATIO,
} from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { getErrorMessage } from '@/helpers/errorMessage';
import { RetryableRequestConfig } from '@/http/createHttpClient';

interface GenerateTokenParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly apiSecret: string;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiGenerateToken(params: GenerateTokenParams): Promise<AuthResponse> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/idp/connect/token`;
    const formData = new URLSearchParams({
        client_id: `app${params.appId}`,
        client_secret: params.apiSecret,
        grant_type: 'client_credentials',
        scope: 'public-api',
    });

    const config: RetryableRequestConfig = {
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        timeout: HTTP_REQUEST_TIMEOUT_MS,
        // Asking for a token twice has no side effects, unlike the other POST requests
        retryAlways: true,
    };

    // The lifetime starts when Keez issues the token, so a slow response or a retry must not extend it
    const requestedAt = Date.now();
    // Without `httpClient`, an interceptor of the application on the global axios instance can swallow the response
    let response: AxiosResponse<unknown> | undefined;
    try {
        response = await client.post(url, formData.toString(), config);
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = getErrorMessage(error);
            log.error(`Error encountered while authenticating: ${errorMessage}`);
            throw new KeezAuthError(`Authentication failed: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezAuthError(`Authentication failed: ${getErrorMessage(error)}`, undefined, error);
    }

    return parseTokenResponse(response, requestedAt, log);
}

function parseTokenResponse(
    response: AxiosResponse<unknown> | undefined,
    requestedAt: number,
    log: KeezLogger
): AuthResponse {
    const token = (response?.data ?? {}) as Partial<AuthResponse>;
    const problem = findTokenProblem(token);
    if (problem) {
        // The body is left out on purpose: it may hold a usable token
        const message = `Unexpected token response: ${problem} (HTTP ${response?.status ?? 'status unknown'})`;
        log.error(message);
        throw new KeezAuthError(message, response?.status);
    }

    const { access_token, expires_in, token_type, scope } = token as AuthResponse;
    const lifetimeMs = expires_in * MILLISECONDS_IN_SECOND;
    const bufferMs = Math.min(TOKEN_EXPIRY_BUFFER_MS, lifetimeMs * TOKEN_EXPIRY_BUFFER_RATIO);
    return { access_token, expires_in, expires_at: requestedAt + lifetimeMs - bufferMs, token_type, scope };
}

function findTokenProblem({ access_token, expires_in, token_type }: Partial<AuthResponse>): string | undefined {
    if (typeof access_token !== 'string' || access_token.length === 0) {
        return 'access_token is missing or not a string';
    }
    if (typeof expires_in !== 'number' || !Number.isFinite(expires_in) || expires_in <= 0) {
        return 'expires_in is missing or not a positive number';
    }
    // Every request sends the token as Bearer. The type is case-insensitive (RFC 6749, section 5.1).
    if (token_type != null && String(token_type).toLowerCase() !== 'bearer') {
        return 'token_type is not Bearer';
    }
    return undefined;
}

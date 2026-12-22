import axios, { AxiosInstance } from 'axios';
import { AuthResponse } from '@/dto/authResponse';
import { KeezAuthError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS, TOKEN_EXPIRY_BUFFER_MS, MILLISECONDS_IN_SECOND } from '@/config/constants';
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

    try {
        const response = await client.post(url, formData.toString(), config);

        const responseObject = response.data;
        return {
            access_token: responseObject.access_token,
            expires_in: responseObject.expires_in,
            expires_at: Date.now() + responseObject.expires_in * MILLISECONDS_IN_SECOND - TOKEN_EXPIRY_BUFFER_MS,
            token_type: responseObject.token_type,
            scope: responseObject.scope,
        };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = getErrorMessage(error);
            log.error(`Error encountered while authenticating: ${errorMessage}`);
            throw new KeezAuthError(`Authentication failed: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezAuthError(`Authentication failed: ${getErrorMessage(error)}`, undefined, error);
    }
}

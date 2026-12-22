import { AxiosInstance, AxiosResponse } from 'axios';
import { KeezError } from '@/errors/KeezError';
import { RetryableRequestConfig } from '@/http/createHttpClient';

export type HttpClient = AxiosInstance;
export type ApiResponse<T> = AxiosResponse<T>;

/** Sends a request, and throws the error that `toError` makes of whatever goes wrong. */
export async function sendRequest<T>(
    httpClient: HttpClient,
    config: RetryableRequestConfig,
    toError: (error: unknown) => KeezError
): Promise<ApiResponse<T>> {
    try {
        return await httpClient.request<T>(config);
    } catch (error) {
        throw toError(error);
    }
}

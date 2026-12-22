import axios, { AxiosInstance } from 'axios';
import { KeezApiError } from '@/errors/KeezError';
import { DOWNLOAD_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { getErrorMessage } from '@/helpers/errorMessage';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';

interface DownloadPdfParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly invoiceId: string;
    readonly httpClient?: AxiosInstance;
    readonly signal?: AbortSignal;
    readonly logger?: KeezLogger;
}

export async function apiDownloadInvoicePdf(params: DownloadPdfParams): Promise<Buffer> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const invoicePath = `${encodeClientEid(params.appClientId)}/invoices/${encodePathId(params.invoiceId)}`;
    const url = `${params.baseDomain}/api/v1.0/public-api/${invoicePath}/pdf`;

    try {
        const response = await client.get(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            responseType: 'arraybuffer',
            timeout: getDownloadTimeout(params.httpClient),
            signal: params.signal,
        });

        return Buffer.from(response.data);
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = getErrorMessage(error);
            log.error(`Error downloading invoice PDF (${params.invoiceId}): ${errorMessage}`);
            throw new KeezApiError(`Failed to download invoice PDF: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezApiError(`Failed to download invoice PDF: ${getErrorMessage(error)}`, undefined, error);
    }
}

/** A PDF takes longer than other requests, so a shorter timeout of the client does not apply to it. 0 is no timeout. */
function getDownloadTimeout(httpClient?: AxiosInstance): number {
    const clientTimeout = httpClient?.defaults?.timeout;
    return clientTimeout === 0 ? 0 : Math.max(clientTimeout ?? 0, DOWNLOAD_REQUEST_TIMEOUT_MS);
}

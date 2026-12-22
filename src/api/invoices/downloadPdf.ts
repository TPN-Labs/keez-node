import axios, { AxiosInstance } from 'axios';
import { DOWNLOAD_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { toApiError } from '@/helpers/apiError';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';

interface DownloadPdfParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly invoiceId: string;
    readonly httpClient?: AxiosInstance;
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
            timeout: DOWNLOAD_REQUEST_TIMEOUT_MS,
        });

        return Buffer.from(response.data);
    } catch (error) {
        throw toApiError(error, {
            operation: 'invoices.downloadPdf',
            failure: 'Failed to download invoice PDF',
            logPrefix: `Error downloading invoice PDF (${params.invoiceId})`,
            log,
        });
    }
}

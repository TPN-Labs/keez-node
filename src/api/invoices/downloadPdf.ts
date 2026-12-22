import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { InvoicePdfFile } from '@/dto/invoices';
import { KeezApiError } from '@/errors/KeezError';
import { DOWNLOAD_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { getErrorMessage, toUnexpectedResponseError } from '@/helpers/errorMessage';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';
import { parseFileName } from '@/helpers/parseFileName';

const PDF_MARKER = '%PDF-';
/** PDF readers accept other bytes before the marker, as long as it is within this many bytes. */
const PDF_MARKER_RANGE = 1024;
const PDF_CONTENT_TYPE = /^\s*application\/pdf\s*(;|$)/i;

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

export async function apiDownloadInvoicePdf(params: DownloadPdfParams): Promise<InvoicePdfFile> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const invoicePath = `${encodeClientEid(params.appClientId)}/invoices/${encodePathId(params.invoiceId)}`;
    const url = `${params.baseDomain}/api/v1.0/public-api/${invoicePath}/pdf`;

    let response: AxiosResponse<ArrayBuffer>;
    try {
        response = await client.get(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            responseType: 'arraybuffer',
            timeout: getDownloadTimeout(params.httpClient),
            signal: params.signal,
        });
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = getErrorMessage(error);
            log.error(`Error downloading invoice PDF (${params.invoiceId}): ${errorMessage}`);
            throw new KeezApiError(`Failed to download invoice PDF: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezApiError(`Failed to download invoice PDF: ${getErrorMessage(error)}`, undefined, error);
    }

    const data = Buffer.from(response.data);
    const contentType = response.headers['content-type']?.toString();
    // Either sign is enough, since a PDF can have a generic content type
    const isPdf = data.subarray(0, PDF_MARKER_RANGE).includes(PDF_MARKER) || PDF_CONTENT_TYPE.test(contentType ?? '');
    if (!data.length || !isPdf) {
        throw toUnexpectedResponseError('Failed to download invoice PDF', 'a body that is not a PDF', response, log);
    }
    return { fileName: parseFileName(response.headers['content-disposition']), contentType, data };
}

/** A PDF takes longer than other requests, so a shorter timeout of the client does not apply to it. 0 is no timeout. */
function getDownloadTimeout(httpClient?: AxiosInstance): number {
    const clientTimeout = httpClient?.defaults?.timeout;
    return clientTimeout === 0 ? 0 : Math.max(clientTimeout ?? 0, DOWNLOAD_REQUEST_TIMEOUT_MS);
}

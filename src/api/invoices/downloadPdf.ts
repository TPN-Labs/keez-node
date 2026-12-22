import { InvoicePdfFile } from '@/dto/invoices';
import { DOWNLOAD_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { parseFileName } from '@/helpers/parseFileName';
import { SendRequest } from '@/http/keezTransport';
import { ApiResponse } from '@/http/sendRequest';

const PDF_MARKER = '%PDF-';
/** PDF readers accept other bytes before the marker, as long as it is within this many bytes. */
const PDF_MARKER_RANGE = 1024;
const PDF_CONTENT_TYPE = /^\s*application\/pdf\s*(;|$)/i;

export async function apiDownloadInvoicePdf(send: SendRequest, invoiceId: string): Promise<InvoicePdfFile> {
    const response = await send<ArrayBuffer>({
        method: 'get',
        path: ['invoices', invoiceId, 'pdf'],
        responseType: 'arraybuffer',
        minTimeoutMs: DOWNLOAD_REQUEST_TIMEOUT_MS,
        operation: 'invoices.downloadPdf',
        failure: 'Failed to download invoice PDF',
        logPrefix: `Error downloading invoice PDF (${invoiceId})`,
        findProblem: answer => (isPdf(answer) ? undefined : 'a body that is not a PDF'),
    });
    return {
        fileName: parseFileName(response.headers['content-disposition']),
        contentType: getContentType(response),
        data: Buffer.from(response.data),
    };
}

/** Either sign is enough, since a PDF can have a generic content type. */
function isPdf(response: ApiResponse<ArrayBuffer>): boolean {
    const data = Buffer.from(response.data);
    const hasMarker = data.subarray(0, PDF_MARKER_RANGE).includes(PDF_MARKER);
    return data.length > 0 && (hasMarker || PDF_CONTENT_TYPE.test(getContentType(response) ?? ''));
}

function getContentType(response: ApiResponse<ArrayBuffer>): string | undefined {
    return response.headers['content-type']?.toString();
}

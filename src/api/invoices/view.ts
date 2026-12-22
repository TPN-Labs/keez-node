import { InvoiceResponse, Item } from '@/dto/invoiceResponse';
import { SendRequest } from '@/http/keezTransport';

type ApiInvoiceResponse = Omit<InvoiceResponse, 'items'> & { readonly invoiceDetails: Item[] };

export async function apiGetInvoiceByExternalId(send: SendRequest, invoiceId: string): Promise<InvoiceResponse> {
    const { data } = await send<ApiInvoiceResponse>({
        method: 'get',
        path: ['invoices', invoiceId],
        operation: 'invoices.getById',
        failure: 'Failed to get invoice details',
        logPrefix: `Error getting invoice (id: ${invoiceId})`,
        findProblem: response =>
            Array.isArray(response.data?.invoiceDetails) ? undefined : 'an invoice without invoiceDetails',
    });
    // Everything else is passed on as Keez sent it, so fields missing from the types still reach the caller.
    const { invoiceDetails, ...header } = data;
    return { ...header, items: invoiceDetails };
}

import { buildInvoiceBody } from '@/api/invoices/buildInvoiceBody';
import { InvoiceRequestV2 } from '@/dto/invoices';
import { SendRequest } from '@/http/keezTransport';

export async function apiUpdateInvoice(send: SendRequest, invoiceId: string, invoice: InvoiceRequestV2): Promise<void> {
    await send({
        method: 'put',
        path: ['invoices', invoiceId],
        body: buildInvoiceBody(invoice),
        operation: 'invoices.update',
        failure: 'Failed to update invoice',
        logPrefix: `Error updating invoice (${invoiceId})`,
    });
}

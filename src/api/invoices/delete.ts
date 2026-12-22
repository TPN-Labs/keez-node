import { requireId } from '@/helpers/requireId';
import { SendRequest } from '@/http/keezTransport';

export async function apiDeleteInvoice(send: SendRequest, invoiceId: string): Promise<void> {
    await send({
        method: 'delete',
        path: ['invoices'],
        body: { externalId: requireId(invoiceId) },
        operation: 'invoices.delete',
        failure: 'Failed to delete invoice',
        logPrefix: `Error deleting invoice (${invoiceId})`,
    });
}

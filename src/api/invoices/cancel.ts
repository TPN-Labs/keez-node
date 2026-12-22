import { requireId } from '@/helpers/requireId';
import { SendRequest } from '@/http/keezTransport';

export async function apiCancelInvoice(send: SendRequest, invoiceId: string): Promise<void> {
    await send({
        method: 'post',
        path: ['invoices', 'canceled'],
        body: { externalId: requireId(invoiceId) },
        operation: 'invoices.cancel',
        failure: 'Failed to cancel invoice',
        logPrefix: `Error canceling invoice (${invoiceId})`,
    });
}

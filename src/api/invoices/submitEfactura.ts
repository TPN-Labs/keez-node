import { requireId } from '@/helpers/requireId';
import { SendRequest } from '@/http/keezTransport';

interface EfacturaResponse {
    uploadIndex?: string;
    externalId?: string;
}

export async function apiSubmitEfactura(send: SendRequest, invoiceId: string): Promise<string> {
    const { data } = await send<EfacturaResponse>({
        method: 'post',
        path: ['invoices', 'efactura', 'submitted'],
        body: { externalId: requireId(invoiceId) },
        operation: 'invoices.submitEfactura',
        failure: 'Failed to submit invoice to eFactura',
        logPrefix: `Error submitting to eFactura (${invoiceId})`,
        findProblem: response => (response.data == null ? 'no submission' : undefined),
    });
    return data.uploadIndex || data.externalId || 'SUBMITTED';
}

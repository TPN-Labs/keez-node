import { buildInvoiceBody } from '@/api/invoices/buildInvoiceBody';
import { InvoiceRequest } from '@/dto/createInvoiceRequest';
import { InvoiceRequestV2 } from '@/dto/invoices';
import { getValidationErrorMessage } from '@/helpers/errorMessage';
import { SendRequest } from '@/http/keezTransport';

export async function apiCreateInvoice(send: SendRequest, invoice: InvoiceRequest | InvoiceRequestV2): Promise<string> {
    const { data } = await send<{ externalId: string }>({
        method: 'post',
        path: ['invoices'],
        body: buildInvoiceBody(invoice),
        operation: 'invoices.create',
        failure: 'Failed to create invoice',
        logPrefix: 'Error creating invoice',
        describeError: getValidationErrorMessage,
        findProblem: response => (response.data == null ? 'no invoice' : undefined),
    });
    return data.externalId;
}

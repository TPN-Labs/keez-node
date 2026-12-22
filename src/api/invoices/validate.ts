import { getValidationErrorMessage } from '@/helpers/errorMessage';
import { requireId } from '@/helpers/requireId';
import { SendRequest } from '@/http/keezTransport';

export async function apiValidateInvoice(send: SendRequest, invoiceId: string): Promise<string> {
    await send({
        method: 'post',
        path: ['invoices', 'valid'],
        body: { externalId: requireId(invoiceId) },
        operation: 'invoices.validate',
        failure: 'Failed to validate invoice',
        logPrefix: `Error validating invoice (id: ${invoiceId})`,
        describeError: getValidationErrorMessage,
    });
    return 'VALIDATED';
}

import { SendInvoiceEmailParams } from '@/dto/invoices';
import { buildRecipients } from '@/helpers/buildRecipients';
import { requireId } from '@/helpers/requireId';
import { SendRequest } from '@/http/keezTransport';

export async function apiSendInvoice(
    send: SendRequest,
    emailOrParams: string | SendInvoiceEmailParams,
    invoiceId: string
): Promise<string> {
    const recipients = buildRecipients(emailOrParams);
    await send({
        method: 'post',
        path: ['invoices', 'delivery'],
        isShared: true,
        body: {
            invoiceExternalId: requireId(invoiceId),
            info: [{ deliveryMethod: 'Email', representationType: 'Attachment', recipients }],
        },
        operation: 'invoices.sendEmail',
        failure: 'Failed to send invoice email',
        logPrefix: `Error sending invoice email (id: ${invoiceId})`,
    });
    return 'SENT';
}

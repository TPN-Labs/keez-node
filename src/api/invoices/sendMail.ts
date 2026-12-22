import axios, { AxiosInstance } from 'axios';
import { SendInvoiceEmailParams } from '@/dto/invoices';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { buildRecipients } from '@/helpers/buildRecipients';
import { toApiError } from '@/helpers/apiError';
import { requireId } from '@/helpers/requireId';

interface SendInvoiceParams {
    readonly appId: string;
    readonly baseDomain: string;
    readonly bearerToken: string;
    readonly clientMail?: string;
    readonly emailParams?: SendInvoiceEmailParams;
    readonly invoiceId: string;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiSendInvoice(params: SendInvoiceParams): Promise<string> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/invoices/delivery`;

    const body = {
        invoiceExternalId: requireId(params.invoiceId),
        info: [
            {
                deliveryMethod: 'Email',
                representationType: 'Attachment',
                recipients: buildRecipients(params.emailParams ?? params.clientMail),
            },
        ],
    };

    try {
        await client.post(url, body, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });

        return 'SENT';
    } catch (error) {
        throw toApiError(error, {
            operation: 'invoices.sendEmail',
            failure: 'Failed to send invoice email',
            logPrefix: `Error sending invoice email (id: ${params.invoiceId})`,
            log,
        });
    }
}

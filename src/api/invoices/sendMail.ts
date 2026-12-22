import axios, { AxiosInstance } from 'axios';
import { KeezApiError } from '@/errors/KeezError';
import { SendInvoiceEmailParams } from '@/dto/invoices';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { buildRecipients } from '@/helpers/buildRecipients';
import { getErrorMessage } from '@/helpers/errorMessage';
import { requireId } from '@/helpers/requireId';

interface SendInvoiceParams {
    readonly appId: string;
    readonly baseDomain: string;
    readonly bearerToken: string;
    readonly clientMail?: string;
    readonly emailParams?: SendInvoiceEmailParams;
    readonly invoiceId: string;
    readonly httpClient?: AxiosInstance;
    readonly signal?: AbortSignal;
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
            signal: params.signal,
        });

        return 'SENT';
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = getErrorMessage(error);
            log.error(`Error sending invoice email (id: ${params.invoiceId}): ${errorMessage}`);
            throw new KeezApiError(`Failed to send invoice email: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezApiError(`Failed to send invoice email: ${getErrorMessage(error)}`, undefined, error);
    }
}

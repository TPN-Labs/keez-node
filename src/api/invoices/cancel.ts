import axios, { AxiosInstance } from 'axios';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { toApiError } from '@/helpers/apiError';
import { encodeClientEid } from '@/helpers/encodePathId';
import { requireId } from '@/helpers/requireId';

interface CancelInvoiceParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly invoiceId: string;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiCancelInvoice(params: CancelInvoiceParams): Promise<void> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/invoices/canceled`;

    const body = {
        externalId: requireId(params.invoiceId),
    };

    try {
        await client.post(url, body, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        throw toApiError(error, {
            operation: 'invoices.cancel',
            failure: 'Failed to cancel invoice',
            logPrefix: `Error canceling invoice (${params.invoiceId})`,
            log,
        });
    }
}

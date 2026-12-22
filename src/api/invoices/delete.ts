import axios, { AxiosInstance } from 'axios';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { toApiError } from '@/helpers/apiError';
import { encodeClientEid } from '@/helpers/encodePathId';
import { requireId } from '@/helpers/requireId';

interface DeleteInvoiceParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly invoiceId: string;
    readonly httpClient?: AxiosInstance;
    readonly signal?: AbortSignal;
    readonly logger?: KeezLogger;
}

export async function apiDeleteInvoice(params: DeleteInvoiceParams): Promise<void> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/invoices`;
    const body = {
        externalId: requireId(params.invoiceId),
    };

    try {
        await client.delete(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            data: body,
            signal: params.signal,
        });
    } catch (error) {
        throw toApiError(error, {
            operation: 'invoices.delete',
            failure: 'Failed to delete invoice',
            logPrefix: `Error deleting invoice (${params.invoiceId})`,
            log,
        });
    }
}

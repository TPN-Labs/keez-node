import axios, { AxiosInstance } from 'axios';
import { InvoiceRequestV2 } from '@/dto/invoices';
import { buildV2Body } from '@/api/invoices/buildV2Body';
import { KeezApiError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { safeStringify } from '@/helpers/safeStringify';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';

interface UpdateInvoiceParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly invoiceId: string;
    readonly invoice: InvoiceRequestV2;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiUpdateInvoice(params: UpdateInvoiceParams): Promise<void> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/invoices/${encodePathId(params.invoiceId)}`;

    const body = buildV2Body(params.invoice);

    try {
        await client.put(url, body, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = error.response?.data || error.message;
            log.error(`Error updating invoice (${params.invoiceId}): ${safeStringify(errorMessage)}`);
            throw new KeezApiError(
                `Failed to update invoice: ${safeStringify(errorMessage)}`,
                error.response?.status,
                error
            );
        }
        throw new KeezApiError(`Failed to update invoice: ${safeStringify(error)}`, undefined, error);
    }
}

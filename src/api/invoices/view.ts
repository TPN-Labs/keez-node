import axios, { AxiosInstance } from 'axios';
import { InvoiceResponse, Item } from '@/dto/invoiceResponse';
import { KeezApiError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { safeStringify } from '@/helpers/safeStringify';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';

interface ViewInvoiceParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly invoiceId: string;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

type ApiInvoiceResponse = Omit<InvoiceResponse, 'items'> & { readonly invoiceDetails: Item[] };

export async function apiGetInvoiceByExternalId(params: ViewInvoiceParams): Promise<InvoiceResponse> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/invoices/${encodePathId(params.invoiceId)}`;

    try {
        const response = await client.get<ApiInvoiceResponse>(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });

        // Everything else is passed on as Keez sent it, so fields missing from the types still reach the caller.
        const { invoiceDetails, ...header } = response.data;
        if (!Array.isArray(invoiceDetails)) {
            throw new Error('Keez returned an invoice without invoiceDetails');
        }
        return { ...header, items: invoiceDetails };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = error.response?.data || error.message;
            log.error(`Error getting invoice (id: ${params.invoiceId}): ${safeStringify(errorMessage)}`);
            throw new KeezApiError(
                `Failed to get invoice details: ${safeStringify(errorMessage)}`,
                error.response?.status,
                error
            );
        }
        throw new KeezApiError(`Failed to get invoice details: ${safeStringify(error)}`, undefined, error);
    }
}

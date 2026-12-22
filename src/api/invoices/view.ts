import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { InvoiceResponse, Item } from '@/dto/invoiceResponse';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { toApiError } from '@/helpers/apiError';
import { toUnexpectedResponseError } from '@/helpers/errorMessage';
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

    let response: AxiosResponse<ApiInvoiceResponse>;
    try {
        response = await client.get<ApiInvoiceResponse>(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        throw toApiError(error, {
            operation: 'invoices.getById',
            failure: 'Failed to get invoice details',
            logPrefix: `Error getting invoice (id: ${params.invoiceId})`,
            log,
        });
    }

    if (!Array.isArray(response.data?.invoiceDetails)) {
        throw toUnexpectedResponseError(
            'invoices.getById',
            'Failed to get invoice details',
            'an invoice without invoiceDetails',
            response,
            log
        );
    }
    // Everything else is passed on as Keez sent it, so fields missing from the types still reach the caller.
    const { invoiceDetails, ...header } = response.data;
    return { ...header, items: invoiceDetails };
}

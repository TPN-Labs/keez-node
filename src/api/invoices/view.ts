import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { InvoiceResponse, Item } from '@/dto/invoiceResponse';
import { KeezApiError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { getErrorMessage, toUnexpectedResponseError } from '@/helpers/errorMessage';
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
        if (axios.isAxiosError(error)) {
            const errorMessage = getErrorMessage(error);
            log.error(`Error getting invoice (id: ${params.invoiceId}): ${errorMessage}`);
            throw new KeezApiError(`Failed to get invoice details: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezApiError(`Failed to get invoice details: ${getErrorMessage(error)}`, undefined, error);
    }

    if (!Array.isArray(response.data?.invoiceDetails)) {
        throw toUnexpectedResponseError(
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

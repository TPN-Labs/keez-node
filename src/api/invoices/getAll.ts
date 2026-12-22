import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { AllInvoicesResponse } from '@/dto/allInvoicesResponse';
import { KeezApiError } from '@/errors/KeezError';
import { InvoiceFilterParams } from '@/dto/invoices';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { getErrorMessage, toUnexpectedResponseError } from '@/helpers/errorMessage';
import { buildListQuery } from '@/helpers/buildListQuery';
import { encodeClientEid } from '@/helpers/encodePathId';

interface GetAllInvoicesParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly filterParams?: InvoiceFilterParams;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiGetAllInvoices(params: GetAllInvoicesParams): Promise<AllInvoicesResponse> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    let url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/invoices`;

    const { filterParams } = params;
    if (filterParams) {
        url += buildListQuery(filterParams, [
            { option: 'status', target: 'status', value: filterParams.status },
            { option: 'fromDate', target: 'documentDate[gte]', value: filterParams.fromDate },
            { option: 'toDate', target: 'documentDate[lte]', value: filterParams.toDate },
            { option: 'series', target: 'series', value: filterParams.series },
            { option: 'partnerName', target: 'partnerName[like]', value: filterParams.partnerName },
        ]);
    }

    let response: AxiosResponse<AllInvoicesResponse>;
    try {
        response = await client.get<AllInvoicesResponse>(url, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = getErrorMessage(error);
            log.error(`Error getting all invoices: ${errorMessage}`);
            throw new KeezApiError(`Failed to get all invoices: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezApiError(`Failed to get all invoices: ${getErrorMessage(error)}`, undefined, error);
    }

    if (!Array.isArray(response.data?.data)) {
        throw toUnexpectedResponseError('Failed to get all invoices', 'an invoice list without data', response, log);
    }
    // Passed on as Keez sent it, so fields missing from the types still reach the caller.
    return response.data;
}

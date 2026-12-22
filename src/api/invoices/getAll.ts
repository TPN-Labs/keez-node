import { AllInvoicesResponse } from '@/dto/allInvoicesResponse';
import { InvoiceFilterParams } from '@/dto/invoices';
import { buildListQuery } from '@/helpers/buildListQuery';
import { SendRequest } from '@/http/keezTransport';

export async function apiGetAllInvoices(
    send: SendRequest,
    filterParams?: InvoiceFilterParams
): Promise<AllInvoicesResponse> {
    const filters = filterParams ?? {};
    const { data } = await send<AllInvoicesResponse>({
        method: 'get',
        path: ['invoices'],
        query: buildListQuery(filters, [
            { option: 'status', target: 'status', value: filters.status },
            { option: 'fromDate', target: 'documentDate[gte]', value: filters.fromDate },
            { option: 'toDate', target: 'documentDate[lte]', value: filters.toDate },
            { option: 'series', target: 'series', value: filters.series },
            { option: 'partnerName', target: 'partnerName[like]', value: filters.partnerName },
        ]),
        operation: 'invoices.getAll',
        failure: 'Failed to get all invoices',
        logPrefix: 'Error getting all invoices',
        findProblem: response => (Array.isArray(response.data?.data) ? undefined : 'an invoice list without data'),
    });
    // Passed on as Keez sent it, so fields missing from the types still reach the caller.
    return data;
}

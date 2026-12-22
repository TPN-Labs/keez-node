import axios, { AxiosInstance } from 'axios';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { toApiError } from '@/helpers/apiError';
import { getValidationErrorMessage } from '@/helpers/errorMessage';
import { encodeClientEid } from '@/helpers/encodePathId';
import { requireId } from '@/helpers/requireId';

interface ValidateInvoiceParams {
    readonly appId: string;
    readonly appClientId: string;
    readonly baseDomain: string;
    readonly bearerToken: string;
    readonly invoiceId: string;
    readonly httpClient?: AxiosInstance;
    readonly signal?: AbortSignal;
    readonly logger?: KeezLogger;
}

export async function apiValidateInvoice(params: ValidateInvoiceParams): Promise<string> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/invoices/valid`;
    const body = {
        externalId: requireId(params.invoiceId),
    };

    try {
        await client.post(url, body, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            signal: params.signal,
        });

        return 'VALIDATED';
    } catch (error) {
        throw toApiError(error, {
            operation: 'invoices.validate',
            failure: 'Failed to validate invoice',
            logPrefix: `Error validating invoice (id: ${params.invoiceId})`,
            log,
            describe: getValidationErrorMessage,
        });
    }
}

import { AxiosInstance } from 'axios';
import { KeezConstructor } from './config/constructorParam';
import { apiGenerateToken } from './api/authorise';
import { apiGetAllInvoices } from './api/invoices/getAll';
import { apiGetInvoiceByExternalId } from './api/invoices/view';
import { apiSendInvoice } from './api/invoices/sendMail';
import { InvoiceRequest } from './dto/createInvoiceRequest';
import { apiCreateInvoice } from './api/invoices/create';
import { apiValidateInvoice } from './api/invoices/validate';
import { apiUpdateInvoice } from './api/invoices/update';
import { apiDeleteInvoice } from './api/invoices/delete';
import { apiSubmitEfactura } from './api/invoices/submitEfactura';
import { apiCancelInvoice } from './api/invoices/cancel';
import { apiDownloadInvoicePdf } from './api/invoices/downloadPdf';
import { ShortInvoiceResponse } from './dto/allInvoicesResponse';
import { AuthResponse } from './dto/authResponse';
import { IterateParams, PaginationParams } from './dto/common';
import { InvoiceFilterParams, InvoicePdfFile, InvoiceRequestV2, SendInvoiceEmailParams } from './dto/invoices';
import {
    apiGetAllItems,
    apiGetItemById,
    apiCreateItem,
    apiCreateItemWithId,
    apiUpdateItem,
    apiPatchItem,
} from './api/items';
import { apiGetMeasureUnits, apiGetPaymentTypes } from './api/nomenclature';
import {
    AllItemsResponse,
    CreateItemRequest,
    ItemFilterParams,
    ItemResponse,
    PatchItemRequest,
    UpdateItemRequest,
} from './dto/items';
import { MeasureUnitResponse, PaymentTypeResponse } from './dto/nomenclature';
import { buildRecipients } from './helpers/buildRecipients';
import { copyInvoiceFilters, copyItemFilters } from './helpers/copyFilters';
import { iteratePages, PageOptions } from './helpers/iteratePages';
import { KeezLogger, noopLogger } from './helpers/keezLogger';
import { createHttpClient } from './http/createHttpClient';
import { KeezApiError, KeezError } from './errors/KeezError';

const UNAUTHORIZED_STATUS = 401;

type CommonParams = Awaited<ReturnType<KeezApi['getCommonParams']>>;

export class KeezApi {
    private readonly appId: string;
    private readonly apiSecret: string;
    private readonly apiClientId: string;
    private authResponse: AuthResponse | null = null;
    private authToken: string | null = null;
    private isLive: boolean;
    /** Incremented on every mode change, so that a token refresh can tell it is outdated. */
    private modeVersion = 0;
    private readonly logger: KeezLogger;
    private readonly httpClient: AxiosInstance;
    private refreshPromise: Promise<string> | null = null;

    public readonly invoices: InvoiceClient;
    public readonly items: ItemClient;
    public readonly nomenclature: NomenclatureClient;

    constructor(params: KeezConstructor) {
        this.appId = params.applicationId;
        this.apiSecret = params.secret;
        this.apiClientId = params.clientEid;
        this.isLive = params.live;
        this.logger = params.logger ?? noopLogger;
        this.httpClient = createHttpClient({
            logger: this.logger,
            maxRetries: params.maxRetries,
            retryNonIdempotentRequests: params.retryNonIdempotentRequests,
        });
        this.invoices = new InvoiceClient(this);
        this.items = new ItemClient(this);
        this.nomenclature = new NomenclatureClient(this);
    }

    /**
     * Get the base domain for the API
     */
    public getBaseDomain(): string {
        return this.isLive ? 'https://app.keez.ro' : 'https://staging.keez.ro';
    }

    /**
     * Set live mode. Clears any cached auth tokens to prevent
     * a staging token from being used against production.
     *
     * Only calls started afterwards use the new environment. A call already in progress
     * finishes on the environment it started on.
     */
    public setLive(mode: boolean) {
        if (this.isLive !== mode) {
            this.isLive = mode;
            this.modeVersion += 1;
            this.authResponse = null;
            this.authToken = null;
            this.refreshPromise = null;
        }
    }

    /** @internal */
    async ensureValidToken(): Promise<string> {
        const expiresAt = this.authResponse?.expires_at ?? NaN;
        // An expiry that is not a finite number counts as expired, otherwise the token would never be refreshed
        if (this.authToken && Number.isFinite(expiresAt) && expiresAt > Date.now()) {
            return this.authToken;
        }
        this.logger.info('Token is invalid or expired, refreshing');
        // If a refresh is already in progress, wait for it instead of firing another
        this.refreshPromise ??= this.doRefreshToken();
        return this.refreshPromise;
    }

    private async doRefreshToken(): Promise<string> {
        const startedAt = this.modeVersion;
        try {
            const authResponse = await apiGenerateToken({
                baseDomain: this.getBaseDomain(),
                appId: this.appId,
                apiSecret: this.apiSecret,
                httpClient: this.httpClient,
                logger: this.logger,
            });
            // After a mode change the token is only for the calls that were already waiting for it
            if (startedAt === this.modeVersion) {
                this.authResponse = authResponse;
                this.authToken = authResponse.access_token;
            }
            return authResponse.access_token;
        } finally {
            // After a mode change, refreshPromise may already belong to a newer refresh
            if (startedAt === this.modeVersion) this.refreshPromise = null;
        }
    }

    /**
     * Get the parameters every request needs, refreshing the token first if necessary.
     * The domain is read before waiting for the token, so that a call finishes on the
     * environment it started on even if `setLive` is called in the meantime.
     * @internal
     */
    async getCommonParams() {
        const baseDomain = this.getBaseDomain();
        const bearerToken = await this.ensureValidToken();
        return {
            baseDomain,
            appId: this.appId,
            appClientId: this.apiClientId,
            bearerToken,
            httpClient: this.httpClient,
            logger: this.logger,
        };
    }

    /**
     * Run an API call. Keez can reject a token before it expires locally, so on a 401 the
     * call is repeated once with a new token. This is safe for every method, because an
     * unauthorized request was never processed. A second 401 is thrown.
     */
    private async request<T>(call: (commonParams: CommonParams) => Promise<T>): Promise<T> {
        const commonParams = await this.getCommonParams();
        try {
            return await call(commonParams);
        } catch (error) {
            const isUnauthorized = error instanceof KeezApiError && error.statusCode === UNAUTHORIZED_STATUS;
            // After setLive, a new token would be for the other environment
            if (!isUnauthorized || commonParams.baseDomain !== this.getBaseDomain()) throw error;

            this.logger.warn('Keez rejected the token, repeating the request once with a new one');
            // Another call may have replaced the rejected token already
            if (this.authToken === commonParams.bearerToken) {
                this.authResponse = null;
                this.authToken = null;
            }
            const bearerToken = await this.ensureValidToken();
            return call({ ...commonParams, bearerToken });
        }
    }

    /**
     * Iterate over a list, but never on an environment `setLive` switched to after this call.
     * Not a generator itself: its body would only run, and read these values, at the first row.
     */
    private iterateList<TRow>(
        { offset, count, pageSize }: PageOptions,
        getPage: (page: Required<PaginationParams>) => Promise<{ readonly data: ReadonlyArray<TRow> }>
    ): AsyncGenerator<TRow, void, undefined> {
        const baseDomain = this.getBaseDomain();
        return iteratePages({ offset, count, pageSize }, async page => {
            if (this.getBaseDomain() !== baseDomain) {
                throw new KeezError('Cannot continue iterating: setLive switched the environment');
            }
            return getPage(page);
        });
    }

    // ==================== INVOICE METHODS (kept for backward compatibility) ====================

    public async getAllInvoices(params?: InvoiceFilterParams) {
        return this.request(commonParams =>
            apiGetAllInvoices({
                ...commonParams,
                filterParams: params,
            })
        );
    }

    /**
     * Iterate over all matching invoices, reading them page by page. Records created or deleted in the
     * meantime move the later pages, so some records can be skipped or returned twice.
     */
    public iterateInvoices(
        params: IterateParams<InvoiceFilterParams> = {}
    ): AsyncGenerator<ShortInvoiceResponse, void, undefined> {
        const filters = copyInvoiceFilters(params);
        return this.iterateList(params, page => this.getAllInvoices({ ...filters, ...page }));
    }

    public async getInvoiceByExternalId(invoiceExternalId: string) {
        return this.request(commonParams =>
            apiGetInvoiceByExternalId({
                ...commonParams,
                invoiceId: invoiceExternalId,
            })
        );
    }

    public async sendInvoice(email: string, invoiceExternalId: string): Promise<string>;
    public async sendInvoice(emailParams: SendInvoiceEmailParams, invoiceExternalId: string): Promise<string>;
    public async sendInvoice(
        emailOrParams: string | SendInvoiceEmailParams,
        invoiceExternalId: string
    ): Promise<string> {
        // Checked here as well, so that an invalid recipient does not even request a token
        buildRecipients(emailOrParams);
        return this.request(commonParams =>
            apiSendInvoice({
                ...commonParams,
                ...(typeof emailOrParams === 'string' ? { clientMail: emailOrParams } : { emailParams: emailOrParams }),
                invoiceId: invoiceExternalId,
            })
        );
    }

    /**
     * Create a new invoice. Accepts both v1 (single-item) and v2 (multi-item) formats.
     * @deprecated Use `InvoiceRequestV2` with the `items` array for new code.
     */
    public async createInvoice(invoiceParams: InvoiceRequest): Promise<string>;
    public async createInvoice(invoiceParams: InvoiceRequestV2): Promise<string>;
    public async createInvoice(invoiceParams: InvoiceRequest | InvoiceRequestV2) {
        return this.request(commonParams =>
            apiCreateInvoice({
                ...commonParams,
                invoice: invoiceParams,
            })
        );
    }

    public async validateInvoice(invoiceExternalId: string) {
        return this.request(commonParams =>
            apiValidateInvoice({
                ...commonParams,
                invoiceId: invoiceExternalId,
            })
        );
    }

    public async updateInvoice(invoiceId: string, invoice: InvoiceRequestV2): Promise<void> {
        return this.request(commonParams =>
            apiUpdateInvoice({
                ...commonParams,
                invoiceId,
                invoice,
            })
        );
    }

    public async deleteInvoice(invoiceId: string): Promise<void> {
        return this.request(commonParams =>
            apiDeleteInvoice({
                ...commonParams,
                invoiceId,
            })
        );
    }

    public async submitInvoiceToEfactura(invoiceId: string): Promise<string> {
        return this.request(commonParams =>
            apiSubmitEfactura({
                ...commonParams,
                invoiceId,
            })
        );
    }

    public async cancelInvoice(invoiceId: string): Promise<void> {
        return this.request(commonParams =>
            apiCancelInvoice({
                ...commonParams,
                invoiceId,
            })
        );
    }

    public async downloadInvoicePdf(invoiceId: string): Promise<Buffer> {
        const { data } = await this.downloadInvoicePdfFile(invoiceId);
        return data;
    }

    /** Download an invoice as PDF, together with the file name and content type sent by Keez. */
    public async downloadInvoicePdfFile(invoiceId: string): Promise<InvoicePdfFile> {
        return this.request(commonParams =>
            apiDownloadInvoicePdf({
                ...commonParams,
                invoiceId,
            })
        );
    }

    // ==================== ITEM METHODS (kept for backward compatibility) ====================

    public async getAllItems(params?: ItemFilterParams): Promise<AllItemsResponse> {
        return this.request(commonParams =>
            apiGetAllItems({
                ...commonParams,
                filterParams: params,
            })
        );
    }

    /**
     * Iterate over all matching items, reading them page by page. Records created or deleted in the
     * meantime move the later pages, so some records can be skipped or returned twice.
     */
    public iterateItems(params: IterateParams<ItemFilterParams> = {}): AsyncGenerator<ItemResponse, void, undefined> {
        const filters = copyItemFilters(params);
        return this.iterateList(params, page => this.getAllItems({ ...filters, ...page }));
    }

    public async getItemByExternalId(itemId: string): Promise<ItemResponse> {
        return this.request(commonParams =>
            apiGetItemById({
                ...commonParams,
                itemId,
            })
        );
    }

    public async createItem(item: CreateItemRequest): Promise<string> {
        return this.request(commonParams =>
            apiCreateItem({
                ...commonParams,
                item,
            })
        );
    }

    /**
     * Create an item with an ID you choose. Keez does this through its replace endpoint,
     * so an existing item with this ID is overwritten.
     */
    public async createItemWithId(externalId: string, item: CreateItemRequest): Promise<string> {
        return this.request(commonParams =>
            apiCreateItemWithId({
                ...commonParams,
                externalId,
                item,
            })
        );
    }

    /**
     * Replace an item. Make sure the ID exists: Keez documents creating items through the
     * same endpoint, so an unknown ID may create a new item instead of failing.
     */
    public async updateItem(itemId: string, item: UpdateItemRequest): Promise<void> {
        return this.request(commonParams =>
            apiUpdateItem({
                ...commonParams,
                itemId,
                item,
            })
        );
    }

    public async patchItem(itemId: string, item: PatchItemRequest): Promise<void> {
        return this.request(commonParams =>
            apiPatchItem({
                ...commonParams,
                itemId,
                item,
            })
        );
    }

    // ==================== NOMENCLATURE METHODS ====================

    /** Get the measure units Keez currently has. The `MeasureUnit` enum is a fixed copy of their IDs. */
    public async getMeasureUnits(): Promise<MeasureUnitResponse[]> {
        return this.request(commonParams => apiGetMeasureUnits(commonParams));
    }

    /** Get the payment types Keez currently has. The `PaymentType` enum is a fixed copy of their IDs. */
    public async getPaymentTypes(): Promise<PaymentTypeResponse[]> {
        return this.request(commonParams => apiGetPaymentTypes(commonParams));
    }
}

// ==================== RESOURCE-SCOPED SUB-CLIENTS ====================

class InvoiceClient {
    constructor(private readonly api: KeezApi) {}

    async getAll(params?: InvoiceFilterParams) {
        return this.api.getAllInvoices(params);
    }

    /** Iterate over all matching invoices, reading them page by page. See `KeezApi.iterateInvoices`. */
    iterate(params?: IterateParams<InvoiceFilterParams>): AsyncGenerator<ShortInvoiceResponse, void, undefined> {
        return this.api.iterateInvoices(params);
    }

    async getById(invoiceExternalId: string) {
        return this.api.getInvoiceByExternalId(invoiceExternalId);
    }

    async create(invoiceParams: InvoiceRequest): Promise<string>;
    async create(invoiceParams: InvoiceRequestV2): Promise<string>;
    async create(invoiceParams: InvoiceRequest | InvoiceRequestV2) {
        return this.api.createInvoice(invoiceParams as InvoiceRequest);
    }

    async update(invoiceId: string, invoice: InvoiceRequestV2): Promise<void> {
        return this.api.updateInvoice(invoiceId, invoice);
    }

    async delete(invoiceId: string): Promise<void> {
        return this.api.deleteInvoice(invoiceId);
    }

    async validate(invoiceExternalId: string) {
        return this.api.validateInvoice(invoiceExternalId);
    }

    async cancel(invoiceId: string): Promise<void> {
        return this.api.cancelInvoice(invoiceId);
    }

    async submitEfactura(invoiceId: string): Promise<string> {
        return this.api.submitInvoiceToEfactura(invoiceId);
    }

    async sendEmail(email: string, invoiceExternalId: string): Promise<string>;
    async sendEmail(emailParams: SendInvoiceEmailParams, invoiceExternalId: string): Promise<string>;
    async sendEmail(emailOrParams: string | SendInvoiceEmailParams, invoiceExternalId: string): Promise<string> {
        return this.api.sendInvoice(emailOrParams as string, invoiceExternalId);
    }

    async downloadPdf(invoiceId: string): Promise<Buffer> {
        return this.api.downloadInvoicePdf(invoiceId);
    }

    /** Download an invoice as PDF, together with the file name and content type sent by Keez. */
    async downloadPdfFile(invoiceId: string): Promise<InvoicePdfFile> {
        return this.api.downloadInvoicePdfFile(invoiceId);
    }
}

class ItemClient {
    constructor(private readonly api: KeezApi) {}

    async getAll(params?: ItemFilterParams): Promise<AllItemsResponse> {
        return this.api.getAllItems(params);
    }

    /** Iterate over all matching items, reading them page by page. See `KeezApi.iterateItems`. */
    iterate(params?: IterateParams<ItemFilterParams>): AsyncGenerator<ItemResponse, void, undefined> {
        return this.api.iterateItems(params);
    }

    async getById(itemId: string): Promise<ItemResponse> {
        return this.api.getItemByExternalId(itemId);
    }

    async create(item: CreateItemRequest): Promise<string> {
        return this.api.createItem(item);
    }

    /** Create an item with an ID you choose. An existing item with this ID is overwritten. */
    async createWithId(externalId: string, item: CreateItemRequest): Promise<string> {
        return this.api.createItemWithId(externalId, item);
    }

    async update(itemId: string, item: UpdateItemRequest): Promise<void> {
        return this.api.updateItem(itemId, item);
    }

    async patch(itemId: string, item: PatchItemRequest): Promise<void> {
        return this.api.patchItem(itemId, item);
    }
}

class NomenclatureClient {
    constructor(private readonly api: KeezApi) {}

    async measureUnits(): Promise<MeasureUnitResponse[]> {
        return this.api.getMeasureUnits();
    }

    async paymentTypes(): Promise<PaymentTypeResponse[]> {
        return this.api.getPaymentTypes();
    }
}

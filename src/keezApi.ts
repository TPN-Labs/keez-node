import { AxiosInstance, CanceledError } from 'axios';
import { KeezConstructor } from './config/constructorParam';
import { KeezRequestOptions } from './config/requestOptions';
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
import { rejectOnAbort } from './helpers/abortable';
import { buildRecipients } from './helpers/buildRecipients';
import { encodePathId } from './helpers/encodePathId';
import { requireId } from './helpers/requireId';
import { validateConfig } from './helpers/validateConfig';
import { validateInvoice, validateInvoiceV2 } from './helpers/validateInvoice';
import { copyInvoiceFilters, copyItemFilters } from './helpers/copyFilters';
import { iteratePages, PageOptions } from './helpers/iteratePages';
import { KeezLogger, noopLogger } from './helpers/keezLogger';
import { createHttpClient } from './http/createHttpClient';
import { KeezApiError, KeezError } from './errors/KeezError';

const UNAUTHORIZED_STATUS = 401;

/** Properties of `KeezApi` that hold the API secret or a token. */
const SECRET_PROPERTIES = ['apiSecret', 'authResponse', 'authToken', 'refreshPromise'];

interface CommonParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly httpClient: AxiosInstance;
    readonly signal?: AbortSignal;
    readonly logger: KeezLogger;
}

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
        validateConfig(params);
        this.appId = params.applicationId;
        this.apiSecret = params.secret;
        this.apiClientId = params.clientEid;
        this.isLive = params.live;
        this.logger = params.logger ?? noopLogger;
        this.httpClient = createHttpClient({
            logger: this.logger,
            timeout: params.timeoutMs,
            maxRetries: params.maxRetries,
            retryBaseDelayMs: params.retryBaseDelayMs,
            retryMaxDelayMs: params.retryMaxDelayMs,
            retryNonIdempotentRequests: params.retryNonIdempotentRequests,
        });
        // Keeps the secrets out of the output when a client is logged or serialized
        for (const property of SECRET_PROPERTIES) Object.defineProperty(this, property, { enumerable: false });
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

    /**
     * Not in the published typings, so a subclass can reuse the name without a warning. Call this
     * method and `getCommonParams` through the prototype, which a subclass does not override.
     * @internal
     */
    private async ensureValidToken(): Promise<string> {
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
    private async getCommonParams(signal?: AbortSignal): Promise<CommonParams> {
        const baseDomain = this.getBaseDomain();
        const bearerToken = await this.waitForToken(signal);
        return {
            baseDomain,
            appId: this.appId,
            appClientId: this.apiClientId,
            bearerToken,
            httpClient: this.httpClient,
            signal,
            logger: this.logger,
        };
    }

    /** Concurrent calls share a token request, so aborting one of them only ends its own wait. */
    private async waitForToken(signal?: AbortSignal): Promise<string> {
        try {
            if (signal?.aborted) throw new CanceledError();
            return await rejectOnAbort(KeezApi.prototype.ensureValidToken.call(this), signal);
        } catch (error) {
            if (!(error instanceof CanceledError)) throw error;
            throw new KeezApiError('Request canceled', undefined, error, { operation: 'auth.token' });
        }
    }

    /**
     * Run an API call. Keez can reject a token before it expires locally, so on a 401 the
     * call is repeated once with a new token. This is safe for every method, because an
     * unauthorized request was never processed. A second 401 is thrown.
     */
    private async request<T>(
        call: (commonParams: CommonParams) => Promise<T>,
        options?: KeezRequestOptions
    ): Promise<T> {
        const commonParams = await KeezApi.prototype.getCommonParams.call(this, options?.signal);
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
            const bearerToken = await this.waitForToken(options?.signal);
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

    // The methods below check their input before `request`, so that invalid input does not even request a token.

    // ==================== INVOICE METHODS (deprecated, use `invoices`) ====================

    /** @deprecated Use `invoices.getAll`. */
    public async getAllInvoices(params?: InvoiceFilterParams, options?: KeezRequestOptions) {
        return this.request(
            commonParams =>
                apiGetAllInvoices({
                    ...commonParams,
                    filterParams: params,
                }),
            options
        );
    }

    /** @deprecated Use `invoices.iterate`. */
    public iterateInvoices(
        params: IterateParams<InvoiceFilterParams> = {},
        options?: KeezRequestOptions
    ): AsyncGenerator<ShortInvoiceResponse, void, undefined> {
        const filters = copyInvoiceFilters(params);
        return this.iterateList(params, page => this.getAllInvoices({ ...filters, ...page }, options));
    }

    /** @deprecated Use `invoices.getById`. */
    public async getInvoiceByExternalId(invoiceExternalId: string, options?: KeezRequestOptions) {
        encodePathId(invoiceExternalId);
        return this.request(
            commonParams =>
                apiGetInvoiceByExternalId({
                    ...commonParams,
                    invoiceId: invoiceExternalId,
                }),
            options
        );
    }

    /** @deprecated Use `invoices.sendEmail`. */
    public async sendInvoice(email: string, invoiceExternalId: string, options?: KeezRequestOptions): Promise<string>;
    /** @deprecated Use `invoices.sendEmail`. */
    public async sendInvoice(
        emailParams: SendInvoiceEmailParams,
        invoiceExternalId: string,
        options?: KeezRequestOptions
    ): Promise<string>;
    public async sendInvoice(
        emailOrParams: string | SendInvoiceEmailParams,
        invoiceExternalId: string,
        options?: KeezRequestOptions
    ): Promise<string> {
        // Checked here as well, so that invalid input does not even request a token
        buildRecipients(emailOrParams);
        requireId(invoiceExternalId);
        return this.request(
            commonParams =>
                apiSendInvoice({
                    ...commonParams,
                    ...(typeof emailOrParams === 'string'
                        ? { clientMail: emailOrParams }
                        : { emailParams: emailOrParams }),
                    invoiceId: invoiceExternalId,
                }),
            options
        );
    }

    /** @deprecated Use `invoices.create` with an `InvoiceRequestV2`. */
    public async createInvoice(invoiceParams: InvoiceRequest, options?: KeezRequestOptions): Promise<string>;
    /** @deprecated Use `invoices.create`. */
    public async createInvoice(invoiceParams: InvoiceRequestV2, options?: KeezRequestOptions): Promise<string>;
    public async createInvoice(invoiceParams: InvoiceRequest | InvoiceRequestV2, options?: KeezRequestOptions) {
        validateInvoice(invoiceParams);
        return this.request(
            commonParams =>
                apiCreateInvoice({
                    ...commonParams,
                    invoice: invoiceParams,
                }),
            options
        );
    }

    /** @deprecated Use `invoices.validate`. */
    public async validateInvoice(invoiceExternalId: string, options?: KeezRequestOptions) {
        requireId(invoiceExternalId);
        return this.request(
            commonParams =>
                apiValidateInvoice({
                    ...commonParams,
                    invoiceId: invoiceExternalId,
                }),
            options
        );
    }

    /** @deprecated Use `invoices.update`. */
    public async updateInvoice(
        invoiceId: string,
        invoice: InvoiceRequestV2,
        options?: KeezRequestOptions
    ): Promise<void> {
        encodePathId(invoiceId);
        validateInvoiceV2(invoice);
        return this.request(
            commonParams =>
                apiUpdateInvoice({
                    ...commonParams,
                    invoiceId,
                    invoice,
                }),
            options
        );
    }

    /** @deprecated Use `invoices.delete`. */
    public async deleteInvoice(invoiceId: string, options?: KeezRequestOptions): Promise<void> {
        requireId(invoiceId);
        return this.request(
            commonParams =>
                apiDeleteInvoice({
                    ...commonParams,
                    invoiceId,
                }),
            options
        );
    }

    /** @deprecated Use `invoices.submitEfactura`. */
    public async submitInvoiceToEfactura(invoiceId: string, options?: KeezRequestOptions): Promise<string> {
        requireId(invoiceId);
        return this.request(
            commonParams =>
                apiSubmitEfactura({
                    ...commonParams,
                    invoiceId,
                }),
            options
        );
    }

    /** @deprecated Use `invoices.cancel`. */
    public async cancelInvoice(invoiceId: string, options?: KeezRequestOptions): Promise<void> {
        requireId(invoiceId);
        return this.request(
            commonParams =>
                apiCancelInvoice({
                    ...commonParams,
                    invoiceId,
                }),
            options
        );
    }

    /** @deprecated Use `invoices.downloadPdf`. */
    public async downloadInvoicePdf(invoiceId: string, options?: KeezRequestOptions): Promise<Buffer> {
        const { data } = await this.downloadInvoicePdfFile(invoiceId, options);
        return data;
    }

    /** @deprecated Use `invoices.downloadPdfFile`. */
    public async downloadInvoicePdfFile(invoiceId: string, options?: KeezRequestOptions): Promise<InvoicePdfFile> {
        encodePathId(invoiceId);
        return this.request(
            commonParams =>
                apiDownloadInvoicePdf({
                    ...commonParams,
                    invoiceId,
                }),
            options
        );
    }

    // ==================== ITEM METHODS (deprecated, use `items`) ====================

    /** @deprecated Use `items.getAll`. */
    public async getAllItems(params?: ItemFilterParams, options?: KeezRequestOptions): Promise<AllItemsResponse> {
        return this.request(
            commonParams =>
                apiGetAllItems({
                    ...commonParams,
                    filterParams: params,
                }),
            options
        );
    }

    /** @deprecated Use `items.iterate`. */
    public iterateItems(
        params: IterateParams<ItemFilterParams> = {},
        options?: KeezRequestOptions
    ): AsyncGenerator<ItemResponse, void, undefined> {
        const filters = copyItemFilters(params);
        return this.iterateList(params, page => this.getAllItems({ ...filters, ...page }, options));
    }

    /** @deprecated Use `items.getById`. */
    public async getItemByExternalId(itemId: string, options?: KeezRequestOptions): Promise<ItemResponse> {
        encodePathId(itemId);
        return this.request(
            commonParams =>
                apiGetItemById({
                    ...commonParams,
                    itemId,
                }),
            options
        );
    }

    /** @deprecated Use `items.create`. */
    public async createItem(item: CreateItemRequest, options?: KeezRequestOptions): Promise<string> {
        return this.request(
            commonParams =>
                apiCreateItem({
                    ...commonParams,
                    item,
                }),
            options
        );
    }

    /** @deprecated Use `items.createWithId`. */
    public async createItemWithId(
        externalId: string,
        item: CreateItemRequest,
        options?: KeezRequestOptions
    ): Promise<string> {
        encodePathId(externalId);
        return this.request(
            commonParams =>
                apiCreateItemWithId({
                    ...commonParams,
                    externalId,
                    item,
                }),
            options
        );
    }

    /** @deprecated Use `items.update`. */
    public async updateItem(itemId: string, item: UpdateItemRequest, options?: KeezRequestOptions): Promise<void> {
        encodePathId(itemId);
        return this.request(
            commonParams =>
                apiUpdateItem({
                    ...commonParams,
                    itemId,
                    item,
                }),
            options
        );
    }

    /** @deprecated Use `items.patch`. */
    public async patchItem(itemId: string, item: PatchItemRequest, options?: KeezRequestOptions): Promise<void> {
        encodePathId(itemId);
        return this.request(
            commonParams =>
                apiPatchItem({
                    ...commonParams,
                    itemId,
                    item,
                }),
            options
        );
    }

    // ==================== NOMENCLATURE METHODS (deprecated, use `nomenclature`) ====================

    /** @deprecated Use `nomenclature.measureUnits`. */
    public async getMeasureUnits(options?: KeezRequestOptions): Promise<MeasureUnitResponse[]> {
        return this.request(commonParams => apiGetMeasureUnits(commonParams), options);
    }

    /** @deprecated Use `nomenclature.paymentTypes`. */
    public async getPaymentTypes(options?: KeezRequestOptions): Promise<PaymentTypeResponse[]> {
        return this.request(commonParams => apiGetPaymentTypes(commonParams), options);
    }
}

// ==================== RESOURCE-SCOPED SUB-CLIENTS ====================

export class InvoiceClient {
    constructor(private readonly api: KeezApi) {}

    async getAll(params?: InvoiceFilterParams, options?: KeezRequestOptions) {
        return this.api.getAllInvoices(params, options);
    }

    /**
     * Iterate over all matching invoices, reading them page by page. Records created or deleted in the
     * meantime move the later pages, so some records can be skipped or returned twice.
     */
    iterate(
        params?: IterateParams<InvoiceFilterParams>,
        options?: KeezRequestOptions
    ): AsyncGenerator<ShortInvoiceResponse, void, undefined> {
        return this.api.iterateInvoices(params, options);
    }

    async getById(invoiceExternalId: string, options?: KeezRequestOptions) {
        return this.api.getInvoiceByExternalId(invoiceExternalId, options);
    }

    /** @deprecated Use an `InvoiceRequestV2`, which has an `items` array. */
    async create(invoiceParams: InvoiceRequest, options?: KeezRequestOptions): Promise<string>;
    async create(invoiceParams: InvoiceRequestV2, options?: KeezRequestOptions): Promise<string>;
    async create(invoiceParams: InvoiceRequest | InvoiceRequestV2, options?: KeezRequestOptions) {
        return this.api.createInvoice(invoiceParams as InvoiceRequest, options);
    }

    async update(invoiceId: string, invoice: InvoiceRequestV2, options?: KeezRequestOptions): Promise<void> {
        return this.api.updateInvoice(invoiceId, invoice, options);
    }

    async delete(invoiceId: string, options?: KeezRequestOptions): Promise<void> {
        return this.api.deleteInvoice(invoiceId, options);
    }

    async validate(invoiceExternalId: string, options?: KeezRequestOptions) {
        return this.api.validateInvoice(invoiceExternalId, options);
    }

    async cancel(invoiceId: string, options?: KeezRequestOptions): Promise<void> {
        return this.api.cancelInvoice(invoiceId, options);
    }

    async submitEfactura(invoiceId: string, options?: KeezRequestOptions): Promise<string> {
        return this.api.submitInvoiceToEfactura(invoiceId, options);
    }

    async sendEmail(email: string, invoiceExternalId: string, options?: KeezRequestOptions): Promise<string>;
    async sendEmail(
        emailParams: SendInvoiceEmailParams,
        invoiceExternalId: string,
        options?: KeezRequestOptions
    ): Promise<string>;
    async sendEmail(
        emailOrParams: string | SendInvoiceEmailParams,
        invoiceExternalId: string,
        options?: KeezRequestOptions
    ): Promise<string> {
        return this.api.sendInvoice(emailOrParams as string, invoiceExternalId, options);
    }

    async downloadPdf(invoiceId: string, options?: KeezRequestOptions): Promise<Buffer> {
        return this.api.downloadInvoicePdf(invoiceId, options);
    }

    /** Download an invoice as PDF, together with the file name and content type sent by Keez. */
    async downloadPdfFile(invoiceId: string, options?: KeezRequestOptions): Promise<InvoicePdfFile> {
        return this.api.downloadInvoicePdfFile(invoiceId, options);
    }
}

export class ItemClient {
    constructor(private readonly api: KeezApi) {}

    async getAll(params?: ItemFilterParams, options?: KeezRequestOptions): Promise<AllItemsResponse> {
        return this.api.getAllItems(params, options);
    }

    /**
     * Iterate over all matching items, reading them page by page. Records created or deleted in the
     * meantime move the later pages, so some records can be skipped or returned twice.
     */
    iterate(
        params?: IterateParams<ItemFilterParams>,
        options?: KeezRequestOptions
    ): AsyncGenerator<ItemResponse, void, undefined> {
        return this.api.iterateItems(params, options);
    }

    async getById(itemId: string, options?: KeezRequestOptions): Promise<ItemResponse> {
        return this.api.getItemByExternalId(itemId, options);
    }

    async create(item: CreateItemRequest, options?: KeezRequestOptions): Promise<string> {
        return this.api.createItem(item, options);
    }

    /**
     * Create an item with an ID you choose. Keez does this through its replace endpoint,
     * so an existing item with this ID is overwritten.
     */
    async createWithId(externalId: string, item: CreateItemRequest, options?: KeezRequestOptions): Promise<string> {
        return this.api.createItemWithId(externalId, item, options);
    }

    /**
     * Replace an item. Make sure the ID exists: Keez documents creating items through the
     * same endpoint, so an unknown ID may create a new item instead of failing.
     */
    async update(itemId: string, item: UpdateItemRequest, options?: KeezRequestOptions): Promise<void> {
        return this.api.updateItem(itemId, item, options);
    }

    async patch(itemId: string, item: PatchItemRequest, options?: KeezRequestOptions): Promise<void> {
        return this.api.patchItem(itemId, item, options);
    }
}

export class NomenclatureClient {
    constructor(private readonly api: KeezApi) {}

    /** Get the measure units Keez currently has. The `MeasureUnit` enum is a fixed copy of their IDs. */
    async measureUnits(options?: KeezRequestOptions): Promise<MeasureUnitResponse[]> {
        return this.api.getMeasureUnits(options);
    }

    /** Get the payment types Keez currently has. The `PaymentType` enum is a fixed copy of their IDs. */
    async paymentTypes(options?: KeezRequestOptions): Promise<PaymentTypeResponse[]> {
        return this.api.getPaymentTypes(options);
    }
}

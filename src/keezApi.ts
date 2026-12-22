import { KeezConstructor } from './config/constructorParam';
import { KeezRequestOptions } from './config/requestOptions';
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
import { validateConfig } from './helpers/validateConfig';
import { validateInvoice, validateInvoiceV2 } from './helpers/validateInvoice';
import { copyInvoiceFilters, copyItemFilters } from './helpers/copyFilters';
import { iteratePages, PageOptions } from './helpers/iteratePages';
import { noopLogger } from './helpers/keezLogger';
import { createHttpClient } from './http/createHttpClient';
import { KeezSession } from './http/keezSession';
import { KeezTransport, SendRequest } from './http/keezTransport';
import { KeezError } from './errors/KeezError';

export class KeezApi {
    private readonly session: KeezSession;
    private readonly transport: KeezTransport;

    public readonly invoices: InvoiceClient;
    public readonly items: ItemClient;
    public readonly nomenclature: NomenclatureClient;

    constructor(params: KeezConstructor) {
        validateConfig(params);
        const logger = params.logger ?? noopLogger;
        const httpClient = createHttpClient({
            logger,
            timeout: params.timeoutMs,
            maxRetries: params.maxRetries,
            retryBaseDelayMs: params.retryBaseDelayMs,
            retryMaxDelayMs: params.retryMaxDelayMs,
            retryNonIdempotentRequests: params.retryNonIdempotentRequests,
        });
        this.session = new KeezSession({
            appId: params.applicationId,
            apiSecret: params.secret,
            isLive: params.live,
            httpClient,
            logger,
        });
        this.transport = new KeezTransport({
            clientEid: params.clientEid,
            httpClient,
            logger,
            tokens: this.session,
        });
        this.invoices = new InvoiceClient(this);
        this.items = new ItemClient(this);
        this.nomenclature = new NomenclatureClient(this);
    }

    /**
     * Get the base domain for the API
     */
    public getBaseDomain(): string {
        return this.session.getBaseDomain();
    }

    /**
     * Set live mode. Clears any cached auth tokens to prevent
     * a staging token from being used against production.
     *
     * Only calls started afterwards use the new environment. A call already in progress
     * finishes on the environment it started on.
     */
    public setLive(mode: boolean) {
        this.session.setLive(mode);
    }

    private startCall(options?: KeezRequestOptions): SendRequest {
        return this.transport.startCall(options?.signal);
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

    // ==================== INVOICE METHODS (deprecated, use `invoices`) ====================

    /** @deprecated Use `invoices.getAll`. */
    public async getAllInvoices(params?: InvoiceFilterParams, options?: KeezRequestOptions) {
        return apiGetAllInvoices(this.startCall(options), params);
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
        return apiGetInvoiceByExternalId(this.startCall(options), invoiceExternalId);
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
        return apiSendInvoice(this.startCall(options), emailOrParams, invoiceExternalId);
    }

    /** @deprecated Use `invoices.create` with an `InvoiceRequestV2`. */
    public async createInvoice(invoiceParams: InvoiceRequest, options?: KeezRequestOptions): Promise<string>;
    /** @deprecated Use `invoices.create`. */
    public async createInvoice(invoiceParams: InvoiceRequestV2, options?: KeezRequestOptions): Promise<string>;
    public async createInvoice(invoiceParams: InvoiceRequest | InvoiceRequestV2, options?: KeezRequestOptions) {
        validateInvoice(invoiceParams);
        return apiCreateInvoice(this.startCall(options), invoiceParams);
    }

    /** @deprecated Use `invoices.validate`. */
    public async validateInvoice(invoiceExternalId: string, options?: KeezRequestOptions) {
        return apiValidateInvoice(this.startCall(options), invoiceExternalId);
    }

    /** @deprecated Use `invoices.update`. */
    public async updateInvoice(
        invoiceId: string,
        invoice: InvoiceRequestV2,
        options?: KeezRequestOptions
    ): Promise<void> {
        validateInvoiceV2(invoice);
        return apiUpdateInvoice(this.startCall(options), invoiceId, invoice);
    }

    /** @deprecated Use `invoices.delete`. */
    public async deleteInvoice(invoiceId: string, options?: KeezRequestOptions): Promise<void> {
        return apiDeleteInvoice(this.startCall(options), invoiceId);
    }

    /** @deprecated Use `invoices.submitEfactura`. */
    public async submitInvoiceToEfactura(invoiceId: string, options?: KeezRequestOptions): Promise<string> {
        return apiSubmitEfactura(this.startCall(options), invoiceId);
    }

    /** @deprecated Use `invoices.cancel`. */
    public async cancelInvoice(invoiceId: string, options?: KeezRequestOptions): Promise<void> {
        return apiCancelInvoice(this.startCall(options), invoiceId);
    }

    /** @deprecated Use `invoices.downloadPdf`. */
    public async downloadInvoicePdf(invoiceId: string, options?: KeezRequestOptions): Promise<Buffer> {
        const { data } = await this.downloadInvoicePdfFile(invoiceId, options);
        return data;
    }

    /** @deprecated Use `invoices.downloadPdfFile`. */
    public async downloadInvoicePdfFile(invoiceId: string, options?: KeezRequestOptions): Promise<InvoicePdfFile> {
        return apiDownloadInvoicePdf(this.startCall(options), invoiceId);
    }

    // ==================== ITEM METHODS (deprecated, use `items`) ====================

    /** @deprecated Use `items.getAll`. */
    public async getAllItems(params?: ItemFilterParams, options?: KeezRequestOptions): Promise<AllItemsResponse> {
        return apiGetAllItems(this.startCall(options), params);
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
        return apiGetItemById(this.startCall(options), itemId);
    }

    /** @deprecated Use `items.create`. */
    public async createItem(item: CreateItemRequest, options?: KeezRequestOptions): Promise<string> {
        return apiCreateItem(this.startCall(options), item);
    }

    /** @deprecated Use `items.createWithId`. */
    public async createItemWithId(
        externalId: string,
        item: CreateItemRequest,
        options?: KeezRequestOptions
    ): Promise<string> {
        return apiCreateItemWithId(this.startCall(options), externalId, item);
    }

    /** @deprecated Use `items.update`. */
    public async updateItem(itemId: string, item: UpdateItemRequest, options?: KeezRequestOptions): Promise<void> {
        return apiUpdateItem(this.startCall(options), itemId, item);
    }

    /** @deprecated Use `items.patch`. */
    public async patchItem(itemId: string, item: PatchItemRequest, options?: KeezRequestOptions): Promise<void> {
        return apiPatchItem(this.startCall(options), itemId, item);
    }

    // ==================== NOMENCLATURE METHODS (deprecated, use `nomenclature`) ====================

    /** @deprecated Use `nomenclature.measureUnits`. */
    public async getMeasureUnits(options?: KeezRequestOptions): Promise<MeasureUnitResponse[]> {
        return apiGetMeasureUnits(this.startCall(options));
    }

    /** @deprecated Use `nomenclature.paymentTypes`. */
    public async getPaymentTypes(options?: KeezRequestOptions): Promise<PaymentTypeResponse[]> {
        return apiGetPaymentTypes(this.startCall(options));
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

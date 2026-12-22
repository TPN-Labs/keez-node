export interface ShortInvoiceResponse {
    readonly externalId: string;
    readonly series: string;
    readonly number: number;
    readonly documentDate: number;
    readonly dueDate: number;
    readonly status: string;
    readonly clientName: string;
    readonly partnerName: string;
    readonly currencyCode: string;
    readonly referenceCurrencyCode?: string;
    /**
     * This and the other amounts are in RON, except on invoices with a single foreign currency. The list has no
     * `*Currency` amounts, although the Keez docs name them; read the single invoice for those.
     */
    readonly netAmount: number;
    readonly vatAmount: number;
    readonly grossAmount: number;
    /** Amount still to be paid. Returned by Keez, but not in its docs. */
    readonly remainingAmount: number;
    /** `true` on storno invoices. Keez leaves it out on many other invoices, so test for `=== true`. */
    readonly isStorno?: boolean;
}

export interface AllInvoicesResponse {
    /** Position of the first returned invoice, starting at 0. */
    readonly first: number;
    /** Position of the last returned invoice. */
    readonly last: number;
    /** Number of invoices matching the filters, whatever `offset` and `count` are. */
    readonly recordsCount: number;
    readonly data: ShortInvoiceResponse[];
}

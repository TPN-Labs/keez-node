export interface ItemResponse {
    readonly externalId: string;
    readonly itemName: string;
    /** Absent if the item was created without a code. */
    readonly itemCode?: string;
    readonly categoryExternalId: string;
    readonly categoryName: string;
    readonly currencyCode: string;
    readonly measureUnitId: number;
    /** Price on the last invoice that used the item. Absent if it was never invoiced. */
    readonly unitPrice?: number;
    readonly isActive: boolean;
    readonly isStockable: boolean;
    readonly hasExcise?: boolean;
    readonly exciseValue?: number;
}

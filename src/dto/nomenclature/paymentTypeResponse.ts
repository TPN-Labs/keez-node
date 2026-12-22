/** @see https://app.keez.ro/help/api/data_payment_type.html */
export interface PaymentTypeResponse {
    /** Used as `paymentType`. Can be an ID the `PaymentType` enum does not have yet */
    readonly id: number;
    /** Romanian payment code, e.g. `ChitCash` */
    readonly code: string;
    /** Romanian description, e.g. `Transfer bancar` */
    readonly description: string;
    /** English payment code, e.g. `Bank` */
    readonly codeEn: string;
    /** English description, e.g. `Bank payment` */
    readonly descriptionEn: string;
    /** UN/ECE code, e.g. `42` */
    readonly unCode: string;
    readonly isAdvanced: boolean;
    readonly displayOrder: number;
}

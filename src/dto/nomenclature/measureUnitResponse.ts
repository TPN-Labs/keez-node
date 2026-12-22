/** @see https://app.keez.ro/help/api/data_measure_unit.html */
export interface MeasureUnitResponse {
    /** Used as `measureUnitId`. Can be an ID the `MeasureUnit` enum does not have yet */
    readonly id: number;
    /** Romanian unit code, e.g. `Buc` */
    readonly shortName: string;
    /** Romanian description, e.g. `Bucata` */
    readonly description: string;
    /** English unit code, e.g. `Pcs` */
    readonly shortNameEn: string;
    /** English description, e.g. `Piece` */
    readonly descriptionEn: string;
    /** UN/ECE code, e.g. `H87` */
    readonly unCode: string;
    readonly isAdvanced: boolean;
    readonly displayOrder: number;
}

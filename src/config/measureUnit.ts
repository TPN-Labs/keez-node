/**
 * Measure unit IDs, as returned by `GET /items/measure-unit` (there is no ID 21).
 * IDs 28-31 are returned by the API but missing from the public docs table.
 * @see https://app.keez.ro/help/api/data_measure_unit.html
 */
export enum MeasureUnit {
    PIECE = 1, // Bucata
    MAN_MONTH = 2, // Luna om
    YEAR = 3, // An
    DAY = 4, // Zi
    HOUR = 5, // Ora
    KILOGRAM = 6, // Kilogram
    KILOMETER = 7, // Kilometru
    KILOWATT_HOUR = 8, // Kilowatt ora
    KILOWATT = 9, // Kilowatt
    METER = 10, // Metru
    LITER = 11, // Litru
    MINUTE = 12, // Minut
    MONTH = 13, // Luna
    SQUARE_METER = 14, // Metru patrat
    FLUID_OUNCE = 15, // Uncie de lichid (SUA)
    PAIR = 16, // Pereche
    QUARTER = 17, // Trimestru
    TONNE = 18, // Tona
    WEEK = 19, // Saptamana
    CUBIC_METER = 20, // Metru cub
    BOX = 22, // Cutie
    PAGE = 23, // Pagina
    ROLL = 24, // Rola
    SHEET = 25, // Coala
    DRUM = 26, // Tambur
    SET = 27, // Set
    WORD = 28, // Cuvant
    GRAM = 29, // Gram
    THOUSAND_PIECES = 30, // 1000 Bucati
    LINEAR_METER = 31, // Metru liniar
}

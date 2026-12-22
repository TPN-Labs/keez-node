import { describe, expect, it } from '@jest/globals';
import { MeasureUnit } from '@/config/measureUnit';

/**
 * IDs from the Keez nomenclature, as returned by `GET /items/measure-unit` on staging
 * (28-31 are missing from the public docs table). The API accepts any valid ID, so a wrong
 * value here is never rejected: it silently puts the wrong unit on fiscal documents.
 * @see https://app.keez.ro/help/api/data_measure_unit.html
 */
const KEEZ_MEASURE_UNITS = {
    PIECE: 1, // Bucata
    MAN_MONTH: 2, // Luna om
    YEAR: 3, // An
    DAY: 4, // Zi
    HOUR: 5, // Ora
    KILOGRAM: 6, // Kilogram
    KILOMETER: 7, // Kilometru
    KILOWATT_HOUR: 8, // Kilowatt ora
    KILOWATT: 9, // Kilowatt
    METER: 10, // Metru
    LITER: 11, // Litru
    MINUTE: 12, // Minut
    MONTH: 13, // Luna
    SQUARE_METER: 14, // Metru patrat
    FLUID_OUNCE: 15, // Uncie de lichid
    PAIR: 16, // Pereche
    QUARTER: 17, // Trimestru
    TONNE: 18, // Tona
    WEEK: 19, // Saptamana
    CUBIC_METER: 20, // Metru cub
    BOX: 22, // Cutie (Keez has no ID 21)
    PAGE: 23, // Pagina
    ROLL: 24, // Rola
    SHEET: 25, // Coala
    DRUM: 26, // Tambur
    SET: 27, // Set
    WORD: 28, // Cuvant
    GRAM: 29, // Gram
    THOUSAND_PIECES: 30, // 1000 Bucati
    LINEAR_METER: 31, // Metru liniar
};

describe('MeasureUnit', () => {
    const actual = Object.fromEntries(Object.entries(MeasureUnit).filter(([key]) => Number.isNaN(Number(key))));

    it.each(Object.entries(KEEZ_MEASURE_UNITS))('should map %s to Keez ID %i', (name, id) => {
        expect(actual[name]).toBe(id);
    });

    it('should not expose units missing from the Keez nomenclature', () => {
        expect(Object.keys(actual).sort()).toEqual(Object.keys(KEEZ_MEASURE_UNITS).sort());
    });
});

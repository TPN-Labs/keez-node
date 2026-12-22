type Json = null | boolean | number | string | Json[] | { [field: string]: Json };

// Fixed vocabularies of Keez, which cannot hold data of the staging account
const KEEZ_VALUES = new Set([
    'categoryExternalId',
    'categoryName',
    'currencyCode',
    'referenceCurrencyCode',
    'status',
    'unMeasureUnit',
    'unVatCategory',
    'discountType',
]);

/**
 * Makes a response safe to commit to this public repository. Every text is replaced by a placeholder, also in fields
 * that Keez adds later, unless it belongs to a Keez vocabulary or `sentValues` maps it to the text to record.
 */
export function sanitize(value: Json, sentValues: ReadonlyMap<string, string>, field = ''): Json {
    if (Array.isArray(value)) {
        return value.map(element => sanitize(element, sentValues, field));
    }
    if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(
            Object.entries(value).map(([name, child]) => [name, sanitize(child, sentValues, name)])
        );
    }
    if (typeof value !== 'string' || value === '' || KEEZ_VALUES.has(field)) {
        return value;
    }
    return sentValues.get(value) ?? `<${field || 'text'}>`;
}

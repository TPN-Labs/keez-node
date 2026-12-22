/** Whether a required value is missing: undefined, null or a string without any visible character. */
export function isBlank(value: unknown): boolean {
    return value == null || (typeof value === 'string' && value.trim() === '');
}

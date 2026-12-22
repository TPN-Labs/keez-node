/** Why `data` is not a list of records, if so. `name` says what kind of list it should be, e.g. `an item list`. */
export function findListProblem(data: unknown, name: string): string | undefined {
    if (!Array.isArray(data)) {
        return `${name} that is not an array`;
    }
    return data.some(entry => !entry || typeof entry !== 'object')
        ? `${name} with an entry that is not an object`
        : undefined;
}

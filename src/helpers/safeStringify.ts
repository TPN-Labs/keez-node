export function safeStringify(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    // Error properties are not enumerable, so JSON.stringify would return "{}".
    if (value instanceof Error) {
        return value.message || value.name;
    }
    try {
        // JSON.stringify returns undefined for values JSON cannot hold, such as undefined itself
        return JSON.stringify(value) ?? String(value);
    } catch {
        return String(value);
    }
}

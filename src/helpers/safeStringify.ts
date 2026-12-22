export function safeStringify(value: unknown): string {
    // Error properties are not enumerable, so JSON.stringify would return "{}".
    if (value instanceof Error) {
        return value.message;
    }
    try {
        return JSON.stringify(value);
    } catch {
        return String(value);
    }
}

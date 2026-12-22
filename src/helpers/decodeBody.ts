/**
 * Requests with `responseType: 'arraybuffer'` get the body as bytes even when it is a JSON error.
 * Returns the parsed JSON, or the text if it is not JSON. Any other body is returned unchanged.
 */
export function decodeBody(body: unknown): unknown {
    if (!Buffer.isBuffer(body) && !(body instanceof ArrayBuffer)) {
        return body;
    }
    const text = (Buffer.isBuffer(body) ? body : Buffer.from(body)).toString('utf8');
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

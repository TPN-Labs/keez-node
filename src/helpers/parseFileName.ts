/** `; name=value`, where a quoted value can contain any character, including `;` and `\"`. */
const PARAMETER = /(?:^|;)\s*([^\s=;]+)\s*=\s*("(?:\\.|[^"\\])*"|[^;]*)/g;

/**
 * The file name in a `Content-Disposition` header, `undefined` if there is none. `filename*` (RFC 5987)
 * is preferred over `filename`, since only it can hold characters such as "ă".
 * The result never contains a folder or a Windows drive, so it is safe to append to a path.
 */
export function parseFileName(header: unknown): string | undefined {
    if (typeof header !== 'string') {
        return undefined;
    }
    const parameters = new Map<string, string>();
    for (const [, name, value] of header.matchAll(PARAMETER)) {
        parameters.set(name.toLowerCase(), unquote(value.trim()));
    }
    return (
        toSafeName(decodeExtended(parameters.get('filename*'))) ?? toSafeName(decodeUtf8(parameters.get('filename')))
    );
}

function unquote(value: string): string {
    return value.startsWith('"') ? value.replace(/^"|"$/g, '').replace(/\\(.)/g, '$1') : value;
}

/** Node reads header bytes as latin1, so a name sent as plain UTF-8 has to be decoded again. */
function decodeUtf8(value = ''): string {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(value, 'latin1'));
    } catch {
        return value;
    }
}

/** Decodes `charset'language'percent-encoded`. Returns `undefined` if the value cannot be decoded. */
function decodeExtended(value = ''): string | undefined {
    const [, charset, encoded] = /^([^']+)'[^']*'(.*)$/.exec(value) ?? [];
    if (!charset) {
        return undefined;
    }
    const bytes = encoded.replace(/%([0-9a-f]{2})/gi, (_match, hex) => String.fromCharCode(parseInt(hex, 16)));
    try {
        return new TextDecoder(charset, { fatal: true }).decode(Buffer.from(bytes, 'latin1'));
    } catch {
        return undefined;
    }
}

/**
 * Replaces path separators, control characters and the characters Windows does not allow with "_",
 * so that a name like "INV/12.pdf" stays readable.
 */
function toSafeName(name = ''): string | undefined {
    // eslint-disable-next-line no-control-regex
    const safeName = name.replace(/[/\\<>:"|?*\x00-\x1f\x7f]/g, '_').trim();
    return ['', '.', '..'].includes(safeName) ? undefined : safeName;
}

export interface InvoicePdfFile {
    /**
     * File name sent by Keez, `undefined` if it sent none. Path separators and control characters
     * are replaced with `_`.
     */
    readonly fileName?: string;
    /** `Content-Type` sent by Keez, `undefined` if it sent none. */
    readonly contentType?: string;
    /** Content of the PDF. */
    readonly data: Buffer;
}

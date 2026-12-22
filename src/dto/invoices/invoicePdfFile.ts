export interface InvoicePdfFile {
    /**
     * File name sent by Keez, `undefined` if it sent none. Path separators, control characters
     * and the characters Windows does not allow (`< > : " | ? *`) are replaced with `_`.
     */
    readonly fileName?: string;
    /** `Content-Type` sent by Keez, `undefined` if it sent none. */
    readonly contentType?: string;
    /** Content of the PDF. */
    readonly data: Buffer;
}

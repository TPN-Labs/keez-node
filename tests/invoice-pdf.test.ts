import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { KeezApiError } from '@/errors/KeezError';
import { parseFileName } from '@/helpers/parseFileName';

const BASE_DOMAIN = 'https://staging.keez.ro';
const PDF = Buffer.from('%PDF-1.7\n\xff\xfe binary', 'latin1');

describe('Invoice PDF', () => {
    let logged: string[];
    let keezApi: KeezApi;

    beforeEach(() => {
        logged = [];
        const ignore = () => {};
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: 'test-client-eid',
            secret: 'test-secret',
            live: false,
            maxRetries: 0,
            logger: { info: ignore, warn: ignore, debug: ignore, error: text => void logged.push(text) },
        });
        nock(BASE_DOMAIN).post('/idp/connect/token').reply(200, {
            access_token: 'test-token',
            expires_in: 3600,
            token_type: 'Bearer',
            scope: 'public-api',
        });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    function replyWith(body: nock.Body, headers: Record<string, string> = {}) {
        nock(BASE_DOMAIN).get('/api/v1.0/public-api/test-client-eid/invoices/inv-123/pdf').reply(200, body, headers);
    }

    describe('downloadInvoicePdfFile', () => {
        it('should return the file name, the content type and the content', async () => {
            replyWith(PDF, {
                'Content-Type': 'application/pdf',
                'Content-Disposition': 'attachment; filename="Factura INV 12.pdf"',
            });

            await expect(keezApi.downloadInvoicePdfFile('inv-123')).resolves.toEqual({
                fileName: 'Factura INV 12.pdf',
                contentType: 'application/pdf',
                data: PDF,
            });
        });

        it('should leave out what Keez did not send', async () => {
            replyWith(PDF);

            const file = await keezApi.downloadInvoicePdfFile('inv-123');

            expect(file.fileName).toBeUndefined();
            expect(file.contentType).toBeUndefined();
            expect(file.data).toEqual(PDF);
        });

        it('should be available as invoices.downloadPdfFile', async () => {
            replyWith(PDF, { 'Content-Disposition': 'attachment; filename=a.pdf' });

            await expect(keezApi.invoices.downloadPdfFile('inv-123')).resolves.toMatchObject({ fileName: 'a.pdf' });
        });
    });

    describe.each([
        ['downloadInvoicePdf', () => keezApi.downloadInvoicePdf('inv-123')],
        ['downloadInvoicePdfFile', () => keezApi.downloadInvoicePdfFile('inv-123')],
    ])('content check of %s', (_name, download) => {
        const PREFIX = 'Failed to download invoice PDF: Keez returned a body that is not a PDF (HTTP 200): ';

        async function catchError() {
            const error = await download().then(
                () => undefined,
                reason => reason
            );
            expect(error).toBeInstanceOf(KeezApiError);
            return error as KeezApiError;
        }

        it('should reject an HTML page and show it as text', async () => {
            replyWith('<h1>Maintenance</h1>', { 'Content-Type': 'text/html' });

            const error = await catchError();

            expect(error.message).toBe(`${PREFIX}<h1>Maintenance</h1>`);
            expect(error.statusCode).toBe(200);
            expect(logged).toEqual([error.message]);
        });

        it('should reject an empty body even if it is labelled as a PDF', async () => {
            replyWith('', { 'Content-Type': 'application/pdf' });

            expect((await catchError()).message).toBe(`${PREFIX}(empty body)`);
        });

        it('should accept a PDF with a generic content type', async () => {
            replyWith(PDF, { 'Content-Type': 'application/octet-stream' });

            await expect(download()).resolves.toBeDefined();
        });

        it('should accept a PDF with a generic content type and bytes before the PDF marker', async () => {
            replyWith('\ufeff\n%PDF-1.7', { 'Content-Type': 'application/octet-stream' });

            await expect(download()).resolves.toBeDefined();
        });

        it('should reject a body that mentions the PDF marker only far from its start', async () => {
            replyWith(`${' '.repeat(1024)}%PDF-1.7`, { 'Content-Type': 'text/html' });

            await catchError();
        });

        it('should accept a body labelled as a PDF that has no PDF marker near its start', async () => {
            replyWith(`${' '.repeat(1024)}%PDF-1.7`, { 'Content-Type': 'Application/PDF; charset=binary' });

            await expect(download()).resolves.toBeDefined();
        });
    });
});

describe('parseFileName', () => {
    it.each<[string, unknown, string | undefined]>([
        ['a missing header', undefined, undefined],
        ['no file name', 'attachment', undefined],
        ['an empty file name', 'attachment; filename=""', undefined],
        ['an unquoted name', 'attachment; filename=INV_12.pdf; size=3', 'INV_12.pdf'],
        ['any letter case and spacing', 'Attachment;FileName = "a.pdf"', 'a.pdf'],
        ['separators and escapes in quotes', String.raw`attachment; filename="a;b=\"c\".pdf"`, 'a;b=_c_.pdf'],
        ['file name text inside another parameter', 'attachment; name="x; filename=no.pdf"; filename=a.pdf', 'a.pdf'],
        ['UTF-8 filename*', "attachment; filename*=UTF-8''Factur%C4%83%20%E2%82%AC.pdf", 'Factură €.pdf'],
        ['ISO-8859-1 filename*', "attachment; filename*=iso-8859-1'ro'%EEn.pdf", 'în.pdf'],
        ['filename* over filename', "attachment; filename*=UTF-8''%C4%83.pdf; filename=a.pdf", 'ă.pdf'],
        ['invalid filename* encoding', "attachment; filename=a.pdf; filename*=UTF-8''%C4.pdf", 'a.pdf'],
        ['unknown filename* charset', "attachment; filename=a.pdf; filename*=x-none''b.pdf", 'a.pdf'],
        ['malformed filename*', 'attachment; filename=a.pdf; filename*=b.pdf', 'a.pdf'],
        ['path separators', 'attachment; filename="../../etc/INV/12.pdf"', '.._.._etc_INV_12.pdf'],
        ['encoded path separators', "attachment; filename*=UTF-8''..%2F..%5Ca%00.pdf", '.._.._a_.pdf'],
        ['a Windows drive', 'attachment; filename="C:a.pdf"', 'C_a.pdf'],
        ['characters Windows does not allow', 'attachment; filename="a<b>c|d?e*f.pdf"', 'a_b_c_d_e_f.pdf'],
        // Node reads header bytes as latin1
        ['raw UTF-8', `attachment; filename="${Buffer.from('Factură.pdf').toString('latin1')}"`, 'Factură.pdf'],
        ['raw latin1', 'attachment; filename="în.pdf"', 'în.pdf'],
        ['a name that is a folder', 'attachment; filename=".."', undefined],
    ])('should handle %s', (_name, header, expected) => {
        expect(parseFileName(header)).toBe(expected);
    });
});

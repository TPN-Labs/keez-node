import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { KeezApiError, KeezError } from '@/errors/KeezError';
import { SendInvoiceEmailParams } from '@/dto/invoices';

const baseDomain = 'https://staging.keez.ro';
const to = 'client@example.com';

describe('sendInvoice recipients', () => {
    let requests: string[];
    let sentRecipients: unknown;
    let api: KeezApi;

    beforeEach(() => {
        requests = [];
        sentRecipients = undefined;
        api = new KeezApi({ applicationId: 'app', clientEid: 'client', secret: 'secret', live: false });
        // Keez accepts any recipients, so an invalid one would be reported as sent
        nock(baseDomain)
            .post('/idp/connect/token')
            .reply(200, () => {
                requests.push('token');
                return { access_token: 'token', expires_in: 3600 };
            });
        nock(baseDomain)
            .post('/api/v1.0/public-api/invoices/delivery', body => {
                sentRecipients = body.info[0].recipients;
                return true;
            })
            .reply(200, () => {
                requests.push('delivery');
                return '';
            });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    it.each<[unknown]>([
        [''],
        ['   '],
        ['client.example.com'],
        [undefined],
        [null],
        [{}],
        [{ to: '' }],
        [{ to: '   ' }],
        [{ to: undefined }],
        [{ to: null }],
        [{ to: [to] }],
        [{ to, cc: [''] }],
        [{ to, cc: ['cc@example.com', '  '] }],
        [{ to, cc: 'cc@example.com' }],
        [{ to, bcc: [''] }],
        [{ to, bcc: ['bcc@example.com', undefined] }],
    ])('should reject %j without making a request', async email => {
        for (const send of [
            () => api.sendInvoice(email as string, 'i1'),
            () => api.invoices.sendEmail(email as string, 'i1'),
        ]) {
            const error = await send().catch((e: unknown) => e);

            expect(error).toBeInstanceOf(KeezError);
            expect(error).not.toBeInstanceOf(KeezApiError);
        }
        expect(requests).toEqual([]);
    });

    it.each<[string | SendInvoiceEmailParams, Record<string, string>]>([
        [to, { to }],
        [{ to }, { to }],
        [{ to, cc: [], bcc: [] }, { to }],
        [
            { to, cc: ['cc1@example.com', 'cc2@example.com'], bcc: ['bcc@example.com'] },
            { to, cc: 'cc1@example.com,cc2@example.com', bcc: 'bcc@example.com' },
        ],
    ])('should send %j', async (email, expected) => {
        await expect(api.sendInvoice(email as string, 'i1')).resolves.toBe('SENT');

        expect(sentRecipients).toEqual(expected);
        expect(requests).toEqual(['token', 'delivery']);
    });
});

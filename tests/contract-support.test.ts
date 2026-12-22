import nock from 'nock';
import { sanitize } from './e2e/support/sanitize';
import { shapeOf } from './e2e/support/shape';

let staging: typeof import('./e2e/support/staging');

beforeAll(async () => {
    // The module creates its client while it loads, and the client rejects missing credentials
    Object.assign(process.env, {
        KEEZ_STAGING_APP_ID: 'test-app',
        KEEZ_STAGING_CLIENT_EID: 'test-client',
        KEEZ_STAGING_SECRET: 'test-secret',
    });
    staging = await import('./e2e/support/staging');
});

describe('shapeOf', () => {
    it('ignores values', () => {
        expect(shapeOf({ id: 1, name: 'a', on: true })).toEqual(shapeOf({ id: 2, name: 'b', on: false }));
    });

    it.each([
        ['a missing field', { id: 1 }],
        ['a new field', { id: 1, name: 'a', extra: 1 }],
        ['another type', { id: '1', name: 'a' }],
        ['a null', { id: 1, name: null }],
    ])('notices %s', (_change, changed) => {
        expect(shapeOf([changed])).not.toEqual(shapeOf([{ id: 1, name: 'a' }]));
    });

    it('describes the elements of an array as one, whatever their number', () => {
        expect(shapeOf([{ id: 1, name: 'a' }, { id: 2 }])).toEqual({ '[]': { id: 'number', 'name?': 'string' } });
        expect(shapeOf([1, 2])).toEqual(shapeOf([3]));
        expect(shapeOf([1, null])).toEqual({ '[]': 'null | number' });
        expect(shapeOf([])).toEqual({ '[]': 'empty' });
    });
});

describe('sanitize', () => {
    it('keeps sent values, Keez vocabularies and non-text values, and hides every other text', () => {
        const response = {
            externalId: 'abc123',
            clientName: 'Real Company SRL',
            status: 'Valid',
            netAmount: 100,
            comments: '',
            storno: null,
            partner: { partnerName: 'DIGITAL KEEZ SRL', addressDetails: 'Real street 1' },
            fieldAddedLater: ['private'],
        };
        const sentValues = new Map([
            ['abc123', 'INVOICE_EXTERNAL_ID'],
            ['DIGITAL KEEZ SRL', 'DIGITAL KEEZ SRL'],
        ]);

        expect(sanitize(response, sentValues)).toEqual({
            externalId: 'INVOICE_EXTERNAL_ID',
            clientName: '<clientName>',
            status: 'Valid',
            netAmount: 100,
            comments: '',
            storno: null,
            partner: { partnerName: 'DIGITAL KEEZ SRL', addressDetails: '<addressDetails>' },
            fieldAddedLater: ['<fieldAddedLater>'],
        });
    });
});

describe('raw staging reads', () => {
    const DOMAIN = 'https://staging.keez.ro';
    const others = [{ externalId: 'own' }, { externalId: 'other', clientName: 'Real Company SRL' }];

    beforeEach(() => {
        nock(DOMAIN).post('/idp/connect/token').reply(200, { access_token: 'token', expires_in: 3600 });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    it('does not read the whole list when the ID is missing', async () => {
        await expect(staging.fetchRawRecord('invoices', '')).rejects.toThrow('No ID to read from invoices');
    });

    it('retries a transient error', async () => {
        nock(DOMAIN)
            .get(/\/items\/own$/)
            .reply(503)
            .get(/\/items\/own$/)
            .reply(200, { externalId: 'own' });

        await expect(staging.fetchRawRecord('items', 'own')).resolves.toEqual({ externalId: 'own' });
    });

    it.each([
        ['items', others],
        ['invoices', { data: others }],
    ] as const)('rejects a list of %s with other records, without showing them', async (resource, body) => {
        nock(DOMAIN)
            .get(/filter=/)
            .reply(200, body);

        const read = staging.fetchRawList(resource, 'code[eq]:X', 'own');

        await expect(read).rejects.toThrow(/^Expected only the record of this run, got it 1 times among 2 rows$/);
    });

    it('accepts a list with only the record of this run', () => {
        expect(() => staging.expectOnlyRecord([{ externalId: 'own' }], 'own')).not.toThrow();
        expect(() => staging.expectOnlyRecord([], 'own')).toThrow('0 times among 0 rows');
    });
});

describe('cleanUp', () => {
    it('runs every step and reports all failures', async () => {
        const last = jest.fn().mockResolvedValue(undefined);
        const failing = (message: string) => () => Promise.reject(new Error(message));

        await expect(staging.cleanUp([failing('first'), failing('second'), last])).rejects.toThrow('first; second');
        expect(last).toHaveBeenCalledTimes(1);
    });
});

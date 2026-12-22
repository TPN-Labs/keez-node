import { sanitize } from './e2e/support/sanitize';
import { shapeOf } from './e2e/support/shape';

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

import { describe, expect, it } from '@jest/globals';
import { PaymentType } from '@/config/paymentType';

/**
 * IDs from the Keez nomenclature, as returned by `GET /invoices/payment-type` on staging.
 * @see https://app.keez.ro/help/api/data_payment_type.html
 */
const KEEZ_PAYMENT_TYPES = {
    CASH: 1, // BFCash
    CARD: 2, // BFCard
    BANK_TRANSFER: 3, // Bank
    CASH_RECEIPT: 4, // ChitCash
    CASH_ON_DELIVERY: 5, // Ramburs
    CARD_ONLINE: 6, // ProcesatorPlati
    CARD_PLATFORMS: 7, // PlatformaDistributie
    HOLIDAY_VOUCHER_CARD: 8, // VoucherVacantaCard
    HOLIDAY_VOUCHER_TICKET: 9, // VoucherVacantaTichet
};

describe('PaymentType', () => {
    it('should match the Keez nomenclature exactly', () => {
        const actual = Object.fromEntries(Object.entries(PaymentType).filter(([key]) => Number.isNaN(Number(key))));

        expect(actual).toEqual(KEEZ_PAYMENT_TYPES);
    });
});

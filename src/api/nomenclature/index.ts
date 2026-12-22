import { MeasureUnitResponse, PaymentTypeResponse } from '@/dto/nomenclature';
import { SendRequest } from '@/http/keezTransport';
import { getNomenclature } from './getNomenclature';

export async function apiGetMeasureUnits(send: SendRequest): Promise<MeasureUnitResponse[]> {
    return getNomenclature(send, ['items', 'measure-unit'], 'measure units', 'nomenclature.measureUnits');
}

export async function apiGetPaymentTypes(send: SendRequest): Promise<PaymentTypeResponse[]> {
    return getNomenclature(send, ['invoices', 'payment-type'], 'payment types', 'nomenclature.paymentTypes');
}

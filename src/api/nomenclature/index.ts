import { MeasureUnitResponse, PaymentTypeResponse } from '@/dto/nomenclature';
import { getNomenclature, NomenclatureParams } from './getNomenclature';

export async function apiGetMeasureUnits(params: NomenclatureParams): Promise<MeasureUnitResponse[]> {
    return getNomenclature<MeasureUnitResponse>(params, 'items/measure-unit', 'measure units');
}

export async function apiGetPaymentTypes(params: NomenclatureParams): Promise<PaymentTypeResponse[]> {
    return getNomenclature<PaymentTypeResponse>(params, 'invoices/payment-type', 'payment types');
}

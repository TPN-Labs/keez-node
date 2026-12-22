import { LegalPartner, Partner, PartnerReference } from '@/dto/createInvoiceRequest';

type PartnerFields = Partial<Omit<LegalPartner, 'isLegalPerson'>> & { isLegalPerson?: boolean };

/**
 * Picks the Keez partner fields, for both requests and responses. Each field is read by name because spreading would
 * skip getters, e.g. those of an ORM document. Undefined fields are dropped when the body is serialized to JSON.
 */
function pickPartnerFields(partner: PartnerFields): PartnerFields {
    return {
        externalId: partner.externalId,
        isLegalPerson: partner.isLegalPerson,
        partnerName: partner.partnerName,
        registrationNumber: partner.registrationNumber,
        identificationNumber: partner.identificationNumber,
        taxAttribute: partner.taxAttribute,
        countryCode: partner.countryCode,
        countryName: partner.countryName,
        countyCode: partner.countyCode,
        countyName: partner.countyName,
        cityName: partner.cityName,
        addressDetails: partner.addressDetails,
    };
}

export function toPartnerBody(partner: Partner | PartnerReference): PartnerFields {
    return pickPartnerFields(partner);
}

export function toPartnerResponse(partner: Partner): Partner {
    return pickPartnerFields(partner) as Partner;
}

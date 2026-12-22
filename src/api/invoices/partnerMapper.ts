import { LegalPartner } from '@/dto/createInvoiceRequest';

type PartnerFields = Partial<Omit<LegalPartner, 'isLegalPerson'>> & { isLegalPerson?: boolean };

/**
 * Picks the Keez partner fields for a request. Each field is read by name because spreading would
 * skip getters, e.g. those of an ORM document. Undefined fields are dropped when the body is serialized to JSON.
 */
export function toPartnerBody(partner: PartnerFields): PartnerFields {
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

/**
 * Fixed Keez item categories, used as `categoryExternalId`. The category determines
 * the VAT rate Keez applies when the item is invoiced; rates are set by Keez.
 * @see https://app.keez.ro/help/api/item_categories.html
 */
export const ItemCategory = {
    /** Ambalaje */
    PCKG: 'PCKG',
    /** Discount commercial ulterior (TVA Standard) */
    DISCOUNT_19: 'DISCOUNT_19',
    /** Altele */
    MISC: 'MISC',
    /** Garantie */
    GRNT: 'GRNT',
    /** Bunuri non-alimentare */
    GOODS_NONFOOD: 'GOODS_NONFOOD',
    /** Bunuri non-alimentare (productie proprie) */
    FINPROD_NONFOOD: 'FINPROD_NONFOOD',
    /** Semifabricate */
    SEMPROD: 'SEMPROD',
    /** Produse reziduale */
    REZPROD: 'REZPROD',
    /** Servicii diverse */
    MISCSRV: 'MISCSRV',
    /** Servicii constructii */
    CONSTRSRV: 'CONSTRSRV',
    /** Servicii transport */
    DELIVERYSRV: 'DELIVERYSRV',
    /** Servicii it si similare (scutite impozit) */
    ITSRV: 'ITSRV',
    /** Chirie */
    RENT: 'RENT',
    /** Bunuri alimentare */
    GOODS_FOOD: 'GOODS_FOOD',
    /** Bauturi alcoolice */
    GOODS_ALCO: 'GOODS_ALCO',
    /** Locuinte si asimilate - TVA redus */
    GOODS_REALES_SPECIAL: 'GOODS_REALES_SPECIAL',
    /** Locuinte si asimilate - TVA standard */
    GOODS_REALES_STD: 'GOODS_REALES_STD',
    /** Manuale, Carti, ziare, reviste etc. */
    GOODS_BOOK: 'GOODS_BOOK',
    /** Proteze non-dentare */
    GOODS_PROSTHETICS: 'GOODS_PROSTHETICS',
    /** Produse ortopedice */
    GOODS_ORTHO: 'GOODS_ORTHO',
    /** Medicamente */
    GOODS_PHARM: 'GOODS_PHARM',
    /** Ingrasaminte, pesticide etc. */
    GOODS_FERT: 'GOODS_FERT',
    /** Bunuri alimentare (productie proprie) */
    FINPROD_FOOD: 'FINPROD_FOOD',
    /** Bauturi alcoolice (productie proprie) */
    FINPROD_ALCO: 'FINPROD_ALCO',
    /** Locuinte si asimilate - TVA redus (productie proprie) */
    FINPROD_REALES_SPECIAL: 'FINPROD_REALES_SPECIAL',
    /** Locuinte si asimilate - TVA standard (productie proprie) */
    FINPROD_REALES_STD: 'FINPROD_REALES_STD',
    /** Manuale, Carti, ziare, reviste etc. (productie proprie) */
    FINPROD_BOOK: 'FINPROD_BOOK',
    /** Proteze non-dentare (productie proprie) */
    FINPROD_PROSTHETICS: 'FINPROD_PROSTHETICS',
    /** Produse ortopedice (productie proprie) */
    FINPROD_ORTHO: 'FINPROD_ORTHO',
    /** Medicamente (productie proprie) */
    FINPROD_PHARM: 'FINPROD_PHARM',
    /** Ingrasaminte, pesticide etc. (productie proprie) */
    FINPROD_FERT: 'FINPROD_FERT',
    /** Servicii electronice */
    SRV_ELECTR: 'SRV_ELECTR',
    /** Livrare apa potabila si similare */
    SRV_WATER: 'SRV_WATER',
    /** Discount commercial ulterior (TVA redus 9%) */
    DISCOUNT_9: 'DISCOUNT_9',
    /** Discount commercial ulterior (TVA redus 5%) */
    DISCOUNT_5: 'DISCOUNT_5',
    /** Penalizare */
    PEN: 'PEN',
    /** Servicii turistice si de catering */
    SRV_ACCOM: 'SRV_ACCOM',
    /** Refacturare utilitati */
    UTILRECHARGE: 'UTILRECHARGE',
    /** Refacturare (TVA 0) */
    RECHARGE_VAT0: 'RECHARGE_VAT0',
    /** Bilete spectacole */
    GOODS_TICKETS: 'GOODS_TICKETS',
    /** Bunuri non-vama */
    GOODS_W_VAT: 'GOODS_W_VAT',
    /** Carti non-vama */
    BOOKS_W_VAT: 'BOOKS_W_VAT',
    /** Servicii non-vama */
    SRV_W_VAT: 'SRV_W_VAT',
    /** Chirie (fără TVA) */
    RENT_WO_VAT: 'RENT_WO_VAT',
    /** Servicii curatenie */
    JANSRV: 'JANSRV',
} as const;

export type ItemCategory = (typeof ItemCategory)[keyof typeof ItemCategory];

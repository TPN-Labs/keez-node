/**
 * Fixed Keez item categories, used as `categoryExternalId`. The category determines
 * the VAT rate Keez applies when the item is invoiced; rates are set by Keez.
 * @see https://app.keez.ro/help/api/item_categories.html
 */
export const ItemCategory = {
    PCKG: 'PCKG', // Ambalaje
    DISCOUNT_19: 'DISCOUNT_19', // Discount commercial ulterior (TVA Standard)
    MISC: 'MISC', // Altele
    GRNT: 'GRNT', // Garantie
    GOODS_NONFOOD: 'GOODS_NONFOOD', // Bunuri non-alimentare
    FINPROD_NONFOOD: 'FINPROD_NONFOOD', // Bunuri non-alimentare (productie proprie)
    SEMPROD: 'SEMPROD', // Semifabricate
    REZPROD: 'REZPROD', // Produse reziduale
    MISCSRV: 'MISCSRV', // Servicii diverse
    CONSTRSRV: 'CONSTRSRV', // Servicii constructii
    DELIVERYSRV: 'DELIVERYSRV', // Servicii transport
    ITSRV: 'ITSRV', // Servicii it si similare (scutite impozit)
    RENT: 'RENT', // Chirie
    GOODS_FOOD: 'GOODS_FOOD', // Bunuri alimentare
    GOODS_ALCO: 'GOODS_ALCO', // Bauturi alcoolice
    GOODS_REALES_SPECIAL: 'GOODS_REALES_SPECIAL', // Locuinte si asimilate - TVA redus
    GOODS_REALES_STD: 'GOODS_REALES_STD', // Locuinte si asimilate - TVA standard
    GOODS_BOOK: 'GOODS_BOOK', // Manuale, Carti, ziare, reviste etc.
    GOODS_PROSTHETICS: 'GOODS_PROSTHETICS', // Proteze non-dentare
    GOODS_ORTHO: 'GOODS_ORTHO', // Produse ortopedice
    GOODS_PHARM: 'GOODS_PHARM', // Medicamente
    GOODS_FERT: 'GOODS_FERT', // Ingrasaminte, pesticide etc.
    FINPROD_FOOD: 'FINPROD_FOOD', // Bunuri alimentare (productie proprie)
    FINPROD_ALCO: 'FINPROD_ALCO', // Bauturi alcoolice (productie proprie)
    FINPROD_REALES_SPECIAL: 'FINPROD_REALES_SPECIAL', // Locuinte si asimilate - TVA redus (productie proprie)
    FINPROD_REALES_STD: 'FINPROD_REALES_STD', // Locuinte si asimilate - TVA standard (productie proprie)
    FINPROD_BOOK: 'FINPROD_BOOK', // Manuale, Carti, ziare, reviste etc. (productie proprie)
    FINPROD_PROSTHETICS: 'FINPROD_PROSTHETICS', // Proteze non-dentare (productie proprie)
    FINPROD_ORTHO: 'FINPROD_ORTHO', // Produse ortopedice (productie proprie)
    FINPROD_PHARM: 'FINPROD_PHARM', // Medicamente (productie proprie)
    FINPROD_FERT: 'FINPROD_FERT', // Ingrasaminte, pesticide etc. (productie proprie)
    SRV_ELECTR: 'SRV_ELECTR', // Servicii electronice
    SRV_WATER: 'SRV_WATER', // Livrare apa potabila si similare
    DISCOUNT_9: 'DISCOUNT_9', // Discount commercial ulterior (TVA redus 9%)
    DISCOUNT_5: 'DISCOUNT_5', // Discount commercial ulterior (TVA redus 5%)
    PEN: 'PEN', // Penalizare
    SRV_ACCOM: 'SRV_ACCOM', // Servicii turistice si de catering
    UTILRECHARGE: 'UTILRECHARGE', // Refacturare utilitati
    RECHARGE_VAT0: 'RECHARGE_VAT0', // Refacturare (TVA 0)
    GOODS_TICKETS: 'GOODS_TICKETS', // Bilete spectacole
    GOODS_W_VAT: 'GOODS_W_VAT', // Bunuri non-vama
    BOOKS_W_VAT: 'BOOKS_W_VAT', // Carti non-vama
    SRV_W_VAT: 'SRV_W_VAT', // Servicii non-vama
    RENT_WO_VAT: 'RENT_WO_VAT', // Chirie (fără TVA)
    JANSRV: 'JANSRV', // Servicii curatenie
} as const;

export type ItemCategory = (typeof ItemCategory)[keyof typeof ItemCategory];

<p align="center">
 <img width="100px" src="https://raw.githubusercontent.com/TPN-Labs/keez-node/main/.github/images/favicon512x512-npm.png" align="center" alt=":package: keez-node" />
 <h2 align="center">keez-invoicing</h2>
 <p align="center">A simple npm package for invoicing that wraps around Keez API.</p>
</p>

# Keez wrapper using Node

[![npm dm](https://img.shields.io/npm/dm/keez-invoicing)](https://www.npmjs.com/package/keez-invoicing)
[![npm dt](https://img.shields.io/npm/dt/keez-invoicing)](https://www.npmjs.com/package/keez-invoicing)

## Getting started

Please consult [Keez API documentation](https://app.keez.ro/help/api/content.html) for more information on how to use the API.

### Installation

```bash
npm install keez-invoicing
```

Requires Node.js 18 or newer.

Coming from version 1? Read [Upgrading from 1.x](#upgrading-from-1x) first.

## Configuration

### Constructor Options

| Option | Type | Required | Default | Description |
|--------|------|----------|---------|-------------|
| `applicationId` | `string` | Yes | - | Application ID from Keez |
| `clientEid` | `string` | Yes | - | Client entity ID |
| `secret` | `string` | Yes | - | API secret |
| `live` | `boolean` | Yes | - | `true` for production (`app.keez.ro`), `false` for staging (`staging.keez.ro`) |
| `logger` | `KeezLogger` | No | no-op | Custom logger implementing the `KeezLogger` interface |
| `maxRetries` | `number` | No | `3` | Maximum retries for transient failures (429, 502, 503, 504, network errors). Set to `0` to disable. A negative or fractional value or `NaN` throws a `KeezValidationError` |
| `retryBaseDelayMs` | `number` | No | `1000` | Longest possible delay before the first retry, in milliseconds. Doubles on every retry |
| `retryMaxDelayMs` | `number` | No | `30000` | Upper limit of any delay before a retry, including one asked for by `Retry-After`, in milliseconds |
| `timeoutMs` | `number` | No | `30000` | Timeout of a single request attempt, in milliseconds. Set to `0` for no timeout. PDF downloads always get at least `60000` |
| `retryNonIdempotentRequests` | `boolean` | No | `false` | Also retry POST/PATCH on 502/503/504 and network errors. Off by default to avoid duplicating requests the server may already have processed (POST/PATCH are always retried on 429) |

### Initialization

```ts
import { KeezApi } from 'keez-invoicing';

const keezApi = new KeezApi({
    applicationId: 'KEEZ_APPLICATION_ID',
    clientEid: 'KEEZ_CLIENT_ID',
    secret: 'KEEZ_SECRET',
    live: true, // false for staging environment
});
```

### Custom Logger

You can inject any logger that implements the `KeezLogger` interface (`info`, `error`, `warn`, `debug` methods). By default, logging is disabled (no-op).

```ts
import { KeezApi, KeezLogger } from 'keez-invoicing';

const logger: KeezLogger = {
    info: (msg, ...meta) => console.log(msg, ...meta),
    error: (msg, ...meta) => console.error(msg, ...meta),
    warn: (msg, ...meta) => console.warn(msg, ...meta),
    debug: (msg, ...meta) => console.debug(msg, ...meta),
};

const keezApi = new KeezApi({
    applicationId: 'KEEZ_APPLICATION_ID',
    clientEid: 'KEEZ_CLIENT_ID',
    secret: 'KEEZ_SECRET',
    live: true,
    logger,
});
```

### Retry Behavior

Transient failures (HTTP 429, 502, 503, 504, and network errors) are retried automatically with exponential backoff. The default is 3 retries. You can configure or disable this:

```ts
import { KeezApi } from 'keez-invoicing';

const keezApi = new KeezApi({
    applicationId: 'KEEZ_APPLICATION_ID',
    clientEid: 'KEEZ_CLIENT_ID',
    secret: 'KEEZ_SECRET',
    live: true,
    maxRetries: 5, // or 0 to disable retries
    retryBaseDelayMs: 500,
    retryMaxDelayMs: 10_000,
});
```

The delay before a retry is random, between 0 and `retryBaseDelayMs` doubled on every retry (up to 1, 2 and 4 seconds by default), so that requests that failed together do not retry together. If a 429 or 503 response has a `Retry-After` header, the random delay is added to the time it asks for. No delay is longer than `retryMaxDelayMs`: if `Retry-After` asks for more, the delay is random, between half of that limit and the limit. The reason for each retry is logged as a warning.

Only idempotent requests (GET, PUT, DELETE) are retried on 502/503/504 responses and network errors. Non-idempotent requests (POST, PATCH — e.g. creating an invoice) are retried only on HTTP 429, because a rate-limited request was never processed, while after a 502/503/504 or a network error the server may already have applied the request and a retry could duplicate it. Set `retryNonIdempotentRequests: true` to restore retries for POST/PATCH on 502/503/504 and network errors as well.

The authentication request is a POST, but it is safe to repeat, so it is retried like an idempotent request regardless of `retryNonIdempotentRequests`. Rejected credentials (HTTP 400 or 401) are not retried.

HTTP 500 is never retried, for any method and regardless of `retryNonIdempotentRequests`: Keez uses it to report validation errors, such as an item name already in use, so the error is thrown after a single request.

If Keez answers with HTTP 401, for example because the token was revoked before it expired, the SDK requests a new token and repeats the call once, for any method and regardless of `maxRetries`. A second 401 is thrown as a `KeezApiError`. If the new token cannot be obtained, a `KeezAuthError` is thrown.

### Canceling a Call

Every method takes an options object as its last argument. Pass an `AbortSignal` in it to cancel the call, including any wait before a retry:

```ts
const controller = new AbortController();
const invoices = keezApi.invoices.getAll(undefined, { signal: controller.signal });
controller.abort();

// Or limit the total time of a call, retries included
await keezApi.invoices.getById('INVOICE_ID', { signal: AbortSignal.timeout(10_000) });
```

A canceled call throws a `KeezApiError`, not a `KeezNetworkError`, whose `originalError.code` is `'ERR_CANCELED'`. Canceling does not undo a request that was already sent: Keez may still apply it.

## API Reference

Methods are grouped by resource, in the sub-clients `invoices`, `items` and `nomenclature`:

```ts
await keezApi.invoices.getAll();
await keezApi.items.create(item);
```

The flat methods, such as `keezApi.getAllInvoices()`, do the same but are deprecated. They keep working; the tables below
show the replacement of each one.

> **Type changes in 2.0.0:** the internal methods `ensureValidToken` and `getCommonParams` are removed from
> `KeezApi`. The sub-client types are exported as `InvoiceClient`, `ItemClient` and `NomenclatureClient`.

### Invoice Methods

| Method | Deprecated flat method | Parameters | Returns | Description |
|--------|------------------------|------------|---------|-------------|
| `invoices.getAll(params?)` | `getAllInvoices(params?)` | `InvoiceFilterParams?` | `Promise<AllInvoicesResponse>` | Get all invoices with optional filtering |
| `invoices.iterate(params?)` | `iterateInvoices(params?)` | `IterateParams<InvoiceFilterParams>?` | `AsyncGenerator<ShortInvoiceResponse>` | Iterate over all matching invoices, [page by page](#iterating-over-large-lists) |
| `invoices.getById(id)` | `getInvoiceByExternalId(id)` | `string` | `Promise<InvoiceResponse>` | Get invoice by external ID |
| `invoices.create(params)` | `createInvoice(params)` | `InvoiceRequest \| InvoiceRequestV2` | `Promise<string>` | Create invoice, returns external ID |
| `invoices.update(id, params)` | `updateInvoice(id, params)` | `string, InvoiceRequestV2` | `Promise<void>` | Update an existing invoice |
| `invoices.delete(id)` | `deleteInvoice(id)` | `string` | `Promise<void>` | Delete an invoice |
| `invoices.sendEmail(email, id)` | `sendInvoice(email, id)` | `string, string` | `Promise<string>` | Send invoice via email |
| `invoices.sendEmail(emailParams, id)` | `sendInvoice(emailParams, id)` | `SendInvoiceEmailParams, string` | `Promise<string>` | Send invoice with CC/BCC |
| `invoices.validate(id)` | `validateInvoice(id)` | `string` | `Promise<string>` | Validate an invoice |
| `invoices.cancel(id)` | `cancelInvoice(id)` | `string` | `Promise<void>` | Cancel an invoice |
| `invoices.submitEfactura(id)` | `submitInvoiceToEfactura(id)` | `string` | `Promise<string>` | Submit invoice to eFactura |
| `invoices.downloadPdf(id)` | `downloadInvoicePdf(id)` | `string` | `Promise<Buffer>` | Download invoice as PDF |
| `invoices.downloadPdfFile(id)` | `downloadInvoicePdfFile(id)` | `string` | `Promise<InvoicePdfFile>` | Download invoice as PDF, with its file name and content type |

### Item Methods

| Method | Deprecated flat method | Parameters | Returns | Description |
|--------|------------------------|------------|---------|-------------|
| `items.getAll(params?)` | `getAllItems(params?)` | `ItemFilterParams?` | `Promise<AllItemsResponse>` | Get all items with optional filtering |
| `items.iterate(params?)` | `iterateItems(params?)` | `IterateParams<ItemFilterParams>?` | `AsyncGenerator<ItemResponse>` | Iterate over all matching items, [page by page](#iterating-over-large-lists) |
| `items.getById(id)` | `getItemByExternalId(id)` | `string` | `Promise<ItemResponse>` | Get item by external ID |
| `items.create(item)` | `createItem(item)` | `CreateItemRequest` | `Promise<string>` | Create item, returns external ID |
| `items.createWithId(id, item)` | `createItemWithId(id, item)` | `string, CreateItemRequest` | `Promise<string>` | Create item with your own external ID. **Overwrites an existing item with this ID** |
| `items.update(id, item)` | `updateItem(id, item)` | `string, UpdateItemRequest` | `Promise<void>` | Update an existing item |
| `items.patch(id, item)` | `patchItem(id, item)` | `string, PatchItemRequest` | `Promise<void>` | Partially update an item (reads it first, because Keez requires its current unit) |

### Nomenclature Methods

| Method | Deprecated flat method | Parameters | Returns | Description |
|--------|------------------------|------------|---------|-------------|
| `nomenclature.measureUnits()` | `getMeasureUnits()` | - | `Promise<MeasureUnitResponse[]>` | Get the measure units Keez currently has |
| `nomenclature.paymentTypes()` | `getPaymentTypes()` | - | `Promise<PaymentTypeResponse[]>` | Get the payment types Keez currently has |

Both return the `id`, the Romanian and English names, and the UN/ECE code of each entry. The `MeasureUnit` and `PaymentType` enums below are fixed copies of the IDs. Item categories have no endpoint: they are fixed by Keez and exported as `ItemCategory`.

### PaymentType Enum

IDs follow the [Keez payment type nomenclature](https://app.keez.ro/help/api/data_payment_type.html).

| Value | Name | Description |
|-------|------|-------------|
| `1` | `CASH` | Cash payment with fiscal receipt |
| `2` | `CARD` | Card payment with fiscal receipt |
| `3` | `BANK_TRANSFER` | Invoice paid via bank transfer |
| `4` | `CASH_RECEIPT` | Cash payment with receipt |
| `5` | `CASH_ON_DELIVERY` | Cash on delivery |
| `6` | `CARD_ONLINE` | Payment processor (PayU, Netopia, euplatesc) |
| `7` | `CARD_PLATFORMS` | Payment via distribution platforms (e.g., Emag) |
| `8` | `HOLIDAY_VOUCHER_CARD` | Holiday voucher payment (card) |
| `9` | `HOLIDAY_VOUCHER_TICKET` | Holiday voucher payment (ticket) |

### MeasureUnit Enum

IDs follow the [Keez measure unit nomenclature](https://app.keez.ro/help/api/data_measure_unit.html) (there is no ID 21). IDs 28-31 are returned by the Keez staging API but are not listed on that page.

| Value | Name | Description |
|-------|------|-------------|
| `1` | `PIECE` | Piece (Bucata) |
| `2` | `MAN_MONTH` | Man-month (Luna om) |
| `3` | `YEAR` | Year (An) |
| `4` | `DAY` | Day (Zi) |
| `5` | `HOUR` | Hour (Ora) |
| `6` | `KILOGRAM` | Kilogram (Kilogram) |
| `7` | `KILOMETER` | Kilometer (Kilometru) |
| `8` | `KILOWATT_HOUR` | Kilowatt hour (Kilowatt ora) |
| `9` | `KILOWATT` | Kilowatt (Kilowatt) |
| `10` | `METER` | Meter (Metru) |
| `11` | `LITER` | Liter (Litru) |
| `12` | `MINUTE` | Minute (Minut) |
| `13` | `MONTH` | Month (Luna) |
| `14` | `SQUARE_METER` | Square meter (Metru patrat) |
| `15` | `FLUID_OUNCE` | Fluid ounce (US) (Uncie de lichid (SUA)) |
| `16` | `PAIR` | Pair (Pereche) |
| `17` | `QUARTER` | Quarter (of a year) (Trimestru) |
| `18` | `TONNE` | Tonne (metric) (Tona) |
| `19` | `WEEK` | Week (Saptamana) |
| `20` | `CUBIC_METER` | Cubic meter (Metru cub) |
| `22` | `BOX` | Box (Cutie) |
| `23` | `PAGE` | Page (Pagina) |
| `24` | `ROLL` | Roll (Rola) |
| `25` | `SHEET` | Sheet (Coala) |
| `26` | `DRUM` | Drum (Tambur) |
| `27` | `SET` | Set (Set) |
| `28` | `WORD` | Word (Cuvant) |
| `29` | `GRAM` | Gram (Gram) |
| `30` | `THOUSAND_PIECES` | Thousand pieces (1000 Bucati) |
| `31` | `LINEAR_METER` | Linear meter (Metru liniar) |

> **Breaking change in 2.0.0:** up to and including 1.4.1, every `MeasureUnit` value except `PIECE` had the wrong ID, so Keez stored a different unit than the one requested (e.g. `HOUR` was stored as kilowatt hour). The API did not reject these requests.
>
> - Review items and invoices created with any unit other than `PIECE`.
> - Replace stored or hardcoded numeric IDs that came from the old enum.
> - `PACK` and `SERVICE` were removed because Keez has no equivalent unit.

## TypeScript Types

All types are exported from the main package:

```ts
import {
    KeezApi,
    PaymentType,
    MeasureUnit,
    ItemCategory,
    // Sub-client types
    InvoiceClient,
    ItemClient,
    NomenclatureClient,
    // Config
    KeezConstructor,
    KeezRequestOptions,
    KeezLogger,
    noopLogger,
    // Request types
    InvoiceRequest,
    InvoiceRequestV2,
    InvoiceLineItem,
    InvoiceDate,
    Partner,
    LegalPartner,
    NaturalPartner,
    PartnerReference,
    CreateItemRequest,
    UpdateItemRequest,
    PatchItemRequest,
    // Response types
    InvoiceResponse,
    InvoiceStorno,
    Item,
    AllInvoicesResponse,
    ShortInvoiceResponse,
    ItemResponse,
    AllItemsResponse,
    MeasureUnitResponse,
    PaymentTypeResponse,
    AuthResponse,
    // Filter types
    InvoiceFilterParams,
    InvoiceStatus,
    InvoiceOrderProperty,
    ItemFilterParams,
    ItemOrderProperty,
    OrderBy,
    PaginationParams,
    IterateParams,
    SendInvoiceEmailParams,
    // Error classes
    KeezError,
    KeezAuthError,
    KeezApiError,
    KeezValidationError,
    KeezNetworkError,
    KeezErrorDetail,
} from 'keez-invoicing';
```

### InvoiceFilterParams

| Property | Type | Description |
|----------|------|-------------|
| `offset` | `number?` | Position of the first record to return, starting at 0 |
| `count` | `number?` | Number of records to return. Keez returns all of them when it is left out |
| `status` | `InvoiceStatus?` | Filter by invoice status: `'Valid'`, `'Draft'` or `'Canceled'` |
| `fromDate` | `number?` | Earliest document date, inclusive (`yyyyMMdd`) |
| `toDate` | `number?` | Latest document date, inclusive (`yyyyMMdd`) |
| `series` | `string?` | Filter by invoice series (exact match) |
| `partnerName` | `string?` | Filter by partner name (contains) |
| `order` | `OrderBy<InvoiceOrderProperty>[]?` | Sort order, e.g. `[{ property: 'documentDate', direction: 'DESC' }]`. Direction defaults to `ASC` |

Text filter values cannot contain the separate word `and`, in any letter case: Keez splits the filter on it and documents no way to escape it. Such a call throws a `KeezError`. Filter by part of the partner name instead.

### ItemFilterParams

| Property | Type | Description |
|----------|------|-------------|
| `offset` | `number?` | Position of the first record to return, starting at 0 |
| `count` | `number?` | Number of records to return. Keez returns all of them when it is left out |
| `name` | `string?` | Filter by item name |
| `code` | `string?` | Filter by item code |
| `categoryExternalId` | `ItemCategory?` | Filter by category |
| `currencyCode` | `string?` | Filter by currency |
| `isActive` | `boolean?` | Filter by active status |
| `order` | `OrderBy<ItemOrderProperty>[]?` | Sort order, e.g. `[{ property: 'name' }]`. Direction defaults to `ASC` |

Filters match exactly and are combined with `AND`.

- Values cannot contain the separate word `and`, in any letter case: Keez splits the filter on it and documents no way to escape it. Such a call throws a `KeezError`.
- Keez removes Romanian accents when it saves an item name (`curățenie` becomes `curatenie`), so filter by the unaccented name.

### InvoiceResponse and ShortInvoiceResponse

Both contain every field Keez returns, including fields the types do not declare yet. Keez leaves out fields without a value, so many are optional.

- The lines of a single invoice are in `items`, as in `InvoiceRequestV2`. Keez calls them `invoiceDetails`.
- Plain amounts are in `currencyCode`. On invoices with a second currency (`referenceCurrencyCode`), `invoices.getById` also returns the `*Currency` amounts in that currency, on the invoice and on each line. `invoices.getAll` never returns them.
- `isStorno` is only on list rows: `true` on storno invoices, `false` or missing on others.
- To pass a fetched invoice to `invoices.update`, copy `paymentTypeId` to `paymentType`, `comments` to `notes` and each `itemDescription` to `description`.
- Set `storno` again on every `invoices.update` call for a storno invoice. Keez does not return it, and an update without it removes the reference to the reversed invoice.
- To create a new invoice from a fetched one, remove its `number`, which is now sent to Keez. Otherwise the copy asks for a number that is already in use.

> **Type changes in 2.0.0:** fields that Keez can leave out are now optional: `referenceCurrencyCode`, `exciseAmount` and the discount fields; `countyCode` and `addressDetails` on `Partner`, also in requests, where Keez only requires them for some partners; `itemDescription`, `unVatCategory` and `unVatExemptionReason` on the lines. They could already be `undefined` before.

### AllInvoicesResponse

| Property | Type | Description |
|----------|------|-------------|
| `first` / `last` | `number` | Position of the first and last returned invoice, starting at 0 |
| `recordsCount` | `number` | Total matching invoices, whatever `offset` and `count` are |
| `data` | `ShortInvoiceResponse[]` | The invoices |

### AllItemsResponse

| Property | Type | Description |
|----------|------|-------------|
| `first` / `last` | `number` | Position of the first and last returned item |
| `recordsCount` | `number?` | Total matching items. Only set when neither `offset` nor `count` is used, because Keez does not report a total for items |
| `data` | `ItemResponse[]` | The items |

### SendInvoiceEmailParams

| Property | Type | Description |
|----------|------|-------------|
| `to` | `string` | Primary recipient email |
| `cc` | `string[]?` | CC recipients |
| `bcc` | `string[]?` | BCC recipients |

Keez does not validate the recipients and reports success even when there are none. A `KeezError` is therefore thrown, and nothing is sent, when `to` or any `cc` / `bcc` entry is missing, blank or has no `@`. The same applies when the email is passed as a string.

### CreateItemRequest

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `name` | `string` | Yes | Item name, unique, max 500 characters. Keez removes Romanian accents when saving it |
| `categoryExternalId` | `ItemCategory` | Yes | [Item category](https://app.keez.ro/help/api/item_categories.html); determines the VAT rate |
| `currencyCode` | `string` | Yes | ISO 4217 currency code |
| `measureUnitId` | `MeasureUnit` | Yes | Measure unit |
| `code` | `string` | No | Item code, max 50 characters; generated by Keez when omitted |
| `isActive` | `boolean` | No | Is active (default: true) |
| `hasExcise` | `boolean` | No | Whether the item is subject to excise duty |
| `exciseValue` | `number` | If `hasExcise` | Excise value, up to 6 decimals |
| `isStockable` | `boolean` | No | Whether the item can be used in the stock module |

`UpdateItemRequest` replaces the whole item: it takes the same fields, but `isActive` and `code` are required. Pass the current `code` to keep it; `undefined` makes Keez generate a new one. Make sure the ID exists: Keez documents creating items through the same endpoint, so an unknown ID may create a new item instead of failing.
`PatchItemRequest` takes any subset of the `UpdateItemRequest` fields except `measureUnitId`: Keez only changes the unit on a full update, so use `items.update` for that. A patch without any supported field throws a `KeezError`.

`items.create` always creates a new item and ignores an `externalId` on the object you pass, so a fetched item can be copied. To choose the ID yourself, use `items.createWithId`.

> **Breaking change in 2.0.0:** item fields now use the Keez names. In plain JavaScript, or when an object is built separately from the call, the old names are ignored without an error.
>
> | Up to 1.4.1 | Now |
> |-------------|-----|
> | `itemName` | `name` |
> | `itemCode` | `code` |
> | `unitPrice` | `lastPrice`, on responses only. Set the price on the invoice |
> | `vatPercent`, `vatCategoryCode`, `vatExemptionReason` | Removed. The VAT rate follows from `categoryExternalId` |
> | `itemDescription`, `measureUnitName`, `createdAt`, `updatedAt` | Removed. Keez does not have them |
>
> - `categoryExternalId` and `currencyCode` are required to create or update an item, and `items.update` also requires `isActive` and `code`.
> - `items.patch` no longer accepts `measureUnitId`.
> - `AllItemsResponse.recordsCount` is optional.
> - Invoice and item filters are now applied by Keez; before, they were ignored and the full list was returned.
> - `InvoiceFilterParams.status` only accepts `'Valid'`, `'Draft'` or `'Canceled'`.

### ItemResponse

The `UpdateItemRequest` fields plus `externalId`, the read-only `categoryName` and the read-only `lastPrice` (price from the last invoice that used the item). Items have no price of their own; set the price on the invoice.

### InvoiceRequest (v1 -- single item, legacy)

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `series` | `string` | Yes | Invoice series |
| `currencyCode` | `string` | Yes | Currency code (e.g., 'RON') |
| `unitPrice` | `number` | Yes | Unit price |
| `paymentType` | `PaymentType` | Yes | Payment type |
| `partner` | `Partner \| PartnerReference` | Yes | Partner/client details |
| `itemId` | `string` | Yes | Item external ID |
| `vatPercent` | `number` | Yes | VAT percentage |
| `originalNetAmount` | `number` | Yes | Original net amount |
| `originalVatAmount` | `number` | Yes | Original VAT amount |
| `netAmount` | `number` | Yes | Net amount |
| `vatAmount` | `number` | Yes | VAT amount |
| `grossAmount` | `number` | Yes | Gross amount |
| `documentDate` | `InvoiceDate` | No | Document date, see [Invoice dates](#invoice-dates). Defaults to today's date in Romania, whatever the time zone of the host |
| `dueDate` | `InvoiceDate` | No | Due date, see [Invoice dates](#invoice-dates). Defaults to today's date in Romania, or to `documentDate` if that is later |
| `measureUnitId` | `number` | No | Measure unit ID |
| `quantity` | `number` | No | Quantity |
| `vatOnCollection` | `boolean` | No | VAT on collection |
| `referenceCurrencyCode` | `string` | No | Currency of the `*Currency` amounts. Required for an invoice with two currencies, e.g. `'EUR'` for a RON invoice priced in EUR. Leave it out when all amounts are in `currencyCode`. See [Foreign currency invoices](#foreign-currency-invoices) |
| `exchangeRate` | `number` | No | Rate between the two currencies. Required with a `referenceCurrencyCode`, otherwise left out, see [Foreign currency invoices](#foreign-currency-invoices) |
| `unitPriceCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `originalNetAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `originalVatAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `netAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `vatAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `grossAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `exciseAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode` and excise |

### InvoiceRequestV2 (multi-item, recommended)

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `series` | `string` | Yes | Invoice series |
| `documentDate` | `InvoiceDate` | Yes | Document date, see [Invoice dates](#invoice-dates) |
| `dueDate` | `InvoiceDate` | Yes | Due date, see [Invoice dates](#invoice-dates) |
| `currencyCode` | `string` | Yes | Currency code (e.g., 'RON') |
| `paymentType` | `PaymentType` | Yes | Payment type |
| `partner` | `Partner \| PartnerReference` | Yes | Partner/client details |
| `items` | `InvoiceLineItem[]` | Yes | Invoice line items |
| `number` | `number` | No | Defaults to the next number of the series, or to 1 in a new series. Set it to choose the first number of a new series, or to [avoid duplicate invoices](#avoiding-duplicate-invoices). An update without it keeps the current number |
| `storno` | `InvoiceStorno` | No | The invoice that this one reverses, see [Storno invoices](#storno-invoices) |
| `supplierLocation` | `boolean` | No | Whether the place of supply is in Romania |
| `vatOnCollection` | `boolean` | No | VAT on collection |
| `referenceCurrencyCode` | `string` | No | Currency of the `*Currency` amounts. Required for an invoice with two currencies, e.g. `'EUR'` for a RON invoice priced in EUR. Leave it out when all amounts are in `currencyCode`. See [Foreign currency invoices](#foreign-currency-invoices) |
| `exchangeRate` | `number` | No | Rate between the two currencies. Required with a `referenceCurrencyCode`, otherwise left out, see [Foreign currency invoices](#foreign-currency-invoices) |
| `originalNetAmountCurrency` | `number` | No | Defaults to the total of the lines |
| `originalVatAmountCurrency` | `number` | No | Defaults to the total of the lines |
| `netAmountCurrency` | `number` | No | Defaults to the total of the lines |
| `vatAmountCurrency` | `number` | No | Defaults to the total of the lines |
| `grossAmountCurrency` | `number` | No | Defaults to the total of the lines |
| `exciseAmountCurrency` | `number` | No | Defaults to the total of the lines |
| `discountNetValueCurrency` | `number` | No | Defaults to the total of the lines |
| `discountGrossValueCurrency` | `number` | No | Defaults to the total of the lines |
| `discountVatValueCurrency` | `number` | No | Defaults to the total of the lines |
| `notes` | `string` | No | Invoice notes, printed at the bottom of the invoice. Sent to Keez as `comments`, and returned under that name by `invoices.getById` |
| `discountType` | `'Percent' \| 'Value'` | No | Global discount type; set only when the discount applies to the whole invoice |
| `discountPercent` | `number` | No | Global discount percentage (required by Keez when `discountType` is `'Percent'`, not allowed when it is `'Value'`) |
| `discountValueOnNet` | `boolean` | No | Discount applied on net; defaults to the value the discounted lines share |

Line amounts are rounded to 2 decimals, and the invoice-level totals (net, VAT, gross, excise and discount values) are the sums of the rounded lines. A net, VAT or gross total is left out if a line lacks that amount.
For a global discount, Keez requires every line to carry the same discount settings as the invoice, along with its own discount values.

#### Invoice dates

`InvoiceDate` is a `yyyyMMdd` number (`20260131`), a `'YYYY-MM-DD'` string or a `Date`. A `Date` is a moment in time, so
it stands for the day it falls on in Romania, whatever the time zone of the host. Use a number or a string if you
mean a calendar day.

#### Avoiding duplicate invoices

After a timeout or a network error on `invoices.create`, you cannot tell whether Keez created the invoice, and repeating the call can create a second one. Set `number` to prevent this: Keez rejects a number that is already used in the series, so a repeated call throws a `KeezApiError` instead of creating a duplicate. This also makes `retryNonIdempotentRequests` safe for invoices, although a retry can then throw even though the first attempt created the invoice. Find that invoice with `invoices.getAll({ series })` and its number.

Keez accepts any unused number, including one that leaves a gap, and continues the series from the highest one. An `externalId` does not help: the Keez docs list it for invoices, but Keez ignores it and generates its own.

#### Storno invoices

Set `storno` to the series, number and date (YYYYMMDD) of the reversed invoice, and make the quantities and amounts negative. Unit prices stay positive.

```ts
import { MeasureUnit, PaymentType } from 'keez-invoicing';

await keezApi.invoices.create({
    series: 'SERIE',
    documentDate: 20260328,
    dueDate: 20260328,
    currencyCode: 'RON',
    paymentType: PaymentType.BANK_TRANSFER,
    storno: { series: 'SERIE', number: 10, date: 20240215 },
    partner: { externalId: 'KEEZ_PARTNER_ID' },
    items: [
        {
            itemExternalId: 'KEEZ_ITEM_ID',
            measureUnitId: MeasureUnit.PIECE,
            quantity: -2,
            unitPrice: 50,
            vatPercent: 21,
            originalNetAmount: -100,
            originalVatAmount: -21,
            netAmount: -100,
            vatAmount: -21,
            grossAmount: -121,
        },
    ],
});
```

### InvoiceLineItem

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `itemExternalId` | `string` | Yes | Item external ID |
| `measureUnitId` | `number` | Yes | Measure unit ID |
| `quantity` | `number` | Yes | Quantity |
| `unitPrice` | `number` | Yes | Unit price |
| `vatPercent` | `number` | Yes | VAT percentage |
| `originalNetAmount` | `number` | Yes | Original net amount |
| `originalVatAmount` | `number` | Yes | Original VAT amount |
| `netAmount` | `number` | Yes | Net amount |
| `vatAmount` | `number` | Yes | VAT amount |
| `grossAmount` | `number` | Yes | Gross amount |
| `unitPriceCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `originalNetAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `originalVatAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `netAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `vatAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `grossAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode`, see [Foreign currency invoices](#foreign-currency-invoices) |
| `exciseAmountCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode` and excise |
| `discountNetValueCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode` and a discount |
| `discountGrossValueCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode` and a discount |
| `discountVatValueCurrency` | `number` | No | Required for invoices with a `referenceCurrencyCode` and a discount |
| `exciseAmount` | `number` | No | Excise amount |
| `discountType` | `'Percent' \| 'Value'` | No | Discount type |
| `discountPercent` | `number` | No | Discount percentage |
| `discountValueOnNet` | `boolean` | No | Discount applied on net |
| `discountNetValue` | `number` | No | Discount net value |
| `discountGrossValue` | `number` | No | Discount gross value |
| `discountVatValue` | `number` | No | Discount VAT value |
| `description` | `string` | No | Line description, printed under the item name. Sent to Keez as `itemDescription`, and returned under that name by `invoices.getById`. The item name itself always comes from the catalogue |

### Partner

`Partner` is either a `LegalPartner` or a `NaturalPartner`, depending on `isLegalPerson`.

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `isLegalPerson` | `boolean` | Yes | `true` for a company, `false` for a natural person |
| `partnerName` | `string` | Yes | Partner/client name |
| `identificationNumber` | `string` | Companies only | CNP for a natural person. For a Romanian company, the numeric CUI without `RO`. For a foreign company, the number including its country code (e.g., 'FR12345678901'), which Keez rejects without it |
| `taxAttribute` | `string` | No | Companies only. VAT status or country of the company, see below |
| `registrationNumber` | `string` | No | Companies only. Trade register number (e.g., 'J20/1234/2022') |
| `externalId` | `string` | No | Identifier of a partner that already exists in Keez |
| `countryCode` | `string` | Yes | Country code (e.g., 'RO') |
| `countryName` | `string` | Yes | Country name |
| `countyCode` | `string` | Romania only | County code (e.g., 'RO-B') |
| `countyName` | `string` | Yes | County name |
| `cityName` | `string` | Yes | City name. For Bucharest, a sector (e.g., 'Sector 1') |
| `addressDetails` | `string` | Natural persons only | Full address |

Keez builds the fiscal code of a Romanian company as `taxAttribute` + `identificationNumber`, e.g. `RO` + `12345678`:

| Company | `taxAttribute` |
|---------|----------------|
| Romanian, VAT payer | `'RO'` |
| Romanian, not a VAT payer | Leave out |
| Foreign, registered for VAT in the European Union | `'EU'` |
| Other foreign | Country code, e.g. `'FR'` |

```ts
import { Partner } from 'keez-invoicing';

const partner: Partner = {
    isLegalPerson: true,
    partnerName: 'COMPANIE TEST',
    taxAttribute: 'RO',
    identificationNumber: '12345678',
    registrationNumber: 'J20/1234/2022',
    countryCode: 'RO',
    countryName: 'Romania',
    countyCode: 'RO-B',
    countyName: 'Bucuresti',
    cityName: 'Sector 1',
    addressDetails: 'str. Ion Ionescu 60',
};
```

A partner that already exists in Keez can be referenced by its identifier alone: `partner: { externalId: 'KEEZ_PARTNER_ID' }`.
Keez rejects the invoice if it does not know the identifier. The API does not return partner identifiers.

When ANAF knows the CUI, Keez uses the company details registered there instead of the ones sent, including `taxAttribute`.

#### Upgrading from 1.4.1 or earlier

- `identificationNumber` can be `undefined` for a natural person, also on `invoice.partner` in responses. Check
  `isLegalPerson` first to get a `string`.
- `Partner` is now a union type, so an interface can no longer extend it. Extend `LegalPartner` or `NaturalPartner`.
- The `partner` of an invoice request can also be a `PartnerReference`, which only has an `externalId`.
- `externalId`, `taxAttribute` and `registrationNumber` are now sent to Keez if the `partner` object has them; they used
  to be dropped. Remove an `externalId` that is not a Keez identifier, such as your own customer ID, or Keez rejects the
  invoice.

### Error Classes

| Class | Description |
|-------|-------------|
| `KeezError` | Base error class with `statusCode` and `originalError` properties. Catch it to handle every error of this library |
| `KeezValidationError` | Invalid input, rejected before it is sent (extends `KeezError`). `problems` lists everything that is wrong. See [Input validation](#input-validation) |
| `KeezAuthError` | Authentication errors (extends `KeezError`), including a successful token response without a usable token |
| `KeezApiError` | API request errors (extends `KeezError`) |
| `KeezNetworkError` | No complete response was received, e.g. after a timeout or a lost connection (extends `KeezApiError`). `statusCode` is only set when the connection was lost after a successful status had arrived |

`KeezApiError` has these properties in addition to `statusCode`. All but `operation` are `undefined` when Keez does not send them:

| Property | Description |
|----------|-------------|
| `operation` | The request that failed, e.g. `invoices.create`. `items.patch` reads the item first, so it can also fail with `items.getById`. It is `auth.token` when the call was canceled while waiting for a token, before it was sent |
| `code` | Keez `Code`, as a string |
| `errorId` | Keez `Id`. Quote it when you contact Keez support |
| `moment` | Keez `Moment`, as Keez sent it |
| `details` | Keez `errors`, a list of `{ code?, message? }` |
| `responseBody` | The whole body of the error response, which can include invoice or partner details |

After a `KeezNetworkError`, Keez may still have applied the request. Before you repeat a write, such as creating an
invoice, check whether it went through. The same applies to a `KeezApiError` with `statusCode` 502, 503 or 504, which
comes from a gateway in front of Keez.

#### Input validation

Invalid input throws a `KeezValidationError` without making any HTTP request, except where noted:

- **Constructor:** `applicationId`, `clientEid` or `secret` is missing or blank, `clientEid` contains a slash, or
  `maxRetries` is not a whole number of at least 0.
- **IDs:** empty, not a string, or containing a slash where the ID is part of the URL.
- **Email recipients:** missing or invalid.
- **Filters and item patches:** a filter value contains the word `and`, or a patch has nothing to change. A token may be
  requested first.
- **Iterators:** `count` is set, `pageSize` is not a positive integer, or `offset` is not a non-negative integer. Thrown
  when the first record is read.
- **`invoices.create` and `invoices.update`:** the invoice breaks one of the [rules Keez documents](https://app.keez.ro/help/api/invoice_create.html):
  - `series`, `currencyCode`, `paymentType`, `partner` or the item ID of a line is missing, or there are no lines
  - `series` contains spaces
  - `partner` has neither `isLegalPerson` nor the `externalId` of an existing partner
  - a date is not a real day, or `dueDate` is before `documentDate`
  - a new natural person has no `addressDetails`, which Keez requires even with a CNP
  - `discountPercent` of a `'Percent'` discount is missing, or is 100 or more
  - `discountNetValue` of a line is not below its `originalNetAmount`: Keez also rejects a full discount
  - an amount of a v1 invoice is not a number, e.g. `'482,00'`
  - a line does not have the `discountType` of a global discount, or the `discountPercent` of a `'Percent'` one
  - the exchange rate or a currency amount is missing, see [Foreign currency invoices](#foreign-currency-invoices)

```ts
import { KeezValidationError } from 'keez-invoicing';

try {
    await keezApi.invoices.create(invoice);
} catch (error) {
    if (error instanceof KeezValidationError) {
        console.error(error.problems); // ['series cannot contain spaces', 'items must contain at least one line']
    }
}
```

Currency amounts are only checked once the exchange rate is valid. Other missing line amounts are not checked: Keez decides
whether to accept them.

For a failed HTTP request, `originalError` is a plain object without the request headers and body, also available as the standard `cause`:

| Field | Description |
|-------|-------------|
| `status` | HTTP status, `undefined` if there was no response |
| `code` | Error code, e.g. `ERR_BAD_REQUEST` or `ECONNABORTED` |
| `method` | HTTP method, e.g. `POST` |
| `url` | Requested URL |
| `responseData` | Response body, `undefined` if there was no response. For PDF downloads it is the decoded JSON or text, not a `Buffer` |

When Keez rejects an invoice, the message of the error thrown by `invoices.create` and `invoices.validate` contains every
reason Keez gives, e.g. `Failed to create invoice: Erori de validare;Articolul (item-id) nu exista!`. The error codes are in
`details`.

When Keez answers a read with a successful status but an unusable body, such as an invoice list without `data` or a PDF
download that is empty or an HTML page, a `KeezApiError` is thrown with that status as `statusCode`. Its message, which
is also passed to the logger, contains the start of the response body, which can include invoice or partner details.
`originalError` is not set.

#### Upgrading from 1.4.1 or earlier

> **Security:** up to and including 1.4.1, `originalError` was the raw axios error, which contains your API secret or the
> bearer token. If you logged these errors or sent them to a service such as Sentry, check whether the secret was exposed.

- `invoices.downloadPdf` now throws a `KeezApiError` if Keez answers with something other than a PDF, such as an HTML page or
  an empty body. It used to return those bytes.
- `originalError` is no longer an axios error, so `axios.isAxiosError(error.originalError)` is now `false`. Read
  `originalError.status` and `originalError.responseData` instead of `originalError.response.status` and
  `originalError.response.data`.
- The request headers, request body and response headers are no longer available on the error.

## Examples

### Creating an invoice (v2 -- multi-item, recommended)

```ts
import { KeezApi, PaymentType } from 'keez-invoicing';

const keezApi = new KeezApi({
    applicationId: 'KEEZ_APPLICATION_ID',
    clientEid: 'KEEZ_CLIENT_ID',
    secret: 'KEEZ_SECRET',
    live: true,
});

const invoiceId = await keezApi.invoices.create({
    series: 'INV',
    documentDate: 20250101,
    dueDate: 20250115,
    currencyCode: 'RON',
    paymentType: PaymentType.BANK_TRANSFER,
    partner: {
        isLegalPerson: false,
        partnerName: 'John Doe',
        countryCode: 'RO',
        countryName: 'Romania',
        countyCode: 'RO-B',
        countyName: 'Bucuresti',
        cityName: 'Sector 1',
        addressDetails: 'Str. Comerciala nr. 4',
    },
    items: [
        {
            itemExternalId: 'KEEZ_ITEM_ID',
            measureUnitId: 1,
            quantity: 2,
            unitPrice: 200,
            vatPercent: 19,
            originalNetAmount: 400,
            originalVatAmount: 76,
            netAmount: 400,
            vatAmount: 76,
            grossAmount: 476,
        },
    ],
});
console.log(`Created invoice with external ID: ${invoiceId}`);
```

### Foreign currency invoices

The plain fields (`netAmount`, `grossAmount`, ...) are in `currencyCode`. They are the totals Keez bills and prints.
The `*Currency` fields (`netAmountCurrency`, ...) hold the same amounts in a second currency, `referenceCurrencyCode`,
linked by `exchangeRate`. Keez prints them on the lines. Three setups are supported:

| Setup | `currencyCode` | `referenceCurrencyCode` | `exchangeRate` | Plain amounts | `*Currency` amounts |
|-------|----------------|-------------------------|----------------|---------------|---------------------|
| RON invoice priced in EUR | `'RON'` | `'EUR'` | RON per EUR | RON | EUR, required |
| EUR invoice, EUR amounts only | `'EUR'` | -- | -- | EUR | Not sent |
| EUR invoice with RON amounts | `'EUR'` | `'RON'` | RON per EUR | EUR | RON, required |

Checked on Keez staging, on the stored invoices and on their PDFs:

- **Without a `referenceCurrencyCode`, Keez drops `exchangeRate` and the `*Currency` amounts** and bills the plain
  amounts in `currencyCode`. An invoice with `currencyCode: 'EUR'`, `netAmount: 482` and `netAmountCurrency: 100` is
  issued for 482 EUR, not 100 EUR. The library therefore throws a `KeezValidationError` when an invoice in a foreign
  currency has an `exchangeRate` other than 1 or a `*Currency` amount, but no second currency: no
  `referenceCurrencyCode`, or one equal to `currencyCode`.
- For a EUR invoice with EUR amounts only, Keez adds the RON totals itself, at the BNR rate of the document date.
- Keez rejects an invoice in a foreign currency for a partner in Romania, and a RON invoice for a partner abroad.
  For a Romanian partner, use a RON invoice priced in EUR.
- On a RON invoice priced in EUR, Keez accepts `unitPrice` in RON or in EUR, and prints `unitPriceCurrency`.

A `KeezValidationError` is also thrown, and the invoice is not sent, when the exchange rate or a required amount of an
invoice with two currencies is missing or is not a number. A line with a `discountType` needs all three
`discount*Currency` amounts. `*Currency` amounts are rounded to 2 decimals. On invoices with one currency the
`*Currency` fields are never sent.

```ts
import { PaymentType } from 'keez-invoicing';

// A RON invoice priced in EUR, for a partner in Romania: 100 EUR + 21% VAT at 4.82 RON per EUR
await keezApi.invoices.create({
    series: 'INV',
    documentDate: 20260328,
    dueDate: 20260328,
    currencyCode: 'RON',
    referenceCurrencyCode: 'EUR',
    exchangeRate: 4.82,
    paymentType: PaymentType.BANK_TRANSFER,
    partner,
    items: [
        {
            itemExternalId: 'KEEZ_ITEM_ID',
            measureUnitId: 1,
            quantity: 1,
            unitPrice: 482,
            unitPriceCurrency: 100,
            vatPercent: 21,
            originalNetAmount: 482,
            originalNetAmountCurrency: 100,
            originalVatAmount: 101.22,
            originalVatAmountCurrency: 21,
            netAmount: 482,
            netAmountCurrency: 100,
            vatAmount: 101.22,
            vatAmountCurrency: 21,
            grossAmount: 583.22,
            grossAmountCurrency: 121,
        },
    ],
});

// A EUR invoice for a partner abroad: all amounts in EUR, no rate
await keezApi.invoices.create({
    series: 'INV',
    documentDate: 20260328,
    dueDate: 20260328,
    currencyCode: 'EUR',
    paymentType: PaymentType.BANK_TRANSFER,
    partner: foreignPartner,
    items: [
        {
            itemExternalId: 'KEEZ_ITEM_ID',
            measureUnitId: 1,
            quantity: 1,
            unitPrice: 100,
            vatPercent: 21,
            originalNetAmount: 100,
            originalVatAmount: 21,
            netAmount: 100,
            vatAmount: 21,
            grossAmount: 121,
        },
    ],
});
```

#### Upgrading from 1.4.1 or earlier

- An invoice in a foreign currency with an `exchangeRate` or `*Currency` amounts now needs a `referenceCurrencyCode`,
  and throws a `KeezValidationError` without one. TypeScript does not report this, because the fields are optional.
- A RON invoice with an `exchangeRate` and a `unitPriceCurrency` now needs `referenceCurrencyCode` as well.
- Review the foreign currency invoices you created without a `referenceCurrencyCode`, with any version: Keez billed
  their plain amounts in `currencyCode`. If those were RON figures, a 100 EUR invoice was issued as 482 EUR.

### Creating an invoice (v1 -- single item, legacy)

```ts
import { PaymentType } from 'keez-invoicing';

const invoiceId = await keezApi.invoices.create({
    series: 'INV',
    currencyCode: 'RON',
    unitPrice: 400,
    vatPercent: 19,
    originalNetAmount: 400,
    originalVatAmount: 76,
    netAmount: 400,
    vatAmount: 76,
    grossAmount: 476,
    itemId: 'KEEZ_ITEM_ID',
    partner: {
        isLegalPerson: false,
        partnerName: 'John Doe',
        countryCode: 'RO',
        countryName: 'Romania',
        countyCode: 'RO-B',
        countyName: 'Bucuresti',
        cityName: 'Sector 1',
        addressDetails: 'Str. Comerciala nr. 4',
    },
    paymentType: PaymentType.BANK_TRANSFER,
});
```

### Getting all invoices with filtering

```ts
// Get all invoices
const invoices = await keezApi.invoices.getAll();
console.log(`Total invoices: ${invoices.recordsCount}`);

// Get invoices with filters
const filteredInvoices = await keezApi.invoices.getAll({
    status: 'Valid',
    fromDate: 20250101,
    toDate: 20251231,
    offset: 0,
    count: 50,
});
```

### Iterating over large lists

`invoices.getAll` and `items.getAll` return every record in one response when `count` is left out, which can be very large on old accounts. `iterate` reads the list page by page instead, and requests a page only when you reach it:

```ts
for await (const invoice of keezApi.invoices.iterate({
    status: 'Valid',
    order: [{ property: 'documentDate', direction: 'DESC' }, { property: 'series' }, { property: 'number' }],
    pageSize: 50,
})) {
    console.log(`${invoice.series}-${invoice.number}`);
}
```

- It takes the same filters as the list call, with `pageSize` (default 100) in place of `count`, which throws a `KeezValidationError`. `offset` sets where to start.
- Every page is a separate request, and Keez does not document how it sorts records with equal values. End `order` with properties that together are unique, such as `series` and `number`, so that no record moves to another page.
- Pages are read by position, so records created or deleted in the meantime can make it skip or repeat some. Collect the records first if you delete them or change what you filter or sort by.
- If `setLive` switches the environment after `iterate` was called, the next page throws a `KeezError`.
- An `AbortSignal` in the options cancels the page request in progress, or else the next one. Rows of a page already received are still returned.

### Getting invoice by ID

```ts
const invoice = await keezApi.invoices.getById('invoice-external-id');
console.log(`Invoice: ${invoice.series}-${invoice.number}`);
console.log(`Status: ${invoice.status}`);
// Plain amounts are in `currencyCode`; `*Currency` amounts, when present, in `referenceCurrencyCode`.
console.log(`Amount: ${invoice.grossAmount} ${invoice.currencyCode}`);
if (invoice.grossAmountCurrency !== undefined) {
    console.log(`Amount in the reference currency: ${invoice.grossAmountCurrency} ${invoice.referenceCurrencyCode}`);
}
```

### Sending invoice via email with CC/BCC

```ts
// Simple email
const result = await keezApi.invoices.sendEmail('client@example.com', 'invoice-external-id');

// With CC and BCC
const resultWithCc = await keezApi.invoices.sendEmail(
    {
        to: 'client@example.com',
        cc: ['accounting@example.com'],
        bcc: ['archive@example.com'],
    },
    'invoice-external-id'
);
```

### Working with items

```ts
import { KeezApi, ItemCategory, MeasureUnit } from 'keez-invoicing';

// Create an item
const itemId = await keezApi.items.create({
    name: 'Consulting Service',
    currencyCode: 'RON',
    categoryExternalId: ItemCategory.MISCSRV,
    measureUnitId: MeasureUnit.PIECE,
});

// Get all items
const items = await keezApi.items.getAll({ isActive: true });

// Get item by ID
const item = await keezApi.items.getById(itemId);

// Partially update an item
await keezApi.items.patch(itemId, { name: 'Senior Consulting Service' });
```

### Using resource-scoped sub-clients

```ts
import { ItemCategory, MeasureUnit } from 'keez-invoicing';

// Invoices
const invoices = await keezApi.invoices.getAll({ status: 'Valid' });
const invoice = await keezApi.invoices.getById('invoice-external-id');
await keezApi.invoices.validate('invoice-external-id');
await keezApi.invoices.submitEfactura('invoice-external-id');
const pdf = await keezApi.invoices.downloadPdf('invoice-external-id');

// Items
const allItems = await keezApi.items.getAll();
const newItemId = await keezApi.items.create({
    name: 'Widget',
    currencyCode: 'RON',
    categoryExternalId: ItemCategory.GOODS_NONFOOD,
    measureUnitId: MeasureUnit.PIECE,
});
await keezApi.items.patch(newItemId, { code: 'WDG-001' });

// Nomenclatures
const measureUnits = await keezApi.nomenclature.measureUnits();
const paymentTypes = await keezApi.nomenclature.paymentTypes();
```

### Invoice lifecycle operations

```ts
import fs from 'node:fs';

// Validate an invoice
await keezApi.invoices.validate('invoice-external-id');

// Submit to eFactura (Romanian electronic invoicing)
const uploadIndex = await keezApi.invoices.submitEfactura('invoice-external-id');

// Download invoice PDF
const pdfBuffer = await keezApi.invoices.downloadPdf('invoice-external-id');
fs.writeFileSync('invoice.pdf', pdfBuffer);

// Download it with the file name sent by Keez, which can be missing
const { fileName, data } = await keezApi.invoices.downloadPdfFile('invoice-external-id');
fs.writeFileSync(fileName ?? 'invoice.pdf', data);

// Cancel an invoice
await keezApi.invoices.cancel('invoice-external-id');

// Delete an invoice
await keezApi.invoices.delete('invoice-external-id');
```

### Error handling

```ts
import { KeezAuthError, KeezApiError, KeezError, KeezNetworkError } from 'keez-invoicing';

try {
    const invoices = await keezApi.invoices.getAll();
} catch (error) {
    if (error instanceof KeezAuthError) {
        console.error('Authentication failed:', error.message);
    } else if (error instanceof KeezNetworkError) {
        // Checked before KeezApiError, which it extends. A write may have been applied.
        console.error('No complete response from Keez:', error.operation, error.message);
    } else if (error instanceof KeezApiError) {
        console.error('API error:', error.message, 'Status:', error.statusCode, 'Keez error ID:', error.errorId);
    } else if (error instanceof KeezError) {
        // The call was refused before it was sent, e.g. a currency amount is missing.
        console.error('Invalid request:', error.message);
    } else {
        throw error;
    }
}
```

## Upgrading from 1.x

Version 2.0.0 has breaking changes. Three of them need a check of your data, not only of your code:

1. **The API secret in errors.** Up to and including 1.4.1, a thrown error contained your API secret or the bearer token.
   If you logged these errors or sent them to a service such as Sentry, check whether the secret was exposed, and
   replace it if it was. See [Error Classes](#error-classes).
2. **Foreign currency invoices.** Keez billed the plain amounts of an invoice in its `currencyCode`. If you sent RON
   amounts there for an invoice in another currency, without a `referenceCurrencyCode`, the invoice was issued for the
   wrong total. Review those invoices. See [Foreign currency invoices](#foreign-currency-invoices).
3. **Measure units.** Every `MeasureUnit` value except `PIECE` pointed at another unit in Keez. Review the items and
   invoices created with them. See [MeasureUnit Enum](#measureunit-enum).

Then change your code:

| If you use | Do this | Details |
|------------|---------|---------|
| `MeasureUnit` | Replace `PACK` and `SERVICE`, which are removed, and any stored numeric ID that came from the old enum | [MeasureUnit Enum](#measureunit-enum) |
| `PaymentType.MEAL_VOUCHER` | Use another payment type; Keez does not have this one | [PaymentType Enum](#paymenttype-enum) |
| Items | Rename the fields to the Keez names and add the fields that are now required | [CreateItemRequest](#createitemrequest) |
| List filters | Check the result of filtered calls: Keez now applies the filters, which it used to ignore. `status` only accepts `'Valid'`, `'Draft'` or `'Canceled'` | [InvoiceFilterParams](#invoicefilterparams) |
| `Partner` | Extend `LegalPartner` or `NaturalPartner` instead of `Partner`, and remove an `externalId` that is not a Keez identifier | [Partner](#partner) |
| Foreign currency invoices | Put the foreign currency amounts in the plain fields, or set `referenceCurrencyCode` | [Foreign currency invoices](#foreign-currency-invoices) |
| `originalError` | Read `originalError.status` and `originalError.responseData`; it is no longer an axios error | [Error Classes](#error-classes) |
| `downloadInvoicePdf` | Catch the `KeezApiError` that is now thrown when Keez answers with something other than a PDF | [Error Classes](#error-classes) |
| Invalid input | Catch `KeezValidationError`: invalid constructor options, IDs, recipients and invoices are rejected before a request is sent | [Input validation](#input-validation) |
| Retries on HTTP 500 | Do not expect them. Keez uses this status for validation errors, so it is no longer retried | [Retry Behavior](#retry-behavior) |
| `ensureValidToken`, `getCommonParams` | Remove the calls; these internal methods are no longer in the types of `KeezApi` | [API Reference](#api-reference) |

The flat methods, such as `keezApi.getAllInvoices()`, keep working but are deprecated. Use the sub-clients, such as
`keezApi.invoices.getAll()`.

[CHANGELOG.md](https://github.com/TPN-Labs/keez-node/blob/main/CHANGELOG.md) has the complete list, with the pull request
of each change.

## Changelog

See [CHANGELOG.md](https://github.com/TPN-Labs/keez-node/blob/main/CHANGELOG.md).

## Contributing

Contributions, issues and feature requests are welcome!

### Tests

Running the tests requires Node.js 24.9 or newer, which is more than the package itself needs. With [nvm](https://github.com/nvm-sh/nvm), `nvm install` picks the version from `.nvmrc`:

```bash
nvm install
npm ci
npm test
```

Two more suites run against Keez staging and need `KEEZ_STAGING_APP_ID`, `KEEZ_STAGING_CLIENT_EID` and `KEEZ_STAGING_SECRET`:

| Command | What it does |
|---------|--------------|
| `npm run test:e2e` | Contract suite: creates its own items and invoices, then deactivates, cancels or deletes them. Fails when the fields of a response differ from `tests/fixtures/staging`. Sends one email, to `KEEZ_STAGING_EMAIL_TO` or a reserved `example.com` address. Not run in CI, so that the credentials do not have to be stored as repository secrets: run it before each release |
| `npm run test:e2e:record` | The same suite, but it rewrites `tests/fixtures/staging`. Commit the result after checking the diff |
| `npm run test:integration` | Read-only checks on the existing data of the account, which has to be varied. Not run in CI: a failure can print that data |

## License

Copyright 2023 - 2027 [TPN LABS](https://tpn-labs.com) - All rights reserved. This project is [BSD-3-Clause](LICENSE) licensed.

# Changelog

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Add user-visible changes under "Unreleased", and
rename that section to the new version when releasing. For versions before 1.3.0, see the
[GitHub releases](https://github.com/TPN-Labs/keez-node/releases).

## [Unreleased]

## [2.0.0] - 2026-12-22

This version has breaking changes, and three of them need a check of your data as well as of your code. Read
[Upgrading from 1.x](README.md#upgrading-from-1x) before you upgrade.

### Security

- Thrown errors no longer contain the API secret or the bearer token. If you logged errors of version 1.4.1 or earlier, or
  sent them to a service such as Sentry, check whether the secret was exposed ([#166](https://github.com/TPN-Labs/keez-node/pull/166)).
- Logging a client no longer prints the API secret or the token ([#186](https://github.com/TPN-Labs/keez-node/pull/186)),
  not even with `util.inspect(client, { showHidden: true })` ([#197](https://github.com/TPN-Labs/keez-node/pull/197)).
- IDs that could redirect a request to another resource are rejected ([#165](https://github.com/TPN-Labs/keez-node/pull/165)).

### Breaking changes

- `MeasureUnit`: every value except `PIECE` has a new number, because the old ones pointed at other units in Keez. `PACK`
  and `SERVICE` are removed. Review items and invoices created with the old values ([#155](https://github.com/TPN-Labs/keez-node/pull/155)).
- `PaymentType.MEAL_VOUCHER` is removed; Keez has no such payment type ([#162](https://github.com/TPN-Labs/keez-node/pull/162)).
- Item requests, responses and filters use the Keez field names, and `updateItem` requires `isActive` ([#156](https://github.com/TPN-Labs/keez-node/pull/156)).
- `InvoiceFilterParams.status` only accepts the statuses Keez has, instead of any `string` ([#159](https://github.com/TPN-Labs/keez-node/pull/159)).
- `Partner` is a union of `LegalPartner` and `NaturalPartner`, and more response fields are optional in the types
  ([#163](https://github.com/TPN-Labs/keez-node/pull/163), [#164](https://github.com/TPN-Labs/keez-node/pull/164)).
- `originalError` is no longer an axios error. Read `originalError.status` and `originalError.responseData` ([#166](https://github.com/TPN-Labs/keez-node/pull/166)).
- An invoice with a `referenceCurrencyCode` that lacks the exchange rate or the `*Currency` amounts throws an error
  ([#158](https://github.com/TPN-Labs/keez-node/pull/158)).
- An invoice in a foreign currency with an `exchangeRate` other than 1 or `*Currency` amounts, but without a
  `referenceCurrencyCode` that names a second currency, throws an error. Keez dropped the rate and those amounts and billed the plain amounts in
  the foreign currency, so 482 RON sent next to 100 EUR was issued as 482 EUR. Put the foreign currency amounts in the
  plain fields, or set `referenceCurrencyCode`. Review the invoices you created that way, with any version. See
  "Foreign currency invoices" in the README ([#197](https://github.com/TPN-Labs/keez-node/pull/197)).
- `downloadInvoicePdf` throws a `KeezApiError` when Keez answers with something other than a PDF ([#178](https://github.com/TPN-Labs/keez-node/pull/178)).
- Invalid constructor options, IDs, recipients and invoices are rejected before a request is sent ([#172](https://github.com/TPN-Labs/keez-node/pull/172), [#180](https://github.com/TPN-Labs/keez-node/pull/180)).
- The internal methods `ensureValidToken` and `getCommonParams` are removed from the types of `KeezApi` ([#186](https://github.com/TPN-Labs/keez-node/pull/186)).
- HTTP 500 responses are no longer retried, because Keez uses them for validation errors ([#170](https://github.com/TPN-Labs/keez-node/pull/170)).

### Added

- `invoices.iterate()` and `items.iterate()` read lists page by page ([#182](https://github.com/TPN-Labs/keez-node/pull/182)).
- `nomenclature.measureUnits()` and `nomenclature.paymentTypes()` ([#176](https://github.com/TPN-Labs/keez-node/pull/176)).
- `downloadInvoicePdfFile` returns the PDF with its file name ([#178](https://github.com/TPN-Labs/keez-node/pull/178)).
- `createItemWithId` and `ItemCategory` ([#156](https://github.com/TPN-Labs/keez-node/pull/156)).
- `number`, `storno` and `supplierLocation` on v2 invoices ([#179](https://github.com/TPN-Labs/keez-node/pull/179)), and global discounts ([#157](https://github.com/TPN-Labs/keez-node/pull/157)).
- `timeoutMs`, `retryBaseDelayMs` and `retryMaxDelayMs` options, and an `AbortSignal` on every call ([#181](https://github.com/TPN-Labs/keez-node/pull/181)).
- `KeezNetworkError`, `KeezValidationError`, and the Keez error fields on `KeezApiError` ([#177](https://github.com/TPN-Labs/keez-node/pull/177), [#180](https://github.com/TPN-Labs/keez-node/pull/180)).
- `InvoiceClient`, `ItemClient` and `NomenclatureClient` types ([#186](https://github.com/TPN-Labs/keez-node/pull/186)).
- An `order` option on the list calls ([#159](https://github.com/TPN-Labs/keez-node/pull/159)).

### Changed

- Retries honour `Retry-After` and use a random delay with an upper limit ([#181](https://github.com/TPN-Labs/keez-node/pull/181)).
- Amounts of v1 invoices are rounded to 2 decimals, like those of v2 invoices, and an amount that is not a number is
  rejected ([#187](https://github.com/TPN-Labs/keez-node/pull/187)).
- `package.json` states the supported Node.js versions: 18 or newer ([#183](https://github.com/TPN-Labs/keez-node/pull/183)).
- The flat methods, such as `keezApi.getAllInvoices()`, are deprecated but keep working. Use the sub-clients, such as
  `keezApi.invoices.getAll()` ([#186](https://github.com/TPN-Labs/keez-node/pull/186)).
- The package no longer contains source maps; they pointed to source files that are not published ([#185](https://github.com/TPN-Labs/keez-node/pull/185)).

### Fixed

- List filters were ignored by Keez ([#159](https://github.com/TPN-Labs/keez-node/pull/159)).
- v1 invoices in a foreign currency repeated the RON amounts as currency amounts ([#158](https://github.com/TPN-Labs/keez-node/pull/158)).
- An invoice in a foreign currency with amounts in that currency only no longer needs an `exchangeRate` ([#197](https://github.com/TPN-Labs/keez-node/pull/197)).
- The unit tests no longer fail when `HTTPS_PROXY` or `HTTP_PROXY` is set ([#197](https://github.com/TPN-Labs/keez-node/pull/197)).
- `SECURITY.md` says how to report a vulnerability, instead of the GitHub template text ([#197](https://github.com/TPN-Labs/keez-node/pull/197)).
- v2 invoices lacked the mandatory header totals ([#157](https://github.com/TPN-Labs/keez-node/pull/157)).
- Partner fields were dropped when sending and reading invoices ([#154](https://github.com/TPN-Labs/keez-node/pull/154), [#164](https://github.com/TPN-Labs/keez-node/pull/164)), as were other fields on reads ([#161](https://github.com/TPN-Labs/keez-node/pull/161), [#163](https://github.com/TPN-Labs/keez-node/pull/163)).
- `setLive` could leave a token of the other environment in use ([#169](https://github.com/TPN-Labs/keez-node/pull/169)).
- The token request is retried on transient failures ([#173](https://github.com/TPN-Labs/keez-node/pull/173)), its response is validated ([#174](https://github.com/TPN-Labs/keez-node/pull/174)), and a call that gets a 401
  is repeated once with a new token ([#171](https://github.com/TPN-Labs/keez-node/pull/171)).
- Error messages show the reasons Keez gives ([#167](https://github.com/TPN-Labs/keez-node/pull/167), [#175](https://github.com/TPN-Labs/keez-node/pull/175)).

## [1.4.1] - 2026-11-10

- Dependency maintenance, no code changes.

## [1.4.0] - 2026-08-03

### Added

- `retryNonIdempotentRequests` constructor option.

### Changed

- POST and PATCH requests are no longer retried on 5xx responses or network errors, unless
  `retryNonIdempotentRequests` is set.

### Fixed

- `import { KeezApi } from 'keez-invoicing'` failed in ESM projects.
- The retry log message showed the default number of retries instead of the configured one.

## [1.3.0] - 2026-02-10

See the [release notes](https://github.com/TPN-Labs/keez-node/releases/tag/v1.3.0).

[Unreleased]: https://github.com/TPN-Labs/keez-node/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/TPN-Labs/keez-node/compare/v1.4.1...v2.0.0
[1.4.1]: https://github.com/TPN-Labs/keez-node/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/TPN-Labs/keez-node/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/TPN-Labs/keez-node/compare/v1.2.0...v1.3.0

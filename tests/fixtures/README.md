# Test fixtures

| Location | Origin |
|----------|--------|
| `invoice-*.json` | Fields of real staging responses, with invented values |
| `keez-docs/` | Request bodies copied from the [Keez API examples](https://app.keez.ro/help/api/examples.html), one file per page. The item ID is replaced by `ITEM_EXTERNAL_ID` |
| `staging/` | Responses recorded by the staging contract suite. Never edit them by hand: run `npm run test:e2e:record` |

This repository is public. The recorder keeps only the values that the suite sent itself and replaces every other text,
but read the diff before you commit recorded files.

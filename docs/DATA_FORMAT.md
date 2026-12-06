# Data formats and library API

## CSV 1: valuations

```csv
date,value,external_flow,benchmark_index
2026-01-01,100.00,0,100
2026-01-02,160.00,50.00,105
2026-01-03,151.00,-25.00,110
```

`date` is an ISO date, unique and strictly ascending. At least two and at most 10,000 observations. `value` is positive INR including cash. `external_flow` follows the documented period-end convention; opening flow must be zero. `benchmark_index` is positive, or blank for unavailable. Headers are required even if the entire benchmark column is blank. All intervening external flows must be accounted for.

## CSV 2: positions

```csv
source,symbol,isin,quantity,price
internal,RELIANCE,INE002A01018,10,3000.00
internal,INR,,121000.00,1
broker,RELIANCE,INE002A01018,9,3000.00
broker,INR,,121000.00,1
```

Both sources are required, with at most one row per identity/source and at most 10,000 combined rows. Quantities allow six decimal places for equity units. `INR` represents cash: quantity is the INR balance, at most two decimal places, and price must be `1`. It may be negative. Equity short quantities are unsupported. `price` is positive INR or blank (unknown). An ISIN is preferable; if absent, matching uses the exact uppercase symbol. There is no automatic exchange instrument lookup.

Each file is capped at 2 MB. Quoted CSV, escaped quotes, CRLF and UTF-8 BOM are supported. Currency symbols, thousands separators, ambiguous dates and scientific notation are rejected for monetary/quantity fields. Unknown columns are not retained in normalized reports. Duplicate identities are rejected rather than silently netted.

## JSON source dataset

See [the full synthetic dataset](../examples/india-demo.json). Required top-level fields are `schemaVersion:1`, `portfolio`, `valuations`, and `positions`. Rows use the CSV column names. Monetary decimal strings are preferred.

Portfolio metadata: `id`, `name`, `currency:'INR'`, `positionsAsOf` matching the final valuation, optional `synthetic` boolean and optional `benchmarkName`. Dates are supported from 1970 through 2100. Source dataset JSON and exported evidence report JSON have different shapes: pass the original source dataset to `analyze`/CLI, not a report object.

## Public ESM API

| Export                                                  | Contract                                                                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `analyze(raw)`                                          | Validate and normalize source dataset; return `{data,reconciliation,performance}` without mutation       |
| `normalizeDataset(raw)`                                 | Whitelist and normalize the source into integer monetary/quantity fields                                 |
| `datasetFromCSVs(valuationsCSV,positionsCSV,metadata?)` | Parse source CSVs into a raw dataset; defaults to private local-import metadata; validates via `analyze` |
| `reconcile(normalized)`                                 | Compute source comparisons; accepts normalized data, not raw CSV rows                                    |
| `performance(normalized)`                               | Compute linked returns, XIRR, benchmark and sampled drawdown                                             |
| `createReport(raw,reviews?)`                            | Async full report with SHA-256 input fingerprint and validated review notes                              |
| `fingerprint(value)`                                    | Async SHA-256 canonical JSON fingerprint, browser WebCrypto or Node fallback                             |
| `xirr([{date,amountPaise}])`                            | Return `{rate,reason}`; rate null when unsupported/unavailable                                           |
| `decimal(value,scale=2)`                                | Exact decimal-to-safe-integer conversion                                                                 |
| `positionValue(normalizedPosition)`                     | Rounded marked value in paise, or null for missing mark                                                  |
| `parseCSV(text)` / `csvExport(rows,headers)`            | Bounded CSV parsing and spreadsheet-formula-safe export                                                  |

A review note is `{issueId,note,reviewedAt}`. It must reference a current exception; duplicates and unknown IDs fail. Note text is 3–1000 characters. Timestamps are generation metadata, not an authenticated signature. Raw unknown fields are not retained. Use separate handling for personally identifiable or account information; the template deliberately requires none.

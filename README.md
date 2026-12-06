<div align="center">
<img src="demo/mark.svg" width="64" alt="Malkari Portfolio Ledger">

# Malkari Portfolio Ledger

**Every number. An explanation.**

An original, local-first portfolio reconciliation and performance workbench for Indian-market records.

[**Open workbench**](https://malkarisreenivasulu.github.io/malkari-portfolio-ledger/) · [Usage guide](docs/USAGE.md) · [Calculation methodology](docs/METHODOLOGY.md) · [Release downloads](https://github.com/malkarisreenivasulu/malkari-portfolio-ledger/releases)

![Actual portfolio operations workspace using synthetic Indian records](docs/screenshots/overview.png)

</div>

## From two records to one explainable workpaper

Import internal and broker holdings, inspect differences, reproduce cash-flow-adjusted returns, then export a client review workpaper with the source data and calculation evidence attached.

**The key interaction: inspect the number.** A reconciliation break opens its two source records. A return opens its opening value, closing value, external flow, formula and CSV row. Review notes explain exceptions while keeping source differences visible.

This v0.1 developer preview implements one complete workflow: **CSV import → holdings/cash reconciliation → performance evidence → printable report and JSON snapshot**. It is not a complete PMS accounting system, audited return service, SEBI filing tool or compliance certification. Fees, corporate actions and transaction processing are future modules, not implied capabilities.

## What works

| Module         | Implemented behavior                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| Local imports  | Two documented CSV schemas; atomic validation; INR, positive valuations and explicit positions date                 |
| Reconciliation | ISIN/symbol matching; quantity, cash, missing-record, mark and closing-total exceptions                             |
| Precision      | Integer paise, quantities to six decimals, explicit rounding, safe-integer bounds                                   |
| Performance    | Linked period-end-flow returns, bounded investor XIRR, benchmark rebasing, sampled drawdown and capital bridge      |
| Evidence       | Source row numbers, calculation explanations, manual review notes that do not resolve source differences            |
| Reports        | Print/save-PDF layout and JSON workpaper with normalized inputs, calculations, review notes and SHA-256 fingerprint |
| Interface      | Overview, reconciliation filters, performance ledger, report studio, methodology, mobile layout                     |
| Developer use  | Shared dependency-free ESM core, Node CLI, automated financial and browser checks                                   |

Public examples are **synthetic Indian equity portfolios**, with RELIANCE, HDFCBANK, INFY, TCS, SBIN and ITC identities. Their marks, quantities, cash, returns and benchmark levels are illustrative, not actual market history or client records. No broker credentials or real client data are required.

## Try locally

Requires Node.js 22+ to run checks/build, and Python 3 for the optional static server.

```sh
git clone https://github.com/malkarisreenivasulu/malkari-portfolio-ledger.git
cd malkari-portfolio-ledger
npm ci
npm test
npm run build
npm start
```

Open `http://localhost:4180`. A prebuilt release ZIP also works without Node: extract, enter its directory and run `python3 -m http.server 4180`.

The app processes CSV files and review notes in browser memory. Nothing is uploaded or stored automatically; reload/closing discards your changes. Export before leaving. The public site downloads its own static assets and synthetic fixture; imports do not make network requests. For sensitive records, use a local checkout. There is no account, analytics script, AI API, live broker connection or order execution.

## Use the calculation library

```js
import { readFile } from "node:fs/promises";
import { analyze, createReport } from "./src/index.js";

const source = JSON.parse(await readFile("examples/india-demo.json", "utf8"));
const { performance, reconciliation } = analyze(source);
console.log(performance.twr); // linked period return, not annualised
console.log(reconciliation.issues); // source records remain intact
const report = await createReport(source);
console.log(report.sourceFingerprint);
```

Or use the CLI:

```sh
node src/cli.js examples/india-demo.json
node src/cli.js --csv examples/valuations.csv examples/positions.csv --out /tmp/portfolio-workpaper.json
```

Output files use exclusive creation and will not overwrite an existing report. The package is not published to the npm registry. You can install the release tarball locally or consume the source module. [API and data format](docs/DATA_FORMAT.md).

## Actual application captures

| Reconciliation inbox                                                                                     | Performance evidence                                                          |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![Reconciliation differences, source identities and manual reviews](docs/screenshots/reconciliation.png) | ![Performance curve and calculation ledger](docs/screenshots/performance.png) |

[Client report](docs/screenshots/client-report.png) · [Mobile view](docs/screenshots/mobile.png). Screenshots are generated from the running synthetic demo by the browser tests.

## Calculation boundary

Every external flow must be represented at a supplied valuation boundary and is treated as **period-end**. The linked return formula is `(closing − flow) / previous closing − 1`, geometrically chained. These assumptions cannot be inferred from arbitrary monthly statements. Supply appropriate boundary valuations; no interpolation or guessed timing is performed.

XIRR uses investor cash flows and Actual/365, and refuses non-conventional sign patterns rather than choosing an arbitrary root. Return values use floating-point math; monetary ledgers use integer paise. Drawdown is observed only at the supplied dates. Returns inherit the supplied valuation’s treatment of fees, tax and corporate actions; no net-of-fee certification is asserted. [Full methodology and independent references](docs/METHODOLOGY.md).

The regulatory reporting context is described by [SEBI’s portfolio-manager master circular of 16 July 2025](https://www.sebi.gov.in/legal/master-circulars/jul-2025/master-circular-for-portfolio-managers_95347.html). This workbench does not implement or certify those requirements; applicable later notices and professional review remain separate.

## Verify and contribute

```sh
npm test
npm run build
npx playwright install chromium webkit
npm run test:browser
# macOS/Linux:
PLAYWRIGHT_BROWSER=webkit npm run test:browser
npm run scan
```

CI checks the deterministic core on Linux/macOS/Windows and the browser workflow in Chromium/WebKit. Tests cover hand-calculated returns, XIRR, invalid inputs, absent marks, identity matching, rounding, source immutability, fingerprints, local imports, review behavior, downloads, print action and responsive layout. Browser checks use emulation; no exhaustive physical-device or accessibility certification is claimed.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Roadmap](docs/ROADMAP.md). MIT © 2026 Sreenivasulu Malkari. Data licenses and exchange/broker trademarks have separate rights. No affiliation is implied.

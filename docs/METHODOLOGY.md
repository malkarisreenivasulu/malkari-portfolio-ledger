# Calculation contracts · end-of-period-flow-v1

## Scope

This is an INR, long-equity-and-cash, snapshot-based workbench. It does not reconstruct holdings from transactions, accrue dividends/fees/taxes, adjust corporate actions, net lots, value derivatives or process broker orders. Cash can be negative; negative equity positions are rejected. Positive closing valuations and positive flow-adjusted interval endpoints are required.

## Monetary precision

Prices, cash, closing values and external flows are parsed as plain decimals to **integer paise**. More than two fractional monetary digits are rejected. Equity quantities accept six fractional digits, stored as integer millionths. A position’s marked value is `quantityMicros × pricePaise / 1,000,000`, calculated with BigInt and rounded to nearest paise, halves away from zero. Public result objects use safe integers; oversized values fail explicitly. Returns and XIRR use IEEE-754 floating-point arithmetic and are not ledger amounts.

## Reconciliation

Instrument identity is ISIN when present; otherwise exact uppercase symbol. INR cash has a separate identity. There must be at most one identity per source; source must be `internal` or `broker`. ISIN syntax is checked, not checksum validity or instrument-master accuracy. Equal ISINs can match different symbol aliases. Incorrect ISINs and inconsistent identifiers remain an upstream data responsibility.

For each identity, exception priority is: missing source record; quantity/cash mismatch; missing mark; mark difference. There is one primary exception per identity. All original normalized fields remain inspectable. Quantity and mark tolerances are zero. No missing quantity or price is imputed. A missing counterpart produces an unknown marked difference, not a confirmed zero position.

Source totals sum supplied marked positions and INR cash. A missing mark makes that source total unavailable. A missing counterpart in the other source does not change the arithmetic total of records that were actually supplied. Completeness of either book is not certified. The internal marked total is compared with the final valuation when all internal marks are available.

Internal minus broker marked value can combine quantity and price differences. It is not automatically a cash loss, trade P&L, tax liability or settlement claim. Review notes do not change records, tolerances or exception status.

## Linked period returns

Let `V[t]` be the supplied closing valuation, including all portfolio assets and cash. Let `F[t]` be an external flow at the **end** of the interval, positive for client contribution and negative for withdrawal:

```
r[t] = (V[t] − F[t]) / V[t−1] − 1
I[0] = 1
I[t] = I[t−1] × (1 + r[t])
Linked period return = I[last] − 1
```

Every external flow must be represented at a valuation boundary. For intraperiod flows, supply additional properly valued boundary records or use a different independently validated method. This implementation does not approximate unknown flow timing and is not Modified Dietz. The first row is an opening valuation and requires zero flow. Dividends retained within the portfolio and trades between assets are not external client flows. Users must classify records correctly.

Hand fixture: opening ₹100; close ₹160 after a ₹50 end-period contribution gives `(160−50)/100−1 = 10%`. Next close ₹151 after a ₹25 withdrawal gives `(151−(−25))/160−1 = 10%`. Linked return is `1.1 × 1.1−1 = 21%`. Net contribution is ₹25; gain is ₹151−₹100−₹25 = ₹26.

**Capital bridge:** closing valuation − opening valuation − net external contributions. This is a gain residual under the supplied records, not transaction-level attribution. Fee/tax/corporate-action treatment is inherited from the valuations; no gross/net basis is independently verified.

## Investor XIRR

Cash flows from the investor perspective are opening valuation negative, contributions negative, withdrawals positive and terminal valuation positive. Same-date flows are combined. XIRR solves:

```
sum(CF[t] / (1+r) ^ ((date[t] − firstDate)/365 days)) = 0
```

Dates are UTC calendar dates; the day-count convention is Actual/365. Bisection uses up to 200 iterations, lower bound −0.999999 and an exponentially expanded upper bound below roughly 2.1 million. A result is annualised even for a short reporting period and should not be confused with the linked period return.

At least two distinct non-zero dated flows are required. After date netting, only conventional investor patterns (negative entries followed by positive entries, exactly one sign change) are solved. Other patterns return unavailable because uniqueness is not established. Roots outside the supported bracket are unavailable. It does not select a convenient root from a multi-root problem.

## Benchmark and drawdown

The supplied benchmark must have a positive level on every valuation date to calculate comparison. Its rebased index is `B[t]/B[0]`; benchmark return is `B[last]/B[0]−1`. No price-to-total-return conversion or missing-date interpolation is performed. Fixture levels are illustrative, not actual Nifty or other index history.

Drawdown is `I[t] / max(I[0..t]) − 1`, using the flow-adjusted index. Reported maximum drawdown is the lowest observed value. Monthly/sparse snapshots can conceal larger intraperiod losses. Chart observations are spaced evenly; displayed dates, not point distance, determine elapsed time. No volatility, VaR, liquidity or mandate-risk model is included in v0.1.

## Provenance and exports

CSV row numbers include the header. Normalization whitelists known source fields. The report hashes canonical normalized input JSON with SHA-256: object keys are sorted; array order remains meaningful. The hash excludes generation timestamp and review notes. It detects input changes; it does not authenticate sources, establish completeness, provide a digital signature or constitute an immutable audit trail.

Evidence JSON includes engine/methodology versions, source fingerprint, inputs, reconciliation, performance, notes and explicit limitations. Reports remain exceptions-present even after all exceptions have review notes. Existing CLI output files are never overwritten. Browser persistence, immutable storage and report re-import are outside this release.

## Primary references

- [GIPS Standards Handbook for Firms](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/) discusses valuation frequency, external cash flows and performance methodology. No GIPS compliance is asserted.
- [SEBI Master Circular for Portfolio Managers, 16 July 2025](https://www.sebi.gov.in/legal/master-circulars/jul-2025/master-circular-for-portfolio-managers_95347.html) provides regulatory context. This code does not implement the entire circular or assess later amendments.

These are original implementation contracts with documented limitations, not a claim of certified accounting or regulatory correctness.

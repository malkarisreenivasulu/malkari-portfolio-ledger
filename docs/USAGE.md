# Usage guide

## Explore the synthetic Indian portfolio

1. Open the workbench. The **Synthetic demo** badge identifies illustrative records as of 30 June 2026. These are not current market prices or real client data.
2. In **Overview**, inspect the closing valuation, linked return, net contributions, holdings allocation and exception inbox. The growth chart rebases portfolio and supplied benchmark to 100; the x-axis shows supplied dates, spaced evenly by observation.
3. Open **Reconciliation**. The fixture deliberately includes a RELIANCE quantity break, missing INFY broker record, TCS mark difference, cash mismatch and an ITC broker record absent internally.
4. Click **Inspect**. Read the original normalized source rows and rule. Amounts ending in `Paise` are integer paise; quantities ending in `Micros` use millionths. Missing source rows stay absent, not confirmed zero holdings.
5. Add a review note. The exception remains; **Reviewed · persists** is not reconciliation clearance. Use **Not reviewed** to find the remainder.
6. Open **Performance**, then **Explain** on an interval. Reproduce the formula using the displayed previous valuation, closing valuation and period-end external flow.
7. Open **Client report**. Inspect the capital bridge, closing internal holdings, exceptions and review notes. Download **Evidence JSON** or select **Print / save PDF** in your browser.

## Import your own records

Prepare the [two documented CSV formats](DATA_FORMAT.md). Both holdings sources must refer to the same positions date as the final valuation. Internal marked holdings plus cash should reconcile to that valuation. Every external contribution/withdrawal must be included at a supplied valuation boundary; the engine cannot detect omitted flows by itself.

Choose **Import data**, provide a portfolio label and positions date, then select the valuations and positions files. Each file is capped at 2 MB and each dataset at 10,000 rows. Validation is atomic: an invalid import leaves the current dataset and review notes intact. A successful import replaces them and switches the badge to **Local import · in memory**.

Prices and valuation amounts use plain INR decimals with at most two fractional digits. Do not include currency symbols, commas, scientific notation or ambiguous dates. Consolidate duplicate instrument rows upstream; this release does not net tax lots or multiple broker accounts.

A benchmark is optional, but any missing level makes the entire comparison unavailable. Supply a consistent return basis and dates. The software cannot establish whether an uploaded price index is a total-return index or whether it is an appropriate mandate benchmark.

## Preserve your work

The workbench does not use localStorage, a database or cloud persistence. Reloading, resetting the demo, importing another dataset or closing the tab discards in-memory review notes. Export an evidence JSON snapshot before leaving. Keep exported files under your own access controls. They contain holdings and review text.

The fingerprint identifies normalized input data only. It does not authenticate who supplied the data, sign the report or prove that the history is immutable. Keep successive exported files in your own reviewed versioning process. JSON workpaper re-import is not implemented in the browser; the source dataset JSON can be supplied to the CLI/library.

The printable document is a research review workpaper. It does not replace a PMS client statement, audited performance record, fee invoice, regulatory submission or legal review. Review notes do not automatically approve exceptions.

## Common problems

| Message or result            | What to check                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| Opening valuation has a flow | The first row is an opening capital base. Move later contributions to their correct boundary rows.      |
| Positions date mismatch      | Both holdings snapshots and final valuation must use the declared as-of date.                           |
| Duplicate identity           | Consolidate per-source instrument rows; ISIN is preferred over symbol.                                  |
| Internal total unavailable   | A supplied internal holding lacks its mark. Do not substitute a broker price silently.                  |
| XIRR unavailable             | Check sign patterns, dated flows and the supported rate bracket. A forced root would be misleading.     |
| Apparent high return         | Verify all flows, price adjustments, charges and dates. The engine cannot validate source completeness. |
| No detected breaks           | Only the implemented comparisons passed. It does not prove completeness, custody, audit or compliance.  |

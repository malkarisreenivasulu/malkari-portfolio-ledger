import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  decimal,
  isoDate,
  parseCSV,
  datasetFromCSVs,
  normalizeDataset,
  positionValue,
  analyze,
  xirr,
  fingerprint,
  createReport,
  csvExport,
} from "../src/index.js";
const fixture = JSON.parse(
    readFileSync(new URL("../examples/india-demo.json", import.meta.url)),
  ),
  clone = () => structuredClone(fixture),
  near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
function simple() {
  return {
    schemaVersion: 1,
    portfolio: {
      id: "test",
      name: "Fixture",
      currency: "INR",
      synthetic: true,
      positionsAsOf: "2026-01-03",
    },
    valuations: [
      {
        date: "2026-01-01",
        value: "100",
        external_flow: "0",
        benchmark_index: "100",
      },
      {
        date: "2026-01-02",
        value: "160",
        external_flow: "50",
        benchmark_index: "105",
      },
      {
        date: "2026-01-03",
        value: "151",
        external_flow: "-25",
        benchmark_index: "110",
      },
    ],
    positions: [
      {
        source: "internal",
        symbol: "INR",
        isin: "",
        quantity: "151",
        price: "1",
      },
      {
        source: "broker",
        symbol: "INR",
        isin: "",
        quantity: "151",
        price: "1",
      },
    ],
  };
}
test("money uses exact paise and rejects precision loss, exponents and unsafe values", () => {
  assert.equal(decimal("100.01"), 10001);
  assert.equal(decimal("-0.05"), -5);
  assert.equal(decimal("1.123456", 6), 1123456);
  for (const v of [
    "1.001",
    "1e3",
    "1,000",
    "NaN",
    "9007199254740992",
    true,
    null,
  ])
    assert.throws(() => decimal(v));
});
test("ISO dates reject rollover, duplicate order and mismatched positions date", () => {
  for (const d of ["2026-02-30", "26-01-01", "2026-13-01"])
    assert.throws(() => isoDate(d));
  const f = clone();
  f.valuations[1].date = f.valuations[0].date;
  assert.throws(() => analyze(f));
  const g = clone();
  g.portfolio.positionsAsOf = "2026-06-29";
  assert.throws(() => analyze(g));
});
test("CSV quoted fields, CRLF, escaped quotes, BOM and negative paths", () => {
  assert.deepEqual(parseCSV('\uFEFFa,b\r\n"x,y","z""q"\r\n'), [
    { a: "x,y", b: 'z"q' },
  ]);
  for (const s of ["a,a\n1,2", "a,b\n1", 'a\n"unclosed', 'a\n"x"q'])
    assert.throws(() => parseCSV(s));
});
test("shared sample CSV and JSON calculate identically with preserved source rows", () => {
  const from = datasetFromCSVs(
    readFileSync(
      new URL("../examples/valuations.csv", import.meta.url),
      "utf8",
    ),
    readFileSync(new URL("../examples/positions.csv", import.meta.url), "utf8"),
  );
  const a = analyze(from),
    b = analyze(clone());
  assert.deepEqual(a.performance, b.performance);
  assert.equal(a.data.positions[0].row, 2);
});
test("sample detects quantity, missing records, cash and marks separately", () => {
  const r = analyze(clone()).reconciliation;
  assert.equal(r.issues.length, 5);
  assert.deepEqual(
    new Set(r.issues.map((i) => i.code)),
    new Set([
      "quantity-mismatch",
      "missing-broker",
      "missing-internal",
      "cash-mismatch",
      "mark-difference",
    ]),
  );
  assert.equal(r.internalTotal, 1306000000);
  assert.equal(
    r.issues.find((i) => i.code === "cash-mismatch").valueDifference,
    50000,
  );
});
test("hand-computed return fixture removes end-period deposits and withdrawals", () => {
  const p = analyze(simple()).performance;
  near(p.evidence[1].periodReturn, 0.1);
  near(p.evidence[2].periodReturn, 0.1);
  near(p.twr, 0.21);
  assert.equal(p.netFlows, 2500);
  assert.equal(p.gain, 2600);
  near(p.benchmarkReturn, 0.1);
});
test("drawdown uses linked wealth, not deposited capital; sparse observations explicit", () => {
  const f = simple();
  f.valuations[1].value = "150";
  f.valuations[2].value = "110";
  const p = analyze(f).performance;
  near(p.maxDrawdown, -0.1);
  near(p.evidence[1].index, 1);
});
test("XIRR annualisation matches a one-year hand fixture including exact upper root", () => {
  near(
    xirr([
      { date: "2025-01-01", amountPaise: -10000 },
      { date: "2026-01-01", amountPaise: 11000 },
    ]).rate,
    0.1,
  );
  near(
    xirr([
      { date: "2025-01-01", amountPaise: -10000 },
      { date: "2026-01-01", amountPaise: 20000 },
    ]).rate,
    1,
  );
});
test("XIRR nets same-date records, refuses ambiguous patterns and insufficient dates", () => {
  assert.equal(
    xirr([
      { date: "2026-01-01", amountPaise: -10000 },
      { date: "2026-01-01", amountPaise: 11000 },
    ]).rate,
    null,
  );
  assert.equal(
    xirr([
      { date: "2024-01-01", amountPaise: -10000 },
      { date: "2025-01-01", amountPaise: 23000 },
      { date: "2026-01-01", amountPaise: -13200 },
    ]).rate,
    null,
  );
  near(
    xirr([
      { date: "2025-01-01", amountPaise: -10000 },
      { date: "2026-01-01", amountPaise: 12000 },
      { date: "2026-01-01", amountPaise: -1000 },
    ]).rate,
    0.1,
  );
});
test("missing benchmark or marks remain unavailable without invented values", () => {
  const f = clone();
  f.valuations[2].benchmark_index = "";
  f.positions[0].price = "";
  const r = analyze(f);
  assert.equal(r.performance.benchmarkReturn, null);
  assert.equal(r.reconciliation.internalTotal, null);
  assert.equal(r.reconciliation.holdings[0].internalValue, null);
});
test("duplicate identities, short equities, malformed ISIN and non-INR reject", () => {
  for (const mutate of [
    (f) => f.positions.push({ ...f.positions[0] }),
    (f) => (f.positions[0].quantity = "-1"),
    (f) => (f.positions[0].isin = "bad"),
    (f) => (f.portfolio.currency = "USD"),
  ]) {
    const f = clone();
    mutate(f);
    assert.throws(() => analyze(f));
  }
});
test("ISIN joins different symbol aliases and preserves original labels", () => {
  const f = simple();
  f.positions = [
    {
      source: "internal",
      symbol: "ABC",
      isin: "INE002A01018",
      quantity: "1",
      price: "151",
    },
    {
      source: "broker",
      symbol: "ALIAS",
      isin: "INE002A01018",
      quantity: "1",
      price: "151",
    },
  ];
  assert.equal(analyze(f).reconciliation.issues.length, 0);
});
test("fractional marked positions round half away from zero, enforce safe precision", () => {
  assert.equal(positionValue({ quantityMicros: 500000, pricePaise: 101 }), 51);
  assert.equal(
    positionValue({ quantityMicros: -500000, pricePaise: 101 }),
    -51,
  );
  assert.throws(() =>
    positionValue({
      quantityMicros: Number.MAX_SAFE_INTEGER,
      pricePaise: Number.MAX_SAFE_INTEGER,
    }),
  );
});
test("valuation bridge mismatch is a separate source exception", () => {
  const f = simple();
  f.positions[0].quantity = "152";
  const r = analyze(f).reconciliation;
  assert.ok(r.issues.some((i) => i.code === "valuation-mismatch"));
});
test("opening flows, invalid benchmark, zero valuation and impossible adjusted value reject", () => {
  for (const mutate of [
    (f) => (f.valuations[0].external_flow = "1"),
    (f) => (f.valuations[1].benchmark_index = "NaN"),
    (f) => (f.valuations[1].value = "0"),
    (f) => (f.valuations[1].external_flow = "20000000"),
  ]) {
    const f = clone();
    mutate(f);
    assert.throws(() => analyze(f));
  }
});
test("analysis is detached and never mutates raw source records", () => {
  const f = clone(),
    before = JSON.stringify(f),
    a = analyze(f);
  a.data.positions[0].symbol = "CHANGED";
  assert.equal(JSON.stringify(f), before);
  assert.equal(analyze(f).data.positions[0].symbol, "RELIANCE");
});
test("fingerprints ignore object-key order and change with source values", async () => {
  assert.equal(
    await fingerprint({ b: 2, a: 1 }),
    await fingerprint({ a: 1, b: 2 }),
  );
  assert.notEqual(await fingerprint({ a: 1 }), await fingerprint({ a: 2 }));
});
test("review notes preserve source exception status and whitelist report fields", async () => {
  const f = clone(),
    r = await createReport(f, [
      {
        issueId: "cash:INR",
        note: "Checked source cash balance; pending reconciliation.",
        reviewedAt: "2026-12-06T00:00:00Z",
        password: "should-not-export",
      },
    ]);
  assert.equal(r.status, "exceptions-present");
  assert.equal(r.reconciliation.issues.length, 5);
  assert.equal(r.reviews.length, 1);
  assert.ok(!JSON.stringify(r).includes("should-not-export"));
  assert.equal(r.sourceFingerprint, await fingerprint(normalizeDataset(f)));
  await assert.rejects(() =>
    createReport(f, [
      { issueId: "fake", note: "abc", reviewedAt: "2026-12-06" },
    ]),
  );
});
test("CSV exports protect spreadsheet formula cells and escape quotes", () => {
  const s = csvExport([{ note: '=HYPERLINK("bad")' }], ["note"]);
  assert.ok(s.includes("'=HYPERLINK"));
  assert.ok(s.includes('""bad""'));
});
test("absent source rows do not fabricate zero quantity or marked differences", () => {
  const r = analyze(clone()).reconciliation.issues.find(
    (i) => i.code === "missing-broker",
  );
  assert.equal(r.broker, null);
  assert.equal(r.brokerValue, null);
  assert.equal(r.quantityDifference, null);
  assert.equal(r.valueDifference, null);
});
test("flow-adjusted monetary endpoints cannot exceed safe precision", () => {
  const f = simple();
  f.valuations[1].value = "90071992547409.91";
  f.valuations[1].external_flow = "-1";
  assert.throws(() => analyze(f));
});
test("JSON benchmark and identity types cannot coerce booleans or zero into valid data", () => {
  const f = clone();
  f.valuations[1].benchmark_index = true;
  assert.throws(() => analyze(f));
  const g = clone();
  g.positions[0].isin = 0;
  assert.throws(() => analyze(g));
});

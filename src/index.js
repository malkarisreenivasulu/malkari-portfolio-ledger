/** Original deterministic accounting helpers. No network, execution or implicit persistence. */
export const VERSION = "0.1.0";
const MAX = Number.MAX_SAFE_INTEGER,
  DAY = 86400000;
function assert(ok, message) {
  if (!ok) throw new TypeError(message);
}
function integer(n, message = "Amount exceeds safe integer precision") {
  assert(Number.isSafeInteger(n), message);
  return n;
}
function text(v, name, max = 120) {
  assert(
    typeof v === "string" && v.trim().length > 0 && v.length <= max,
    `Invalid ${name}`,
  );
  return v.trim();
}
export function decimal(value, scale = 2) {
  assert(["string", "number"].includes(typeof value), "Expected decimal text");
  const s = String(value);
  assert(
    new RegExp(`^-?\\d+(?:\\.\\d{1,${scale}})?$`).test(s),
    `Expected decimal with at most ${scale} fractional digits`,
  );
  const negative = s.startsWith("-"),
    [whole, fraction = ""] = s.replace(/^-/, "").split("."),
    v =
      BigInt(whole) * 10n ** BigInt(scale) +
      BigInt(fraction.padEnd(scale, "0"));
  assert(v <= BigInt(MAX), "Decimal exceeds safe precision");
  return Number(negative ? -v : v);
}
export function isoDate(value) {
  assert(
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value),
    "Use ISO date YYYY-MM-DD",
  );
  const ms = Date.parse(value + "T00:00:00Z");
  assert(
    Number.isFinite(ms) &&
      new Date(ms).toISOString().slice(0, 10) === value &&
      value >= "1970-01-01" &&
      value <= "2100-12-31",
    "Invalid or unsupported date",
  );
  return value;
}
/** RFC-style quoted CSV, bounded to 2 MB / 10k rows. No network or locale guessing. */
export function parseCSV(input) {
  assert(
    typeof input === "string" && input.length <= 2_000_000,
    "CSV exceeds 2 MB",
  );
  input = input.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i <= input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === undefined) throw new TypeError("Unclosed CSV quote");
      if (c === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += c;
      continue;
    }
    if (c === '"') {
      assert(!field && !closed, "Unexpected CSV quote");
      quoted = true;
      continue;
    }
    if (c === "," || c === "\n" || c === "\r" || c === undefined) {
      row.push(field);
      field = "";
      closed = false;
      if (c !== ",") {
        if (row.some((v) => v !== "")) rows.push(row);
        row = [];
        if (c === "\r" && input[i + 1] === "\n") i++;
      }
      assert(rows.length <= 10001, "Too many CSV rows");
      continue;
    }
    assert(!closed, "Characters after closing CSV quote");
    field += c;
  }
  assert(rows.length > 0, "Empty CSV");
  const headers = rows.shift().map((s) => s.trim());
  assert(
    headers.every(Boolean) && new Set(headers).size === headers.length,
    "Duplicate or empty CSV headers",
  );
  return rows.map((r, i) => {
    assert(
      r.length === headers.length,
      `CSV row ${i + 2} has wrong field count`,
    );
    return Object.fromEntries(headers.map((h, j) => [h, r[j].trim()]));
  });
}
export function datasetFromCSVs(valuationsCSV, positionsCSV, metadata = {}) {
  const values = parseCSV(valuationsCSV),
    positions = parseCSV(positionsCSV);
  assert(values.length > 0, "No valuations");
  const required = (rows, fields) =>
    assert(
      rows.every((r) => fields.every((k) => Object.hasOwn(r, k))),
      `Required columns: ${fields.join(", ")}`,
    );
  required(values, ["date", "value", "external_flow", "benchmark_index"]);
  required(positions, ["source", "symbol", "isin", "quantity", "price"]);
  return {
    schemaVersion: 1,
    portfolio: {
      id: "local-import",
      name: "Imported portfolio",
      currency: "INR",
      synthetic: false,
      ...metadata,
      positionsAsOf: metadata.positionsAsOf ?? values.at(-1).date,
    },
    valuations: values,
    positions,
  };
}
export function normalizeDataset(raw) {
  assert(raw && raw.schemaVersion === 1, "Unsupported dataset schema");
  const p = raw.portfolio;
  assert(p && p.currency === "INR", "This release supports INR only");
  const portfolio = {
    id: text(p.id, "portfolio ID", 80),
    name: text(p.name, "portfolio name"),
    currency: "INR",
    synthetic: p.synthetic === true,
    positionsAsOf: isoDate(p.positionsAsOf),
    benchmarkName:
      typeof p.benchmarkName === "string"
        ? text(p.benchmarkName, "benchmark name")
        : "User-supplied benchmark index",
  };
  assert(
    Array.isArray(raw.valuations) &&
      raw.valuations.length >= 2 &&
      raw.valuations.length <= 10000,
    "Supply 2–10000 valuations",
  );
  const valuations = raw.valuations.map((r, i) => {
    assert(
      r.benchmark_index == null ||
        ["string", "number"].includes(typeof r.benchmark_index),
      "Benchmark must be numeric text or a number",
    );
    const v = {
      row: i + 2,
      date: isoDate(r.date),
      valuePaise: decimal(r.value),
      flowPaise: decimal(r.external_flow),
      benchmark:
        r.benchmark_index === "" ||
        r.benchmark_index === undefined ||
        r.benchmark_index === null
          ? null
          : Number(r.benchmark_index),
    };
    assert(v.valuePaise > 0, "Valuations must be positive");
    assert(
      v.benchmark === null || (Number.isFinite(v.benchmark) && v.benchmark > 0),
      "Benchmark indices must be positive",
    );
    return v;
  });
  assert(
    valuations[0].flowPaise === 0,
    "Opening valuation must have zero external_flow",
  );
  assert(
    valuations.every((r, i) => i === 0 || r.date > valuations[i - 1].date),
    "Valuation dates must be unique and ascending",
  );
  assert(
    portfolio.positionsAsOf === valuations.at(-1).date,
    "Positions date must equal final valuation date",
  );
  const seen = new Set();
  assert(
    Array.isArray(raw.positions) &&
      raw.positions.length > 0 &&
      raw.positions.length <= 10000,
    "Supply 1–10000 positions",
  );
  const positions = raw.positions.map((r, i) => {
    assert(
      ["internal", "broker"].includes(r.source),
      "Position source must be internal or broker",
    );
    const symbol = text(r.symbol, "symbol", 32);
    assert(/^[A-Z0-9&._ -]+$/.test(symbol), "Use uppercase instrument symbols");
    const isin =
      r.isin === undefined || r.isin === null || r.isin === ""
        ? ""
        : text(r.isin, "ISIN", 12);
    assert(
      !isin || /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin),
      "Invalid ISIN syntax",
    );
    assert(symbol !== "INR" || !isin, "Cash must not have an ISIN");
    const quantityMicros = decimal(r.quantity, 6),
      pricePaise =
        r.price === "" || r.price === undefined || r.price === null
          ? null
          : decimal(r.price);
    assert(
      symbol === "INR" || quantityMicros >= 0,
      "Short positions are outside this release",
    );
    assert(pricePaise === null || pricePaise > 0, "Prices must be positive");
    assert(
      symbol !== "INR" || pricePaise === 100,
      "INR cash must have price 1",
    );
    if (symbol === "INR") decimal(r.quantity);
    const key =
      symbol === "INR"
        ? "cash:INR"
        : isin
          ? "isin:" + isin
          : "symbol:" + symbol;
    assert(
      !seen.has(r.source + ":" + key),
      "Duplicate position identity per source",
    );
    seen.add(r.source + ":" + key);
    return {
      row: i + 2,
      source: r.source,
      symbol,
      isin,
      key,
      quantityMicros,
      pricePaise,
    };
  });
  assert(
    positions.some((p) => p.source === "internal") &&
      positions.some((p) => p.source === "broker"),
    "Supply both internal and broker position records",
  );
  return { schemaVersion: 1, portfolio, valuations, positions };
}
export function positionValue(position) {
  if (position.pricePaise === null) return null;
  const product = BigInt(position.quantityMicros) * BigInt(position.pricePaise),
    sign = product < 0n ? -1n : 1n,
    v = sign * ((sign * product + 500000n) / 1000000n);
  assert(
    v <= BigInt(MAX) && v >= BigInt(-MAX),
    "Position value exceeds safe precision",
  );
  return Number(v);
}
export function reconcile(data) {
  const groups = new Map();
  for (const p of data.positions) {
    const g = groups.get(p.key) ?? {};
    g[p.source] = p;
    groups.set(p.key, g);
  }
  const issues = [],
    holdings = [];
  let internalTotal = 0,
    brokerTotal = 0,
    internalComplete = true,
    brokerComplete = true;
  for (const [key, g] of groups) {
    const a = g.internal,
      b = g.broker,
      av = a ? positionValue(a) : null,
      bv = b ? positionValue(b) : null;
    internalComplete &&= !a || av !== null;
    brokerComplete &&= !b || bv !== null;
    if (av !== null) internalTotal = integer(internalTotal + av);
    if (bv !== null) brokerTotal = integer(brokerTotal + bv);
    const symbol = (a ?? b).symbol,
      quantityDifference =
        !a || !b ? null : integer(a.quantityMicros - b.quantityMicros),
      difference = av === null || bv === null ? null : integer(av - bv);
    const row = {
      id: key,
      symbol,
      isin: (a ?? b).isin,
      internal: a ?? null,
      broker: b ?? null,
      internalValue: av,
      brokerValue: bv,
      quantityDifference,
      valueDifference: difference,
    };
    holdings.push(row);
    let code = !a
      ? "missing-internal"
      : !b
        ? "missing-broker"
        : quantityDifference !== 0
          ? symbol === "INR"
            ? "cash-mismatch"
            : "quantity-mismatch"
          : a.pricePaise === null || b.pricePaise === null
            ? "missing-price"
            : a.pricePaise !== b.pricePaise
              ? "mark-difference"
              : null;
    if (code)
      issues.push({
        ...row,
        code,
        severity:
          code === "mark-difference" || code === "missing-price"
            ? "review"
            : "break",
        rule:
          !a || !b
            ? "A record is absent from one source. Absence is not interpreted as a confirmed zero holding."
            : quantityDifference !== 0
              ? "Internal quantity minus broker quantity must equal zero."
              : "Equal quantities require supplied, consistent valuation marks.",
      });
  }
  if (internalComplete && internalTotal !== data.valuations.at(-1).valuePaise)
    issues.push({
      id: "valuation-total",
      symbol: "TOTAL",
      code: "valuation-mismatch",
      severity: "break",
      internalValue: internalTotal,
      brokerValue: data.valuations.at(-1).valuePaise,
      valueDifference: integer(
        internalTotal - data.valuations.at(-1).valuePaise,
      ),
      rule: "Internal marked holdings plus cash must equal the closing portfolio valuation.",
    });
  return {
    holdings,
    issues,
    internalTotal: internalComplete ? internalTotal : null,
    brokerTotal: brokerComplete ? brokerTotal : null,
    internalComplete,
    brokerComplete,
  };
}
export function xirr(cashflows) {
  const map = new Map();
  for (const f of cashflows) {
    const date = isoDate(f.date),
      amount = integer(f.amountPaise);
    map.set(date, integer((map.get(date) ?? 0) + amount));
  }
  const flows = [...map]
    .sort(([a], [b]) => a.localeCompare(b))
    .filter(([, a]) => a !== 0);
  if (flows.length < 2)
    return {
      rate: null,
      reason: "At least two dated non-zero cash flows are needed",
    };
  const signs = flows.map(([, v]) => Math.sign(v)),
    changes = signs.slice(1).filter((s, i) => s !== signs[i]).length;
  if (changes !== 1 || signs[0] !== -1 || signs.at(-1) !== 1)
    return {
      rate: null,
      reason:
        "Non-conventional cash flows; a unique investor XIRR is not established",
    };
  const start = Date.parse(flows[0][0]),
    terms = flows.map(([d, a]) => [
      (Date.parse(d) - start) / DAY / 365,
      a / 100,
    ]);
  const npv = (r) =>
    terms.reduce((s, [t, a]) => s + a * Math.exp(-t * Math.log1p(r)), 0);
  let lo = -0.999999,
    hi = 1;
  while (npv(hi) > 0 && hi < 1e6) hi = hi * 2 + 1;
  if (!(npv(lo) >= 0 && npv(hi) <= 0))
    return { rate: null, reason: "No root inside the supported rate bracket" };
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return { rate: (lo + hi) / 2, reason: null };
}
export function performance(data) {
  const rows = data.valuations;
  let index = 1,
    peak = 1,
    maxDrawdown = 0,
    flows = 0;
  const completeBenchmark = rows.every((r) => r.benchmark !== null);
  const evidence = rows.map((v, i) => {
    let periodReturn = null;
    if (i) {
      const previous = rows[i - 1];
      assert(
        integer(v.valuePaise - v.flowPaise) > 0,
        "Flow-adjusted closing valuation must be positive",
      );
      periodReturn = (v.valuePaise - v.flowPaise) / previous.valuePaise - 1;
      index *= 1 + periodReturn;
      assert(Number.isFinite(index) && index > 0, "Return index overflow");
      flows = integer(flows + v.flowPaise);
    }
    peak = Math.max(peak, index);
    const drawdown = index / peak - 1;
    maxDrawdown = Math.min(maxDrawdown, drawdown);
    return {
      ...v,
      previousValuePaise: i ? rows[i - 1].valuePaise : null,
      periodReturn,
      index,
      drawdown,
      benchmarkIndex: completeBenchmark
        ? v.benchmark / rows[0].benchmark
        : null,
    };
  });
  const cashflows = [
      { date: rows[0].date, amountPaise: -rows[0].valuePaise },
      ...rows
        .slice(1)
        .map((r) => ({ date: r.date, amountPaise: -r.flowPaise })),
      { date: rows.at(-1).date, amountPaise: rows.at(-1).valuePaise },
    ],
    irr = xirr(cashflows);
  return {
    openingValue: rows[0].valuePaise,
    closingValue: rows.at(-1).valuePaise,
    netFlows: flows,
    gain: integer(integer(rows.at(-1).valuePaise - rows[0].valuePaise) - flows),
    twr: index - 1,
    xirr: irr.rate,
    xirrReason: irr.reason,
    maxDrawdown,
    benchmarkReturn: completeBenchmark
      ? rows.at(-1).benchmark / rows[0].benchmark - 1
      : null,
    evidence,
    cashflows,
    from: rows[0].date,
    to: rows.at(-1).date,
  };
}
export function analyze(raw) {
  const data = normalizeDataset(raw);
  return {
    data,
    reconciliation: reconcile(data),
    performance: performance(data),
  };
}
export function canonicalJSON(value) {
  if (Array.isArray(value))
    return "[" + value.map(canonicalJSON).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonicalJSON(value[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export async function fingerprint(value) {
  const crypto = globalThis.crypto ?? (await import("node:crypto")).webcrypto;
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonicalJSON(value)),
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export async function createReport(raw, reviews = []) {
  const result = analyze(raw);
  assert(Array.isArray(reviews), "Invalid reviews");
  const ids = new Set(result.reconciliation.issues.map((i) => i.id)),
    seen = new Set();
  const notes = reviews.map((r) => {
    assert(
      ids.has(r.issueId) && !seen.has(r.issueId),
      "Unknown or duplicate review issue",
    );
    seen.add(r.issueId);
    assert(
      typeof r.note === "string" &&
        r.note.trim().length >= 3 &&
        r.note.length <= 1000,
      "Review note requires 3–1000 characters",
    );
    assert(
      typeof r.reviewedAt === "string" &&
        Number.isFinite(Date.parse(r.reviewedAt)),
      "Invalid review timestamp",
    );
    return {
      issueId: r.issueId,
      note: r.note.trim(),
      reviewedAt: r.reviewedAt,
    };
  });
  return {
    schemaVersion: 1,
    engineVersion: VERSION,
    generatedAt: new Date().toISOString(),
    sourceFingerprint: await fingerprint(result.data),
    methodology: "end-of-period-flow-v1",
    status: result.reconciliation.issues.length
      ? "exceptions-present"
      : "no-detected-breaks",
    reviews: notes,
    ...result,
    limitations: [
      "Synthetic fixtures are not market prices.",
      "All external flows must be included at valuation boundaries and treated as period-end.",
      "Return basis follows supplied valuations; fee deduction and corporate actions are not independently verified.",
      "Drawdown is observed only at supplied valuation dates.",
      "Reviewing an exception does not resolve the source difference.",
      "Fingerprint identifies inputs; it is not a signature or tamper-proof audit log.",
      "Not a regulatory filing, compliance certification or investment recommendation.",
    ],
  };
}
export function csvExport(rows, headers) {
  const escape = (v) => {
    let s = String(v ?? "");
    if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return [
    headers.map(escape).join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(",")),
  ].join("\r\n");
}

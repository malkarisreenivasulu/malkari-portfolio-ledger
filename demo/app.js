import {
  analyze,
  createReport,
  datasetFromCSVs,
  csvExport,
  VERSION,
} from "./src/index.js";
const $ = (s) => document.querySelector(s),
  h = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const money = (n) =>
    n === null || n === undefined
      ? "Unavailable"
      : new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 2,
        }).format(n / 100),
  compact = (n) =>
    n === null
      ? "Unavailable"
      : Math.abs(n) >= 1e9
        ? "₹" + (n / 1e9).toFixed(2) + " Cr"
        : Math.abs(n) >= 1e7
          ? "₹" + (n / 1e7).toFixed(2) + " L"
          : money(n),
  pct = (n) =>
    n === null
      ? "Unavailable"
      : (n >= 0 ? "+" : "") + (n * 100).toFixed(2) + "%",
  qty = (n) =>
    n === null || n === undefined
      ? "Absent"
      : (n / 1e6).toLocaleString("en-IN", { maximumFractionDigits: 6 }),
  date = (d) =>
    new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(d + "T00:00:00Z"));
const names = {
    overview: "Overview",
    reconciliation: "Reconciliation",
    performance: "Performance",
    report: "Client report",
    methodology: "Methodology",
  },
  labels = {
    "quantity-mismatch": "Quantity break",
    "cash-mismatch": "Cash difference",
    "missing-broker": "Missing at broker",
    "missing-internal": "Missing internally",
    "mark-difference": "Mark difference",
    "missing-price": "Missing mark",
    "valuation-mismatch": "Valuation total",
  };
let raw = await (await fetch("examples/india-demo.json")).json(),
  result = analyze(raw),
  reviews = [],
  page = "overview",
  filter = "all",
  report = null,
  reportGeneration = 0;
const fixture = structuredClone(raw);
let toastTimer;
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 3500);
}
function download(name, content, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function heading(title, subtitle) {
  return `<div class="page-heading"><div><span class="eyebrow">${h(result.data.portfolio.name.toUpperCase())}</span><h1>${h(title)}</h1><p class="subtitle">${h(subtitle)}</p></div><div class="asof">POSITION SNAPSHOT<strong>${date(result.performance.to)}</strong></div></div>`;
}
function metric(label, value, meta, color = "") {
  return `<div class="metric"><div class="metric-label">${h(label)}</div><div class="metric-value ${color}">${h(value)}</div><div class="metric-meta">${h(meta)}</div></div>`;
}
function chart() {
  const rows = result.performance.evidence,
    values = rows.flatMap((r) =>
      r.benchmarkIndex === null ? [r.index] : [r.index, r.benchmarkIndex],
    ),
    lo = Math.min(...values) * 0.97,
    hi = Math.max(...values) * 1.03,
    w = 760,
    ht = 240,
    x = (i) => 45 + (i / (rows.length - 1)) * 695,
    y = (v) => 200 - ((v - lo) / (hi - lo)) * 175,
    points = (key) => rows.map((r, i) => `${x(i)},${y(r[key])}`).join(" "),
    grid = Array.from({ length: 4 }, (_, i) => {
      const v = lo + ((hi - lo) * i) / 3;
      return `<line x1="45" y1="${y(v)}" x2="740" y2="${y(v)}" stroke="#ecf0f3"/><text x="5" y="${y(v) + 4}" fill="#97a5ae" font-size="10">${(v * 100).toFixed(0)}</text>`;
    }).join("");
  return `<svg class="curve" viewBox="0 0 ${w} ${ht}" role="img" aria-label="Flow-adjusted portfolio and illustrative benchmark growth, rebased to 100. Full source values are in the performance table."><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#198266" stop-opacity=".14"/><stop offset="1" stop-color="#198266" stop-opacity="0"/></linearGradient></defs>${grid}<polygon points="45,205 ${points("index")} 740,205" fill="url(#fill)"/>${result.performance.benchmarkReturn === null ? "" : `<polyline points="${points("benchmarkIndex")}" fill="none" stroke="#7c9ac0" stroke-width="2" stroke-dasharray="5 5"/>`}<polyline points="${points("index")}" fill="none" stroke="#188066" stroke-width="2.8"/>${rows.map((r, i) => `<circle cx="${x(i)}" cy="${y(r.index)}" r="3" fill="#fff" stroke="#188066" stroke-width="2"/><text x="${x(i)}" y="229" text-anchor="middle" fill="#8a9aa4" font-size="10">${h(new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(r.date + "T00:00:00Z")))}</text>`).join("")}</svg>`;
}
const colors = [
  "#247963",
  "#68a894",
  "#8aa4c5",
  "#acb7d0",
  "#d2b78f",
  "#c8d8df",
];
function allocation() {
  const holdings = result.reconciliation.holdings.filter(
      (p) => p.internal && p.internalValue !== null,
    ),
    total = result.reconciliation.internalTotal;
  if (total === null || total <= 0 || holdings.some((p) => p.internalValue < 0))
    return '<p class="subtle">Allocation unavailable: missing marks or negative cash require separate interpretation.</p>';
  return `<div class="allocation">${holdings.map((r, i) => `<span style="width:${(r.internalValue / total) * 100}%;background:${colors[i % colors.length]}"></span>`).join("")}</div><div class="allocation-list">${holdings.map((r, i) => `<div class="allocation-row"><i style="background:${colors[i % colors.length]}"></i><span>${h(r.symbol === "INR" ? "Cash" : r.symbol)}</span><b>${((r.internalValue / total) * 100).toFixed(1)}%</b></div>`).join("")}</div>`;
}
function security(r) {
  return `<span class="symbol"><i class="security-icon">${h(r.symbol.slice(0, 2))}</i>${h(r.symbol)}</span><span class="identifier">${h(r.isin || "Cash / supplied identity")}</span>`;
}
function issueRows(issues) {
  return issues
    .map(
      (r) =>
        `<tr><td>${security(r)}</td><td><span class="pill ${r.severity === "review" ? "review" : ""}">${h(labels[r.code])}</span></td><td class="numeric">${r.symbol === "TOTAL" ? money(r.internalValue) : qty(r.internal?.quantityMicros)}</td><td class="numeric">${r.symbol === "TOTAL" ? money(r.brokerValue) : qty(r.broker?.quantityMicros)}</td><td class="numeric ${r.valueDifference ? "negative" : ""}">${h(money(r.valueDifference))}</td><td>${reviews.some((n) => n.issueId === r.id) ? '<span class="pill neutral">Reviewed · persists</span>' : '<span class="subtle">Needs review</span>'}</td><td><button class="row-action" data-issue="${h(r.id)}">Inspect</button></td></tr>`,
    )
    .join("");
}
function issueTable(issues) {
  return `<div class="table-wrap"><table><thead><tr><th>Instrument / identity</th><th>Exception</th><th class="numeric">Internal qty / cash INR</th><th class="numeric">Broker qty / cash INR</th><th class="numeric">Marked difference</th><th>Review</th><th><span class="screen-reader">Evidence</span></th></tr></thead><tbody>${issueRows(issues)}</tbody></table>${!issues.length ? '<div class="empty">No exceptions in this view. This is not a compliance conclusion.</div>' : ""}</div>`;
}
function overview() {
  const p = result.performance,
    r = result.reconciliation;
  return (
    heading(
      "Every number. An explanation.",
      "Reconcile the records. Understand the returns. Keep the evidence.",
    ) +
    `<div class="metrics">${metric("Closing portfolio value", compact(p.closingValue), money(p.closingValue) + " · supplied valuation")}${metric("Linked period return", pct(p.twr), "Flow-adjusted · not annualised", p.twr < 0 ? "negative" : "positive")}${metric("Net external contributions", compact(p.netFlows), "Deposits less withdrawals · period total")}${metric("Reconciliation exceptions", String(r.issues.length), reviews.length + " reviewed · source differences remain", "negative")}</div><div class="grid-main"><section class="card"><div class="card-header"><div><h2>Performance, with context.</h2><div class="subtle">Growth of 100 · ${date(p.from)} – ${date(p.to)}</div></div><div class="legend"><span><i></i>Portfolio</span><span><i class="benchmark"></i>Supplied benchmark</span></div></div>${chart()}<div class="chart-footer"><span>External flows removed using period-end convention</span><button class="button link" data-nav="performance">Inspect calculations</button></div></section><section class="card"><div class="card-header"><div><h2>Where the capital sits</h2><div class="subtle">Internal marked holdings, including cash</div></div></div>${allocation()}<div class="proof">${r.internalTotal === p.closingValue ? "Internal marks reconcile to the closing valuation." : "Check internal marks against the closing valuation."}<br><span class="subtle">Broker reconciliation is assessed separately.</span></div></section></div><div class="notice amber strip"><span class="signal">≋</span><div class="text"><strong>${r.issues.length} source differences need an explanation.</strong><div>Missing holdings, quantity breaks, cash and valuation marks are kept distinct.</div></div><button class="button secondary" data-nav="reconciliation">Open reconciliation</button></div><section class="card"><div class="card-header"><div><h2>The exception inbox</h2><div class="subtle">Inspect source rows before recording a review note.</div></div><span class="pill neutral">READ-ONLY RECORDS</span></div>${issueTable(r.issues.slice(0, 4))}</section><div class="notice">${result.data.portfolio.synthetic ? "<strong>Synthetic Indian-market demonstration.</strong> All prices, returns, holdings and differences are illustrative." : "<strong>Local imported records.</strong> Verify data dates, marks and external-flow completeness."} This is a research workpaper, not a certified PMS statement.</div>`
  );
}
function reconciliation() {
  const issues = result.reconciliation.issues,
    filtered = issues.filter(
      (i) =>
        filter === "all" ||
        (filter === "unreviewed" && !reviews.some((n) => n.issueId === i.id)) ||
        (filter === "quantity" && i.code === "quantity-mismatch") ||
        (filter === "cash" && i.code === "cash-mismatch"),
    );
  return (
    heading(
      "One inbox. Both sides of the record.",
      "A review note explains an exception; it never erases the underlying difference.",
    ) +
    `<div class="metrics">${metric("Internal marked total", compact(result.reconciliation.internalTotal), "Includes INR cash; missing prices stay unknown")}${metric("Broker marked total", compact(result.reconciliation.brokerTotal), "Source marks retained without substitution")}${metric("Source exceptions", String(issues.length), "Zero quantity tolerance · no auto-resolution")}${metric("Reviewed exceptions", String(reviews.length), "Notes remain separate from source records")}</div><section class="card"><div class="toolbar"><div class="filters">${[
      ["all", "All exceptions"],
      ["unreviewed", "Not reviewed"],
      ["quantity", "Quantity"],
      ["cash", "Cash"],
    ]
      .map(
        ([key, label]) =>
          `<button class="${filter === key ? "selected" : ""}" data-filter="${key}">${label}</button>`,
      )
      .join(
        "",
      )}</div><button class="button secondary" id="export-breaks">Export exceptions CSV</button></div>${issueTable(filtered)}</section><div class="notice"><strong>Matching contract:</strong> ISIN where supplied; otherwise exact symbol. INR is a cash balance, not an equity holding. Market-value differences combine source quantities and marks; they are not automatically a financial loss.</div>`
  );
}
function performancePage() {
  const p = result.performance;
  return (
    heading(
      "Returns you can reproduce.",
      "Each interval links to its opening value, closing value and external flow.",
    ) +
    `<div class="metrics">${metric("Linked period return", pct(p.twr), "Geometric linking · period-end flows", p.twr < 0 ? "negative" : "positive")}${metric("Investor XIRR", pct(p.xirr), p.xirrReason || "Annualised · Actual/365 · investor perspective")}${metric("Observed max drawdown", pct(p.maxDrawdown), "Sampled return-index drawdown, not daily risk", "negative")}${metric("Gain after external flows", compact(p.gain), "Closing − opening − net contributions")}</div><section class="card"><div class="card-header"><div><h2>Flow-adjusted growth</h2><div class="subtle">Supplied benchmark: ${h(result.data.portfolio.benchmarkName)}</div></div><span class="pill review">BENCHMARK ${pct(p.benchmarkReturn)}</span></div>${chart()}</section><section class="card"><div class="card-header"><div><h2>The calculation ledger</h2><div class="subtle">Amounts in INR · positive flow = contribution · negative flow = withdrawal</div></div></div><div class="table-wrap"><table><thead><tr><th>Valuation date</th><th class="numeric">Closing value</th><th class="numeric">External flow</th><th class="numeric">Interval return</th><th class="numeric">Growth index</th><th></th></tr></thead><tbody>${p.evidence.map((v, i) => `<tr><td>${date(v.date)}</td><td class="numeric">${money(v.valuePaise)}</td><td class="numeric">${money(v.flowPaise)}</td><td class="numeric ${v.periodReturn < 0 ? "negative" : "positive"}">${i ? pct(v.periodReturn) : "Opening base"}</td><td class="numeric">${(v.index * 100).toFixed(4)}</td><td><button class="row-action" data-return="${i}">Explain</button></td></tr>`).join("")}</tbody></table></div></section><div class="notice amber">These results are valid only for the documented valuation-boundary cash-flow convention. Returns inherit the supplied valuation’s fee, tax and corporate-action treatment. Sparse valuations can hide deeper interim drawdowns.</div>`
  );
}
function reportPage() {
  const p = result.performance,
    r = result.reconciliation;
  return (
    heading(
      "A client workpaper, with its workings.",
      "Export the evidence snapshot, or print a clean report for manual review.",
    ) +
    `<div class="report-actions toolbar"><div class="subtle">Report state: ${r.issues.length ? "exceptions present" : "no detected breaks"} · ${reviews.length} review notes</div><div class="filters"><button id="download-report">Export evidence JSON</button><button id="print-report">Print / save PDF</button></div></div><article class="report-sheet" id="report-sheet"><div class="report-top"><div><img src="mark.svg" width="32" height="32" alt="Malkari"><span class="eyebrow"> MALKARI PORTFOLIO LEDGER</span><h2>Portfolio review workpaper</h2><p class="subtitle">${h(result.data.portfolio.name)}<br>${date(p.from)} – ${date(p.to)} · INR</p></div><div><span class="pill ${result.data.portfolio.synthetic ? "" : "review"}">${result.data.portfolio.synthetic ? "SYNTHETIC DEMO" : "LOCAL IMPORT"}</span><p class="subtle">Engine ${VERSION}<br>Period-end-flow methodology<br>Not a regulatory filing</p></div></div><section class="report-section"><div class="report-metrics"><div class="subtle">Closing valuation<strong>${money(p.closingValue)}</strong></div><div class="subtle">Linked period return<strong>${pct(p.twr)}</strong></div><div class="subtle">Investor XIRR · annualised<strong>${pct(p.xirr)}</strong></div></div></section>${chart()}<section class="report-section"><h3>Capital bridge</h3><div class="table-wrap"><table><tbody>${[
      ["Opening valuation", p.openingValue],
      ["Net external contributions", p.netFlows],
      ["Gain after external flows", p.gain],
      ["Closing valuation", p.closingValue],
    ]
      .map(
        ([l, v]) =>
          `<tr><td>${l}</td><td class="numeric">${money(v)}</td></tr>`,
      )
      .join(
        "",
      )}</tbody></table></div></section><section class="report-section"><h3>Closing internal holdings</h3><div class="table-wrap"><table><thead><tr><th>Security</th><th class="numeric">Quantity / INR cash</th><th class="numeric">Supplied mark</th><th class="numeric">Marked value</th></tr></thead><tbody>${r.holdings
      .filter((v) => v.internal)
      .map(
        (v) =>
          `<tr><td>${h(v.symbol)}</td><td class="numeric">${qty(v.internal.quantityMicros)}</td><td class="numeric">${money(v.internal.pricePaise)}</td><td class="numeric">${money(v.internalValue)}</td></tr>`,
      )
      .join(
        "",
      )}</tbody></table></div></section><section class="report-section"><h3>Reconciliation and review notes</h3><p class="subtle">${r.issues.length} exceptions remain in the records; ${reviews.length} have a review note.</p>${r.issues.map((i) => `<p class="subtle"><strong>${h(i.symbol)} · ${h(labels[i.code])}</strong> · marked difference ${money(i.valueDifference)}<br>${h(reviews.find((n) => n.issueId === i.id)?.note || "Not reviewed.")}</p>`).join("")}</section><div class="notice amber">${result.data.portfolio.synthetic ? "All figures are synthetic. " : ""}Source records and assumptions require manual verification. Returns inherit supplied fees and adjustments; drawdown is sampled. ${p.xirrReason ? h(p.xirrReason) + ". " : ""}This workpaper does not certify SEBI or GIPS compliance.</div><section class="report-section"><h3>Evidence fingerprint · SHA-256</h3><div class="hash" id="report-hash">Calculating normalized input fingerprint…</div><p class="subtle">Identifies the normalized input snapshot. Not a digital signature or immutable audit log. Export JSON for full source rows, calculations, review notes and limitations.</p></section></article>`
  );
}
function methodology() {
  return (
    heading(
      "The assumptions belong beside the numbers.",
      "Transparent contracts, conservative missing-data handling and an explicit release boundary.",
    ) +
    `<div class="method-grid"><section class="card"><h2>Linked period return</h2><p>Every external flow must occur at a supplied valuation boundary and is assumed to arrive at the end of that interval.</p><code>r[t] = (closing[t] − external_flow[t]) / closing[t−1] − 1<br>Linked return = product(1 + r[t]) − 1</code><p>No interpolation or guessed cash-flow timing. This is not Modified Dietz. If your records do not meet the convention, prepare boundary valuations before importing.</p></section><section class="card"><h2>Investor XIRR</h2><p>Opening value and contributions are investor outflows; withdrawals and terminal value are inflows. Same-date flows are netted.</p><code>sum(CF[t] / (1 + r)^(days[t] / 365)) = 0</code><p>Annualised Actual/365; bisection in a bounded bracket. Non-conventional sign patterns return unavailable instead of an arbitrary root.</p></section><section class="card"><h2>Reconciliation and precision</h2><ul><li>Integer paise; quantities to six decimal places.</li><li>ISIN identity, or exact symbol when absent.</li><li>One record per identity and source; no silent netting.</li><li>Missing marks stay unknown; missing records are flagged.</li><li>Fractional position marks round to nearest paise, halves away from zero.</li><li>Review notes do not alter or resolve records.</li></ul></section><section class="card"><h2>What v0.1 covers</h2><p>CSV import, holdings/cash reconciliation, return evidence and exportable workpapers. No live feeds, broker orders, fee engine, corporate-action processor, transaction accounting, taxation, multi-client account system or automated regulatory filing.</p><p>Files and notes live in memory until you export them. Reloading discards them. No AI model receives your records.</p></section><section class="card"><h2>Reading the benchmark</h2><p>The fixture is an illustrative Indian equity total-return index, not actual Nifty historical data. Imported benchmark levels must have a consistent basis, currency and valuation dates. Any absent level makes benchmark comparison unavailable.</p><p>Excess return, if calculated externally, must distinguish arithmetic difference from relative wealth. This release displays each return separately.</p></section><section class="card"><h2>References and further reading</h2><p>Calculation references inform the conventions; they do not confer certification.</p><p><a href="https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/">GIPS handbook: input data and methodology</a></p><p><a href="https://www.sebi.gov.in/legal/master-circulars/jul-2025/master-circular-for-portfolio-managers_95347.html">SEBI master circular, 16 July 2025</a></p><p><a href="docs/METHODOLOGY.md">Detailed calculation contracts</a> · <a href="docs/ROADMAP.md">Roadmap</a></p></section></div>`
  );
}
async function render() {
  page = location.hash.slice(1) || "overview";
  if (!names[page]) page = "overview";
  $("#page-label").textContent = names[page];
  document.title = names[page] + " · Malkari Portfolio Ledger";
  document.querySelectorAll("[data-page]").forEach((a) => {
    a.classList.toggle("active", a.dataset.page === page);
    if (a.dataset.page === page) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  $("#source-label").textContent = result.data.portfolio.synthetic
    ? "SYNTHETIC DEMO"
    : "LOCAL IMPORT · IN MEMORY";
  $("#source-label").classList.toggle(
    "private",
    !result.data.portfolio.synthetic,
  );
  $("#nav-count").textContent = result.reconciliation.issues.length;
  $("#content").innerHTML = {
    overview,
    reconciliation,
    performance: performancePage,
    report: reportPage,
    methodology,
  }[page]();
  if (page === "report") {
    const gen = ++reportGeneration;
    try {
      report = await createReport(raw, reviews);
      if (gen === reportGeneration && page === "report")
        $("#report-hash").textContent = report.sourceFingerprint;
    } catch (e) {
      toast(e.message);
    }
  }
}
function openIssue(id) {
  const issue = result.reconciliation.issues.find((i) => i.id === id);
  if (!issue) return;
  $("#evidence-title").textContent = issue.symbol + " · " + labels[issue.code];
  const existing = reviews.find((n) => n.issueId === id);
  $("#evidence-body").innerHTML =
    `<div class="notice amber">${h(issue.rule)}</div><div class="mini-stats"><div class="subtle">Marked value difference<strong>${money(issue.valueDifference)}</strong></div><div class="subtle">Source identity<strong>${h(issue.isin || issue.id)}</strong></div></div><div class="evidence-records"><div><h3>Internal record</h3><pre>${h(JSON.stringify(issue.code === "valuation-mismatch" ? { valuePaise: issue.internalValue, source: "Internal marked total" } : issue.internal, null, 2))}</pre></div><div><h3>${issue.code === "valuation-mismatch" ? "Closing valuation" : "Broker record"}</h3><pre>${h(JSON.stringify(issue.broker ?? (issue.code === "valuation-mismatch" ? { valuePaise: issue.brokerValue, source: "Final valuation row" } : null), null, 2))}</pre></div></div><p>Source row numbers refer to the imported CSV including its header. Amount fields use paise; quantity fields use millionths. A value difference may include a mark difference and is not automatically a realised loss.</p>${existing ? `<div class="review-note">${h(existing.note)}</div>` : ""}<form id="review-form"><label>Review note (does not resolve source records)<textarea id="review-note" minlength="3" maxlength="1000" required>${h(existing?.note || "")}</textarea></label><p id="review-error" class="error" role="alert"></p><button class="button primary" type="submit">Save review in memory</button></form>`;
  $("#review-form").onsubmit = (e) => {
    e.preventDefault();
    const note = $("#review-note").value.trim();
    if (note.length < 3) {
      $("#review-error").textContent =
        "Enter at least three non-space characters.";
      return;
    }
    reviews = reviews.filter((n) => n.issueId !== id);
    reviews.push({ issueId: id, note, reviewedAt: new Date().toISOString() });
    $("#evidence-dialog").close();
    render();
    toast("Review recorded. The source difference remains.");
  };
  $("#evidence-dialog").showModal();
}
function openReturn(i) {
  const row = result.performance.evidence[i];
  $("#evidence-title").textContent = date(row.date) + " · return evidence";
  $("#evidence-body").innerHTML =
    `<div class="notice">${i ? "Interval-end flow convention. Positive flow is a contribution." : "Opening base: no interval return is calculated."}</div><div class="mini-stats"><div class="subtle">Previous valuation<strong>${money(row.previousValuePaise)}</strong></div><div class="subtle">Closing valuation<strong>${money(row.valuePaise)}</strong></div><div class="subtle">External flow<strong>${money(row.flowPaise)}</strong></div></div><div class="proof">${i ? `(${money(row.valuePaise)} − ${money(row.flowPaise)}) / ${money(row.previousValuePaise)} − 1 = <strong>${pct(row.periodReturn)}</strong>` : "The opening valuation establishes index 100."}<code>Source: valuations CSV row ${row.row}<br>Linked index: ${(row.index * 100).toFixed(8)}<br>Drawdown from observed index peak: ${pct(row.drawdown)}</code></div><p>Linked return removes the specified external flow under the stated convention. All intervening flows must be represented; the engine cannot detect omitted cash flows from valuation rows alone.</p>`;
  $("#evidence-dialog").showModal();
}
$("#content").addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.nav) {
    location.hash = b.dataset.nav;
    return;
  }
  if (b.dataset.issue) {
    openIssue(b.dataset.issue);
    return;
  }
  if (b.dataset.return !== undefined) {
    openReturn(Number(b.dataset.return));
    return;
  }
  if (b.dataset.filter) {
    filter = b.dataset.filter;
    render();
    return;
  }
  if (b.id === "export-breaks") {
    download(
      "portfolio-exceptions.csv",
      csvExport(
        result.reconciliation.issues.map((i) => ({
          symbol: i.symbol,
          isin: i.isin ?? "",
          exception: i.code,
          marked_difference_paise: i.valueDifference ?? "unknown",
          review_note: reviews.find((n) => n.issueId === i.id)?.note ?? "",
        })),
        [
          "symbol",
          "isin",
          "exception",
          "marked_difference_paise",
          "review_note",
        ],
      ),
      "text/csv",
    );
  }
  if (b.id === "download-report") {
    try {
      download(
        "portfolio-evidence-" + result.performance.to + ".json",
        JSON.stringify(await createReport(raw, reviews), null, 2),
      );
      toast("Evidence snapshot exported locally.");
    } catch (e) {
      toast(e.message);
    }
  }
  if (b.id === "print-report") {
    await createReport(raw, reviews);
    window.print();
  }
});
$("#import-open").onclick = () => {
  $("#import-error").textContent = "";
  $("#import-dialog").showModal();
};
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => $("#" + b.dataset.close).close()));
$("#import-form").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const a = $("#valuations-file").files[0],
      b = $("#positions-file").files[0];
    if (!a || !b || a.size > 2_000_000 || b.size > 2_000_000)
      throw Error("Choose both CSVs, each at most 2 MB");
    const candidate = datasetFromCSVs(await a.text(), await b.text(), {
        name: $("#import-name").value,
        positionsAsOf: $("#import-date").value,
        synthetic: false,
      }),
      next = analyze(candidate);
    raw = candidate;
    result = next;
    reviews = [];
    filter = "all";
    $("#import-dialog").close();
    render();
    toast("Validated records loaded locally. Export before leaving.");
  } catch (e) {
    $("#import-error").textContent = e.message;
  }
};
$("#reset-demo").onclick = () => {
  raw = structuredClone(fixture);
  result = analyze(raw);
  reviews = [];
  filter = "all";
  render();
  toast("Synthetic demonstration restored.");
};
window.addEventListener("hashchange", () => {
  render();
  window.scrollTo(0, 0);
});
window.ledger = {
  get result() {
    return structuredClone(result);
  },
  get reviews() {
    return structuredClone(reviews);
  },
  report: () => createReport(raw, reviews),
};
render();

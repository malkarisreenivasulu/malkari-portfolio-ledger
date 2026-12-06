#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { analyze, createReport, datasetFromCSVs } from "./index.js";
try {
  const args = process.argv.slice(2);
  if (args[0] === "--help" || !args.length) {
    console.log(
      "portfolio-ledger DATASET.json [--out REPORT.json]\nportfolio-ledger --csv VALUATIONS.csv POSITIONS.csv [--out REPORT.json]\nReports are research workpapers, not regulatory filings. Inputs stay local.",
    );
    process.exit(0);
  }
  let raw;
  if (args[0] === "--csv") {
    if (!args[1] || !args[2])
      throw Error("Provide valuations and positions CSV files");
    raw = datasetFromCSVs(
      await readFile(args[1], "utf8"),
      await readFile(args[2], "utf8"),
    );
  } else raw = JSON.parse(await readFile(args[0], "utf8"));
  const result = analyze(raw),
    p = result.performance;
  console.log(
    JSON.stringify(
      {
        portfolio: result.data.portfolio.name,
        asOf: p.to,
        closingValueINR: p.closingValue / 100,
        twr: p.twr,
        xirr: p.xirr,
        exceptions: result.reconciliation.issues.length,
      },
      null,
      2,
    ),
  );
  const outIndex = args.indexOf("--out");
  if (outIndex >= 0) {
    if (!args[outIndex + 1]) throw Error("Provide output file");
    await writeFile(
      args[outIndex + 1],
      JSON.stringify(await createReport(raw), null, 2) + "\n",
      { flag: "wx" },
    );
    console.log("Report created; existing files are never overwritten.");
  }
} catch (error) {
  console.error("Ledger: " + error.message);
  process.exitCode = 1;
}

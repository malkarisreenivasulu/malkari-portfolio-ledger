import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
const skip = new Set([
  ".git",
  "node_modules",
  "dist",
  "private-data",
  "reports",
]);
let count = 0;
const hits = [];
for (const dir of ["."]) {
  function walk(d) {
    for (const n of readdirSync(d)) {
      if (skip.has(n) || /\.(png|zip|tgz)$/.test(n)) continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else {
        count++;
        const t = readFileSync(p, "utf8");
        if (
          /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b|\bAKIA[0-9A-Z]{16}\b/.test(
            t,
          )
        )
          hits.push(p);
      }
    }
  }
  walk(dir);
}
if (hits.length) {
  console.error(hits);
  process.exitCode = 1;
} else
  console.log(
    `No high-confidence credential patterns in ${count} source/docs files. Heuristic scan, not a security audit.`,
  );

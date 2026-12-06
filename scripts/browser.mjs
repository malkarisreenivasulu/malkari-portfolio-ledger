import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat, mkdir } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium, webkit } from "playwright";
const root = resolve("dist"),
  server = createServer(async (req, res) => {
    try {
      const path = resolve(
        root,
        "." + decodeURIComponent(new URL(req.url, "http://local").pathname),
      );
      if (path !== root && !path.startsWith(root + sep)) {
        res.writeHead(403).end();
        return;
      }
      const file = (await stat(path)).isDirectory()
        ? resolve(path, "index.html")
        : path;
      res.writeHead(200, {
        "Content-Type":
          {
            ".html": "text/html",
            ".js": "text/javascript",
            ".css": "text/css",
            ".svg": "image/svg+xml",
            ".json": "application/json",
            ".md": "text/plain",
            ".csv": "text/csv",
            ".png": "image/png",
          }[extname(file)] ?? "application/octet-stream",
      });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base =
    process.env.DEMO_URL ?? `http://127.0.0.1:${server.address().port}/`,
  engine = process.env.PLAYWRIGHT_BROWSER ?? "chromium";
let browser;
try {
  browser =
    engine === "webkit"
      ? await webkit.launch()
      : await chromium.launch({
          executablePath:
            process.env.CHROME_PATH ??
            (process.platform === "darwin"
              ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
              : undefined),
        });
  const page = await browser.newPage({
      viewport: { width: 1500, height: 1080 },
    }),
    errors = [],
    external = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (new URL(r.url()).origin !== new URL(base).origin)
      external.push(r.url());
  });
  await page.goto(base);
  await page.waitForFunction(
    () => window.ledger?.result.reconciliation.issues.length === 5,
  );
  assert.equal(
    await page.locator("h1").textContent(),
    "Every number. An explanation.",
  );
  assert.match(await page.locator("main").innerText(), /1.31 Cr/);
  if (!process.env.DEMO_URL) {
    await mkdir("docs/screenshots", { recursive: true });
    await page.evaluate(() =>
      document.querySelector("#toast").classList.remove("show"),
    );
    await page.screenshot({
      path: "docs/screenshots/overview.png",
      fullPage: true,
    });
  }
  await page.locator('[data-page="reconciliation"]').click();
  await page.locator('[data-issue="cash:INR"]').click();
  assert.match(await page.locator("#evidence-body").innerText(), /500.00/);
  await page
    .locator("#review-note")
    .fill(
      "Cash difference checked against synthetic statement; pending source correction.",
    );
  await page.locator("#review-form button").click();
  assert.equal(await page.evaluate(() => ledger.reviews.length), 1);
  assert.equal(
    await page.evaluate(() => ledger.result.reconciliation.issues.length),
    5,
  );
  assert.match(await page.locator("main").innerText(), /Reviewed · persists/);
  await page.locator('[data-filter="unreviewed"]').click();
  assert.equal(await page.locator("tbody tr").count(), 4);
  await page.locator('[data-filter="all"]').click();
  const csv = page.waitForEvent("download");
  await page.locator("#export-breaks").click();
  assert.equal((await csv).suggestedFilename(), "portfolio-exceptions.csv");
  if (!process.env.DEMO_URL) {
    await page.evaluate(() =>
      document.querySelector("#toast").classList.remove("show"),
    );
    await page.screenshot({
      path: "docs/screenshots/reconciliation.png",
      fullPage: true,
    });
  }
  await page.locator('[data-page="performance"]').click();
  await page.locator('[data-return="1"]').click();
  assert.match(await page.locator("#evidence-body").innerText(), /1.00%/);
  await page.locator('[data-close="evidence-dialog"]').click();
  if (!process.env.DEMO_URL) {
    await page.evaluate(() =>
      document.querySelector("#toast").classList.remove("show"),
    );
    await page.screenshot({
      path: "docs/screenshots/performance.png",
      fullPage: true,
    });
  }
  await page.locator('[data-page="report"]').click();
  await page.waitForFunction(
    () => document.querySelector("#report-hash")?.textContent.length === 64,
  );
  const report = await page.evaluate(() => ledger.report());
  assert.equal(report.reviews.length, 1);
  assert.equal(report.status, "exceptions-present");
  assert.equal(report.sourceFingerprint.length, 64);
  const json = page.waitForEvent("download");
  await page.locator("#download-report").click();
  assert.match((await json).suggestedFilename(), /portfolio-evidence/);
  if (!process.env.DEMO_URL) {
    await page.evaluate(() =>
      document.querySelector("#toast").classList.remove("show"),
    );
    await page.screenshot({
      path: "docs/screenshots/client-report.png",
      fullPage: true,
    });
  }
  await page.evaluate(() => (window.print = () => (window.printCalled = true)));
  await page.locator("#print-report").click();
  await page.waitForFunction(() => window.printCalled === true);
  await page.locator("#import-open").click();
  await page.locator("#valuations-file").setInputFiles({
    name: "bad.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("date,value\n2026-01-01,100"),
  });
  await page.locator("#positions-file").setInputFiles("examples/positions.csv");
  await page.locator("#import-form button[type=submit]").click();
  await page.waitForFunction(
    () => document.querySelector("#import-error").textContent.length > 0,
  );
  assert.equal(
    await page.evaluate(() => ledger.result.reconciliation.issues.length),
    5,
  );
  await page
    .locator("#valuations-file")
    .setInputFiles("examples/valuations.csv");
  await page.locator("#import-name").fill("<img src=x onerror=alert(1)>");
  await page.locator("#import-form button[type=submit]").click();
  await page.waitForFunction(
    () => ledger.result.data.portfolio.synthetic === false,
  );
  assert.equal(await page.locator("main img[src=x]").count(), 0);
  assert.equal(await page.evaluate(() => ledger.reviews.length), 0);
  assert.match(
    await page.locator("#source-label").textContent(),
    /LOCAL IMPORT/,
  );
  await page.locator('[data-page="overview"]').click();
  await page.locator("#import-open").click();
  await page
    .locator("#valuations-file")
    .setInputFiles({
      name: "negative.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        (await readFile("examples/valuations.csv", "utf8")).replace(
          "13060000",
          "9000000",
        ),
      ),
    });
  await page.locator("#import-form button[type=submit]").click();
  await page.waitForFunction(() => ledger.result.performance.twr < 0);
  assert.equal(
    await page
      .locator(".metrics .metric")
      .nth(1)
      .locator(".metric-value")
      .evaluate((e) => e.classList.contains("negative")),
    true,
  );
  await page.locator("#reset-demo").click();
  assert.equal(
    await page.evaluate(() => ledger.result.data.portfolio.synthetic),
    true,
  );
  await page.locator('[data-page="overview"]').click();
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(100);
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )
    )
      console.log(
        await page.evaluate(() =>
          [...document.querySelectorAll("body *")]
            .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
            .slice(0, 15)
            .map((e) => ({
              tag: e.tagName,
              cl: e.className,
              right: e.getBoundingClientRect().right,
              width: e.getBoundingClientRect().width,
            })),
        ),
      );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `overflow at ${width}`,
    );
    if (width === 390 && !process.env.DEMO_URL) {
      await page.evaluate(() =>
        document.querySelector("#toast").classList.remove("show"),
      );
      await page.screenshot({
        path: "docs/screenshots/mobile.png",
        fullPage: true,
      });
    }
  }
  await page.locator('[data-page="methodology"]').click();
  await page.waitForFunction(
    () => document.querySelector("#page-label").textContent === "Methodology",
  );
  assert.match(await page.locator("main").innerText(), /No interpolation/);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    `${engine}: navigation, evidence, review persistence boundary, CSV/JSON downloads, print, invalid/valid local imports, XSS text handling, mobile layout and no external requests passed.`,
  );
} finally {
  await browser?.close();
  await new Promise((r) => server.close(r));
}

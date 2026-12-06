import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
test("CLI creates evidence snapshot, refuses overwrite and malformed inputs", async () => {
  const root = await mkdtemp(join(tmpdir(), "ledger-cli-")),
    out = join(root, "report.json");
  try {
    const run = (...args) =>
      spawnSync(process.execPath, ["src/cli.js", ...args], {
        encoding: "utf8",
      });
    assert.equal(run("examples/india-demo.json", "--out", out).status, 0);
    const before = await readFile(out, "utf8");
    assert.equal(JSON.parse(before).status, "exceptions-present");
    assert.notEqual(run("examples/india-demo.json", "--out", out).status, 0);
    assert.equal(await readFile(out, "utf8"), before);
    assert.notEqual(run("examples/valuations.csv").status, 0);
    assert.equal(
      run("--csv", "examples/valuations.csv", "examples/positions.csv").status,
      0,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

import { rmSync, mkdirSync, cpSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
cpSync("demo", "dist", { recursive: true });
for (const dir of ["src", "examples", "docs"])
  cpSync(dir, "dist/" + dir, { recursive: true });
console.log(
  "Static workbench built in dist/. No credentials or private data are required.",
);

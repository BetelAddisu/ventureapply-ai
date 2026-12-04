// Build the Grant Assistant extension into extension-grants/dist (load that folder as "unpacked").
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";
const out = new URL("./dist/", import.meta.url).pathname;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: { popup: "extension-grants/src/popup.ts", content: "extension-grants/src/content.ts" },
  outdir: out,
  bundle: true,
  format: "iife",
  target: "chrome110",
  minify: true,
  logLevel: "error",
});
cpSync(new URL("./public/", import.meta.url).pathname, out, { recursive: true });
console.log("Built Grant Assistant →", out);

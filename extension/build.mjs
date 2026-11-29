// Build the browser extension into extension/dist (load that folder as "unpacked").
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";
const out = new URL("./dist/", import.meta.url).pathname;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: { popup: "extension/src/popup.ts", content: "extension/src/content.ts", background: "extension/src/background.ts" },
  outdir: out,
  bundle: true,
  format: "iife",
  target: "chrome110",
  minify: true,
  logLevel: "error",
});
cpSync(new URL("./public/", import.meta.url).pathname, out, { recursive: true });
console.log("Built extension →", out);

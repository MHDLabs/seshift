// Build the extension into dist/ from src/. No remote code, no sourcemaps
// with file paths beyond the bundle itself.
import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outdir = join(root, "dist");

await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

const shared = {
  bundle: true,
  minify: false,
  sourcemap: false,
  target: "es2022",
  format: "iife",
  logLevel: "info",
};

await build({ ...shared, entryPoints: [join(root, "src/background-entry.ts")], outfile: join(outdir, "background.js") });
await build({ ...shared, entryPoints: [join(root, "src/popup.ts")], outfile: join(outdir, "popup.js") });
await build({ ...shared, entryPoints: [join(root, "src/options.ts")], outfile: join(outdir, "options.js") });

await cp(join(root, "src/manifest.json"), join(outdir, "manifest.json"));
await cp(join(root, "src/popup.html"), join(outdir, "popup.html"));
await cp(join(root, "src/options.html"), join(outdir, "options.html"));
await cp(join(root, "src/ui.css"), join(outdir, "ui.css"));
await cp(join(root, "src/icons"), join(outdir, "icons"), { recursive: true });
console.log("Built dist/");

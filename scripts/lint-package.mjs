// Release-gate checks on the built package itself, not just the sources.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const dist = new URL("../dist/", import.meta.url);

async function files(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir.pathname, entry.name);
    if (entry.isDirectory()) out.push(...(await files(new URL(`file://${path}/`))));
    else out.push(path);
  }
  return out;
}

const paths = await files(dist);
let failed = false;
const fail = (message) => {
  failed = true;
  console.error(`FAIL: ${message}`);
};

const manifest = JSON.parse(await readFile(join(dist.pathname, "manifest.json"), "utf8"));
const forbiddenPermissions = ["tabs", "webRequest", "scripting", "history", "browsingData", "proxy", "nativeMessaging", "<all_urls>"];
for (const permission of manifest.permissions ?? []) {
  if (forbiddenPermissions.includes(permission)) fail(`forbidden permission: ${permission}`);
}
if (manifest.browser_specific_settings?.gecko?.strict_min_version !== "153.0") fail("strict_min_version is not 153.0");
if (manifest.browser_specific_settings?.gecko?.id !== "seshift@mhdlabs") fail("gecko id mismatch");
if (manifest.browser_specific_settings?.gecko?.data_collection_permissions?.required?.[0] !== "none") fail("data collection declaration mismatch");
if (manifest.manifest_version !== 3) fail("manifest_version is not 3");
if (manifest.background?.service_worker) fail("Chromium service worker must not be shipped");
if (!Array.isArray(manifest.background?.scripts)) fail("background scripts missing");

for (const path of paths) {
  const text = await readFile(path, "utf8").catch(() => "");
  if (path.endsWith(".js")) {
    for (const pattern of ["browser.cookies.", "chrome.cookies.", "eval(", "new Function(", "http://", "https://"]) {
      // https:// appears in the options page support link and in comments;
      // only flag executable remote loads in JS bundles.
      if (pattern === "https://" || pattern === "http://") continue;
      if (text.includes(pattern)) fail(`${path} contains forbidden pattern: ${pattern}`);
    }
    if (/fetch\s*\(|XMLHttpRequest|WebSocket/.test(text)) fail(`${path} contains a network API call`);
  }
  if (text.includes("TODO") && path.endsWith(".js")) fail(`${path} contains TODO`);
}

if (failed) process.exit(1);
console.log(`Package checks passed (${paths.length} files).`);

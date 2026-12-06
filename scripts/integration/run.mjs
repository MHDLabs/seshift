// Real-Firefox integration harness for Seshift.
//
// Drives Firefox ESR via geckodriver/WebDriver, installs the production
// build temporarily, and exercises the extension through the WebDriver
// BiDi protocol: extension-page contexts evaluate browser.* APIs and the
// extension's own message API, test-page contexts expose document.cookie.
// Test pages are served locally; no real account or external site is
// used. Disposable profile only.
//
// Requires (not repo dependencies, by design):
//   npm install selenium-webdriver
// in a scratch directory, plus a Firefox binary and geckodriver.
//
// Usage:
//   FIREFOX_BIN=/path/to/firefox GECKODRIVER=/path/to/geckodriver \
//   XPI=/path/to/seshift.xpi node scripts/integration/run.mjs
//   [--firefox ...] [--geckodriver ...] [--xpi ...]
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i];
  const value = process.argv[i + 1];
  if (key?.startsWith("--") && value) args.set(key.slice(2), value);
}
const FIREFOX_BIN = args.get("firefox") ?? process.env.FIREFOX_BIN ?? "firefox";
const GECKODRIVER = args.get("geckodriver") ?? process.env.GECKODRIVER ?? "geckodriver";
const XPI = args.get("xpi") ?? process.env.XPI ?? "/tmp/seshift-1.0.0.xpi";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  return ok;
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (url.pathname === "/hangup") {
    // Abruptly close the connection so the navigation fails at the
    // network level (same origin, so the site key still matches).
    req.socket.destroy();
    return;
  }
  if (url.pathname === "/redirect") {
    res.writeHead(302, { Location: url.searchParams.get("to") ?? "/" });
    res.end();
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta charset="utf-8"><title>Seshift test</title>
<div id="cookie">cookie:</div>
<script>
const params = new URLSearchParams(location.search);
if (params.get("set")) document.cookie = "seshift-test=" + params.get("set") + "; path=/";
document.getElementById("cookie").textContent = "cookie:" + document.cookie;
</script>`);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
console.log(`Test server: ${base}`);

let webdriver;
try {
  webdriver = await import("selenium-webdriver");
} catch {
  console.error("Harness dependency missing. Run: npm install selenium-webdriver");
  process.exit(2);
}
const { Builder, until } = webdriver;
const firefox = await import("selenium-webdriver/firefox.js");

const service = new firefox.ServiceBuilder(GECKODRIVER);
const options = new firefox.Options()
  .setBinary(FIREFOX_BIN)
  .addArguments("-headless", "-remote-allow-system-access")
  .setPreference("xpinstall.signatures.required", false);

const { Capabilities } = webdriver;
const driver = await new Builder()
  .withCapabilities(Capabilities.firefox().set("webSocketUrl", true))
  .setFirefoxService(service)
  .setFirefoxOptions(options)
  .build();

// --- Minimal raw BiDi client (Node's built-in WebSocket) ---
const caps = await driver.getCapabilities();
console.log(`Firefox: ${caps.get("browserVersion")} (${caps.get("browserName")})`);
const wsUrl = caps.get("webSocketUrl");
if (!wsUrl) throw new Error("BiDi webSocketUrl not offered by geckodriver");
const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});
let nextId = 1;
const pending = new Map();
ws.addEventListener("message", (event) => {
  const payload = JSON.parse(String(event.data));
  if (payload.id && pending.has(payload.id)) {
    const { resolve, reject } = pending.get(payload.id);
    pending.delete(payload.id);
    if (payload.error) reject(new Error(`${payload.error} ${payload.message ?? ""}`));
    else resolve(payload.result);
  }
});
function bidi(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`BiDi timeout: ${method}`));
    }, 30000);
    pending.set(id, {
      resolve: (v) => { clearTimeout(timer); resolve(v); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function getTree() {
  const { contexts } = await bidi("browsingContext.getTree", { maxDepth: 10 });
  const flat = [];
  const walk = (list) => { for (const c of list) { flat.push(c); if (c.children) walk(c.children); } };
  walk(contexts);
  return flat;
}
async function findContext(urlPart, retries = 24) {
  for (let i = 0; i < retries; i++) {
    const found = (await getTree()).find((c) => c.url.includes(urlPart));
    if (found) return found.context;
    await delay(250);
  }
  throw new Error(`browsing context not found: ${urlPart}`);
}
// Evaluated functions return a JSON string; BiDi remote values for
// arbitrary objects are awkward, so serialization happens in-page.
async function evalIn(contextId, expression) {
  const result = await bidi("script.evaluate", {
    expression: `(async () => { try { return JSON.stringify(await (async () => { ${expression} })()); } catch (e) { return JSON.stringify({ __harnessError: String(e && e.message ? e.message : e) }); } })()`,
    target: { context: contextId },
    awaitPromise: true,
  });
  if (result.type !== "success") throw new Error(`script.evaluate failed: ${JSON.stringify(result)}`);
  if (result.result.value === undefined) return undefined;
  const parsed = JSON.parse(result.result.value);
  if (parsed && parsed.__harnessError) throw new Error(parsed.__harnessError);
  return parsed;
}

let failed = false;
try {
  const extensionId = await driver.installAddon(XPI, true);
  console.log(`Extension installed: ${extensionId}`);
  await delay(1500);

  // Simpler UUID discovery: BiDi getTree after opening the extension
  // options page is impossible without the UUID, so read it from the
  // temporary profile's prefs.js via the moz:profile capability.
  const profileDir = caps.get("moz:profile");
  console.log(`Profile dir: ${profileDir}`);
  const { readFile } = await import("node:fs/promises");
  let extensionUuid = "";
  try {
    const prefs = await readFile(`${profileDir}/prefs.js`, "utf8");
    const match = prefs.match(/user_pref\("extensions\.webextensions\.uuids",\s*"((?:\\.|[^"\\])*)"\)/);
    if (match) {
      const parsed = JSON.parse(`"${match[1]}"`);
      extensionUuid = JSON.parse(parsed)["seshift@mhdlabs"] ?? "";
    }
  } catch (e) {
    console.log(`prefs.js read failed: ${e.message}`);
  }
  if (!extensionUuid) throw new Error("could not discover extension UUID from profile prefs.js");
  console.log(`Extension UUID: ${extensionUuid}`);

  // Classic and BiDi navigation to moz-extension: URLs are blocked by
  // geckodriver, so open the options page from Marionette's chrome
  // context (enabled by -remote-allow-system-access), which can add a
  // tab with the system principal.
  await driver.setContext(firefox.Context.CHROME);
  await driver.executeScript(`
    const win = Services.wm.getMostRecentWindow("navigator:browser");
    const tab = win.gBrowser.addTab("moz-extension://${extensionUuid}/options.html", { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
    win.gBrowser.selectedTab = tab;
    return "opened";
  `);
  await driver.setContext(firefox.Context.CONTENT);
  await delay(1000);
  const optionsContext = await findContext("options.html");
  console.log(`Options context: ${optionsContext}`);
  check("extension options page loads in Firefox", true, `moz-extension://${extensionUuid}/options.html`);

  async function extEval(expression) {
    return evalIn(optionsContext, expression);
  }

  // Open the real browser-action popup for the currently selected tab.
  // The popup is a genuine extension invocation, so the background's
  // activeTab-based context lookup sees the selected tab's URL. The
  // toolbar button is clicked from Marionette's chrome context.
  async function openPopup() {
    await driver.setContext(firefox.Context.CHROME);
    const clicked = await driver.executeScript(`
      const panelBtn = document.getElementById("unified-extensions-button");
      panelBtn.click();
      return "panel opened";
    `);
    await delay(800);
    const clickedAction = await driver.executeScript(`
      const btn = document.querySelector('toolbarbutton.unified-extensions-item-action-button[data-extensionid="seshift@mhdlabs"]');
      if (!btn) return "action button not found";
      btn.click();
      return "clicked:" + btn.id;
    `);
    void clickedAction;
    await driver.setContext(firefox.Context.CONTENT);
    console.log("Browser action click:", clicked, clickedAction);
    await delay(1200);
    const popupContext = await findContext("popup.html", 12).catch(() => null);
    if (!popupContext) {
      const urls = (await getTree()).map((c) => c.url).join(" | ");
      console.log(`Popup context not listed by BiDi (headless panels are not exposed as contexts). Contexts: ${urls}`);
    }
    return popupContext;
  }
  async function popupEval(contextId, expression) {
    return evalIn(contextId, expression);
  }

  // 1. Supported colors/icons from Firefox, including the 153 renames.
  const supported = await extEval(`
    const colors = await browser.contextualIdentities.getSupportedColors();
    const icons = await browser.contextualIdentities.getSupportedIcons();
    return { colors: colors.map(c => c.color), icons: icons.map(i => i.icon) };
  `);
  check("supported colors/icons from Firefox", supported.colors.length > 0 && supported.icons.length > 0, supported.colors.join(","));
  check("Firefox 153 color names (cyan/gray/violet)", supported.colors.includes("cyan") && supported.colors.includes("violet"), supported.colors.join(","));

  // 2. Two profiles for the same origin via the message API (the popup's
  //    path). The local server has no registrable domain, so its site
  //    key is the normalized origin key.
  const originKey = `origin:${base}`;
  async function createForOrigin(name, color) {
    return extEval(`
      return browser.runtime.sendMessage({
        type: "create-profile",
        siteKey: "${originKey}",
        name: "${name}",
        color: "${color}",
        icon: "circle",
        openUrl: "${base}/?set=${name}",
      }).catch((e) => ({ ok: false, message: String(e) }));
    `);
  }
  const createdA = await createForOrigin("alpha", "blue");
  check("create profile A in Firefox", createdA.ok === true, JSON.stringify(createdA).slice(0, 200));
  const createdB = await createForOrigin("beta", "red");
  check("create profile B in Firefox", createdB.ok === true, JSON.stringify(createdB).slice(0, 200));
  const profileA = createdA.profile;
  const profileB = createdB.profile;
  check("two profiles have distinct containers", Boolean(profileA?.cookieStoreId && profileB?.cookieStoreId && profileA.cookieStoreId !== profileB.cookieStoreId));

  // 3. Session separation: each container's tab sees only its cookie.
  await delay(1500);
  const tree = await getTree();
  const testContexts = tree.filter((c) => c.url.includes("127.0.0.1") && c.url.includes("set="));
  check("two test tabs opened", testContexts.length >= 2, `${testContexts.length} contexts`);
  const cookies = [];
  for (const c of testContexts) cookies.push(await evalIn(c.context, "return document.cookie;"));
  check("session separation: each container sees only its own cookie", cookies.includes("seshift-test=alpha") && cookies.includes("seshift-test=beta") && !cookies.some((c) => c.includes("alpha") && c.includes("beta")), cookies.join(" | "));

  // 3b. Same-tab redirect stays in the selected container: open the
  //     local /redirect endpoint in profile A's container and verify
  //     the tab lands on the redirect target with that container's
  //     cookie jar.
  const redirectTabId = await extEval(`
    const tab = await browser.tabs.create({ url: "${base}/redirect?to=" + encodeURIComponent("/?set=redir"), cookieStoreId: "${profileA.cookieStoreId}", active: false });
    return tab.id;
  `);
  await delay(1500);
  const redirectContext = await findContext("set=redir").catch(() => null);
  check("same-tab redirect lands in the selected container", redirectContext !== null, `tab ${redirectTabId}`);
  if (redirectContext) {
    const redirectCookie = await evalIn(redirectContext, "return document.cookie;");
    check("redirect target sets its cookie in the container jar", redirectCookie === "seshift-test=redir", redirectCookie);
  }

  // 4. Switch & Open: activate a source tab and invoke the browser
  //    action (a real invocation, granting activeTab). Drive the popup
  //    UI when BiDi exposes its context; otherwise use the message API
  //    with the invocation grant in place. The source tab stays open.
  await driver.switchTo().newWindow("tab");
  await driver.get(`${base}/?set=source`);
  const sourceContext = await findContext("set=source");
  await bidi("browsingContext.activate", { context: sourceContext });
  await delay(300);
  const popupContext = await openPopup();
  const activeSeen = await extEval(`
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    return tabs.map((t) => t.url);
  `);
  console.log("Active tab seen by extension after invocation:", JSON.stringify(activeSeen));
  if (popupContext) {
    const popupState = await popupEval(popupContext, `
      const siteLine = document.getElementById("site-line")?.textContent ?? "";
      const items = [...document.querySelectorAll("#profile-list li")].map((li) => li.textContent);
      return { siteLine, items };
    `);
    console.log("Popup state:", JSON.stringify(popupState));
    check("popup shows the source site and both profiles", popupState.siteLine.includes("127.0.0.1") && popupState.items.some((t) => t.includes("alpha")) && popupState.items.some((t) => t.includes("beta")), popupState.siteLine);
    const switchViaPopup = await popupEval(popupContext, `
      const item = [...document.querySelectorAll("#profile-list li")].find((li) => li.textContent.includes("alpha"));
      const btn = [...(item?.querySelectorAll("button") ?? [])].find((b) => b.textContent.includes("Open in new tab"));
      if (!btn) return { clicked: false, status: document.getElementById("status")?.textContent ?? "" };
      btn.click();
      await new Promise((r) => setTimeout(r, 2000));
      return { clicked: true, status: document.getElementById("status")?.textContent ?? "" };
    `);
    console.log("Switch via popup:", JSON.stringify(switchViaPopup));
    check("Switch & Open via popup in Firefox", switchViaPopup.clicked === true, switchViaPopup.status);
  } else {
    const switchResult = await extEval(`
      return browser.runtime.sendMessage({ type: "switch-profile", profileId: "${profileA.id}", behavior: "open-new-tab" }).catch(e => ({ ok: false, message: String(e) }));
    `);
    check("Switch & Open via message API after browser-action invocation", switchResult.ok === true, JSON.stringify(switchResult).slice(0, 200));
  }
  await delay(500);
  const afterSwitchTree = await getTree();
  check("switch opened a new tab and kept the source tab", afterSwitchTree.filter((c) => c.url.includes("127.0.0.1")).length >= 4 && afterSwitchTree.some((c) => c.context === sourceContext), `${afterSwitchTree.filter((c) => c.url.includes("127.0.0.1")).length} test contexts`);

  // 5. Switch Current Tab (destination-first) via the popup when
  //    exposed, otherwise via the message API after invocation.
  await extEval(`
    return browser.runtime.sendMessage({ type: "update-settings", settings: { switchBehavior: "replace-current-tab" } }).catch(e => ({ ok: false, message: String(e) }));
  `);
  await driver.switchTo().newWindow("tab");
  await driver.get(`${base}/?set=replace`);
  const replaceSource = await findContext("set=replace");
  await bidi("browsingContext.activate", { context: replaceSource });
  await delay(300);
  const replacePopup = await openPopup();
  if (replacePopup) {
    const replaceViaPopup = await popupEval(replacePopup, `
      const item = [...document.querySelectorAll("#profile-list li")].find((li) => li.textContent.includes("alpha"));
      const btn = [...(item?.querySelectorAll("button") ?? [])].find((b) => b.textContent.includes("Switch here"));
      if (!btn) return { clicked: false, status: document.getElementById("status")?.textContent ?? "", error: document.getElementById("form-error")?.textContent ?? "" };
      btn.click();
      await new Promise((r) => setTimeout(r, 2500));
      return { clicked: true, status: document.getElementById("status")?.textContent ?? "", error: document.getElementById("form-error")?.textContent ?? "" };
    `);
    console.log("Replace via popup:", JSON.stringify(replaceViaPopup));
    check("Switch Current Tab via popup in Firefox", replaceViaPopup.clicked === true, JSON.stringify(replaceViaPopup));
  } else {
    const replaceResult = await extEval(`
      return browser.runtime.sendMessage({ type: "switch-profile", profileId: "${profileA.id}", behavior: "replace-current-tab" }).catch(e => ({ ok: false, message: String(e) }));
    `);
    check("Switch Current Tab via message API after browser-action invocation", replaceResult.ok === true, JSON.stringify(replaceResult).slice(0, 300));
  }
  await delay(800);
  const afterReplaceTree = await getTree();
  console.log("Contexts after replace:", afterReplaceTree.map((c) => c.url).join(" | "));
  check("replace switch removed the source context", !afterReplaceTree.some((c) => c.context === replaceSource), `${afterReplaceTree.length} contexts`);

  // 5b. Destination failure preserves the source tab: switch
  //     Current Tab to a URL that refuses connections. The destination
  //     navigation fails, the switch reports failure, and the source
  //     context must still exist.
  const failingTabId = await extEval(`
    const tab = await browser.tabs.create({ url: "${base}/hangup", active: true });
    return tab.id;
  `);
  await delay(1200);
  const failingContext = await findContext("/hangup").catch(() => null);
  if (failingContext) {
    await bidi("browsingContext.activate", { context: failingContext });
    await delay(300);
    await openPopup();
    const failureResult = await extEval(`
      return browser.runtime.sendMessage({ type: "switch-profile", profileId: "${profileA.id}", behavior: "replace-current-tab" }).catch(e => ({ ok: false, message: String(e) }));
    `);
    console.log("Failure switch result:", JSON.stringify(failureResult).slice(0, 300));
    check("destination failure reports failure", failureResult.ok === false, JSON.stringify(failureResult).slice(0, 160));
    await delay(500);
    const afterFailureTree = await getTree();
    check("destination failure preserves the source tab", afterFailureTree.some((c) => c.context === failingContext), `${afterFailureTree.length} contexts`);
  } else {
    check("destination failure preserves the source tab", false, "failing tab context not found");
  }

  // 6. Delete profile B: tabs close, container removed, other profile
  //    and an unknown container untouched.
  const unknown = await extEval(`return browser.contextualIdentities.create({ name: "Unknown", color: "blue", icon: "circle" });`);
  const deleteResult = await extEval(`
    return browser.runtime.sendMessage({ type: "delete-profile", profileId: "${profileB.id}" }).catch(e => ({ ok: false, message: String(e) }));
  `);
  check("delete profile B", deleteResult.ok === true, JSON.stringify(deleteResult).slice(0, 200));
  const afterDelete = await extEval(`
    const db = (await browser.storage.local.get("seshift-db-v1"))["seshift-db-v1"];
    const identities = await browser.contextualIdentities.query({});
    return { profiles: db.profiles.map(p => p.id), identities: identities.map(i => i.cookieStoreId) };
  `);
  check("deleted profile metadata removed", !afterDelete.profiles.includes(profileB.id) && afterDelete.profiles.includes(profileA.id));
  const afterDeleteTree = await getTree();
  check("deletion closed only the deleted profile's tabs", !afterDeleteTree.some((c) => c.url.includes("set=beta")) && afterDeleteTree.some((c) => c.url.includes("set=alpha")), afterDeleteTree.map((c) => c.url).join(" | "));
  check("deleted container removed, unknown container untouched", !afterDelete.identities.includes(profileB.cookieStoreId) && afterDelete.identities.includes(unknown.cookieStoreId) && afterDelete.identities.includes(profileA.cookieStoreId));

  // 7. External removal: remove A's container directly; profile -> missing.
  await extEval(`await browser.contextualIdentities.remove("${profileA.cookieStoreId}");`);
  await delay(500);
  const afterExternal = await extEval(`
    const db = (await browser.storage.local.get("seshift-db-v1"))["seshift-db-v1"];
    return db.profiles.map(p => ({ id: p.id, status: p.status }));
  `);
  check("external container removal marks profile missing", afterExternal.some((p) => p.id === profileA.id && p.status === "missing"), JSON.stringify(afterExternal));

  // 8. Recreate the missing profile: fresh container, active status.
  const recreated = await extEval(`
    return browser.runtime.sendMessage({ type: "recreate-profile", profileId: "${profileA.id}" }).catch(e => ({ ok: false, message: String(e) }));
  `);
  check("recreate missing profile", recreated.ok === true && recreated.profile?.status === "active" && recreated.profile?.cookieStoreId !== profileA.cookieStoreId, JSON.stringify(recreated).slice(0, 200));

  // 9. Stored database remains well-formed after all operations.
  const stored = await extEval(`return (await browser.storage.local.get("seshift-db-v1"))["seshift-db-v1"];`);
  check("stored database valid after operations", stored.schemaVersion === 1 && Array.isArray(stored.profiles) && stored.profiles.length === 1, `profiles=${stored.profiles.length}`);
} catch (error) {
  failed = true;
  console.error(`HARNESS ERROR: ${error?.message ?? error}`);
  console.error(error?.stack ?? "");
} finally {
  try { ws.close(); } catch { /* already closed */ }
  await driver.quit().catch(() => undefined);
  server.close();
}

const passed = results.filter((r) => r.ok).length;
console.log(`\nIntegration: ${passed}/${results.length} checks passed.`);
if (failed || passed !== results.length) process.exit(1);

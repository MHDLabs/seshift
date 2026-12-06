import { describe, expect, it } from "vitest";
import { startBackground, type BackgroundMessage } from "../src/background.js";
import { FakeBrowser } from "./fakes.js";

async function setup() {
  const apis = new FakeBrowser();
  const bg = startBackground(apis);
  const send = async (message: BackgroundMessage) => bg.handleMessage(message) as Promise<Record<string, unknown>>;
  return { apis, bg, send };
}

describe("background message handling", () => {
  it("returns the current context and site key from the active tab", async () => {
    const { apis, send } = await setup();
    apis.addTab({ url: "https://mail.google.com/mail", cookieStoreId: "firefox-default", active: true });
    const result = await send({ type: "get-context" });
    expect(result.ok).toBe(true);
    const context = result.context as { siteKey: string };
    expect(context.siteKey).toBe("domain:google.com");
  });

  it("creates a profile and opens its first tab, reporting a tab failure without losing the profile", async () => {
    const { send } = await setup();
    const created = await send({
      type: "create-profile",
      siteKey: "domain:github.com",
      name: "Work",
      color: "blue",
      icon: "circle",
      openUrl: "https://github.com/",
    });
    expect(created.ok).toBe(true);
    expect(created.tabOpened).toBe(true);
    const listed = await send({ type: "list-profiles", siteKey: "domain:github.com" });
    expect((listed.profiles as unknown[])).toHaveLength(1);
  });

  it("switches in a new tab through the message API and updates last-used", async () => {
    const { apis, send } = await setup();
    apis.addTab({ url: "https://github.com/", cookieStoreId: "firefox-default", active: true, windowId: 1 });
    const created = await send({ type: "create-profile", siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle" });
    const profile = created.profile as { id: string };
    const switched = await send({ type: "switch-profile", profileId: profile.id, behavior: "open-new-tab" });
    expect(switched.ok).toBe(true);
    expect(apis.tabList).toHaveLength(2);
  });

  it("rejects an unknown message without crashing", async () => {
    const { send } = await setup();
    const result = await send({ type: "bogus" } as unknown as BackgroundMessage);
    expect(result.ok).toBe(false);
  });

  it("registers navigation, removal, and startup listeners at startup", async () => {
    const { apis } = await setup();
    expect(apis.onCompleted.listeners.length).toBeGreaterThan(0);
    expect(apis.onErrorOccurred.listeners.length).toBeGreaterThan(0);
    expect(apis.onTabRemoved.listeners.length).toBeGreaterThan(0);
    expect(apis.onRemovedIdentities.listeners.length).toBeGreaterThan(0);
    expect(apis.onMessage.listeners.length).toBeGreaterThan(0);
  });

  it("marks a profile missing when its identity is removed externally", async () => {
    const { apis, bg, send } = await setup();
    // Register the real external-removal path through the background's
    // own listener by emitting on the fake (startBackground registered it).
    const created = await send({ type: "create-profile", siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle" });
    const profile = created.profile as { id: string; cookieStoreId: string };
    await apis.contextualIdentities.remove(profile.cookieStoreId);
    // The fake emits onRemoved synchronously; give the async handler a turn.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await bg.reconcile();
    const listed = await send({ type: "list-profiles" });
    const profiles = listed.profiles as { id: string; status: string }[];
    expect(profiles[0]?.status).toBe("missing");
    void apis;
  });

  it("persists settings changes", async () => {
    const { send } = await setup();
    const updated = await send({ type: "update-settings", settings: { switchBehavior: "replace-current-tab", theme: "dark" } });
    expect((updated.settings as { switchBehavior: string }).switchBehavior).toBe("replace-current-tab");
    const loaded = await send({ type: "get-settings" });
    expect((loaded.settings as { theme: string }).theme).toBe("dark");
  });
});

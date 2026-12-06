import { describe, expect, it, vi } from "vitest";
import { Database } from "../src/db.js";
import { createProfile } from "../src/profiles.js";
import { SwitchService } from "../src/switching.js";
import { DEFAULT_COLORS, DEFAULT_ICONS, FakeBrowser } from "./fakes.js";

async function setup() {
  const apis = new FakeBrowser();
  const db = new Database(apis.storage.local);
  const supported = { colors: DEFAULT_COLORS, icons: DEFAULT_ICONS };
  const profile = await createProfile(
    { apis, db, ownRemovals: new Set() },
    { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", supported },
  );
  const other = await createProfile(
    { apis, db, ownRemovals: new Set() },
    { siteKey: "domain:example.com", name: "Other", color: "red", icon: "circle", supported },
  );
  const switching = new SwitchService({ apis, db });
  apis.onCompleted.addListener((d: never) => { void switching.handleNavigation(d as never, "completed"); });
  apis.onErrorOccurred.addListener((d: never) => { void switching.handleNavigation(d as never, "error"); });
  apis.onTabRemoved.addListener((tabId: never) => { void switching.handleTabRemoved(tabId as never); });
  const source = apis.addTab({ url: "https://github.com/mhdlabs", cookieStoreId: "firefox-default", active: true, windowId: 7 });
  return { apis, db, switching, profile, other, source };
}


async function waitForPending(db: Database): Promise<number> {
  let destId = 0;
  await vi.waitFor(async () => {
    const state = await db.load();
    expect(state.pendingSwitches).toHaveLength(1);
    destId = state.pendingSwitches[0]?.destinationTabId as number;
  });
  return destId;
}

describe("switching", () => {
  it("Switch & Open creates a destination in the profile container and keeps the source", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const result = await switching.switchOpen({ profileId: profile.id, sourceTab: source });
    const dest = apis.tabList.find((t) => t.id === result.destinationTabId);
    expect(dest?.cookieStoreId).toBe(profile.cookieStoreId);
    expect(dest?.url).toBe("https://github.com/mhdlabs");
    expect(dest?.windowId).toBe(7);
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
    const state = await db.load();
    expect(state.profiles[0]?.lastUsedAt).not.toBeNull();
  });

  it("Switch & Open preserves the source when destination creation fails", async () => {
    const { apis, switching, profile, source, db } = await setup();
    apis.failTabCreate = true;
    await expect(switching.switchOpen({ profileId: profile.id, sourceTab: source })).rejects.toThrow("left open");
    expect(apis.tabList).toHaveLength(1);
  });

  it("rejects switching to a profile for a different site", async () => {
    const { switching, other, source, db } = await setup();
    await expect(switching.switchOpen({ profileId: other.id, sourceTab: source })).rejects.toThrow("different website");
  });

  it("rejects unsupported source URLs", async () => {
    const { switching, profile, db } = await setup();
    const source = { id: 99, url: "about:config", windowId: 1 };
    await expect(switching.switchOpen({ profileId: profile.id, sourceTab: source })).rejects.toThrow();
  });

  it("Switch Current Tab closes the source only after navigation completes", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    // Destination exists as about:blank and a pending switch is persisted
    // before any navigation happens.
    const destId = await waitForPending(db);
    const dbBefore = await db.load();
    expect(dbBefore.pendingSwitches[0]?.outcome).toBe("navigating");
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
    expect(apis.tabList.find((t) => t.id === destId)?.url).toBe("https://github.com/mhdlabs");
    apis.emitNavigation(destId, "completed");
    const result = await promise;
    expect(result.destinationTabId).toBe(destId);
    expect(apis.tabList.find((t) => t.id === source.id)).toBeUndefined();
    const dbAfter = await db.load();
    expect(dbAfter.pendingSwitches[0]?.outcome).toBe("completed");
    expect(dbAfter.profiles.find((p) => p.id === profile.id)?.lastUsedAt).not.toBeNull();
  });

  it("preserves the source when destination navigation fails", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    apis.emitNavigation(destId, "error");
    await expect(promise).rejects.toThrow("left open");
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
    const after = await db.load();
    expect(after.pendingSwitches[0]?.outcome).toBe("failed");
    expect(after.profiles.find((p) => p.id === profile.id)?.lastUsedAt).toBeNull();
  });

  it("ignores sub-frame navigation events", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    await switching.handleNavigation({ tabId: destId, url: "https://github.com/", frameId: 3, timeStamp: Date.now() }, "completed");
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
    apis.emitNavigation(destId, "completed");
    await promise;
    expect(apis.tabList.find((t) => t.id === source.id)).toBeUndefined();
  });

  it("ignores duplicate navigation events after completion", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    apis.emitNavigation(destId, "completed");
    await promise;
    await switching.handleNavigation({ tabId: destId, url: "https://github.com/", frameId: 0, timeStamp: Date.now() }, "error");
    const after = await db.load();
    expect(after.pendingSwitches[0]?.outcome).toBe("completed");
  });

  it("preserves the source when the destination loads an error page", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    await switching.handleNavigation({ tabId: destId, url: "about:neterror?e=connectionFailure&u=https://github.com/", frameId: 0, timeStamp: Date.now() }, "completed");
    await expect(promise).rejects.toThrow("left open");
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
    const after = await db.load();
    expect(after.pendingSwitches[0]?.outcome).toBe("failed");
  });

  it("ignores an NS_BINDING_ABORTED error superseded by the real navigation", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    await switching.handleNavigation({ tabId: destId, url: "https://github.com/mhdlabs", frameId: 0, timeStamp: Date.now(), error: "Error code 2152398850" }, "error");
    expect((await db.load()).pendingSwitches[0]?.outcome).toBe("navigating");
    apis.emitNavigation(destId, "completed", "https://github.com/mhdlabs");
    await promise;
    expect((await db.load()).pendingSwitches[0]?.outcome).toBe("completed");
  });

  it("ignores an aborted about:blank load error", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    await switching.handleNavigation({ tabId: destId, url: "about:blank", frameId: 0, timeStamp: Date.now() }, "error");
    expect((await db.load()).pendingSwitches[0]?.outcome).toBe("navigating");
    apis.emitNavigation(destId, "completed", "https://github.com/mhdlabs");
    await promise;
    expect((await db.load()).pendingSwitches[0]?.outcome).toBe("completed");
  });

  it("does not treat the destination about:blank load as success", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    await switching.handleNavigation({ tabId: destId, url: "about:blank", frameId: 0, timeStamp: Date.now() }, "completed");
    // Still navigating: the real completion arrives next.
    expect((await db.load()).pendingSwitches[0]?.outcome).toBe("navigating");
    apis.emitNavigation(destId, "completed", "https://github.com/mhdlabs");
    await promise;
    const after = await db.load();
    expect(after.pendingSwitches[0]?.outcome).toBe("completed");
  });

  it("preserves the source when the destination tab disappears", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    await apis.tabs.remove(destId);
    await switching.handleTabRemoved(destId);
    await expect(promise).rejects.toThrow("left open");
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
  });

  it("preserves the source when destination creation fails", async () => {
    const { apis, switching, profile, source, db } = await setup();
    apis.failTabCreate = true;
    await expect(switching.switchReplace({ profileId: profile.id, sourceTab: source })).rejects.toThrow("left open");
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
    expect((await db.load()).pendingSwitches).toHaveLength(0);
  });

  it("preserves the source when destination navigation cannot start", async () => {
    const { apis, switching, profile, source, db } = await setup();
    apis.failTabUpdate = true;
    await expect(switching.switchReplace({ profileId: profile.id, sourceTab: source })).rejects.toThrow("left open");
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
    expect((await db.load()).pendingSwitches[0]?.outcome).toBe("failed");
  });

  it("leaves both tabs open and reports failure when source removal fails", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    apis.failTabRemove = true;
    apis.emitNavigation(destId, "completed");
    await expect(promise).rejects.toThrow("Both tabs are still open");
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
    expect(apis.tabList.find((t) => t.id === destId)).toBeDefined();
  });

  it("handles multiple simultaneous switches in different windows", async () => {
    const { apis, switching, profile, source, db } = await setup();
    const source2 = apis.addTab({ url: "https://github.com/other", cookieStoreId: "firefox-default", active: true, windowId: 8 });
    const p1 = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const p2 = switching.switchReplace({ profileId: profile.id, sourceTab: source2 });
    let pair: number[] = [];
    await vi.waitFor(async () => {
      const state = await db.load();
      expect(state.pendingSwitches).toHaveLength(2);
      pair = state.pendingSwitches.map((p) => p.destinationTabId);
    });
    const [d1, d2] = pair;
    apis.emitNavigation(d2 as number, "completed");
    await p2;
    expect(apis.tabList.find((t) => t.id === source2.id)).toBeUndefined();
    expect(apis.tabList.find((t) => t.id === source.id)).toBeDefined();
    apis.emitNavigation(d1 as number, "completed");
    await p1;
    expect(apis.tabList.find((t) => t.id === source.id)).toBeUndefined();
  });

  it("recovers pending routing after a restart and still completes", async () => {
    const { apis, db, switching, profile, source } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const destId = await waitForPending(db);
    // Simulate a background restart: a fresh service with no in-memory routing.
    const restarted = new SwitchService({ apis, db });
    apis.onCompleted.addListener((d: never) => { void restarted.handleNavigation(d as never, "completed"); });
    await restarted.restorePending();
    apis.emitNavigation(destId, "completed");
    // The original waiter is in the old instance; the restarted instance
    // completes the persisted operation. Drive completion through it and
    // confirm the source was closed and the record completed.
    await vi.waitFor(async () => {
      const after = await db.load();
      expect(after.pendingSwitches[0]?.outcome).toBe("completed");
    });
    expect(apis.tabList.find((t) => t.id === source.id)).toBeUndefined();
    // The stale waiter in the old instance must not hang the test suite
    // forever; it is superseded by the restarted service in this scenario.
    promise.catch(() => undefined);
  });

  it("stale pending switches fail on reconciliation instead of closing the source", async () => {
    const { apis, db, switching, profile, source } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    const { reconcileOnStartup } = await import("../src/profiles.js");
    await reconcileOnStartup({ apis, db, ownRemovals: new Set() });
    const after = await db.load();
    expect(after.pendingSwitches[0]?.outcome).toBe("failed");
    promise.catch(() => undefined);
    void profile;
    void source;
  });

  it("failing pending switches for a deleting profile preserves the source", async () => {
    const { switching, profile, source, db } = await setup();
    const promise = switching.switchReplace({ profileId: profile.id, sourceTab: source });
    await switching.failPendingSwitchesForProfile(profile.id);
    await expect(promise).rejects.toThrow("being deleted");
    const after = await db.load();
    expect(after.pendingSwitches[0]?.outcome).toBe("failed");
  });
});

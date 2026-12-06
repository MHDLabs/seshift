import { describe, expect, it } from "vitest";
import { Database } from "../src/db.js";
import {
  createProfile,
  deleteProfile,
  getSupportedValues,
  handleExternalRemoval,
  listProfiles,
  recreateProfile,
  reconcileOnStartup,
  updateProfile,
  type ProfileDeps,
} from "../src/profiles.js";
import { DEFAULT_COLORS, DEFAULT_ICONS, FakeBrowser } from "./fakes.js";

function setup() {
  const apis = new FakeBrowser();
  const db = new Database(apis.storage.local);
  const deps: ProfileDeps = { apis, db, ownRemovals: new Set() };
  const supported = { colors: DEFAULT_COLORS, icons: DEFAULT_ICONS };
  return { apis, db, deps, supported };
}

describe("profile lifecycle", () => {
  it("creates a fresh container and an active profile", async () => {
    const { deps, supported } = setup();
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "briefcase", supported });
    expect(profile.status).toBe("active");
    expect(profile.cookieStoreId).toMatch(/^firefox-container-/);
    expect(profile.lastUsedAt).toBeNull();
    const listed = await listProfiles(deps, "domain:github.com");
    expect(listed).toHaveLength(1);
  });

  it("creates distinct containers for two profiles on the same site", async () => {
    const { deps, supported } = setup();
    const a = await createProfile(deps, { siteKey: "domain:github.com", name: "A", color: "blue", icon: "circle", supported });
    const b = await createProfile(deps, { siteKey: "domain:github.com", name: "B", color: "red", icon: "circle", supported });
    expect(a.cookieStoreId).not.toBe(b.cookieStoreId);
  });

  it("keeps a recovery-required record when container creation fails", async () => {
    const { apis, deps, supported } = setup();
    apis.failIdentityCreate = true;
    await expect(
      createProfile(deps, { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", supported }),
    ).rejects.toThrow("kept for recovery");
    const all = await listProfiles(deps);
    expect(all).toHaveLength(1);
    expect(all[0]?.status).toBe("recovery-required");
    expect(all[0]?.cookieStoreId).toBeNull();
  });

  it("rejects unsupported colors, icons, names, and site keys", async () => {
    const { deps, supported } = setup();
    await expect(createProfile(deps, { siteKey: "domain:github.com", name: "X", color: "magenta", icon: "circle", supported })).rejects.toThrow();
    await expect(createProfile(deps, { siteKey: "domain:github.com", name: "X", color: "blue", icon: "rocket", supported })).rejects.toThrow();
    await expect(createProfile(deps, { siteKey: "domain:github.com", name: "   ", color: "blue", icon: "circle", supported })).rejects.toThrow();
    await expect(createProfile(deps, { siteKey: "bogus", name: "X", color: "blue", icon: "circle", supported })).rejects.toThrow();
    expect(await listProfiles(deps)).toHaveLength(0);
  });

  it("normalizes legacy color names", async () => {
    const { deps, supported } = setup();
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "X", color: "turquoise", icon: "circle", supported });
    expect(profile.color).toBe("cyan");
  });

  it("renames and updates appearance in Firefox and in storage", async () => {
    const { apis, deps, supported } = setup();
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "Old", color: "blue", icon: "circle", supported });
    const updated = await updateProfile(deps, { profileId: profile.id, name: "New", color: "red", icon: "gift", supported });
    expect(updated.name).toBe("New");
    const identity = await apis.contextualIdentities.get(profile.cookieStoreId as string);
    expect(identity.color).toBe("red");
    expect(identity.icon).toBe("gift");
  });

  it("marks a profile missing on external container removal and preserves metadata", async () => {
    const { apis, deps, supported } = setup();
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", supported });
    await handleExternalRemoval(deps, profile.cookieStoreId as string);
    const listed = await listProfiles(deps);
    expect(listed[0]?.status).toBe("missing");
    expect(listed[0]?.cookieStoreId).toBe(profile.cookieStoreId);
  });

  it("ignores external-removal handling for containers this process is deleting", async () => {
    const { deps, supported } = setup();
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", supported });
    deps.ownRemovals.add(profile.cookieStoreId as string);
    await handleExternalRemoval(deps, profile.cookieStoreId as string);
    expect((await listProfiles(deps))[0]?.status).toBe("active");
  });

  it("deletes only the owned container and its tabs, then drops metadata", async () => {
    const { apis, deps, supported } = setup();
    const keep = await createProfile(deps, { siteKey: "domain:github.com", name: "Keep", color: "blue", icon: "circle", supported });
    const drop = await createProfile(deps, { siteKey: "domain:github.com", name: "Drop", color: "red", icon: "circle", supported });
    apis.addTab({ url: "https://github.com/", cookieStoreId: keep.cookieStoreId as string, active: true });
    apis.addTab({ url: "https://github.com/", cookieStoreId: drop.cookieStoreId as string });
    apis.addTab({ url: "https://example.com/", cookieStoreId: "firefox-default" });
    await deleteProfile(deps, drop.id);
    expect(apis.identities.map((i) => i.cookieStoreId)).toContain(keep.cookieStoreId);
    expect(apis.identities.map((i) => i.cookieStoreId)).not.toContain(drop.cookieStoreId);
    expect(apis.tabList.map((t) => t.cookieStoreId)).not.toContain(drop.cookieStoreId);
    expect(apis.tabList).toHaveLength(2);
    expect(await listProfiles(deps)).toHaveLength(1);
  });

  it("preserves metadata when container removal fails and the container still exists", async () => {
    const { apis, deps, supported } = setup();
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", supported });
    apis.failIdentityRemove = true;
    await expect(deleteProfile(deps, profile.id)).rejects.toThrow("kept so you can retry");
    const listed = await listProfiles(deps);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.status).toBe("active");
    expect(apis.identities).toHaveLength(1);
  });

  it("preserves metadata when tab closing fails", async () => {
    const { apis, deps, supported } = setup();
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", supported });
    apis.addTab({ url: "https://github.com/", cookieStoreId: profile.cookieStoreId as string });
    apis.failTabRemove = true;
    await expect(deleteProfile(deps, profile.id)).rejects.toThrow("tabs could not be closed");
    expect(await listProfiles(deps)).toHaveLength(1);
    expect(apis.identities).toHaveLength(1);
  });

  it("deletes a missing profile's metadata without calling container removal", async () => {
    const { apis, deps, supported } = setup();
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", supported });
    await handleExternalRemoval(deps, profile.cookieStoreId as string);
    apis.failIdentityRemove = true;
    await deleteProfile(deps, profile.id);
    expect(await listProfiles(deps)).toHaveLength(0);
  });

  it("never deletes an unknown container", async () => {
    const { apis, deps, supported } = setup();
    const unknown = await apis.contextualIdentities.create({ name: "Someone else", color: "blue", icon: "circle" });
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", supported });
    await deleteProfile(deps, profile.id);
    expect(apis.identities.map((i) => i.cookieStoreId)).toEqual([unknown.cookieStoreId]);
  });

  it("recreates a missing profile with a fresh container", async () => {
    const { deps, supported } = setup();
    const profile = await createProfile(deps, { siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", supported });
    const oldId = profile.cookieStoreId;
    await handleExternalRemoval(deps, oldId as string);
    const recreated = await recreateProfile(deps, profile.id, supported);
    expect(recreated.status).toBe("active");
    expect(recreated.cookieStoreId).not.toBe(oldId);
    expect(recreated.cookieStoreId).not.toBeNull();
  });

  it("reconciles an interrupted creation to recovery-required", async () => {
    const { deps } = setup();
    await deps.db.update((db) => {
      db.profiles.push({ id: "p1", siteKey: "domain:example.com", name: "X", color: "blue", icon: "circle", cookieStoreId: null, createdAt: 1, lastUsedAt: null, status: "creating" });
    });
    await reconcileOnStartup(deps);
    expect((await listProfiles(deps))[0]?.status).toBe("recovery-required");
  });

  it("reconciles a creating profile with a stored identity to active", async () => {
    const { apis, deps } = setup();
    const identity = await apis.contextualIdentities.create({ name: "Seshift", color: "blue", icon: "circle" });
    await deps.db.update((db) => {
      db.profiles.push({ id: "p1", siteKey: "domain:example.com", name: "X", color: "blue", icon: "circle", cookieStoreId: identity.cookieStoreId, createdAt: 1, lastUsedAt: null, status: "creating" });
    });
    await reconcileOnStartup(deps);
    expect((await listProfiles(deps))[0]?.status).toBe("active");
  });

  it("finishes a deleting profile whose identity is already gone, and keeps one whose identity remains", async () => {
    const { deps, supported } = setup();
    const gone = await createProfile(deps, { siteKey: "domain:example.com", name: "Gone", color: "blue", icon: "circle", supported });
    const kept = await createProfile(deps, { siteKey: "domain:example.com", name: "Kept", color: "blue", icon: "circle", supported });
    await deps.db.update((db) => {
      for (const p of db.profiles) p.status = "deleting";
    });
    // Simulate the identity for `gone` having been removed externally.
    const fakeApis = deps.apis as unknown as FakeBrowser;
    fakeApis.identities = fakeApis.identities.filter((i) => i.cookieStoreId === kept.cookieStoreId);
    await reconcileOnStartup(deps);
    const listed = await listProfiles(deps);
    expect(listed.map((p) => p.id)).toEqual([kept.id]);
    expect(listed[0]?.status).toBe("deleting");
  });

  it("does not mutate profiles when container listing fails", async () => {
    const { apis, deps, supported } = setup();
    await createProfile(deps, { siteKey: "domain:example.com", name: "X", color: "blue", icon: "circle", supported });
    apis.failIdentityQuery = true;
    await reconcileOnStartup(deps);
    expect((await listProfiles(deps))[0]?.status).toBe("active");
  });

  it("fails when supported colors/icons cannot be retrieved", async () => {
    const { apis } = setup();
    apis.failSupported = true;
    await expect(getSupportedValues(apis)).rejects.toThrow("containers are unavailable");
  });
});

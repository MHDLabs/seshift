import {
  Database,
  newProfileId,
  normalizeColor,
  type AccountProfile,
  type ExtensionDatabase,
  type ProfileStatus,
} from "./db.js";
import { SeshiftError, ERRORS } from "./errors.js";
import type { ContextualIdentity, FirefoxApis, SupportedColor, SupportedIcon } from "./firefox.js";

export interface SupportedValues {
  colors: SupportedColor[];
  icons: SupportedIcon[];
}

export interface ProfileDeps {
  apis: FirefoxApis;
  db: Database;
  /** Cookie store ids whose removal this process started; onRemoved ignores them. */
  ownRemovals: Set<string>;
}

export function containerNameFor(profileName: string, profileId: string): string {
  // A recovery hint only. Ownership is proven by the stored cookieStoreId,
  // never by this name.
  return `Seshift · ${profileName} · ${profileId.slice(0, 4)}`;
}

export function validateProfileName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new SeshiftError(ERRORS.invalidProfile, "Enter a profile name.");
  if (trimmed.length > 100) throw new SeshiftError(ERRORS.invalidProfile, "Profile names are limited to 100 characters.");
  return trimmed;
}

function findProfile(db: ExtensionDatabase, profileId: string): AccountProfile {
  const profile = db.profiles.find((p) => p.id === profileId);
  if (!profile) throw new SeshiftError(ERRORS.profileNotFound, "That profile no longer exists.", profileId);
  return profile;
}

export async function getSupportedValues(apis: FirefoxApis): Promise<SupportedValues> {
  try {
    const [colors, icons] = await Promise.all([
      apis.contextualIdentities.getSupportedColors(),
      apis.contextualIdentities.getSupportedIcons(),
    ]);
    if (!Array.isArray(colors) || colors.length === 0 || !Array.isArray(icons) || icons.length === 0) {
      throw new Error("empty supported lists");
    }
    return { colors, icons };
  } catch {
    throw new SeshiftError(
      ERRORS.containerUnavailable,
      "Firefox containers are unavailable. Check that Container Tabs are enabled, then try again.",
    );
  }
}

function assertSupported(value: string, allowed: string[], kind: string): void {
  if (!allowed.includes(value)) {
    throw new SeshiftError(ERRORS.invalidProfile, `Choose a supported ${kind} for this profile.`);
  }
}

/**
 * Create a fresh profile. The container is created only after a `creating`
 * record is persisted, and the record is marked active only after Firefox
 * returns the new cookieStoreId. Opening a tab is the caller's job, so a
 * tab failure can never roll back a valid profile.
 */
export async function createProfile(
  deps: ProfileDeps,
  input: { siteKey: string; name: string; color: string; icon: string; supported: SupportedValues },
): Promise<AccountProfile> {
  const name = validateProfileName(input.name);
  const color = normalizeColor(input.color);
  const icon = input.icon;
  assertSupported(color, input.supported.colors.map((c) => c.color), "color");
  assertSupported(icon, input.supported.icons.map((i) => i.icon), "icon");
  if (!input.siteKey.startsWith("domain:") && !input.siteKey.startsWith("origin:")) {
    throw new SeshiftError(ERRORS.invalidProfile, "That website cannot be used for a profile.");
  }

  const id = newProfileId();
  const now = Date.now();
  const creating: AccountProfile = {
    id,
    siteKey: input.siteKey,
    name,
    color,
    icon,
    cookieStoreId: null,
    createdAt: now,
    lastUsedAt: null,
    status: "creating",
  };
  await deps.db.update((db) => {
    db.profiles.push(creating);
  });

  let identity: ContextualIdentity;
  try {
    identity = await deps.apis.contextualIdentities.create({
      name: containerNameFor(name, id),
      color,
      icon,
    });
  } catch {
    // No identity was returned, so ownership of any orphan cannot be
    // proven. Keep a recovery-required record instead of deleting it.
    await deps.db.update((db) => {
      const p = findProfile(db, id);
      p.status = "recovery-required";
    });
    throw new SeshiftError(
      ERRORS.containerCreateFailed,
      "The new container could not be created. The profile was kept for recovery.",
      id,
    );
  }
  if (!identity.cookieStoreId) {
    await deps.db.update((db) => {
      const p = findProfile(db, id);
      p.status = "recovery-required";
    });
    throw new SeshiftError(ERRORS.containerCreateFailed, "Firefox did not return a container for the new profile.", id);
  }

  const active = await deps.db.update((db) => {
    const p = findProfile(db, id);
    p.cookieStoreId = identity.cookieStoreId;
    p.status = "active";
    return { ...p };
  });
  return active;
}

export async function listProfiles(deps: ProfileDeps, siteKey?: string): Promise<AccountProfile[]> {
  return deps.db.read((db) =>
    db.profiles
      .filter((p) => siteKey === undefined || p.siteKey === siteKey)
      .map((p) => ({ ...p }))
      .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) || b.createdAt - a.createdAt),
  );
}

export async function getProfile(deps: ProfileDeps, profileId: string): Promise<AccountProfile> {
  return deps.db.read((db) => ({ ...findProfile(db, profileId) }));
}

async function identityExists(apis: FirefoxApis, cookieStoreId: string): Promise<boolean> {
  try {
    const identities = await apis.contextualIdentities.query({});
    return identities.some((i) => i.cookieStoreId === cookieStoreId);
  } catch {
    return false;
  }
}

/** Rename / change appearance. Firefox is updated first for owned containers. */
export async function updateProfile(
  deps: ProfileDeps,
  input: { profileId: string; name: string; color: string; icon: string; supported: SupportedValues },
): Promise<AccountProfile> {
  const name = validateProfileName(input.name);
  const color = normalizeColor(input.color);
  assertSupported(color, input.supported.colors.map((c) => c.color), "color");
  assertSupported(input.icon, input.supported.icons.map((i) => i.icon), "icon");

  const current = await getProfile(deps, input.profileId);
  if (current.status === "deleting") {
    throw new SeshiftError(ERRORS.invalidState, "This profile is being deleted and cannot be changed.");
  }
  if (current.cookieStoreId && current.status !== "missing") {
    try {
      await deps.apis.contextualIdentities.update(current.cookieStoreId, {
        name: containerNameFor(name, current.id),
        color,
        icon: input.icon,
      });
    } catch {
      throw new SeshiftError(ERRORS.containerUnavailable, "The container could not be updated. The profile was left unchanged.");
    }
  }
  return deps.db.update((db) => {
    const p = findProfile(db, input.profileId);
    p.name = name;
    p.color = color;
    p.icon = input.icon;
    return { ...p };
  });
}

/** Count tabs whose cookieStoreId exactly matches the profile. */
export async function countProfileTabs(deps: ProfileDeps, profileId: string): Promise<number> {
  const profile = await getProfile(deps, profileId);
  if (!profile.cookieStoreId) return 0;
  const tabs = await deps.apis.tabs.query({ cookieStoreId: profile.cookieStoreId });
  return tabs.filter((t) => t.cookieStoreId === profile.cookieStoreId).length;
}

/**
 * Delete a profile with the close-before-remove policy. Metadata is removed
 * only after Firefox confirms identity removal (or proves it is already
 * gone). Any failure leaves the metadata in a recoverable state.
 */
export async function deleteProfile(deps: ProfileDeps, profileId: string): Promise<void> {
  const profile = await getProfile(deps, profileId);
  const previousStatus: ProfileStatus = profile.status;
  if (previousStatus === "deleting") {
    // A second delete while one is in progress must not start a parallel
    // removal of the same container.
    throw new SeshiftError(ERRORS.invalidState, "This profile is already being deleted.");
  }

  // A pending switch must never close the source tab after its profile
  // starts deleting; fail those operations first (implemented in the
  // switching module via failPendingSwitchesForProfile when available).
  // This module stays independent of switching: callers in the background
  // layer fail pending switches before calling deleteProfile.

  if (!profile.cookieStoreId) {
    await deps.db.update((db) => {
      db.profiles = db.profiles.filter((p) => p.id !== profileId);
    });
    return;
  }
  const cookieStoreId = profile.cookieStoreId;

  if (previousStatus !== "missing") {
    await deps.db.update((db) => {
      findProfile(db, profileId).status = "deleting";
    });
  }

  try {
    const tabs = await deps.apis.tabs.query({ cookieStoreId });
    const ids = tabs
      .filter((t) => t.cookieStoreId === cookieStoreId && typeof t.id === "number")
      .map((t) => t.id as number);
    if (ids.length > 0) {
      await deps.apis.tabs.remove(ids);
    }
  } catch {
    await deps.db.update((db) => {
      const p = db.profiles.find((x) => x.id === profileId);
      if (p && p.status === "deleting") p.status = previousStatus;
    });
    throw new SeshiftError(ERRORS.tabRemoveFailed, "The profile's tabs could not be closed, so nothing was deleted.");
  }

  if (previousStatus === "missing") {
    // The identity is already gone; only the metadata remains.
    await deps.db.update((db) => {
      db.profiles = db.profiles.filter((p) => p.id !== profileId);
    });
    return;
  }

  deps.ownRemovals.add(cookieStoreId);
  try {
    await deps.apis.contextualIdentities.remove(cookieStoreId);
  } catch {
    deps.ownRemovals.delete(cookieStoreId);
    // Removal may have raced an external deletion. Only treat the identity
    // as gone when Firefox itself says it no longer exists.
    if (await identityExists(deps.apis, cookieStoreId)) {
      await deps.db.update((db) => {
        const p = db.profiles.find((x) => x.id === profileId);
        if (p && p.status === "deleting") p.status = "active";
      });
      throw new SeshiftError(ERRORS.containerRemoveFailed, "The container could not be removed. The profile was kept so you can retry.");
    }
    // Identity is gone: deletion is effectively complete.
  } finally {
    deps.ownRemovals.delete(cookieStoreId);
  }

  await deps.db.update((db) => {
    db.profiles = db.profiles.filter((p) => p.id !== profileId);
  });
}

/** Create a fresh container for a missing / recovery-required profile. */
export async function recreateProfile(
  deps: ProfileDeps,
  profileId: string,
  supported: SupportedValues,
): Promise<AccountProfile> {
  const current = await getProfile(deps, profileId);
  if (current.status !== "missing" && current.status !== "recovery-required") {
    throw new SeshiftError(ERRORS.invalidState, "Only a missing profile can be recreated.");
  }
  assertSupported(current.color, supported.colors.map((c) => c.color), "color");
  assertSupported(current.icon, supported.icons.map((i) => i.icon), "icon");
  let identity: ContextualIdentity;
  try {
    identity = await deps.apis.contextualIdentities.create({
      name: containerNameFor(current.name, current.id),
      color: current.color,
      icon: current.icon,
    });
  } catch {
    throw new SeshiftError(ERRORS.containerCreateFailed, "A replacement container could not be created. The profile was kept.");
  }
  return deps.db.update((db) => {
    const p = findProfile(db, profileId);
    p.cookieStoreId = identity.cookieStoreId;
    p.status = "active";
    return { ...p };
  });
}

/** Handle an identity removed outside Seshift. Never deletes metadata. */
export async function handleExternalRemoval(deps: ProfileDeps, cookieStoreId: string): Promise<void> {
  if (deps.ownRemovals.has(cookieStoreId)) return;
  await deps.db.update((db) => {
    for (const p of db.profiles) {
      if (p.cookieStoreId === cookieStoreId && p.status !== "deleting") {
        p.status = "missing";
      }
    }
  });
}

/**
 * Reconcile stored profiles with Firefox identities on startup/wake.
 * - `creating` with a stored identity becomes active; without one it
 *   becomes recovery-required (an orphan may exist, ownership unproven).
 * - `deleting` whose identity is already gone finishes by dropping the
 *   metadata; otherwise it stays deleting for an explicit retry.
 * - `active` whose identity is gone becomes missing; `missing` whose
 *   identity exists again becomes active (exact cookieStoreId match).
 * - Navigating pending switches cannot be proven complete, so they fail;
 *   the source tab was never closed on their account.
 */
export async function reconcileOnStartup(deps: ProfileDeps): Promise<void> {
  let identities: ContextualIdentity[];
  try {
    identities = await deps.apis.contextualIdentities.query({});
  } catch {
    // Containers unavailable: do not mutate any profile on that basis.
    return;
  }
  const existing = new Set(identities.map((i) => i.cookieStoreId));
  await deps.db.update((db) => {
    const kept: AccountProfile[] = [];
    for (const p of db.profiles) {
      if (p.status === "deleting") {
        if (p.cookieStoreId && !existing.has(p.cookieStoreId)) continue; // deletion confirmed
        kept.push(p);
        continue;
      }
      if (p.status === "creating") {
        if (p.cookieStoreId && existing.has(p.cookieStoreId)) p.status = "active";
        else if (!p.cookieStoreId) p.status = "recovery-required";
        else p.status = "recovery-required";
        kept.push(p);
        continue;
      }
      if (p.cookieStoreId) {
        if (p.status === "active" && !existing.has(p.cookieStoreId)) p.status = "missing";
        else if (p.status === "missing" && existing.has(p.cookieStoreId)) p.status = "active";
        else if (p.status === "recovery-required" && existing.has(p.cookieStoreId)) p.status = "active";
      }
      kept.push(p);
    }
    db.profiles = kept;
    for (const pending of db.pendingSwitches) {
      if (pending.outcome === "navigating") pending.outcome = "failed";
    }
    // Bound the terminal-operation history so it cannot grow without limit.
    if (db.pendingSwitches.length > 50) {
      db.pendingSwitches = db.pendingSwitches.slice(-50);
    }
  });
}

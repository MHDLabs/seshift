import { SeshiftError, ERRORS } from "./errors.js";
import type { StorageArea } from "./firefox.js";

export type ProfileStatus = "creating" | "active" | "missing" | "deleting" | "recovery-required";
export type SwitchBehavior = "open-new-tab" | "replace-current-tab";
export type Theme = "system" | "dark" | "light";

export interface AccountProfile {
  id: string;
  siteKey: string;
  name: string;
  color: string;
  icon: string;
  cookieStoreId: string | null;
  createdAt: number;
  lastUsedAt: number | null;
  status: ProfileStatus;
}

export interface ExtensionSettings {
  switchBehavior: SwitchBehavior;
  theme: Theme;
}

export interface PendingSwitch {
  id: string;
  profileId: string;
  sourceTabId: number;
  destinationTabId: number;
  createdAt: number;
  outcome: "navigating" | "completed" | "failed";
}

export interface ExtensionDatabase {
  schemaVersion: number;
  profiles: AccountProfile[];
  settings: ExtensionSettings;
  pendingSwitches: PendingSwitch[];
}

export const CURRENT_SCHEMA_VERSION = 1;
export const DB_STORAGE_KEY = "seshift-db-v1";

const STATUSES: ProfileStatus[] = ["creating", "active", "missing", "deleting", "recovery-required"];

// Firefox 153 renamed two container colors; legacy stored values are
// normalised so old records keep matching what Firefox now reports.
const LEGACY_COLORS: Record<string, string> = { turquoise: "cyan", toolbar: "gray" };

export function normalizeColor(color: string): string {
  return LEGACY_COLORS[color] ?? color;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}

export function defaultSettings(): ExtensionSettings {
  return { switchBehavior: "open-new-tab", theme: "system" };
}

export function defaultDatabase(): ExtensionDatabase {
  return { schemaVersion: CURRENT_SCHEMA_VERSION, profiles: [], settings: defaultSettings(), pendingSwitches: [] };
}

function validateProfile(raw: unknown): AccountProfile | null {
  if (!isRecord(raw)) return null;
  if (!isNonEmptyString(raw.id)) return null;
  if (!isNonEmptyString(raw.siteKey)) return null;
  if (!raw.siteKey.startsWith("domain:") && !raw.siteKey.startsWith("origin:")) return null;
  if (typeof raw.name !== "string" || raw.name.trim().length === 0 || raw.name.length > 100) return null;
  if (!isNonEmptyString(raw.color) || !isNonEmptyString(raw.icon)) return null;
  if (raw.cookieStoreId !== null && !isNonEmptyString(raw.cookieStoreId)) return null;
  if (!isFiniteNumber(raw.createdAt)) return null;
  if (raw.lastUsedAt !== null && !isFiniteNumber(raw.lastUsedAt)) return null;
  const status = raw.status;
  if (typeof status !== "string" || !(STATUSES as string[]).includes(status)) return null;
  return {
    id: raw.id,
    siteKey: raw.siteKey,
    name: raw.name,
    color: normalizeColor(raw.color),
    icon: raw.icon,
    cookieStoreId: raw.cookieStoreId,
    createdAt: raw.createdAt,
    lastUsedAt: raw.lastUsedAt,
    status: status as ProfileStatus,
  };
}

function validateSettings(raw: unknown): ExtensionSettings {
  if (!isRecord(raw)) return defaultSettings();
  const switchBehavior = raw.switchBehavior === "replace-current-tab" ? "replace-current-tab" : "open-new-tab";
  const theme = raw.theme === "dark" || raw.theme === "light" ? raw.theme : "system";
  return { switchBehavior, theme };
}

function validatePendingSwitch(raw: unknown): PendingSwitch | null {
  if (!isRecord(raw)) return null;
  if (!isNonEmptyString(raw.id) || !isNonEmptyString(raw.profileId)) return null;
  const sourceTabId = raw.sourceTabId;
  const destinationTabId = raw.destinationTabId;
  if (typeof sourceTabId !== "number" || !Number.isInteger(sourceTabId)) return null;
  if (typeof destinationTabId !== "number" || !Number.isInteger(destinationTabId)) return null;
  if (!isFiniteNumber(raw.createdAt)) return null;
  if (raw.outcome !== "navigating" && raw.outcome !== "completed" && raw.outcome !== "failed") return null;
  return {
    id: raw.id,
    profileId: raw.profileId,
    sourceTabId,
    destinationTabId,
    createdAt: raw.createdAt,
    outcome: raw.outcome,
  };
}

/**
 * Validate and migrate any stored value to the current schema.
 * Returns null for data that cannot be salvaged; callers then start from
 * defaults rather than trusting malformed state. Unknown fields are dropped
 * and duplicate profile ids keep only their first record.
 */
export function validateDatabase(raw: unknown): ExtensionDatabase | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return null;
  const version = raw.schemaVersion;
  if (version !== undefined && version !== 1 && version !== 0) return null;
  if (!Array.isArray(raw.profiles)) return null;
  const profiles: AccountProfile[] = [];
  const seen = new Set<string>();
  for (const item of raw.profiles) {
    const profile = validateProfile(item);
    if (!profile || seen.has(profile.id)) continue;
    seen.add(profile.id);
    profiles.push(profile);
  }
  // A stored record with a profiles array but only malformed entries is
  // treated as corrupt only when other fields are also unusable; dropping
  // bad entries while keeping valid ones is the safer recovery.
  const pendingSwitches: PendingSwitch[] = [];
  if (Array.isArray(raw.pendingSwitches)) {
    for (const item of raw.pendingSwitches) {
      const pending = validatePendingSwitch(item);
      if (pending) pendingSwitches.push(pending);
    }
  }
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profiles,
    settings: validateSettings(raw.settings),
    pendingSwitches,
  };
}

export function newProfileId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `profile-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

export function newOperationId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `op-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

/**
 * Serialized access to the single database record. The queue is an
 * in-memory concurrency aid only; `browser.storage.local` stays
 * authoritative, and every update re-reads it so a background restart
 * cannot resurrect stale in-memory state.
 */
export class Database {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly storage: StorageArea;

  constructor(storage: StorageArea) {
    this.storage = storage;
  }

  /** Read the stored record without queueing (used inside queued work). */
  private async loadFromStorage(): Promise<ExtensionDatabase> {
    let raw: unknown;
    try {
      const result = await this.storage.get(DB_STORAGE_KEY);
      raw = result[DB_STORAGE_KEY];
    } catch {
      throw new SeshiftError(ERRORS.storageFailed, "Profile storage could not be read.", undefined);
    }
    if (raw === undefined) return defaultDatabase();
    const validated = validateDatabase(raw);
    // Migrate in place on first read when the stored shape is salvageable.
    if (validated) return validated;
    return defaultDatabase();
  }

  /** Read through the queue so a read never races a queued write. */
  async load(): Promise<ExtensionDatabase> {
    const run = this.queue.then(() => this.loadFromStorage());
    this.queue = run.catch(() => undefined);
    return run;
  }

  async save(db: ExtensionDatabase): Promise<void> {
    try {
      await this.storage.set({ [DB_STORAGE_KEY]: db });
    } catch {
      throw new SeshiftError(ERRORS.storageFailed, "Profile storage could not be written.");
    }
  }

  /** Run `fn` against the freshest database, serially, and persist the result. */
  update<T>(fn: (db: ExtensionDatabase) => T | Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const db = await this.loadFromStorage();
      const result = await fn(db);
      await this.save(db);
      return result;
    });
    // Keep the chain alive after a failure so one bad write cannot wedge
    // every later operation; the caller still sees its own rejection.
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Read without writing, through the queue so reads never race a write. */
  read<T>(fn: (db: ExtensionDatabase) => T | Promise<T>): Promise<T> {
    const run = this.queue.then(async () => fn(await this.loadFromStorage()));
    this.queue = run.catch(() => undefined);
    return run;
  }
}

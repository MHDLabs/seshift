import { Database, type ExtensionSettings } from "./db.js";
import { SeshiftError, ERRORS } from "./errors.js";
import type { FirefoxApis, Tab } from "./firefox.js";
import {
  countProfileTabs,
  createProfile,
  deleteProfile,
  getProfile,
  getSupportedValues,
  handleExternalRemoval,
  listProfiles,
  recreateProfile,
  reconcileOnStartup,
  updateProfile,
  type SupportedValues,
} from "./profiles.js";
import { SwitchService } from "./switching.js";
import { resolveSiteKey } from "./siteKey.js";

export type BackgroundMessage =
  | { type: "get-context" }
  | { type: "list-profiles"; siteKey?: string }
  | { type: "get-supported" }
  | { type: "get-settings" }
  | { type: "update-settings"; settings: Partial<ExtensionSettings> }
  | { type: "create-profile"; siteKey: string; name: string; color: string; icon: string; openUrl?: string }
  | { type: "switch-profile"; profileId: string; behavior: "open-new-tab" | "replace-current-tab" }
  | { type: "update-profile"; profileId: string; name: string; color: string; icon: string }
  | { type: "delete-profile"; profileId: string }
  | { type: "recreate-profile"; profileId: string }
  | { type: "count-tabs"; profileId: string }
  | { type: "open-manager" };

export interface CurrentContext {
  url: string | undefined;
  siteKey: string | null;
  unsupportedReason: string | null;
  tabId: number | undefined;
}

async function activeTab(apis: FirefoxApis): Promise<Tab | undefined> {
  const tabs = await apis.tabs.query({ active: true, currentWindow: true });
  return tabs[0];
}

function toErrorPayload(error: unknown): { ok: false; code: string; message: string; profileId?: string } {
  if (error instanceof SeshiftError) {
    return { ok: false, code: error.code, message: error.message, profileId: error.profileId };
  }
  return { ok: false, code: ERRORS.switchFailed, message: "Something went wrong. Your tabs and profiles were left unchanged." };
}

/**
 * Wire all background listeners. Called once at module startup in the
 * real entry point; listeners are registered synchronously so a
 * suspended event page re-registers them on wake.
 */
export function startBackground(apis: FirefoxApis): {
  db: Database;
  switching: SwitchService;
  handleMessage: (message: BackgroundMessage) => Promise<unknown>;
  reconcile: () => Promise<void>;
} {
  const db = new Database(apis.storage.local);
  const ownRemovals = new Set<string>();
  const profileDeps = { apis, db, ownRemovals };
  const switching = new SwitchService({ apis, db });
  let supportedCache: SupportedValues | null = null;

  const getSupported = async (): Promise<SupportedValues> => {
    if (!supportedCache) supportedCache = await getSupportedValues(apis);
    return supportedCache;
  };

  let reconcilePromise: Promise<void> | null = null;
  const reconcile = (): Promise<void> => {
    if (!reconcilePromise) {
      reconcilePromise = (async () => {
        await reconcileOnStartup(profileDeps);
        await switching.restorePending();
      })().finally(() => {
        reconcilePromise = null;
      });
    }
    return reconcilePromise;
  };

  const handleMessage = async (message: BackgroundMessage): Promise<unknown> => {
    try {
      switch (message.type) {
        case "get-context": {
          let tab: Tab | undefined;
          try {
            tab = await activeTab(apis);
          } catch {
            tab = undefined;
          }
          const resolved = tab?.url ? resolveSiteKey(tab.url) : { ok: false as const, reason: "no-tab" };
          const context: CurrentContext = {
            url: tab?.url,
            siteKey: resolved.ok ? resolved.siteKey : null,
            unsupportedReason: resolved.ok ? null : resolved.reason,
            tabId: tab?.id,
          };
          return { ok: true, context };
        }
        case "list-profiles": {
          await reconcile();
          return { ok: true, profiles: await listProfiles(profileDeps, message.siteKey) };
        }
        case "get-supported": {
          const supported = await getSupported();
          return { ok: true, supported };
        }
        case "get-settings": {
          const loaded = await db.load();
          return { ok: true, settings: loaded.settings };
        }
        case "update-settings": {
          const settings = await db.update((loaded) => {
            if (message.settings.switchBehavior) loaded.settings.switchBehavior = message.settings.switchBehavior;
            if (message.settings.theme) loaded.settings.theme = message.settings.theme;
            return { ...loaded.settings };
          });
          return { ok: true, settings };
        }
        case "create-profile": {
          const supported = await getSupported();
          const profile = await createProfile(profileDeps, {
            siteKey: message.siteKey,
            name: message.name,
            color: message.color,
            icon: message.icon,
            supported,
          });
          // Opening the first tab is best-effort after creation: a tab
          // failure must not roll back the valid profile.
          const openUrl = message.openUrl;
          if (openUrl && profile.cookieStoreId) {
            try {
              await apis.tabs.create({ url: openUrl, cookieStoreId: profile.cookieStoreId, active: true });
            } catch {
              return {
                ok: true,
                profile,
                tabOpened: false,
                warning: "The profile was created, but its first tab could not be opened. Open it from the profile list.",
              };
            }
          }
          return { ok: true, profile, tabOpened: true };
        }
        case "switch-profile": {
          const tab = await activeTab(apis);
          if (!tab || typeof tab.id !== "number") {
            throw new SeshiftError(ERRORS.unsupportedUrl, "No current tab could be determined.");
          }
          if (message.behavior === "replace-current-tab") {
            const result = await switching.switchReplace({ profileId: message.profileId, sourceTab: tab });
            return { ok: true, ...result };
          }
          const result = await switching.switchOpen({ profileId: message.profileId, sourceTab: tab });
          return { ok: true, ...result };
        }
        case "update-profile": {
          const supported = await getSupported();
          const profile = await updateProfile(profileDeps, {
            profileId: message.profileId,
            name: message.name,
            color: message.color,
            icon: message.icon,
            supported,
          });
          return { ok: true, profile };
        }
        case "delete-profile": {
          // Fail pending switches first (serialized against any switch
          // initiation for this profile) so a later navigation event
          // cannot close a source tab for a profile being deleted.
          await switching.failPendingSwitchesForProfile(message.profileId);
          await deleteProfile(profileDeps, message.profileId);
          return { ok: true };
        }
        case "recreate-profile": {
          const supported = await getSupported();
          const profile = await recreateProfile(profileDeps, message.profileId, supported);
          return { ok: true, profile };
        }
        case "count-tabs": {
          return { ok: true, count: await countProfileTabs(profileDeps, message.profileId) };
        }
        case "open-manager": {
          // Handled by the UI via runtime.openOptionsPage when available;
          // kept as a message so the popup does not need extra permissions.
          const runtime = apis as unknown as { runtime: { openOptionsPage?: () => Promise<void> } };
          if (runtime.runtime.openOptionsPage) await runtime.runtime.openOptionsPage();
          return { ok: true };
        }
        default:
          return { ok: false, code: ERRORS.invalidState, message: "Unknown request." };
      }
    } catch (error) {
      return toErrorPayload(error);
    }
  };

  // Listeners are registered synchronously at startup. No await before
  // these calls, so an event-page wake cannot miss an event.
  apis.contextualIdentities.onRemoved.addListener((changeInfo) => {
    void handleExternalRemoval(profileDeps, changeInfo.contextualIdentity.cookieStoreId).catch(() => undefined);
  });
  apis.webNavigation.onCompleted.addListener((details) => {
    void switching.handleNavigation(details, "completed").catch(() => undefined);
  });
  apis.webNavigation.onErrorOccurred.addListener((details) => {
    void switching.handleNavigation(details, "error").catch(() => undefined);
  });
  apis.tabs.onRemoved.addListener((tabId) => {
    void switching.handleTabRemoved(tabId).catch(() => undefined);
  });
  apis.runtime.onMessage.addListener((message) => {
    // Firefox supports returning a promise from the listener.
    return handleMessage(message as BackgroundMessage) as never;
  });
  const runReconcile = (): void => {
    void reconcile().catch(() => undefined);
  };
  apis.runtime.onStartup.addListener(runReconcile);
  apis.runtime.onInstalled.addListener(runReconcile);

  return { db, switching, handleMessage, reconcile };
}

export async function getProfileForTest(deps: { apis: FirefoxApis; db: Database }, profileId: string) {
  return getProfile({ apis: deps.apis, db: deps.db, ownRemovals: new Set() }, profileId);
}

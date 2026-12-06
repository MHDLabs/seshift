import { Database, newOperationId, type PendingSwitch } from "./db.js";
import { SeshiftError, ERRORS } from "./errors.js";
import type { FirefoxApis, NavigationDetails, Tab } from "./firefox.js";
import { requireSiteKey } from "./siteKey.js";
import { getProfile, type ProfileDeps } from "./profiles.js";

export interface SwitchDeps {
  apis: FirefoxApis;
  db: Database;
}

type Waiter = {
  resolve: (value: { destinationTabId: number }) => void;
  reject: (error: Error) => void;
};

/**
 * Destination-first switching.
 *
 * Switch & Open creates the destination tab directly. Switch Current Tab
 * creates an about:blank destination, persists a pending switch, navigates
 * it, and only closes the source after a top-level webNavigation completion
 * has been durably recorded. Any failure path leaves the source tab open.
 * Pending state lives in storage.local, so a background restart cannot lose
 * the "do not close the source" guarantee; on restart, navigating pending
 * switches are failed by reconciliation and the source is preserved.
 */
export class SwitchService {
  private readonly deps: SwitchDeps;
  private readonly waiters = new Map<string, Waiter>();
  /** Terminal outcomes that arrived before a waiter was registered. */
  private readonly terminalResults = new Map<string, { error?: Error; value?: { destinationTabId: number } }>();
  /** Destination tab id -> pending switch id, for in-memory event routing. */
  private readonly byDestination = new Map<number, string>();
  private readonly locks = new Map<string, Promise<void>>();

  /**
   * Serialize short initiation phases per profile so a delete cannot slip
   * between a switch's destination creation and its persisted pending
   * record. Long waits for navigation happen outside the lock.
   */
  async exclusive<T>(profileId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(profileId) ?? Promise.resolve();
    const task = (async () => {
      await previous.catch(() => undefined);
      return fn();
    })();
    const done = task.then(
      () => undefined,
      () => undefined,
    );
    this.locks.set(profileId, done);
    try {
      return await task;
    } finally {
      if (this.locks.get(profileId) === done) this.locks.delete(profileId);
    }
  }

  constructor(deps: SwitchDeps) {
    this.deps = deps;
  }

  /** Rebuild in-memory routing for pending switches after a restart. */
  async restorePending(): Promise<void> {
    const db = await this.deps.db.load();
    for (const pending of db.pendingSwitches) {
      if (pending.outcome === "navigating") this.byDestination.set(pending.destinationTabId, pending.id);
    }
  }

  private async getPending(pendingId: string): Promise<PendingSwitch | undefined> {
    const db = await this.deps.db.load();
    return db.pendingSwitches.find((p) => p.id === pendingId);
  }

  private async setOutcome(pendingId: string, outcome: PendingSwitch["outcome"]): Promise<PendingSwitch | undefined> {
    return this.deps.db.update((db) => {
      const pending = db.pendingSwitches.find((p) => p.id === pendingId);
      if (pending) pending.outcome = outcome;
      return pending ? { ...pending } : undefined;
    });
  }

  private settleWaiter(pendingId: string, error?: Error, value?: { destinationTabId: number }): void {
    const waiter = this.waiters.get(pendingId);
    if (!waiter) {
      this.terminalResults.set(pendingId, { error, value });
      return;
    }
    this.waiters.delete(pendingId);
    if (error) waiter.reject(error);
    else if (value) waiter.resolve(value);
  }

  private registerWaiter(pendingId: string): Promise<{ destinationTabId: number }> {
    return new Promise((resolve, reject) => {
      const terminal = this.terminalResults.get(pendingId);
      if (terminal) {
        this.terminalResults.delete(pendingId);
        if (terminal.error) reject(terminal.error);
        else if (terminal.value) resolve(terminal.value);
        else reject(new SeshiftError(ERRORS.switchFailed, "The switch did not complete."));
        return;
      }
      this.waiters.set(pendingId, { resolve, reject });
    });
  }

  /** Fail every navigating pending switch for a profile (e.g. it is deleting). */
  async failPendingSwitchesForProfile(profileId: string): Promise<void> {
    return this.exclusive(profileId, async () => this.failPendingSwitchesLocked(profileId));
  }

  private async failPendingSwitchesLocked(profileId: string): Promise<void> {
    const failedIds: string[] = [];
    await this.deps.db.update((db) => {
      for (const pending of db.pendingSwitches) {
        if (pending.profileId === profileId && pending.outcome === "navigating") {
          pending.outcome = "failed";
          failedIds.push(pending.id);
        }
      }
    });
    for (const id of failedIds) {
      const pending = await this.getPending(id);
      if (pending) this.byDestination.delete(pending.destinationTabId);
      this.settleWaiter(id, new SeshiftError(ERRORS.switchFailed, "The switch was cancelled because the profile is being deleted."));
    }
  }

  async switchOpen(input: { profileId: string; sourceTab: Tab }): Promise<{ destinationTabId: number }> {
    return this.exclusive(input.profileId, async () => this.switchOpenLocked(input));
  }

  private async switchOpenLocked(input: { profileId: string; sourceTab: Tab }): Promise<{ destinationTabId: number }> {
    const { profile, url } = await this.validateSwitch(input.profileId, input.sourceTab);
    let destination: Tab;
    try {
      destination = await this.deps.apis.tabs.create({
        url,
        cookieStoreId: profile.cookieStoreId as string,
        active: true,
        windowId: input.sourceTab.windowId,
      });
    } catch {
      throw new SeshiftError(ERRORS.tabCreateFailed, "The destination tab could not be created. Your current tab was left open.");
    }
    if (typeof destination.id !== "number") {
      throw new SeshiftError(ERRORS.tabCreateFailed, "The destination tab could not be created. Your current tab was left open.");
    }
    await this.markUsed(profile.id);
    return { destinationTabId: destination.id };
  }

  async switchReplace(input: { profileId: string; sourceTab: Tab }): Promise<{ destinationTabId: number }> {
    const pending = await this.exclusive(input.profileId, async () => this.beginReplace(input));
    return this.registerWaiter(pending.id);
  }

  private async beginReplace(input: { profileId: string; sourceTab: Tab }): Promise<PendingSwitch> {
    const { profile, url } = await this.validateSwitch(input.profileId, input.sourceTab);
    const sourceTabId = input.sourceTab.id as number;

    // Create the destination first, as about:blank, so early navigation
    // events cannot be lost before the pending operation is persisted.
    let destination: Tab;
    try {
      destination = await this.deps.apis.tabs.create({
        url: "about:blank",
        cookieStoreId: profile.cookieStoreId as string,
        active: true,
        windowId: input.sourceTab.windowId,
      });
    } catch {
      throw new SeshiftError(ERRORS.tabCreateFailed, "The destination tab could not be created. Your current tab was left open.");
    }
    if (typeof destination.id !== "number") {
      throw new SeshiftError(ERRORS.tabCreateFailed, "The destination tab could not be created. Your current tab was left open.");
    }
    const destinationTabId = destination.id;

    const pending: PendingSwitch = {
      id: newOperationId(),
      profileId: profile.id,
      sourceTabId,
      destinationTabId,
      createdAt: Date.now(),
      outcome: "navigating",
    };
    await this.deps.db.update((db) => {
      db.pendingSwitches.push(pending);
    });
    this.byDestination.set(destinationTabId, pending.id);

    try {
      await this.deps.apis.tabs.update(destinationTabId, { url });
    } catch {
      await this.setOutcome(pending.id, "failed");
      this.byDestination.delete(destinationTabId);
      throw new SeshiftError(ERRORS.tabUpdateFailed, "The destination could not be navigated. Your current tab was left open.");
    }
    return pending;
  }

  private async validateSwitch(
    profileId: string,
    sourceTab: Tab,
  ): Promise<{ profile: { id: string; siteKey: string; cookieStoreId: string | null; status: string }; url: string }> {
    if (typeof sourceTab.id !== "number") {
      throw new SeshiftError(ERRORS.unsupportedUrl, "No current tab could be determined.");
    }
    const url = sourceTab.url;
    if (!url) throw new SeshiftError(ERRORS.unsupportedUrl, "This page does not have a supported website address.");
    const siteKey = requireSiteKey(url);
    const deps: ProfileDeps = { apis: this.deps.apis, db: this.deps.db, ownRemovals: new Set() };
    const profile = await getProfile(deps, profileId);
    if (profile.status !== "active" || !profile.cookieStoreId) {
      throw new SeshiftError(ERRORS.invalidState, "That profile is not available for switching.");
    }
    if (profile.siteKey !== siteKey) {
      throw new SeshiftError(ERRORS.wrongSite, "That profile belongs to a different website.");
    }
    return { profile, url };
  }

  private async markUsed(profileId: string): Promise<void> {
    await this.deps.db.update((db) => {
      const p = db.profiles.find((x) => x.id === profileId);
      if (p) p.lastUsedAt = Date.now();
    });
  }

  /** Complete a pending switch: record completion, then close the source. */
  private async completePending(pending: PendingSwitch): Promise<void> {
    const recorded = await this.setOutcome(pending.id, "completed");
    this.byDestination.delete(pending.destinationTabId);
    if (!recorded) return;
    // The source may already be gone (closed by the user); that is fine.
    let sourceExists = true;
    try {
      await this.deps.apis.tabs.get(pending.sourceTabId);
    } catch {
      sourceExists = false;
    }
    if (sourceExists) {
      try {
        await this.deps.apis.tabs.remove(pending.sourceTabId);
      } catch {
        // Both tabs stay open. The switch itself completed; report the
        // removal failure to the waiter instead of hiding it.
        this.settleWaiter(
          pending.id,
          new SeshiftError(ERRORS.tabRemoveFailed, "The destination opened, but the original tab could not be closed. Both tabs are still open."),
          { destinationTabId: pending.destinationTabId },
        );
        return;
      }
    }
    await this.markUsed(pending.profileId);
    this.settleWaiter(pending.id, undefined, { destinationTabId: pending.destinationTabId });
  }

  private async failPending(pending: PendingSwitch, message: string): Promise<void> {
    await this.setOutcome(pending.id, "failed");
    this.byDestination.delete(pending.destinationTabId);
    this.settleWaiter(pending.id, new SeshiftError(ERRORS.switchFailed, message));
  }

  /**
   * Handle one webNavigation event. Only top-level events for a known
   * destination tab are processed; URLs are never stored or logged.
   */
  async handleNavigation(details: NavigationDetails, kind: "completed" | "error"): Promise<void> {
    if (details.frameId !== 0) return;
    let pendingId = this.byDestination.get(details.tabId);
    if (!pendingId) {
      // The background may have restarted since the switch began.
      const db = await this.deps.db.load();
      const pending = db.pendingSwitches.find(
        (p) => p.destinationTabId === details.tabId && p.outcome === "navigating",
      );
      if (!pending) return;
      pendingId = pending.id;
      this.byDestination.set(details.tabId, pendingId);
    }
    const pending = await this.getPending(pendingId);
    if (!pending || pending.outcome !== "navigating") return;
    if (kind === "error") {
      // The destination starts as about:blank and is then navigated to
      // the target URL; aborting that initial blank load fires an error
      // event for a non-http(s) URL. That is the setup sequence, not a
      // failed target navigation, so it must not fail the switch.
      if (!details.url.startsWith("http://") && !details.url.startsWith("https://")) return;
      // Firefox also reports NS_BINDING_ABORTED (error code 2152398850)
      // for a navigation that was superseded by another navigation in
      // the same tab. That happens routinely when the blank destination
      // is navigated to the target URL: the aborted event is followed
      // by the target navigation's own completion event. Failing on it
      // would discard the source tab's replacement for a navigation
      // that then succeeds, so aborted events are ignored and the
      // switch waits for the superseding navigation's outcome. A
      // genuinely failed target navigation reports a different error
      // (for example a DNS or connection error) for the http(s) URL.
      const errorText = details.error ?? "";
      if (errorText.includes("2152398850") || /abort/i.test(errorText)) return;
      await this.failPending(pending, "The destination navigation failed. Your current tab was left open.");
      return;
    }
    if (kind === "completed") {
      // Firefox loads an error document (about:neterror, about:certerror)
      // in the destination tab when the target navigation fails, and
      // that error document's load completes with an onCompleted event.
      // Treating any top-level completion as success would close the
      // source tab even though the site never loaded. Error documents
      // are unambiguous failures. Other non-http(s) completions, such
      // as the destination's initial about:blank load, are ignored:
      // the destination starts blank, so that load may complete
      // before the real navigation begins. Only an http(s) completion
      // counts as success; legitimate redirects stay http(s), so they
      // are unaffected. The event URL is used, never stored or logged.
      if (details.url.startsWith("about:neterror") || details.url.startsWith("about:certerror")) {
        await this.failPending(pending, "The destination page failed to load. Your current tab was left open.");
        return;
      }
      if (!details.url.startsWith("http://") && !details.url.startsWith("https://")) {
        return;
      }
      await this.completePending(pending);
    } else {
      await this.failPending(pending, "The destination navigation failed. Your current tab was left open.");
    }
  }

  /** A tab closed while a switch was pending: the source is preserved. */
  async handleTabRemoved(tabId: number): Promise<void> {
    const pendingId = this.byDestination.get(tabId);
    let pending: PendingSwitch | undefined;
    if (pendingId) pending = await this.getPending(pendingId);
    if (!pending) {
      const db = await this.deps.db.load();
      pending = db.pendingSwitches.find(
        (p) => p.outcome === "navigating" && (p.destinationTabId === tabId || p.sourceTabId === tabId),
      );
    }
    if (!pending || pending.outcome !== "navigating") return;
    if (pending.destinationTabId === tabId) {
      // Destination disappeared: preserve the source.
      await this.failPending(pending, "The destination tab was closed before its navigation completed. Your current tab was left open.");
    } else {
      // Source was closed by the user/external action: nothing to close.
      // Mark the switch failed so it is not left navigating forever; the
      // destination tab itself is left alone.
      await this.setOutcome(pending.id, "failed");
      this.byDestination.delete(pending.destinationTabId);
      this.settleWaiter(pending.id, new SeshiftError(ERRORS.switchFailed, "The original tab was closed during the switch."));
    }
  }
}

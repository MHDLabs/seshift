# Architecture

## 1. Architectural goal

Use Firefox's native contextual identities as the session boundary. Keep Seshift responsible only for profile metadata, website-key resolution, and user-initiated tab/container operations.

Do not build a parallel cookie store, authentication layer, or generic browser abstraction.

## 2. Runtime and compatibility

Target: Firefox Desktop WebExtension, Manifest V3.

**Minimum supported version: Firefox 153.0.** This baseline is selected from the documented API surface, not from a prototype test:

- Firefox 153+ provides `contextualIdentities.getSupportedColors()` and `getSupportedIcons()`.
- Firefox 153 is also the current ESR baseline recorded for this project, so one build can target Stable 153+ and ESR 153+.
- Firefox ESR 115 and older versions are outside the supported range.

Revisit this minimum only when Mozilla changes the relevant APIs or the project intentionally changes its compatibility policy.

Firefox's MV3 background implementation uses background scripts/event pages. Do not assume a Chromium-style MV3 service worker. Use Firefox's supported `background.scripts` form. MV3 event pages may be unloaded while idle, so:

- Register API event listeners synchronously at the top level.
- Persist durable operation state in `browser.storage.local`.
- Do not rely on module globals or timers surviving suspension.
- Make create, switch, and delete operations recoverable after background restart.

The extension has three small surfaces:

- Popup: current-site profile selection and creation.
- Background: privileged browser API operations and lifecycle recovery.
- Options page: profile management and settings.

Keep the first implementation small. Split modules only where it improves clarity or testability.

## 3. Proposed stack

- TypeScript for application code.
- Native HTML and CSS for UI.
- `tldts` for Public Suffix List-based registrable-domain resolution, with private domains enabled.
- esbuild for bundling.
- Vitest for pure logic and state-transition tests.
- Mozilla `web-ext` tooling for local validation and packaging.

Do not add a UI framework unless the plain DOM becomes a demonstrated maintenance problem. Do not add a dependency for functionality already provided by Firefox or the standard library.

## 4. Browser APIs

Expected APIs:

| API | Purpose |
|---|---|
| `browser.contextualIdentities` | Create, query, update, and remove Firefox containers |
| `browser.tabs` | Read the active tab after user action, open destination tabs, query tabs by container, and close tabs |
| `browser.storage.local` | Persist profile metadata and settings |
| `browser.webNavigation` | During a replace-current-tab switch only: confirm the destination tab's top-level navigation completed or failed, before closing the source tab |

Expected manifest permissions:

- `storage`
- `activeTab`
- `contextualIdentities`
- `cookies`
- `webNavigation`

Why `webNavigation` is present: a `tabs.onUpdated` completion check cannot reliably distinguish a successful navigation from a browser navigation failure. `webNavigation` provides the top-level `onCompleted` and `onErrorOccurred` events needed to honour the product guarantee that a failed destination navigation never closes the source tab. It is used only for in-progress Seshift switches, matched to the exact destination tab id and top-level frame (`frameId === 0`). Navigation URLs are never persisted, logged, or transmitted, and page content is never inspected. No URL filter is passed to the listeners: Firefox raises an exception for an empty filter object.

Why `cookies` is present: Firefox requires it when `tabs.create()` is given a `cookieStoreId`. Seshift does not call the Cookies API and does not read or write cookie values.

Why `activeTab` is present: it grants temporary access to the active tab after the user invokes the extension, allowing Seshift to read the current URL without broad site access.

Do not request:

- `<all_urls>` or host permissions.
- `tabs` unless a tested implementation requirement proves it necessary.
- `webRequest`, `scripting`, `history`, `browsingData`, `proxy`, or `nativeMessaging`.

The exact permission set must be checked against the built extension and AMO review before release.

If the user disables Firefox Container Tabs (for example through the relevant preference), contextual-identity API calls can reject. Surface a clear, recoverable unsupported/disabled-feature error; do not fall back to cookie handling or a different isolation mechanism.

## 5. Manifest requirements

The eventual Manifest V3 file must include:

- A stable `browser_specific_settings.gecko.id`.
- `browser_specific_settings.gecko.strict_min_version: "153.0"`.
- `browser_specific_settings.gecko.data_collection_permissions.required: ["none"]` because Seshift does not transmit collected data.
- Firefox background scripts, not a Chromium-only service worker.
- No remote executable code.

New AMO submissions have required the Gecko data collection declaration since November 3, 2025. Verify the current AMO rules again before submission. The manifest declaration must match the shipped behavior.

## 6. Site-key resolver

Input: active tab URL.

Output:

- `domain:<registrable-domain>` for ordinary hostnames.
- `origin:<normalized-origin>` for localhost, IP addresses, and hosts without a registrable domain.
- An unsupported result for non-HTTP(S) URLs.

Use `tldts` with `allowPrivateDomains: true`. Do not implement a hand-written suffix parser.

Examples:

```text
https://www.github.com/path  -> domain:github.com
https://gist.github.com      -> domain:github.com
https://user.github.io       -> domain:user.github.io
http://localhost:3000        -> origin:http://localhost:3000
http://127.0.0.1:8080        -> origin:http://127.0.0.1:8080
```

Scheme and port do not split registrable-domain profiles. They are preserved in origin fallback keys.

## 7. Data model

Store only metadata in `browser.storage.local`.

Suggested schema:

```ts
type ProfileStatus = "active" | "missing" | "creating" | "deleting" | "recovery-required";

interface AccountProfile {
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

interface ExtensionSettings {
  switchBehavior: "open-new-tab" | "replace-current-tab";
  theme: "system" | "dark" | "light";
}

interface PendingSwitch {
  id: string;
  profileId: string;
  sourceTabId: number;
  destinationTabId: number;
  createdAt: number;
  outcome: "navigating" | "completed" | "failed";
}

interface ExtensionDatabase {
  schemaVersion: number;
  profiles: AccountProfile[];
  settings: ExtensionSettings;
  pendingSwitches: PendingSwitch[];
}
```

Keep the schema smaller if implementation shows a field is unnecessary. Do not store URLs beyond what is needed for an in-progress operation. Do not store cookie values, credentials, tokens, page content, or browsing history.

## 8. Container ownership

The stored `cookieStoreId` is the authoritative link between a profile and a Firefox identity.

Container names may include a short Seshift marker for recovery, for example:

```text
Seshift · Work · 3c29
```

The marker is only a recovery hint. A matching name alone never proves ownership. A container may be modified or renamed by the user.

Never automatically adopt or delete an unknown container.

## 9. Create lifecycle

Creation must survive a background event-page suspension or restart without creating duplicate or orphaned identities.

Minimal sequence:

1. Generate a stable profile ID.
2. Persist a `creating` record before calling Firefox.
3. Create a new contextual identity with a short marker.
4. Persist the returned `cookieStoreId`.
5. Mark the profile active.
6. Open the current URL in the new container.

If a failure occurs, retain enough state to reconcile. Roll back only an identity whose ownership is proven by the pending operation. Never delete an unrelated identity to make the database look clean.

On startup/event-page wake, reconcile pending records against Firefox identities. If ownership cannot be proven, leave the record visible for manual recovery (`recovery-required`). Navigating pending switches are failed on reconciliation: completion cannot be proven after a restart, so the source tab is preserved.

## 10. Switch lifecycle

### Open in new tab

Create a tab using:

```js
browser.tabs.create({
  url: currentTab.url,
  cookieStoreId: profile.cookieStoreId,
  active: true,
  windowId: currentTab.windowId
});
```

The source tab remains open.

### Replace current tab

1. Create the destination tab in the selected container as `about:blank`, so early navigation events cannot be lost.
2. Persist a pending-switch record (profile id, source and destination tab ids, outcome `navigating`) before navigating the destination.
3. Navigate the destination to the original URL with `tabs.update`.
4. Observe only the exact destination tab's top-level `webNavigation.onCompleted` / `onErrorOccurred` events (listeners registered at background startup).
5. On completion, durably record the `completed` outcome, then close the source tab.
6. On navigation failure, destination disappearance, or background restart, record the outcome as `failed` and preserve the source tab.
7. Do not treat a completed navigation as proof of successful website authentication.
8. If source removal fails, leave both tabs open and report the error.
9. A per-profile lock serializes switch initiation against failing pending switches for a profile that is being deleted, so a delete cannot slip between destination creation and the persisted pending record.

The implementation must handle event races by checking the destination tab's current state after registering listeners. Pending-switch records contain tab ids only, never URLs.

## 11. Delete lifecycle

1. Query tabs by the profile's exact `cookieStoreId`.
2. Show the tab count and ask for confirmation.
3. Persist `deleting`.
4. Close only those matching tabs.
5. Call `contextualIdentities.remove(cookieStoreId)`.
6. Remove metadata only after Firefox confirms removal.

If removal fails, preserve the record for retry. A restart during deletion must not lead to deletion of another container.

Do not use broad `browsingData.remove()` calls. Do not claim secure or forensic erasure based only on the identity removal API. Actual Firefox cleanup behavior remains a release-validation item.

## 12. External changes and reconciliation

Listen for contextual identity removal events. If a Seshift-owned identity disappears outside Seshift, mark its profile as missing.

At startup, compare stored profile IDs with existing Firefox identities. Do not infer ownership from a name alone. Do not mutate identities that have no matching stored profile.

## 13. Testing strategy

Pure tests:

- Site-key resolution and PSL private suffix cases.
- URL normalization and unsupported schemes.
- Storage schema validation and migration.
- Create/delete state transitions.
- Switch failure handling.

Firefox integration tests, as part of implementation and release validation:

- Create independent containers and open tabs in them.
- Verify session separation through test pages.
- Verify tab queries by `cookieStoreId`.
- Verify deletion behavior and actual data cleanup.
- Verify multiple windows and Firefox restart/event-page recovery.
- Verify behavior when containers are disabled.
- Verify Private Browsing and Never Remember History limitations.
- Test supported Stable and ESR versions (153+).

Documentation review establishes the intended API contract; it does not substitute for these runtime integration tests.

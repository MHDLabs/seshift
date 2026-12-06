# Architecture

## 1. Architectural goal

Use Firefox's native contextual identities as the session boundary. Keep Seshift responsible only for profile metadata, website-key resolution, and user-initiated tab/container operations.

Do not build a parallel cookie store, authentication layer, or generic browser abstraction.

## 2. Runtime

Target: Firefox Desktop WebExtension, Manifest V3.

Firefox's MV3 background implementation uses background scripts/event pages. Do not assume a Chromium-style MV3 service worker. The manifest should use Firefox's supported \`background.scripts\` form and must be tested on the chosen Firefox baseline.

The extension has three small surfaces:

- Popup: current-site profile selection and creation.
- Background: privileged browser API operations and lifecycle recovery.
- Options page: profile management and settings.

Keep the first implementation small. Split modules only where it improves clarity or testability.

## 3. Proposed stack

- TypeScript for application code.
- Native HTML and CSS for UI.
- \`tldts\` for Public Suffix List-based registrable-domain resolution, with private domains enabled.
- esbuild for bundling.
- Vitest for pure logic and state-transition tests.
- Mozilla \`web-ext\` tooling for local validation and packaging.

Do not add a UI framework unless the plain DOM becomes a demonstrated maintenance problem. Do not add a dependency for functionality already provided by Firefox or the standard library.

## 4. Browser APIs

Expected APIs:

| API | Purpose |
|---|---|
| \`browser.contextualIdentities\` | Create, query, update, and remove Firefox containers |
| \`browser.tabs\` | Read the active tab after user action, open destination tabs, query tabs by container, and close tabs |
| \`browser.storage.local\` | Persist profile metadata and settings |

Expected manifest permissions:

- \`storage\`
- \`activeTab\`
- \`contextualIdentities\`
- \`cookies\`

Why \`cookies\` is present: Firefox requires it when \`tabs.create()\` is given a \`cookieStoreId\`. Seshift does not need to call the Cookies API or read cookie values.

Why \`activeTab\` is present: it grants temporary access to the active tab after the user invokes the extension, allowing Seshift to read the current URL without broad site access.

Do not request:

- \`<all_urls>\` or host permissions.
- \`tabs\` unless a tested implementation requirement proves it necessary.
- \`webRequest\`, \`webNavigation\`, \`scripting\`, \`history\`, \`browsingData\`, \`proxy\`, or \`nativeMessaging\`.

The exact permission set must be checked against the built extension and AMO review before release.

## 5. Manifest requirements

The eventual Manifest V3 file must include:

- A stable \`browser_specific_settings.gecko.id\`.
- \`browser_specific_settings.gecko.data_collection_permissions.required: ["none"]\` because Seshift does not transmit collected data.
- A tested \`strict_min_version\`, selected after the Firefox Stable and ESR technical spike.
- Firefox background scripts, not a Chromium-only service worker.
- No remote executable code.

New AMO submissions have required the Gecko data collection declaration since November 3, 2025. Verify the current AMO rules again before submission.

## 6. Site-key resolver

Input: active tab URL.

Output:

- \`domain:<registrable-domain>\` for ordinary hostnames.
- \`origin:<normalized-origin>\` for localhost, IP addresses, and hosts without a registrable domain.
- An unsupported result for non-HTTP(S) URLs.

Use \`tldts\` with \`allowPrivateDomains: true\`. Do not implement a hand-written suffix parser.

Examples:

\`\`\`text
https://www.github.com/path  -> domain:github.com
https://gist.github.com      -> domain:github.com
https://user.github.io       -> domain:user.github.io
http://localhost:3000        -> origin:http://localhost:3000
http://127.0.0.1:8080        -> origin:http://127.0.0.1:8080
\`\`\`

Scheme and port do not split registrable-domain profiles. They are preserved in origin fallback keys.

## 7. Data model

Store only metadata in \`browser.storage.local\`.

Suggested schema:

\`\`\`ts
type ProfileStatus = "active" | "missing" | "creating" | "deleting";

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

interface ExtensionDatabase {
  schemaVersion: number;
  profiles: AccountProfile[];
  settings: ExtensionSettings;
}
\`\`\`

Keep the schema smaller if implementation shows a field is unnecessary. Do not store URLs beyond what is needed for an in-progress operation. Do not store cookie values, credentials, tokens, page content, or browsing history.

## 8. Container ownership

The stored \`cookieStoreId\` is the authoritative link between a profile and a Firefox identity.

Container names may include a short Seshift marker for recovery, for example:

\`\`\`text
Seshift · Work · 3c29
\`\`\`

The marker is only a recovery hint. A matching name alone never proves ownership. A container may be modified or renamed by the user.

Never automatically adopt or delete an unknown container.

## 9. Create lifecycle

Creation must survive a background restart without creating duplicate or orphaned identities.

Minimal sequence:

1. Generate a stable profile ID.
2. Persist a \`creating\` record before calling Firefox.
3. Create a new contextual identity with a short marker.
4. Persist the returned \`cookieStoreId\`.
5. Mark the profile active.
6. Open the current URL in the new container.

If a failure occurs, retain enough state to reconcile. Roll back only an identity whose ownership is proven by the pending operation. Never delete an unrelated identity to make the database look clean.

On startup, reconcile pending records against Firefox identities. If ownership cannot be proven, leave the record visible for manual recovery.

## 10. Switch lifecycle

### Open in new tab

Create a tab using:

\`\`\`js
browser.tabs.create({
  url: currentTab.url,
  cookieStoreId: profile.cookieStoreId,
  active: true,
  windowId: currentTab.windowId
});
\`\`\`

The source tab remains open.

### Replace current tab

1. Register for destination tab load updates.
2. Create the destination tab in the selected container.
3. Confirm that the destination still exists and its initial navigation completed.
4. Do not treat a completed navigation as proof of successful website authentication.
5. If the destination is a browser-internal error page or the navigation fails, preserve the source tab.
6. Close the source tab only after the destination is ready.
7. If source removal fails, leave both tabs open and report the error.

The implementation must handle event races by checking the destination tab's current state after registering listeners.

## 11. Delete lifecycle

1. Query tabs by the profile's exact \`cookieStoreId\`.
2. Show the tab count and ask for confirmation.
3. Persist \`deleting\`.
4. Close only those matching tabs.
5. Call \`contextualIdentities.remove(cookieStoreId)\`.
6. Remove metadata only after Firefox confirms removal.

If removal fails, preserve the record for retry. A restart during deletion must not lead to deletion of another container.

Do not use broad \`browsingData.remove()\` calls. Do not claim secure or forensic erasure based only on the identity removal API.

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

Firefox integration tests:

- Create independent containers and open tabs in them.
- Verify session separation through test pages.
- Verify tab queries by \`cookieStoreId\`.
- Verify deletion behavior and actual data cleanup.
- Verify multiple windows and Firefox restart recovery.
- Verify behavior when containers are disabled.
- Verify Private Browsing and Never Remember History limitations.
- Test supported Stable and ESR versions.

Do not mark an API behavior as verified from a mock alone.


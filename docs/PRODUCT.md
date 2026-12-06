# Product specification

## 1. Product definition

Seshift is a Firefox Desktop extension for managing multiple independent account profiles for the same website.

A profile is a named Seshift record linked to one website key and one Firefox contextual identity (container). The container owns the website session data. Seshift owns only the profile metadata and the actions needed to create, open, switch, and delete profiles.

**One-line promise:** Keep several accounts for the same website signed in separately, and switch between them without copying credentials or session data.

## 2. Target user and primary problem

The target user regularly uses more than one account on the same website and wants a simple way to return to the correct account.

Examples:

- Personal and work accounts on GitHub.
- Separate accounts on email or social websites.
- A testing account isolated from a normal account.

The user is expected to sign in to each new profile manually.

## 3. Product principles

1. **Firefox-native:** use Firefox contextual identities instead of inventing a cookie/session system.
2. **Local-first:** profile metadata stays in the local Firefox extension storage.
3. **No credential handling:** do not collect passwords, tokens, cookies, or page content.
4. **Explicit actions:** creating, switching, and deleting profiles happen only after a user action.
5. **Predictable lifecycle:** failed operations must preserve the user's existing profile and source tab.
6. **Small surface:** manage only Seshift profiles, not every Firefox container as a general-purpose container manager.

## 4. Scope

### MVP includes

- Firefox Desktop 153.0 or later, including Stable and ESR channels.
- Multiple named profiles for the same website.
- One website key per profile.
- Fresh, empty Firefox container for every new profile.
- Profile rename and visual metadata (name, supported color, supported icon).
- List profiles for the current website.
- List and search all Seshift profiles in the management page.
- Switch to a profile in a new tab.
- Switch by replacing the current tab after destination navigation completes.
- Delete a profile after explicitly closing its tabs.
- Detect a container that was deleted outside Seshift and mark its profile as missing.
- Local settings for default switch behavior and theme.
- English and Persian project documentation.

### Explicitly out of scope

- Chrome, Chromium, Safari, and Firefox Android.
- Firefox versions earlier than 153.0, including ESR 115.
- Cloud services, accounts, remote storage, and sync.
- Password manager, autofill, credential storage, or authentication interception.
- Cookie/session export, import, cloning, or migration.
- Proxy, VPN, IP masking, fingerprint randomization, or anti-detection features.
- Automatic website routing rules.
- Global management or deletion of containers not created by Seshift.
- Browser history migration between tabs.
- Private Browsing window support in the MVP.
- Website-specific integrations or OAuth automation.

## 5. Website identity

A site key is derived from the active HTTP or HTTPS URL.

### Registrable-domain rule

Use the Public Suffix List (PSL), including private suffixes, to derive the registrable domain.

Examples:

| URL host | Site key |
|---|---|
| `github.com` | `domain:github.com` |
| `www.github.com` | `domain:github.com` |
| `gist.github.com` | `domain:github.com` |
| `mail.google.com` | `domain:google.com` |
| `user.github.io` | `domain:user.github.io` |
| `another.github.io` | `domain:another.github.io` |

For localhost, IP addresses, and hosts without a registrable domain, use a normalized origin key:

- `origin:http://localhost:3000`
- `origin:http://127.0.0.1:8080`

Normalization:

- Parse with the platform URL parser.
- Normalize host casing and IDN representation.
- Remove a trailing dot from the hostname.
- Ignore scheme and port for registrable-domain keys.
- Preserve scheme and port for origin fallback keys.
- Support only HTTP and HTTPS.
- Do not treat internal Firefox pages, extension pages, file URLs, or other schemes as websites.

The PSL resolver must use private suffix rules so hosted tenants such as `user.github.io` remain separate.

## 6. Profile behavior

A profile contains:

- Stable Seshift profile ID.
- Site key.
- User-visible name.
- Firefox-supported container color and icon.
- Firefox `cookieStoreId`.
- Creation timestamp.
- Last-used timestamp, updated only by Seshift actions.
- Lifecycle state.

A profile does not contain passwords, cookies, tokens, or copied website storage.

### Important container limitation

A Firefox container is a general browsing context, not a domain sandbox. Seshift associates the profile with one site key in its own UI, but it does not prevent the user or a website redirect from navigating to another domain inside that container. That other domain may store data in the same container.

## 7. Create profile

Creation is always **fresh**:

1. The user opens Seshift on a supported HTTP(S) page.
2. Seshift resolves the site key.
3. The user chooses a profile name, color, and icon.
4. Seshift creates a new, empty Firefox contextual identity.
5. Seshift stores the returned `cookieStoreId` and profile metadata.
6. Seshift opens the current URL in a new tab using that container.
7. The user signs in manually.

No cookies, storage, credentials, or session state are copied from the current tab or another profile.

If any step fails, the current tab remains untouched. A partially created identity must be reconciled safely; Seshift must not delete an identity it cannot prove it created.

## 8. Switch behavior

Both modes are supported.

### Switch & Open

- Open the current page URL in a new tab using the selected profile's `cookieStoreId`.
- Keep the source tab open.
- Activate the destination tab.

### Switch Current Tab

- Create the destination tab first, initially without closing the source.
- Persist the pending switch operation before navigating the destination, so a background restart cannot lose the record.
- Wait for its initial navigation to complete, observed with top-level `webNavigation` events for that exact tab.
- If the destination tab cannot be created, disappears, or ends on a browser-internal error page, keep the source tab.
- Close the source tab only after the destination is confirmed to have completed navigation.
- If source-tab removal fails, keep both tabs and report the failure.

A completed navigation does not prove that the website login succeeded or that the page returned a successful HTTP status. Seshift cannot inspect page contents to make that determination.

The original tab's back/forward history is not transferred. This is an expected limitation of replacing a tab.

## 9. Delete profile

Deletion uses the **close** policy:

1. Show the profile name and the number of tabs using its container.
2. Ask the user to confirm that those tabs will be closed.
3. Mark the profile as deleting so new Seshift switches cannot target it.
4. Close only tabs whose `cookieStoreId` exactly matches the profile record.
5. Remove the contextual identity through Firefox.
6. Delete the Seshift metadata only after Firefox confirms identity removal.

If the Firefox removal fails, retain the metadata and show a retryable error. If the extension restarts during deletion, resume or reconcile the pending operation without touching unrelated containers.

Seshift must not use a broad browsing-data deletion call that could affect other containers.

The product must not promise forensic or secure erasure. The official API documents contextual identity removal but does not guarantee forensic removal of every storage artifact. Runtime cleanup behavior must be checked before release and accurately described.

## 10. Missing and external containers

If a user removes a Seshift-owned container directly in Firefox:

- Keep the profile metadata.
- Mark the profile as missing.
- Do not silently create a replacement.
- Do not silently delete the metadata.
- Offer an explicit remove action (delete the metadata only) or recreate action (create a fresh container for the same profile). Both are implemented and tested.

If a container cannot be matched to a stored Seshift profile record, it is not owned by Seshift. Never adopt or delete it automatically.

## 11. User interface

### Popup

- Current website and site key.
- Profiles for that website.
- Create profile.
- Switch action for each profile.
- Clear indication of the selected switch behavior.

### Profile manager

- All Seshift profiles.
- Search by website or profile name.
- Rename and change supported color/icon.
- Display missing/deleting states.
- Display the number of open tabs before deletion.
- Delete with explicit confirmation.

### Settings

- Default switch behavior.
- Theme: system, dark, or light.
- About, version, privacy, and permission information.

No dashboard, account system, onboarding wizard, or settings framework is needed unless testing shows a concrete need.

## 12. Acceptance criteria

The MVP is not complete until all of these are verified:

- Two profiles for the same registrable domain have independent sessions.
- Creating a profile never copies an existing session.
- Profiles survive a Firefox restart when Firefox's own privacy and clear-on-exit settings preserve container data.
- Subdomains map to the same registrable-domain key.
- Private suffix tenants remain separate.
- Localhost and IP origins remain distinct when their origins differ.
- Both switch modes work.
- A failed destination navigation never closes the source tab.
- Deletion closes only tabs in the selected container.
- A failed container removal preserves profile metadata.
- A manually removed container is shown as missing.
- Unknown Firefox containers are never modified or deleted.
- Same-tab OAuth redirects remain in the selected container; popup and new-window authentication flows are tested or documented as limitations.
- The extension supports Firefox Desktop Stable 153+ and ESR 153+.
- No credentials, cookies, or browsing data are transmitted or stored by Seshift.
- The AMO package passes linting and review requirements.

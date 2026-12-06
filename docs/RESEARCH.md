# Technical research

Research snapshot: 2026-12-06.

This document records the platform facts and competing projects considered before implementation. Re-check live Mozilla documentation before shipping because browser APIs and AMO policies can change.

## 1. Product landscape

### Mozilla Multi-Account Containers

Repository: https://github.com/mozilla/multi-account-containers

Mozilla's extension is the reference implementation for working with Firefox containers. It supports multiple account sessions and broader container organization, site assignment, and related workflows.

Seshift should not duplicate the general-purpose container manager. Its narrower job is to manage named account profiles associated with the current website and make switching predictable.

### BoxBox

Repository: https://github.com/oxcl/boxbox

BoxBox is a direct multi-account manager for Firefox and Chrome. It is the closest product-level overlap found during the initial GitHub review. Its repository is GPL-3.0 licensed.

Useful research areas: its Firefox platform adapter, account/profile model, navigation flow, and design notes.

Do not copy code into Seshift without reviewing the applicable license and preserving all required notices. Seshift's implementation should be independently designed around the narrower Firefox-only scope.

### Session Grid

Repository: https://github.com/sami999khan999/session-grid

Session Grid is a browser extension for several logins with isolated sessions. Its repository description targets Chrome MV3 and Firefox. A clear SPDX license was not visible in the repository metadata during this review; do not reuse its code unless its license is confirmed.

It is useful as a reference for session-oriented UX and the limits of cross-browser isolation.

### Related projects

- Containerise: https://github.com/kintesh/containerise
- Conductor: https://github.com/mcortt/Conductor
- Container Picker: https://github.com/ParsaFakhar/Container-Picker
- Firefox Containers Helper: https://github.com/charles-m-knox/firefox-containers-helper
- Persistent Containers: https://github.com/navchandar/persistent-containers
- Cookie Quick Manager: https://github.com/ysard/cookie-quick-manager
- Tab Session Manager: https://github.com/sienori/Tab-Session-Manager

These projects cover automatic routing, container UX, cookie management, or general tab/session restoration. They are adjacent references, not implementation dependencies.

## 2. Firefox contextual identities

Firefox contextual identities (containers) give each identity a distinct cookie store. Tabs can be opened in a chosen identity by passing its `cookieStoreId`.

Official documentation:

- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/contextualIdentities
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Work_with_contextual_identities
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/contextualIdentities/create
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/contextualIdentities/remove

Documented findings:

- The `contextualIdentities` permission is required to manage identities.
- The `cookies` permission is required when creating a tab with `cookieStoreId`, even if the extension does not call the Cookies API.
- From Firefox 57, installing an extension that uses the contextual identities API enables the feature automatically; users can still disable it through Firefox preferences. API calls can then reject, so Seshift must surface a recoverable error.
- Firefox 153+ provides `getSupportedColors()` and `getSupportedIcons()`. Query these APIs at runtime rather than hardcoding a permanent list.
- The current Firefox ESR line is 153, so Firefox 153.0 is a documented common baseline for Stable and ESR support.
- The API's `remove()` method removes a contextual identity. The public API reference does not promise forensic secure erasure of every storage artifact. Do not make such a guarantee.
- Audit note, 6 December 2026: Firefox 153 renamed two container colors (`turquoise` → `cyan`, `toolbar` → `gray`) and added `violet`; legacy names are still accepted and normalised by Firefox. Seshift normalises legacy stored colors on validation and always fills pickers from `getSupportedColors()` / `getSupportedIcons()`. At the same date the current channels were Firefox Stable 161.0.1 and ESR 153.8.0, confirming ESR 153 as the current ESR line and `153.0` as the correct minimum.

## 3. Tab behavior and permissions

Official documentation:

- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs/create
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs/query
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/permissions
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background

Findings:

- `tabs.create({ cookieStoreId })` opens a tab in a specified container.
- The `cookies` permission is required for that operation.
- Basic tab APIs do not automatically require the broad `tabs` permission. Access to sensitive tab properties such as URLs needs the appropriate permission or a temporary `activeTab` grant.
- Firefox Manifest V3 supports `background.scripts` and event pages. Firefox does not support `background.service_worker`; do not ship a Chromium-only service worker.
- MV3 background event pages can be unloaded when idle. Durable operation state belongs in extension storage, and event listeners must be registered at top level.

## 4. Mozilla Add-ons requirements

Official references:

- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings
- https://extensionworkshop.com/documentation/publish/add-on-policies/

For new Firefox add-ons submitted to AMO from November 3, 2025, the Gecko manifest metadata must declare data collection permissions. Seshift intends to use:

```json
{
  "browser_specific_settings": {
    "gecko": {
      "id": "seshift@mhdlabs",
      "strict_min_version": "153.0",
      "data_collection_permissions": {
        "required": ["none"]
      }
    }
  }
}
```

This is a planning example, not the final manifest. Confirm the final ID and metadata during packaging. The manifest declaration must accurately reflect the shipped behavior.

The AMO policies emphasize least privilege, self-contained code, and clear disclosure and control over data transmission. Seshift's no-transmission design should be preserved and verified in the final package.

## 5. Site-key resolution

A hand-written suffix parser is not reliable. Use the Public Suffix List through `tldts`:

- https://github.com/remusao/tldts
- https://publicsuffix.org/list/

Enable private suffixes. This keeps tenant domains such as `user.github.io` distinct instead of grouping all tenants under `github.io`.

## 6. Known product limitations

- Firefox containers separate browser-managed storage, not IP address or device/browser fingerprint.
- A container is not restricted to one domain. Cross-domain redirects and manual navigation may create data for other sites inside the same container.
- Private Browsing windows and Never Remember History do not support the standard container workflow.
- A page reaching the `complete` loading state does not prove a successful HTTP response or successful website login.
- Replacing a tab does not transfer its back/forward history.
- The API's identity-removal promise must not be described as guaranteed forensic erasure.

## 7. Research conclusion

The official documentation supports the proposed Firefox-native architecture and a single Firefox 153.0+ compatibility baseline for Stable and ESR. This documentation review is sufficient to begin the real implementation; it is not evidence that every runtime edge case or deletion-cleanup detail has already been tested.

The first implementation work should be the core profile engine, with focused tests added alongside the actual code. Do not create a disposable prototype as a separate phase.

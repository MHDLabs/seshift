# Privacy model

## Summary

Seshift is designed to work locally inside Firefox. It has no backend and does not need to transmit browsing data.

## Data Seshift stores

Seshift stores profile metadata in `browser.storage.local`:

- Seshift profile ID.
- Website key (registrable domain or normalized origin).
- User-selected profile name, color, and icon.
- Firefox container ID (`cookieStoreId`).
- Creation and last-used timestamps.
- Profile lifecycle status.
- In-progress switch records: profile id, source and destination tab ids, and outcome. No URLs are stored in these records.
- User settings.

This metadata is stored in the user's local Firefox profile. It is not synchronized by Seshift. Seshift does not add encryption to Firefox's local extension storage; anyone who can access the local Firefox profile may be able to inspect this metadata.

## Data Seshift does not collect or transmit

Seshift does not collect, log, export, or transmit:

- Passwords.
- Authentication tokens.
- Cookie values.
- Website storage contents.
- Page text, messages, or form contents.
- Browsing history.
- Analytics or telemetry events.
- Device fingerprints or IP addresses.

The extension does not need a server, account, analytics SDK, or remote API.

## Where website sessions live

Firefox owns the container's cookie store and other browser-managed data. Seshift stores only the container identifier needed to open tabs in that container.

The `cookies` permission is required by Firefox when an extension creates a tab with a `cookieStoreId`. Seshift does not use the Cookies API to read or write cookie values.

## Permissions

The intended permissions are:

- `storage`: save profile metadata and settings locally.
- `activeTab`: read the active page URL after the user invokes Seshift.
- `contextualIdentities`: create and manage Firefox containers.
- `cookies`: allow Firefox to open a tab in a selected container.
- `webNavigation`: only while a “replace current tab” switch is in progress, to tell a completed destination navigation from a failed one before closing the original tab. Only the destination tab's top-level events are processed; navigation addresses are not stored, logged, or transmitted.

No host permissions or all-sites content access are intended.

## Important limitations

- Containers separate browser storage between contexts. They do not hide the user's IP address, network, operating system, device characteristics, or browser fingerprint.
- A container is not restricted to one domain. If the user navigates to another website inside a Seshift profile, that website may store data in the same container.
- A completed page navigation does not prove that a website login succeeded.
- Private Browsing windows and Firefox's Never Remember History mode do not support the normal container workflow.
- Popup and new-window sign-in flows (for example OAuth popups) are not verified by Seshift's testing; same-tab redirects stay in the selected container, but a sign-in that opens a popup or a new window may leave the container, depending on Firefox and the website.
- Session persistence is subject to Firefox's own privacy, cookie-retention, and clear-on-exit settings.
- Seshift does not promise forensic or secure deletion of browser data. Firefox's exact cleanup behavior must be tested and accurately described.

## Changes to this policy

Any feature that adds data collection, transmission, host access, remote services, synchronization, or analytics requires explicit product approval and a fresh Mozilla policy review. The manifest's data collection declaration must match the shipped behavior.

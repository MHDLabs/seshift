# Mozilla Add-ons listing

This document records the listing copy and publication status for the shipped Seshift 1.0.0 build. The listing must describe the implementation accurately; do not promise behavior that the code does not provide.

## Publication status

- Listing: https://addons.mozilla.org/addon/seshift/
- Add-on reference: `Addon#3155971`
- Public version: `1.0.0`
- Mozilla notification: automated screening passed; the version was tentatively approved and made publicly available.
- Review caveat: Mozilla may review the version manually at any time and may request changes or remove it. The automated approval is not a guarantee of permanent approval.

## Short description (English)

Switch accounts. Keep sessions separate.

## Full description (English)

Seshift helps you keep multiple accounts for the same website in separate Firefox containers and switch between them without repeatedly signing out.

- Create named profiles for the current website. Every profile gets a fresh, empty Firefox container. You sign in manually in the new tab; Seshift never copies cookies, passwords, or session data.
- Switch in a new tab, or replace the current tab only after the destination has loaded. If the destination cannot be created or its navigation fails, your current tab is left open.
- Manage all profiles in one place: rename them, change their supported color and icon, search by website or name, and delete them. Deleting closes only the tabs in that profile's container, then removes the container.
- If a container is removed outside Seshift, its profile is shown as missing instead of being silently deleted. You can recreate its container or remove the profile record.
- Everything stays local in Firefox. There is no account, backend, cloud sync, telemetry, or analytics.

Websites are identified by their registrable domain (Public Suffix List, including private suffixes), so subdomains of the same site share a profile list while tenants such as `user.github.io` stay separate. Localhost and IP addresses use a normalized origin key.

Limits, stated plainly: Firefox containers separate browser storage, but they do not hide your IP address or browser fingerprint, and a container is not restricted to one website. Seshift does not promise forensic erasure of data when a container is removed.

## Categories and tags

- Category: Privacy & Security (primary); Productivity (secondary, if the form allows one secondary category).
- Tags: containers, accounts, profiles, multi-account, session.

## Support and source

- Support URL: https://github.com/MHDLabs/seshift/issues
- Source code: https://github.com/MHDLabs/seshift
- License: GPL-3.0-only
- Privacy policy: the extension collects no data and transmits nothing; the in-extension About section and `docs/PRIVACY.md` state the full model. The manifest declares `data_collection_permissions.required: ["none"]`.

## Listing assets

The AMO listing is publicly available. Keep screenshots and other listing assets as genuine captures of the shipped extension; do not substitute mockups or images of a page opened as a normal tab for an actual popup capture.

For future listing updates, capture assets from the real extension build in a headed Firefox session where popup rendering is available. Record the capture date and tested Firefox version when assets are replaced.

## Source package

The AMO source package is the repository source at the release commit, excluding `node_modules/`, `dist/`, and `web-ext-artifacts/`. Build it with `npm install && npm run build`; the release package is produced by `npm run package` (`web-ext build` from `dist/`).

## Release record

| Field | Value |
|---|---|
| Version | 1.0.0 |
| Public listing | https://addons.mozilla.org/addon/seshift/ |
| AMO reference | Addon#3155971 |
| Automated screening | Passed |
| Approval | Tentative |
| Public availability | Confirmed by Mozilla notification |


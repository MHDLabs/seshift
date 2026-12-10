# Mozilla Add-ons listing

This document records the listing copy and publication status for the shipped Seshift 1.0.0 build. The listing must describe the implementation accurately; do not promise behavior that the code does not provide.

## Publication status

- Listing: https://addons.mozilla.org/addon/seshift/
- Add-on reference: `Addon#3155971`
- Public version: `1.0.0`
- Mozilla notification: automated screening passed; the version was tentatively approved and made publicly available.
- Review caveat: Mozilla may review the version manually at any time and may request changes or remove it. The automated approval is not a guarantee of permanent approval.

## Short description (English)

Keep multiple accounts separate. Switch between them effortlessly with Firefox Containers.

## Full description (English)

**One website. Multiple accounts. No more signing out and back in.**

Seshift makes managing multiple accounts on the same website simple. Create separate account profiles, each backed by its own fresh Firefox Container, and switch between them whenever you need.

**What you can do:**

- **Create separate profiles:** Give each account its own named profile and independent Firefox Container.
- **Switch accounts quickly:** Open an account in a new tab or replace your current tab after the destination loads.
- **Stay organized:** Search, rename, customize, and manage your profiles in one place.
- **Recover missing profiles:** Recreate a profile's container if it was removed outside Seshift.
- **Keep things local:** Profile metadata stays in Firefox. No cloud account, backend, analytics, or telemetry.

**Privacy by design**

Seshift does not read, copy, export, or store your passwords, cookies, or authentication tokens. You sign in yourself inside each new container.

**A note about Firefox Containers**

Containers separate browser storage, such as cookies, between browsing contexts. They do not hide your IP address or browser fingerprint, and they are not a VPN or proxy.

**Built for Firefox Desktop.** Requires Firefox 153.0 or later.

## Categories and tags

- Primary category: Privacy & Security.
- Optional secondary category: Productivity, only if AMO offers it as a suitable category for this listing.
- Suggested tags: `multi-account`, `firefox containers`, `account switcher`, `session management`, `multiple profiles`, `privacy`, `productivity`.

Use only tags that accurately describe the current release. Do not add unrelated or speculative keywords.

## Support and source

- Support URL: https://github.com/MHDLabs/seshift/issues
- Source code: https://github.com/MHDLabs/seshift
- License: GPL-3.0-only
- Privacy policy: the extension collects no data and transmits nothing; the in-extension About section and `docs/PRIVACY.md` state the full model. The manifest declares `data_collection_permissions.required: ["none"]`.

## Listing assets

The AMO listing is publicly available. Keep screenshots and other listing assets as genuine captures of the shipped extension; do not substitute mockups or images of a page opened as a normal tab for an actual popup capture.

### Icon direction

The current toolbar icon is a simple letterform-style mark. A future replacement should use a distinctive, text-free symbol that communicates separate profiles and switching at small sizes. Keep the visual language consistent between the packaged extension icon and the AMO listing icon.

Note: the packaged icon and the listing artwork are separate publishing surfaces. Updating the icon in the extension package requires a new submitted version; updating the listing artwork is handled in the AMO product-page editor.

### Screenshot plan

Capture genuine screenshots from the actual extension in a headed Firefox session. Recommended target: 1280×800 (1.6:1). Prioritize these views:

1. The popup showing multiple profiles for one website.
2. Creating or customizing a profile, including its name, color, and icon.
3. The account-switching flow showing the destination opening in its own container.
4. The options or profile-management view, if it communicates useful functionality not already shown.

Use concise captions that explain the benefit of each screenshot. Do not fabricate UI, account data, or capabilities. Record the capture date and tested Firefox version when assets are replaced.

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

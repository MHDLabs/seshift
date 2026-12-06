# Roadmap

The roadmap is ordered by risk, not by visual appeal. Phase 0 is a documentation-based platform review, not a disposable extension or a separate prototype. Implementation starts in Phase 1.

## Phase 0: Documentation-based technical validation

**Goal:** settle the platform architecture and compatibility baseline using current official Mozilla documentation before implementation.

No temporary extension, proof-of-concept, or separate API experiment is part of this phase.

- [x] Confirm Firefox Desktop contextual identities as the session-isolation primitive.
- [x] Confirm the required `contextualIdentities` permission.
- [x] Confirm that `cookies` is required for `tabs.create({ cookieStoreId })`, without using the Cookies API to read or write cookie values.
- [x] Confirm that Firefox supports Manifest V3 background scripts/event pages and does not support Chromium-style MV3 service workers.
- [x] Confirm `getSupportedColors()` and `getSupportedIcons()` are available from Firefox 153; use them instead of hardcoded values.
- [x] Confirm the AMO Gecko `data_collection_permissions.required: ["none"]` declaration for a no-transmission extension.
- [x] Set Firefox Desktop 153.0 as the minimum version, covering both the Stable and ESR 153 lines.
- [x] Record API limitations, disabled-container behavior, privacy boundaries, and the lack of a documented forensic-erasure guarantee.
- [x] Align the product, architecture, privacy, security, research, decision, and release documents with these findings.

**Exit gate:** official documentation has been reviewed, the platform and permission model are documented, Firefox 153.0+ is the compatibility baseline, and no implementation decision depends on a disposable prototype.

**Status:** complete. This phase validates the documented design; it does not claim that runtime behavior or data cleanup has been empirically tested.

## Phase 1: Core profile engine

**Goal:** implement the smallest complete Firefox-native foundation.

- [ ] Add the minimal build setup and Firefox Manifest V3 configuration.
- [ ] Set `browser_specific_settings.gecko.strict_min_version` to `153.0`.
- [ ] Implement site-key resolution with PSL private suffix support.
- [ ] Implement local profile storage and schema validation.
- [ ] Implement create, query, rename, and metadata update.
- [ ] Implement container ownership checks.
- [ ] Implement startup reconciliation for creating, deleting, and missing profiles.
- [ ] Register background event listeners at module startup; do not rely on in-memory state surviving event-page suspension.
- [ ] Add focused unit tests for site resolution, storage validation, and state transitions.

**Exit gate:** the core engine is implemented, state survives background suspension/restart, and no operation touches an unowned Firefox container.

## Phase 2: Switching

**Goal:** implement both user-selected switching behaviors safely.

- [ ] Switch & Open.
- [ ] Switch Current Tab with destination-first behavior.
- [ ] Preserve the source tab on destination creation or navigation failure.
- [ ] Handle multiple windows, event races, and tab-close races.
- [ ] Update last-used metadata only after a successful Seshift action.
- [ ] Add focused tests for navigation and failure handling.

**Exit gate:** switching cannot silently discard the source tab.

## Phase 3: Minimal UI

**Goal:** make the engine usable without adding unrelated features.

- [ ] Popup with current site and its profiles.
- [ ] Create profile flow.
- [ ] Profile manager with search and status.
- [ ] Rename and supported appearance settings, populated from Firefox's supported color/icon APIs.
- [ ] Delete confirmation showing the affected tab count.
- [ ] Small settings page for switch behavior and theme.
- [ ] Keyboard and screen-reader accessibility checks.

**Exit gate:** all primary actions are understandable, keyboard-accessible, and recover cleanly from errors.

## Phase 4: Integration, stability, privacy, and release preparation

**Goal:** verify the actual implementation against Firefox behavior and prepare a reviewable release.

- [ ] Run integration tests on Firefox Stable 153+ and ESR 153+.
- [ ] Verify independent container sessions and tab creation with `cookieStoreId`.
- [ ] Verify create/delete behavior, including the actual cleanup performed by Firefox; do not promise secure or forensic erasure.
- [ ] Verify Firefox restart, event-page suspension/restart, multiple windows, OAuth redirects, and missing containers.
- [ ] Verify behavior when the user disables Container Tabs.
- [ ] Document Private Browsing and Never Remember History limitations; do not add support implicitly.
- [ ] Verify no cookie or credential access is implemented.
- [ ] Inspect the final permission set and manifest metadata.
- [ ] Run unit and Firefox integration tests.
- [ ] Run `web-ext lint` on the release package.
- [ ] Review privacy and security documentation against the actual code.
- [ ] Prepare AMO listing text, screenshots, support URL, and source package.
- [ ] Submit to Mozilla Add-ons and resolve review findings.

**Exit gate:** all product acceptance criteria pass on the supported Firefox baseline and the AMO submission is review-ready.

## Phase 5: Maintenance

Only after the MVP is released:

- Fix confirmed bugs.
- Update Firefox compatibility when APIs change.
- Keep dependencies current.
- Re-run the privacy and permission review for every feature that changes browser access.

No feature expansion is planned by default.

## Not on the roadmap

Unless the product owner explicitly changes scope:

- Chrome or Chromium support.
- Firefox Android.
- Cloud sync or user accounts.
- Password storage or autofill.
- Cookie copying, export, or import.
- Proxy, VPN, IP masking, or fingerprint manipulation.
- Automatic site routing.
- General-purpose container management.
- A large UI framework or plugin architecture.

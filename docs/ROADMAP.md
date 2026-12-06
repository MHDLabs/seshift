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

- [x] Add the minimal build setup and Firefox Manifest V3 configuration.
- [x] Set `browser_specific_settings.gecko.strict_min_version` to `153.0`.
- [x] Implement site-key resolution with PSL private suffix support.
- [x] Implement local profile storage and schema validation.
- [x] Implement create, query, rename, and metadata update.
- [x] Implement container ownership checks.
- [x] Implement startup reconciliation for creating, deleting, and missing profiles.
- [x] Register background event listeners at module startup; do not rely on in-memory state surviving event-page suspension.
- [x] Add focused unit tests for site resolution, storage validation, and state transitions.

**Exit gate:** the core engine is implemented, state survives background suspension/restart, and no operation touches an unowned Firefox container.

**Validation (Phase 1, commit eea0cf1):** implemented in `src/siteKey.ts`, `src/db.ts`, `src/profiles.ts`, `src/background.ts`. 90 tests passed in total across the site-key, storage, lifecycle, switching, background, and UI suites, type checking passed, production build succeeded, `web-ext lint` passed with 0 errors and 0 warnings. State is recovered through `browser.storage.local` on every background wake; no test or code path deletes or adopts an unowned container. No cookie or credential access exists in the code.

## Phase 2: Switching

**Goal:** implement both user-selected switching behaviors safely.

- [x] Switch & Open.
- [x] Switch Current Tab with destination-first behavior.
- [x] Preserve the source tab on destination creation or navigation failure.
- [x] Handle multiple windows, event races, and tab-close races.
- [x] Update last-used metadata only after a successful Seshift action.
- [x] Add focused tests for navigation and failure handling.

**Exit gate:** switching cannot silently discard the source tab.

**Validation (Phase 2, commit eea0cf1):** implemented in `src/switching.ts` with persisted pending switches, `about:blank` destination creation, top-level `webNavigation` completion/error handling, and a per-profile initiation lock. 16 focused switching tests passed, covering both modes, navigation failure, aborted/destination-disappeared cases, source-removal failure, multiple windows and simultaneous switches, event ordering/duplicates, restart recovery, stale pending switches, and deletion during a switch. Real-Firefox verification is a Phase 4 item and was not claimed here.

## Phase 3: Minimal UI

**Goal:** make the engine usable without adding unrelated features.

- [x] Popup with current site and its profiles.
- [x] Create profile flow.
- [x] Profile manager with search and status.
- [x] Rename and supported appearance settings, populated from Firefox's supported color/icon APIs.
- [x] Delete confirmation showing the affected tab count.
- [x] Small settings page for switch behavior and theme.
- [x] Keyboard and screen-reader accessibility checks.

**Exit gate:** all primary actions are understandable, keyboard-accessible, and recover cleanly from errors.

**Validation (Phase 3, commit eea0cf1):** implemented in `src/popup.ts`, `src/options.ts`, `src/ui-common.ts`, `src/popup.html`, `src/options.html`, `src/ui.css` using native HTML/CSS only. 10 jsdom UI tests passed, covering popup rendering and current-site filtering, profile creation, switch-error presentation, manager search, delete confirmation with tab count, and settings persistence. Accessibility is provided by semantic HTML, native controls, visible focus states, labels, and `aria-live` status/error regions; no automated screen-reader run was performed (see Phase 4).

## Phase 4: Integration, stability, privacy, and release preparation

**Goal:** verify the actual implementation against Firefox behavior and prepare a reviewable release.

- [ ] Run integration tests on Firefox Stable 153+ and ESR 153+.
  ESR 153.8.0 tested (23/23 harness checks, 6 December 2026); Stable
  was not available in the test environment and is not claimed.
- [x] Verify independent container sessions and tab creation with `cookieStoreId`.
- [ ] Verify create/delete behavior, including the actual cleanup performed by Firefox; do not promise secure or forensic erasure.
  Create/delete verified in Firefox; actual cleanup after identity
  removal is not investigated (P-001) and no erasure is promised.
- [ ] Verify Firefox restart, event-page suspension/restart, multiple windows, OAuth redirects, and missing containers.
  OAuth redirects and missing containers verified in Firefox;
  restart, suspension/restart, and multiple windows are covered by
  unit tests only and were not run in Firefox.
- [ ] Verify behavior when the user disables Container Tabs.
  Not run in Firefox; error presentation is unit-tested.
- [x] Document Private Browsing and Never Remember History limitations; do not add support implicitly.
- [x] Verify no cookie or credential access is implemented.
- [x] Inspect the final permission set and manifest metadata.
- [x] Run unit and Firefox integration tests.
- [x] Run `web-ext lint` on the release package.
- [x] Review privacy and security documentation against the actual code.
- [ ] Prepare AMO listing text, screenshots, support URL, and source package.
  Listing text, support URL, and source package are prepared; the
  popup screenshot is outstanding (headless Firefox does not render
  extension popup panels) and the options-page screenshot is
  captured. See `docs/AMO.md`.
- [ ] Submit to Mozilla Add-ons and resolve review findings.

**Validation (Phase 4, partial, commit 529d1bc):** 94 Vitest tests pass
(6 files), type checking passes, production build succeeds, and
`web-ext lint` reports 0 errors / 0 warnings on `dist/`. The
real-Firefox harness (`scripts/integration/run.mjs`, WebDriver BiDi,
disposable profile) passed 23/23 checks on Firefox ESR 153.8.0,
twice, including session separation, both switch modes, destination
failure preserving the source, deletion, external removal, unknown
containers, and same-tab redirects. Integration testing found and
fixed a real destination-failure bug (error-document completions
treated as success) and an `NS_BINDING_ABORTED` race in
`src/switching.ts` (decision D-014). Phase 4 is NOT complete:
Firefox Stable, restart/suspension/multiple-window runs, disabled
containers, and actual cleanup investigation were not performed,
the popup screenshot is outstanding, and AMO submission is pending.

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

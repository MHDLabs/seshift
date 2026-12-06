# Roadmap

The roadmap is ordered by risk, not by visual appeal. Do not build the popup before proving that the Firefox APIs and lifecycle behavior work on the target versions.

## Phase 0: Technical validation

**Goal:** prove the platform foundation before committing to a full implementation.

- [ ] Create a tiny disposable Firefox extension that requests only the proposed permissions.
- [ ] Verify \`contextualIdentities.query()\` and \`create()\` on current Firefox Stable.
- [ ] Repeat on the current Firefox ESR.
- [ ] Verify \`getSupportedColors()\` and \`getSupportedIcons()\`; do not hardcode API values.
- [ ] Verify \`tabs.create({ cookieStoreId })\` with the required permission.
- [ ] Verify tab queries by \`cookieStoreId\`.
- [ ] Verify that closing tabs and removing an identity behaves as expected.
- [ ] Inspect what Firefox actually removes when an identity is deleted. Do not promise secure erasure without evidence.
- [ ] Test restart and extension-background failure during create and delete.
- [ ] Test when the user disables Container Tabs.
- [ ] Confirm Private Browsing and Never Remember History behavior.
- [ ] Choose the supported Firefox minimum and decide whether Stable and ESR can share one build.
- [ ] Confirm the current AMO Manifest V3 metadata and permission requirements.

**Exit gate:** a written test result, chosen Firefox minimum, and no unresolved blocker in container creation, tab opening, or deletion.

## Phase 1: Core profile engine

**Goal:** create and persist profiles safely.

- [ ] Add the smallest build setup and Firefox manifest.
- [ ] Implement site-key resolution with PSL private suffix support.
- [ ] Implement local profile storage and schema validation.
- [ ] Implement create, query, rename, and metadata update.
- [ ] Implement container ownership checks.
- [ ] Implement startup reconciliation for creating, deleting, and missing profiles.
- [ ] Add focused unit tests for site resolution and state transitions.

**Exit gate:** profiles survive restart and no operation touches an unowned Firefox container.

## Phase 2: Switching

**Goal:** implement both user-selected switching behaviors.

- [ ] Switch & Open.
- [ ] Switch Current Tab with destination-first behavior.
- [ ] Preserve the source tab on destination creation or navigation failure.
- [ ] Handle multiple windows and tab-close races.
- [ ] Update last-used metadata only after a successful Seshift action.
- [ ] Add Firefox integration tests.

**Exit gate:** switching cannot silently discard the source tab.

## Phase 3: Minimal UI

**Goal:** make the engine usable without adding unrelated features.

- [ ] Popup with current site and its profiles.
- [ ] Create profile flow.
- [ ] Profile manager with search and status.
- [ ] Rename and supported appearance settings.
- [ ] Delete confirmation showing the affected tab count.
- [ ] Small settings page for switch behavior and theme.
- [ ] Keyboard and screen-reader accessibility checks.

**Exit gate:** all primary actions are understandable, keyboard-accessible, and recover cleanly from errors.

## Phase 4: Stability, privacy, and release preparation

- [ ] Test Firefox restart, extension restart, multiple windows, OAuth redirects, and missing containers.
- [ ] Verify no cookie or credential access is implemented.
- [ ] Inspect the final permission set.
- [ ] Run unit and Firefox integration tests.
- [ ] Run \`web-ext lint\` on the release package.
- [ ] Review privacy and security documentation against the actual code.
- [ ] Prepare AMO listing text, screenshots, support URL, and source package.
- [ ] Submit to Mozilla Add-ons and resolve review findings.

**Exit gate:** all product acceptance criteria pass and the AMO submission is review-ready.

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

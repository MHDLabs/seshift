# Roadmap

The roadmap is ordered by risk, not by visual appeal. Seshift 1.0.0 is publicly available on Mozilla Add-ons. The initial implementation and release-validation work are complete; the next planned work is product discovery for usability, visual polish, and carefully selected options.

## Phase 0: Documentation-based technical validation

**Status: complete.** The Firefox platform, permission model, compatibility baseline, API limitations, and privacy boundaries were reviewed against official Mozilla documentation before implementation.

## Phase 1: Core profile engine

**Status: complete.** Implemented the Firefox-native profile engine, local storage and schema validation, site-key resolution with private suffix support, ownership checks, lifecycle reconciliation, and startup event registration.

Validation recorded at commit `eea0cf1`: 90 tests passed across the initial site-key, storage, lifecycle, switching, background, and UI suites; type checking, production build, and `web-ext lint` passed. Later validation expanded the suite to 94 tests.

## Phase 2: Switching

**Status: complete.** Both Switch & Open and Switch Current Tab are implemented. The destination-first flow preserves the source tab when destination creation or navigation fails. Pending operations are persisted and switching is serialized against profile deletion.

## Phase 3: Initial UI

**Status: complete.** The popup, profile manager, create/rename/delete flows, supported appearance settings, search, switch preferences, and theme settings are implemented with native HTML/CSS and accessible controls.

The initial UI deliberately favors a small surface over a large framework. A more modern visual design is a future improvement, not a release blocker.

## Phase 4: Integration, stability, privacy, and release

**Status: complete for the 1.0.0 release.**

- [x] Implement and validate the core flows in Firefox.
- [x] Verify independent container sessions and fresh profiles.
- [x] Verify both switching modes and failure handling.
- [x] Verify deletion, external container removal, missing-profile recovery, and ownership boundaries.
- [x] Verify same-tab redirects and record unsupported or unverified authentication edge cases as product limitations where applicable.
- [x] Validate the extension package and manifest permissions.
- [x] Run unit, UI, and Firefox integration checks.
- [x] Prepare the Mozilla Add-ons listing and source package.
- [x] Submit version 1.0.0 to Mozilla Add-ons.
- [x] Pass Mozilla's automated screening and make version 1.0.0 publicly available.

**Maintainer update (10 December 2026):** the maintainer reports that the remaining functional and integration tests have now been run and that the extension works as expected. The earlier 6 December test record remains below as historical evidence; this update does not invent browser build numbers, run logs, or new harness counts that have not been added to the repository.

**Mozilla review status:** the automated screening passed and the listing is publicly available. The approval is tentative; Mozilla may conduct a later human review and request changes or remove a version. This is not represented as permanent or unconditional approval.

**Known privacy boundary:** Seshift does not promise secure or forensic erasure of browser data when a Firefox container is removed. This remains a product limitation regardless of functional test results (see P-001 in `docs/DECISIONS.md`).

## Phase 5: Maintenance

- Fix confirmed bugs.
- Update Firefox compatibility when APIs change.
- Keep dependencies current.
- Re-run the privacy and permission review for every feature that changes browser access.
- Keep the AMO listing, README, and privacy documentation aligned with the shipped build.

## Phase 6: Product refinement (planned, not started)

The 1.0.0 release is intentionally functional and modest in scope. The next planning pass should focus on user value before implementation:

- Review the existing popup and profile manager for usability friction.
- Explore a more modern, consistent visual language while preserving native-feeling Firefox interaction, accessibility, and low overhead.
- Identify a small number of genuinely useful options based on concrete workflows.
- Prioritize ideas by user value, implementation cost, permission impact, and privacy risk.
- Update the product specification and obtain explicit approval before implementing new features or redesigning the UI.

No feature list or redesign is approved by this roadmap entry. Discovery and planning come first.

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

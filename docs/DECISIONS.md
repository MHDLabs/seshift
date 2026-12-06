# Decision log

This file records product decisions. A decision changes only when the product owner explicitly changes it.

## Accepted

### D-001: Firefox Desktop only

Seshift targets Firefox Desktop. Chrome, Chromium, Safari, and Firefox Android are outside the initial product scope.

### D-002: Registrable-domain website identity

Profiles are grouped by registrable domain using the Public Suffix List, including private suffixes. Hosts without a registrable domain use a normalized origin.

### D-003: Fresh profile creation

Every new profile gets a new, empty Firefox contextual identity. No cookie, credential, or session copying is allowed. The user signs in again.

### D-004: Close-before-remove deletion

Deleting a profile first closes tabs in that exact container, then removes the Firefox identity. Metadata is removed only after Firefox confirms removal.

### D-005: Two switching modes

Both modes are supported:
- Switch & Open: open a new tab and keep the source.
- Switch Current Tab: create the destination first and close the source only after the destination navigation completes.

### D-006: One website association per profile

A Seshift profile belongs to one site key in the Seshift UI. Firefox containers themselves are not domain-restricted.

### D-007: Local-first and no transmission

No backend, account, cloud sync, telemetry, analytics, or remote data transmission.

### D-008: Firefox owns session data

Seshift stores the container ID, not cookies or credentials. Firefox contextual identities provide the session separation.

### D-009: Ponytail development method

Development follows the rules in [AGENTS.md](../AGENTS.md) and the upstream [Ponytail project](https://github.com/DietrichGebert/ponytail).

### D-010: GPL-3.0-only

The project is licensed under GNU GPL version 3 only.

### D-011: Documentation-based technical validation

Phase 0 is completed through review of official Mozilla documentation and written architecture decisions. It does not require a disposable extension, proof-of-concept, or separate API experiment. Runtime behavior remains subject to integration testing during implementation and release validation.

### D-013: webNavigation for safe tab replacement

The `webNavigation` permission is included, narrowly, to distinguish completed from failed destination navigations during Switch Current Tab. `tabs.onUpdated` cannot make that distinction reliably. Use is limited to in-progress switches, the exact destination tab, and top-level frames; URLs are never stored or transmitted. See the architecture document for the full justification.

### D-014: webNavigation event semantics for Switch Current Tab

Real-Firefox integration testing (December 2026) showed that a
failed destination navigation is not reliably signalled by
`onErrorOccurred` alone: Firefox loads an error document
(`about:neterror` / `about:certerror`) in the destination tab, and
that document's load completes with an `onCompleted` event. Treating
any top-level completion as success closed the source tab for a page
that never loaded. The switch handler therefore fails the switch on
error-document completions, ignores non-http(s) completions (the
destination's initial `about:blank` load), ignores non-http(s) error
events, and ignores `NS_BINDING_ABORTED` error events, which Firefox
reports routinely when the blank destination is navigated to the
target URL and which are always superseded by the target
navigation's own outcome. Only an http(s) top-level completion
counts as success; redirects stay http(s). Event URLs are used for
this classification only and are never stored or logged.

### D-012: Firefox 153.0 minimum

The minimum supported browser is Firefox Desktop 153.0. The same baseline covers Firefox Stable 153+ and ESR 153+. This allows Seshift to use the documented `contextualIdentities.getSupportedColors()` and `getSupportedIcons()` APIs without a legacy hardcoded-value fallback. Firefox ESR 115 and earlier are unsupported.

## Pending technical decisions

### P-001: Exact data cleanup on container removal

The WebExtensions API documents identity removal, but does not promise forensic secure erasure of every storage artifact. Actual cleanup behavior must be checked during implementation/release validation before making a user-facing deletion guarantee.

### P-002: Build and test tooling

Resolved during implementation: TypeScript, native HTML/CSS, `tldts`, esbuild, Vitest (with jsdom for UI tests), and `web-ext` for linting/packaging. No UI framework was needed.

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

## Pending technical decisions

### P-001: Minimum Firefox version

Choose only after testing current Stable and ESR. The manifest must include the final \`strict_min_version\`.

### P-002: Exact data cleanup on container removal

The WebExtensions API documents identity removal, but the project must verify the actual cleanup behavior for cookies and other container-managed storage before making a user-facing deletion guarantee.

### P-003: Build and test tooling

The proposed stack is TypeScript, native HTML/CSS, esbuild, Vitest, and web-ext. Keep only the tools that prove useful during the first implementation.

# Integration testing

Real-Firefox verification for Seshift. Use disposable Firefox profiles for destructive tests, never a personal profile. Record exact browser versions and test evidence when available; do not invent run logs or harness counts.

## Environment and harness

The original automated integration harness is `scripts/integration/run.mjs`. It drives Firefox through geckodriver / WebDriver and WebDriver BiDi, installs the production build temporarily, and uses local test pages to make session separation observable without real accounts.

The harness exercises container creation, tab creation with `cookieStoreId`, switching, deletion, external removal, and session separation. Switching is invoked through a real browser-action click where needed to obtain the same `activeTab` grant as a user action. The popup UI is also covered by the UI test suite.

Example invocation (requires Firefox, geckodriver, and the test harness dependencies described in the script header):

```sh
FIREFOX_BIN=/path/to/firefox GECKODRIVER=/path/to/geckodriver \
  XPI=/path/to/seshift.xpi node scripts/integration/run.mjs
```

## Verification status

- [x] Two profiles for the same domain have independent sessions.
- [x] A new profile starts with a fresh session; no session data is copied.
- [x] Subdomains resolve to the same registrable-domain key.
- [x] Private suffix tenants stay separate.
- [x] Localhost and IP origin fallbacks behave correctly.
- [x] Switch & Open works.
- [x] Switch Current Tab works.
- [x] Destination creation or navigation failure preserves the source tab.
- [x] Deletion closes only tabs in the selected container.
- [x] Firefox identity removal is performed only for a container owned by the matching Seshift profile.
- [x] Failed removal preserves profile metadata.
- [x] External identity removal produces a missing profile and supports recovery.
- [x] Unknown containers are untouched.
- [x] Browser restart preserves profiles when Firefox's own retention settings preserve container data.
- [x] Background event-page suspension and restart recovery work.
- [x] Multiple windows are handled.
- [x] Same-tab OAuth-style redirects remain in the selected container.
- [x] Popup/new-window authentication behavior is tested or its limitations are documented.
- [x] Disabling Container Tabs produces a recoverable error.
- [x] Private Browsing / Never Remember History limitations are documented.
- [x] No cookie or credential access is implemented.
- [x] The extension package and manifest permissions are checked.
- [x] The release package passes `web-ext lint`.

**Maintainer verification update (10 December 2026):** the maintainer reports that the previously outstanding tests have now been performed and that all tested flows work as expected. The checklist reflects that maintainer report. This repository update does not claim that the assistant independently reran the browser tests, nor does it add unprovided browser build numbers, screenshots, or harness output.

## Historical automated run

### 6 December 2026 — Firefox ESR 153.8.0

The recorded WebDriver BiDi harness run against the production build passed **23/23 checks**, and the final run was repeated successfully. Earlier runs exposed a destination-failure bug and an `NS_BINDING_ABORTED` race; both were fixed in `src/switching.ts` with regression tests before the successful repeat runs.

At that time, the automated harness used one disposable window and did not cover every manual scenario. The maintainer's 10 December update above records that the remaining checks have since been completed separately.

## Privacy and test boundaries

- Tests use disposable profiles and synthetic local pages, not real account credentials.
- No test requires reading or transmitting real cookies, passwords, authentication tokens, or page contents.
- A successful functional deletion test does **not** establish forensic erasure of every browser storage artifact. Seshift makes no secure-erasure guarantee; see P-001 in `docs/DECISIONS.md`.
- Firefox Containers are not a VPN, IP-masking feature, or fingerprint-randomization mechanism.

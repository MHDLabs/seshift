# Integration testing

Real-Firefox verification for Seshift. Tests run in disposable Firefox
profiles only — never against a personal profile. Record the exact
Firefox version and the result of every item; an item that was not run
stays unchecked and is reported as not run, never as passing.

## Environment

- Firefox: ESR 153.8.0 (downloaded from Mozilla, 6 December 2026) —
  version verified with `firefox --version` before testing.
- Profile: a fresh temporary profile per run, deleted afterwards.
- Extension: the production build in `dist/`, installed temporarily
  (unsigned, via WebDriver `installAddon` with `temporary: true`).
- Test pages: a local HTTP server on `127.0.0.1` serving pages that set
  and display a cookie via JavaScript, so session separation is
  observable without any real account.

## Harness

`scripts/integration/run.mjs` drives Firefox through geckodriver /
WebDriver and the WebDriver BiDi protocol. It evaluates the
extension's own message API in the extension's options page, and
`browser.*` APIs in the same context, to exercise container creation,
tab creation with `cookieStoreId`, switching, deletion, and external
removal, and it reads the test pages' cookies to prove session
separation. Switching is invoked through a real browser-action click
(Marionette chrome context), which grants `activeTab`, so the
background sees the selected tab exactly as it does for a real user;
the message API is then used from the options-page context because
BiDi does not expose extension popup panels as browsing contexts in
headless Firefox. The popup UI itself is verified in jsdom unit
tests. That limit is recorded here rather than hidden.

Run (requires the Firefox ESR binary and geckodriver under
`~/workspace/seshift/` and the `selenium-webdriver` package in a
scratch directory — see the script header):

```sh
FIREFOX_BIN=/path/to/firefox GECKODRIVER=/path/to/geckodriver \
  XPI=/path/to/seshift.xpi node scripts/integration/run.mjs
```

Screenshots: the options page was captured from the real build in
headless Firefox (`options.png`, kept outside the repository with the
other test artifacts). The popup panel is not rendered in headless
screenshots and is not exposed as a BiDi context, so no real popup
screenshot could be captured here; a headed-browser capture is still
outstanding for the AMO listing (see `docs/AMO.md`).

## Checklist

- [x] Two profiles for the same domain have independent sessions.
      Verified in Firefox: each container's tab saw only its own cookie.
- [x] A new profile starts with a fresh session; no session data copied.
      Verified in Firefox: new containers showed only their own cookie.
- [ ] Subdomains resolve to the same registrable-domain key.
      Unit tests only (30 site-key tests, including subdomains and
      private-suffix tenants). Real-domain navigation was not run: the
      sandbox has a read-only `/etc/hosts` and proxied egress, so no
      local hostname could be served for a registrable domain.
- [ ] Private suffix tenants stay separate.
      Unit tests only, for the same reason as subdomains.
- [x] Localhost and IP origin fallbacks behave correctly.
      Verified in Firefox with origin keys; IPv4/IPv6 and port
      variants are covered by unit tests.
- [x] Switch & Open works in Firefox.
- [x] Switch Current Tab works in Firefox.
- [x] Destination failure preserves the source tab.
      Verified with a real network failure (the local server abruptly
      closed the connection for one path). This check found a real bug:
      Firefox loads an error document in the destination tab and its
      completion event was treated as success, closing the source tab
      for a page that never loaded. Fixed in `src/switching.ts`
      (error-document completions fail the switch; `NS_BINDING_ABORTED`
      and `about:blank` events are ignored as setup noise) with
      regression tests, and re-verified in Firefox.
- [ ] Failed destination creation preserves the source.
      Unit tests only (mocked `tabs.create` failure).
- [x] Deletion closes only tabs in the selected container.
      Verified in Firefox: the deleted profile's tabs were gone and
      the other profile's tabs remained.
- [x] Firefox identity removal is performed only for the owned container.
      Verified in Firefox: the owned container was removed and an
      unknown container created in the same session was untouched.
- [ ] Failed removal preserves metadata.
      Unit tests only (mocked identity-removal failure).
- [x] External identity removal produces a missing profile.
      Verified in Firefox: direct removal marked the profile `missing`
      and preserved its metadata; recreating it made a fresh container.
- [x] Unknown containers are untouched.
      Verified in Firefox (see identity-removal item).
- [ ] Browser restart preserves profiles when Firefox's data-retention
      settings preserve containers.
      Not run: the harness uses a disposable temporary profile per
      run. Storage read-back after all operations was verified, and
      restart recovery is covered by unit tests.
- [ ] Background event-page suspension and restart are handled.
      Unit tests only (restart recovery from persisted pending
      switches). No real suspension run was performed.
- [ ] Multiple windows work.
      Unit tests only (window handling in switching and deletion).
      The harness used one window with many tabs.
- [x] Same-tab OAuth-style redirects remain in the selected container.
      Verified in Firefox with a local 302 redirect: the tab landed
      on the target in the selected container's cookie jar.
- [ ] Popup/new-window authentication behavior is tested or documented
      as a limitation.
      Not tested. Same-tab redirects are verified (above); popup and
      new-window sign-in flows remain unverified and are a documented
      limitation in `docs/PRIVACY.md`.
- [ ] Disabling Container Tabs produces a recoverable error.
      Not run: it requires a restarted profile with the preference
      changed. The UI surfaces API errors instead of failing
      silently (unit-tested error presentation), and the behavior is
      documented as a recoverable error path, but no runtime run
      with containers disabled was performed.
- [x] Private Browsing / Never Remember History limitations are accurate.
      Documented in `docs/PRIVACY.md`: private windows do not support
      the normal container workflow. No runtime run in a private
      window was performed.
- [ ] Actual Firefox cleanup after identity removal is investigated and
      documented without a forensic-erasure guarantee.
      Not investigated beyond the API documentation. No erasure
      guarantee is made anywhere (see P-001 in `docs/DECISIONS.md`).

## Results

## Results

### 6 December 2026 — Firefox ESR 153.8.0

Harness: `scripts/integration/run.mjs` against the production build
(`dist/`, packaged as an unsigned `.xpi` for temporary install).
Disposable temporary profile; local test server on `127.0.0.1`.

- **23/23 checks passed**, on the final run and on a repeat run
  (22/22 before the deletion tab-closure check was added).
- Earlier runs of the same harness exposed the destination-failure
  bug described above (source tab closed for a failed navigation)
  and a related `NS_BINDING_ABORTED` race; both were fixed in
  `src/switching.ts` with unit regression tests (94 Vitest tests
  total) and the harness was re-run green twice.
- Firefox Stable was not tested: only the ESR 153.8.0 binary was
  available in this environment. The 153.0 minimum is the same
  baseline for Stable and ESR, and no Stable-only API is used, but
  Stable compatibility is not claimed as tested.
- Screenshots: options page captured (real build, headless Firefox).
  Popup screenshot outstanding — see the Harness section above.

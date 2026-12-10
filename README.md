# Seshift

<p align="center">
  <strong>Switch accounts. Keep sessions separate.</strong>
</p>

<p align="center">
  A small, local-first account profile manager for Firefox.
</p>

<p align="center">
  <a href="https://addons.mozilla.org/addon/seshift/"><img src="https://img.shields.io/badge/Get_it_on-Firefox_Add--ons-FF7139?logo=firefoxbrowser&logoColor=white" alt="Get Seshift on Firefox Add-ons"></a> ·
  <a href="docs/PRODUCT.md">Product</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/ROADMAP.md">Roadmap</a> ·
  <a href="docs/RESEARCH.md">Research</a>
</p>

> **Status:** Publicly available on Mozilla Add-ons as version **1.0.0**. The submission passed automated screening and is tentatively approved; Mozilla may perform additional human review later. See [release status](docs/ROADMAP.md).

Seshift helps you keep multiple accounts for the same website in separate Firefox containers and switch between them without repeatedly signing out.

## What it does

- Create multiple named account profiles for one website.
- Give every profile a **fresh Firefox container** with an independent browser session.
- Open an account in a new tab, or replace the current tab after the destination navigation completes.
- Manage profiles, search them, rename them, and change their supported color and icon.
- Recover a profile whose Firefox container was removed outside Seshift.
- Keep profile metadata locally in Firefox.

Firefox owns cookies and other container data. Seshift does not read, export, copy, or store credentials or session cookies.

A profile is associated with one website key. Website keys use the registrable domain (Public Suffix List, including private suffixes), with an origin-based fallback for localhost and IP addresses.

## Product boundaries

- Firefox Desktop 153.0 or later (Stable and ESR).
- No Chrome, Chromium, Safari, or Firefox Android support.
- No cloud account, backend, telemetry, analytics, or synchronization.
- No password manager and no credential capture.
- No proxy, VPN, IP masking, or fingerprint protection.
- No automatic copying or migration of an existing login session.

Firefox containers separate browser storage such as cookies between containers. They do **not** hide your IP address or make browser fingerprints different. A profile is managed under one website key, but Firefox containers are general browsing contexts: if you navigate to another website inside one, that website may also store data in that container.

## Current decisions

| Area | Decision |
|---|---|
| Browser | Firefox Desktop 153.0+ (Stable and ESR) |
| Website identity | Registrable domain; private suffixes count |
| New profile | Fresh, empty container; sign in again |
| Delete profile | Close its tabs, then remove its Firefox container |
| Switch: open | Open the target profile in a new tab; keep the source tab |
| Switch: replace | Open the target first; close the source only after destination navigation completes |
| Storage | `browser.storage.local` for metadata |
| Network | No host permissions or remote service |
| License | GPL-3.0-only |

## Release and validation

- **Published version:** 1.0.0
- **Marketplace:** [Mozilla Add-ons — Seshift](https://addons.mozilla.org/addon/seshift/)
- **Submission status:** passed automated screening; tentatively approved for public availability. Further Mozilla review may still occur.
- **Maintainer-reported testing:** the maintainer reports that the outstanding functional and integration checks have since been completed successfully. See [integration testing](docs/INTEGRATION.md) for the recorded scope and evidence boundary.

GitHub Releases are built automatically when a version tag is pushed. See [Release process](docs/RELEASING.md) for the exact versioning and tagging steps. The workflow runs tests, type-checking, package linting, and creates a ZIP ready for manual distribution or AMO submission. It does not submit releases to Mozilla Add-ons automatically.

The extension is intentionally being kept small for its first release. The next product-design work is to evaluate usability improvements, a more modern visual presentation, and a carefully scoped set of useful options. No new feature or redesign is implied by the 1.0.0 release.

## Development

Requires Node.js 20+ and npm.

```sh
npm install
npm test        # Vitest unit and UI tests
npm run typecheck
npm run build   # production build into dist/
npm run webext:lint  # web-ext lint against the built package
npm run package # production ZIP in web-ext-artifacts/
```

Load the built extension temporarily in Firefox via `about:debugging` → “This Firefox” → “Load Temporary Add-on”, choosing `dist/manifest.json`. Use a disposable Firefox profile for testing; never test deletion flows against a personal profile.

## Development principles

Seshift follows the [Ponytail](https://github.com/DietrichGebert/ponytail) development rules: understand the whole change, prefer the smallest complete solution, reuse native platform capabilities, and never trade away security, validation, accessibility, or data-loss protection.

Read [AGENTS.md](AGENTS.md) before changing the project.

## Documentation

- [Product specification](docs/PRODUCT.md)
- [Architecture and technical decisions](docs/ARCHITECTURE.md)
- [Roadmap and release gates](docs/ROADMAP.md)
- [Technical research and references](docs/RESEARCH.md)
- [Privacy model](docs/PRIVACY.md)
- [Security model and reporting](docs/SECURITY.md)
- [Decision log](docs/DECISIONS.md)
- [Contributing](CONTRIBUTING.md)
- [Release process](docs/RELEASING.md)

## License

Seshift is licensed under the [GNU General Public License v3.0 only](LICENSE).

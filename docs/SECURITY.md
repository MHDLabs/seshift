# Security

## Security goals

Seshift should:

- Keep each account profile in a distinct Firefox container.
- Avoid handling passwords, cookies, authentication tokens, or page contents.
- Limit browser permissions to the operations required by the product.
- Avoid deleting or modifying containers that Seshift does not own.
- Preserve the source tab and profile metadata when an operation fails.

## Trust boundaries

### Active tab URL

The active URL is read only after the user invokes the extension. Accept only HTTP and HTTPS URLs. Treat URL parsing and site-key resolution as untrusted input.

### Extension storage

Validate stored records before using them. A malformed, stale, or missing `cookieStoreId` must not be used to delete a container.

### Firefox container API

Firefox is authoritative for container existence, supported colors, icons, and tab membership. Handle rejected promises and missing identities. Never assume an API call succeeded because it was requested.

### User-controlled websites

Websites are untrusted. Seshift must not inject scripts, inspect page contents, intercept requests, or capture credentials.

## Required safeguards

- Validate profile IDs, names, site keys, colors, icons, and stored state.
- Use exact `cookieStoreId` matching for tab queries and deletion.
- Show the affected tab count before destructive deletion.
- Persist deletion intent before closing tabs.
- Remove profile metadata only after Firefox confirms identity removal.
- Preserve the source tab if destination creation or navigation fails.
- Process `webNavigation` events only for a known in-progress switch's destination tab and top-level frame; never store or log navigation URLs.
- Fail in-progress switches for a profile before deleting it, serialized against switch initiation, so a stale navigation event cannot close a tab for a deleted profile.
- Never automatically adopt or delete unknown containers.
- Do not log URLs, cookies, credentials, tokens, or page contents unnecessarily.
- Keep dependencies minimal and review updates.

## Security non-goals

Seshift is not a VPN, anti-tracking suite, fingerprint randomizer, password manager, malware scanner, or protection against a compromised Firefox profile or operating system.

Firefox containers do not hide IP addresses or all identifying browser characteristics.

## Vulnerability reporting

Please do not publish exploitable vulnerability details in a public issue. Use GitHub's private vulnerability reporting for this repository if it is enabled. Otherwise, contact the maintainers privately through GitHub before public disclosure.

## Release security checklist

- [ ] No remote executable code.
- [ ] No unexpected network requests.
- [ ] No host permissions unless separately justified and approved.
- [ ] No cookie or credential reads.
- [ ] No secrets in logs or test fixtures.
- [ ] No deletion path that can target an unowned container.
- [ ] All destructive actions require clear user intent.
- [ ] Error paths preserve user data and source tabs.
- [ ] Dependency and package contents reviewed.

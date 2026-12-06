# Contributing to Seshift

Thanks for taking an interest in Seshift.

## Before opening a change

- Read [AGENTS.md](AGENTS.md).
- Read the relevant sections of [Product](docs/PRODUCT.md), [Architecture](docs/ARCHITECTURE.md), and [Security](docs/SECURITY.md).
- Keep the change limited to the requested behavior.
- Do not introduce Chrome, Android, cloud, sync, telemetry, password-manager, proxy, or session-migration scope.

## Development rules

Seshift follows [Ponytail](https://github.com/DietrichGebert/ponytail):

- Understand the code path and its callers before editing.
- Prefer Firefox-native APIs and existing dependencies.
- Make the smallest complete change.
- Do not remove validation, error handling, accessibility, or security checks to reduce code.
- Add a focused test for non-trivial logic and state transitions.
- Update both READMEs when user-visible behavior changes.
- Document intentional limitations with a \`shortcut:\` comment when they are relevant to code.

## Pull requests

For external contributions, open a pull request against \`main\`. Include:

1. The user problem and intended behavior.
2. Why the implementation is the smallest complete solution.
3. Tests and checks performed.
4. Known limitations or untested cases.
5. Any permission, privacy, or data-loss implications.

Do not bundle unrelated formatting or refactoring.

## Commit messages

Use short, descriptive messages, for example:

- \`docs: clarify profile deletion behavior\`
- \`feat: add fresh account profiles\`
- \`fix: preserve source tab when switching fails\`
- \`test: cover registrable domain resolution\`

## Reporting security issues

Do not publish exploitable vulnerabilities in public issues. Use GitHub's private vulnerability reporting for this repository if it is enabled. Otherwise, contact the maintainers privately through GitHub before public disclosure.

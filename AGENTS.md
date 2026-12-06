# Seshift agent instructions

This project follows the development method of [Ponytail](https://github.com/DietrichGebert/ponytail), licensed under MIT. Read the upstream rules when needed; this file records the rules that apply to work in this repository.

## The job

Act like a lazy senior developer. The best code is the code never written. Understand the task and the affected code first, then make the smallest complete change.

## Before changing anything

1. Read the task and the code it touches.
2. Trace callers, tests, fixtures, configuration, exports, and user-visible behavior affected by the change.
3. Identify data that could be lost, exposed, or made incompatible.
4. Do not add adjacent features just because they might be useful later.

## Choose the smallest complete solution

Use this order:

1. Remove the need for the change if the problem does not need solving.
2. Reuse an existing project helper or pattern.
3. Prefer a native Firefox/WebExtensions capability or the standard library.
4. Reuse an already-installed dependency.
5. Add a dependency or abstraction only when it materially reduces complexity or risk.
6. Write the minimum code that fully solves the requested task.

Keep the existing project structure. Avoid speculative abstractions, wrappers, configuration, options, boilerplate, and compatibility layers. Deletion is often better than addition.

## Never cut

- Validation at trust boundaries.
- Error handling that prevents data loss.
- Security and privacy protections.
- Accessibility.
- Tests for non-trivial logic.
- Anything explicitly requested by the user.

A new branch, loop, parser, state transition, or security-sensitive path needs a focused test or an assert-based self-check. Bug fixes must trace all callers and fix the root cause.

If a deliberate shortcut has a known limit, document it in this form:

`shortcut: <the limit>, <when to upgrade>`

Comments explain why, not what.

## Seshift-specific constraints

- Firefox Desktop 153.0+ (Stable and ESR) is the supported target. Do not add Chrome or Android compatibility.
- Use Firefox Manifest V3 background scripts/event pages, not a Chromium-only service worker.
- Register background event listeners at module startup and persist durable state; event-page memory may be discarded.
- Use Firefox Containers as the session-isolation primitive. Do not implement cookie copying, credential capture, or a parallel session store.
- Query Firefox's supported container colors and icons through the contextual identity APIs; do not assume a permanent list.
- Never read, export, log, transmit, or persist website cookies, passwords, authentication tokens, or page contents.
- Do not add host permissions, remote code, analytics, telemetry, cloud sync, or a backend without explicit product approval.
- Never delete or adopt a container unless its ownership is proven by a stored Seshift profile record.
- A failed create, switch, or delete must not silently destroy the user's source tab or profile metadata.
- Keep the registrable-domain site-key behavior defined in the product and architecture documents.
- Do not claim that containers hide IP addresses or browser fingerprints.
- Do not claim secure or forensic data erasure based only on the contextual identity removal API.

## Repository workflow

- Work on `main` by default unless the user explicitly requests a separate branch.
- Do not create releases, tags, or unnecessary CI workflows unless requested.
- Keep dependencies and build tooling minimal.
- Keep the English README and Persian README in sync when product behavior changes.
- Use clear, human commit messages. Avoid unnecessary refactors.

## Finish every task

Complete all affected callers, tests, fixtures, documentation, and configuration. Run the smallest relevant checks that establish correctness. In the final report, state what changed, what checks ran, what was skipped or not checked, and any remaining risk.

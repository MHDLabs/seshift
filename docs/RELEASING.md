# Release process

Seshift uses version tags to trigger GitHub Actions. Pushing a tag matching `v*` runs the release workflow, validates the tag against `package.json`, runs the project checks, builds the Firefox extension, and attaches the resulting ZIP to a GitHub Release. The WebExtension build/lint step runs before the package-content lint because the latter inspects the generated `dist/` directory.

## Prepare a release

1. Update the version consistently in:
   - `package.json`
   - `package-lock.json` (top-level version and `packages[""].version`)
   - `src/manifest.json`
2. Commit the version change to `main`.
3. Create and push a tag matching that exact version.

For the next release after 1.0.0, the version is `1.0.1`:

```sh
git switch main
git pull --ff-only
# Update the three version fields to 1.0.1, then commit the change.
git add package.json package-lock.json src/manifest.json
git commit -m "chore: prepare v1.0.1 release"
git tag -a v1.0.1 -m "Seshift v1.0.1"
git push origin main
git push origin v1.0.1
```

## Automated release

The `.github/workflows/release.yml` workflow:

- Runs only when a `v*` tag is pushed.
- Fails if the tag version does not match `package.json`.
- Installs locked dependencies with `npm ci`.
- Runs tests, TypeScript checking, and the repository package lint.
- Builds the production extension and packages `dist/` with `web-ext`.
- Publishes a GitHub Release and attaches the generated `.zip` file.

The release ZIP contains the built extension and is suitable for manual installation/testing or submission to Mozilla Add-ons. The workflow does **not** publish to AMO; AMO submission and review remain a separate maintainer action.

## If a release fails

Inspect the failed run under the repository's Actions tab. Fix the issue on `main`, update the version if needed, and create a new patch tag. Do not move or force-update a published release tag.

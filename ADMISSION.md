# ShiJing Nimi Listing Request

This document is a developer-submitted listing request. It is not an approval, release descriptor, operational access grant, or install truth. Release and signing governance are documented in `README.md` and `RELEASE_NOTES.md`.

## Developer Runbook

ShiJing builds a `desktop-universal` payload for Nimi’s shared managed desktop carrier.

The lockfile selects the public npm packages for SDK, Kit, App Tools and Nimi Coding. Use Node 24.22.3 or later in the 24.x series and the pnpm version declared in `package.json`.

With Nimi Home and its Runtime running, install the locked dependencies and open the protected desktop App.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Because `pnpm dev` is a blocking process, open a separate terminal to run checks, target builds, and packaging for the `desktop-universal` target:

```bash
pnpm check
pnpm exec nimi-app check
pnpm exec nimi-app build --target desktop-universal
pnpm exec nimi-app pack --target desktop-universal
```

For production verification and packaging, pass `--production`:

```bash
pnpm exec nimi-app check --production
pnpm exec nimi-app build --target desktop-universal --production
pnpm exec nimi-app pack --target desktop-universal --production
```

App Tools records `native_bundle_identifier` in the admission submission and generated identity. The build profile selects the desktop carrier.

## Submission Inputs

- `nimi.app.yaml` declares `app_id`, requested `app_access` domains, and app metadata.
- `.nimi/config/build-profile.yaml` defines target builds, payload paths, and lockfile policy.
- `.nimi/admission/submission.yaml` references `.nimi/config/build-profile.yaml` and records publish-readiness commands and review inputs.
- `.nimi/spec/**` is the product and app specification authority surface for this repository.
- The scaffold boundary declaration is a review input only and is not platform admission evidence.
- `nimi-app pack --target <target>` produces `dist/nimi-app/*.nimiapp`, `dist/nimi-app/*.target.json`, and `dist/nimi-app/*.app-info.json` after a successful target build (`nimi-app pack --aggregate` produces `dist/nimi-app/*.candidate.json`).

## Governance and Reviewer Boundary

- **Runtime** owns app registration, active session admission, operation access enforcement, and Nimi credential custody.
- **Desktop** provides exact Host supervision, process lifecycle management, and user management entrypoints.
- **Registry / Platform review** governs catalog review, ordinary-user listing visibility, and approved release descriptors (while any separate Integration standing resource permissions remain governed by their own resource model).

Declarations in `nimi.app.yaml` and packaged artifacts under `dist/nimi-app/` do not constitute active operational authorization or approved release descriptors. See `README.md` and `RELEASE_NOTES.md` for release and signing details.

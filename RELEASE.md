# ShiJing Release Path

ShiJing is a managed-web Nimi App supervised by Nimi Desktop's shared managed carrier and uses the same release and admission path as every catalog App. Nimi ownership does not create a release or install shortcut.

```text
public repository
  -> protected annotated v<version> tag on canonical default branch
  -> .github/workflows/nimi-app-release.yml
  -> immutable GitHub Release
  -> publisher-fork registry PR
  -> reviewed registry main
  -> Runtime install
  -> Desktop supervised Electron launch
```

## Declared Targets

`nimi.app.yaml` declares `managed-web`. App Tools packages a single desktop target:

- `desktop-universal` (`os: any`, `arch: any`, runs inside Nimi's shared managed desktop carrier on macOS Apple Silicon and Windows x86_64)

## Local Preparation

Set the release version in `package.json`. App Tools writes it into the packaged manifest.

For local development candidate verification:

```bash
pnpm install --frozen-lockfile
pnpm exec nimi-app sync
pnpm exec nimi-app check
pnpm exec nimi-app test
pnpm exec nimi-app build --target desktop-universal
pnpm exec nimi-app pack --target desktop-universal
```

For formal production preparation:

```bash
pnpm exec nimi-app check --production
pnpm exec nimi-app build --target desktop-universal --production
pnpm exec nimi-app pack --target desktop-universal --production
pnpm exec nimi-app pack --aggregate
```

Development `pack` output is a development candidate only and cannot be admitted as a production release target.

## GitHub Prerequisites and Workflow Behavior

- The repository is public.
- A repository ruleset protects `v*` and `web-v*` tags against updates and deletion.
- GitHub immutable releases are enabled.
- `NIMI_REPOSITORY_ADMIN_TOKEN` is configured in repository Actions secrets with `Administration: read-only` permission so `.github/workflows/nimi-app-release.yml` can verify, without mutating, those repository settings.

Pull requests and `workflow_dispatch` runs only build and pack development candidates; they create no tag, GitHub Release, or registry change.

Production runs start only when an annotated `v*` tag matching `package.json` is pushed and its commit is on the canonical default branch. `.github/workflows/nimi-app-release.yml` runs per-target `check --production`, `build --production`, and `pack --production` for `desktop-universal`, generates per-target GitHub attestations, aggregates the candidate metadata (`aggregate`), creates or safely resumes the draft Release without overwriting existing assets, and publishes and verifies the immutable GitHub Release.

## Signing Posture and Publishing

The desktop package uses the shared `nimi-managed-carrier` trust posture. The hosted Web workflow takes a separate `web-vX.Y.Z` tag and builds the static archive with `pnpm run build:web:release`.

`@nimiplatform/app-tools` provides the shared `nimi-app publish` entry point for preflight checks, tagging, workflow observation, and registry PR preparation. Concrete release workflow runs, Registry review, and installed-runtime acceptance are verified separately and are not claimed as completed by this guide.

# ShiJing (时镜) AGENTS.md

> Authoritative module-level instructions for AI agents working on ShiJing.

## Identity

- **App name (Chinese)**: 时镜
- **App name (English)**: ShiJing
- **Canonical Nimi app_id**: `nimi.shijing`
- **Product slug**: `shijing`
- **One-line**: A personal astrology reading companion grounded in classical
  bazi/ganzhi/jieqi/dayun, with a deterministic feature pipeline and a
  Runtime-AI wording boundary.
- **Status**: Hosted Web is publicly available. Desktop and Web have separate release tags.

## Architecture

| Layer | Technology | Location |
|-------|-----------|----------|
| Desktop carrier | Nimi shared managed desktop carrier (`managed-web-pnpm-vite`, `desktop-universal`) | `nimi.app.yaml` (`desktop.window`) |
| Frontend | React 19 + Vite 8 | `src/shell/renderer/` |
| Persistence | Complete JSON snapshot through public SDK streamed App-private assets | `src/shell/persistence/`, `src/product/persistence/` |
| Astrology pipeline | Pure-TS deterministic v1 (`bazi_ganzhi_jieqi_dayun_v1`) | `src/product/astrology/` |
| AI wording | Protected Local App text candidate consumption under `runtime.consume` | `@nimiplatform/sdk/app` |
| UI components | `@nimiplatform/kit` | npm dependency |
| State | Custom store + reducer | `src/product/state/` |
| Dev port | 1430 | `package.json` |

## Spec Authority & Sync

`.nimi/spec/shijing/**` is ShiJing's project-local product authority.
Normative product authority belongs only in closed v2 containers under
`.nimi/spec/shijing/canonical/*.authority.yaml`.

`.nimi/methodology/authority-authoring.yaml` is the package-managed
nimicoding authoring guide. App-specific configuration and contracts remain
host owned.

When spec and code conflict, first classify the implementation behavior
against the canonical authority. Retained behavior may update spec only
through an explicit redesign/admission decision that cites the affected
canonical unit IDs; otherwise align the implementation to the existing
canonical authority or track the mismatch as a defect. Do not promote bugs,
fail-open behavior, placeholder data writes, orphan surfaces, or
implementation-only behavior into authority.

Before making any change:

1. Read `.nimi/methodology/authority-authoring.yaml`.
2. Read only the affected `.nimi/spec/shijing/canonical/*.authority.yaml`
   containers or bounded `nimicoding authority context` output.
3. Read source code under `src/{domain,contracts,product}/**` to verify
   behavior or identify defects.

### Key Contracts

| Contract | Rule Family | Governs |
|----------|-------------|---------|
| `.nimi/spec/shijing/canonical/product.authority.yaml` | Product-level invariants |
| `.nimi/spec/shijing/canonical/data-model.authority.yaml` | ShiJingSpace and persisted product records |
| `.nimi/spec/shijing/canonical/astrology.authority.yaml` | Astrology outputs, boundaries, and anchor rules |
| `.nimi/spec/shijing/canonical/algorithm.authority.yaml` | Deterministic algorithm and Runtime-AI wording boundary |
| `.nimi/spec/shijing/canonical/ia.authority.yaml` | Information architecture |
| `.nimi/spec/shijing/canonical/removed-surfaces.authority.yaml` | Hard removals and exact-name guards |

## Development Principles

### No Legacy, No Shims

This project starts from zero. There is no prior version, no deployed users,
no data to migrate. Therefore:

- No compatibility layers, adapters, or shims.
- No "simple version first, fix later" shortcuts.
- No degraded schemas.
- No backward-compatible fallback logic.
- Full schema, full astrology pipeline, full validators from day one.

### Fail-Close

- `validateShiJingSpace` rejects any removed-surface field reappearance.
- `validateReading` checks the persisted Reading shape, subject and citation
  membership, `mirror_kind` / `mirror_scope` pairing, output contracts,
  uncertainty fields and feature-snapshot hash. Generation and reuse gates
  check `inputs_summary` freshness; expired historical records may remain in
  storage. Summary-length and forbidden-phrase filtering are not implemented
  by this validator.
- Runtime AI wording failure → typed `runtime_ai_failed` status surfaced
  verbatim; never a synthesized substitute Reading.
- Pipeline stage failure → typed `pipeline_stage_failed` with stage + kind +
  optional detail; never a silent retry.
- Canonical-hash mismatch on persisted artifacts → fail-close.
- Kit owns the shared identity and connection lifecycle. Preserve owner
  `reasonCode` and `actionHint`; do not reconstruct a separate App authorization
  state, infer login from every required action, or replay business work on reconnect.

## Hard Boundaries

### Astrology Boundary

- The deterministic v1 pipeline owns four-pillar selection, DaYun selection,
  true-solar canonicalization, stage labels, and key windows.
- The Runtime AI layer is an explanation layer only. It must not become the
  astrology calculation owner.
- Runtime AI wording and consultation consume ShiJing's own App AIConfig through
  `client.ai.text.generateCandidate`; they never select or open a LocalAgent,
  create Runtime Agent conversation state, or depend on shared Agent AIConfig.
- `inputs_summary` on Reading is a frozen snapshot of the inputs at the time
  of generation and has its own expiry rules (`SJG-ASTRO`); stale summary →
  reject.

### IA Boundary

- Exactly six primary tabs, in widening-horizon order: `日镜` (rijing), `月镜`
  (yuejing), `年镜` (nianjing), `命镜` (mingjing), `合镜` (hejing), and
  `问镜` (shijing). See `rule.shijing.ia.r001` in
  `.nimi/spec/shijing/canonical/ia.authority.yaml`. `命镜` is the whole-life
  natal projection surface; `合镜` is the self-plus-one-Person relationship
  workbench governed by `rule.shijing.ia.r009`.
- No History tab. No customer management. No batch import/export. No project
  management vocabulary. See `rule.shijing.ia.r002` and
  `.nimi/spec/shijing/canonical/removed-surfaces.authority.yaml`.
- RiJing's generic civil-date almanac is admitted as auxiliary calendar-folklore
  reference under `rule.shijing.ia.r010`; it never becomes a personal Reading
  or affects deterministic tendencies, Reading hashes or Runtime-AI requests.
- Settings contains a read-only archive of all saved plans across dates;
  plan creation and editing remain on YueJing dates (`rule.shijing.ia.r004`).

### Subjects Boundary

- Subjects are `self` or `{ kind: "person", id }`. `Person` is an
  other-person astrology object only — it does NOT own conversations,
  events, views, focus themes, notification settings, or app lifecycle.
- Mirror readings are self-anchored by default. A related Person enters only
  through resolved concern tags, PlanItems, EventMemory references, or the
  exactly-one-Person HeJing workbench; no `View` or
  `CurrentObservationTarget` model may be reintroduced.

### Privacy Boundary

- Production and local-development shells persist through the admitted
  Runtime-owned App-private asset partition. IndexedDB and in-memory adapters
  remain explicit test/preview-only components, not installed account truth.
  No App-owned cloud upload or third-party SDK data collection.
- Runtime AI consumes deterministic evidence and frozen mirror context plus
  the explicitly supplied wording context: concern text, concise summaries
  of cited memories/plans, and consultation questions/history. It does not
  send the complete diary. A configured Runtime cloud model may receive that
  request through Nimi; the App does not select a separate provider connection.

## Development Workflow

- ShiJing is a personal, pre-launch project. Daily work may be committed and
  pushed directly to `main`; feature branches and pull requests are optional.
- The remote `main` ruleset prevents branch deletion and non-fast-forward
  pushes. It does not require pull requests, approvals, or status checks.
- Run checks proportionate to the change and its actual risks. A daily commit
  or push does not require a full release build.
- Production build, packaging, and release verification remain in the release
  workflow. Publishing a release must satisfy that workflow's existing gates.

## Verification

```bash
# Code layer
pnpm typecheck
pnpm test
pnpm lint
pnpm run build

# Governance layer
pnpm nimicoding:doctor
```

## Retrieval Defaults

Start with: `.nimi/spec/shijing/canonical/`, `src/domain/`, `src/contracts/`,
`src/product/astrology/`, `src/product/state/`, `src/product/persistence/`,
`src/shell/routes/`.

Skip: `node_modules/`, `dist/`,
lockfiles, `.nimi/cache/`, `.nimi/local/`, `.nimi/topics/`.

## Code Conventions

- ULID for all new IDs.
- ISO 8601 (UTC, with explicit `Z`) for all date/time fields persisted on
  Reading / Snapshot.
- ESM imports use `.ts` extension for in-repo TypeScript files. Node 24
  native `--experimental-strip-types` requires literal `.ts`; the matching
  `tsconfig.json` opts in via `allowImportingTsExtensions: true`.
- Canonical hashing (`SJG-ALGO-11`) uses sha256 + json-c14n-v1 + NFC +
  utf-8 + hex-lowercase. The pure-JS implementation in
  `src/product/astrology/canonical-hash.ts` is the only authority; do not
  reintroduce `node:crypto` (it does not exist in the Vite renderer).
- Desktop uses the shared Nimi-managed Web carrier declared in the build profile.

<!-- nimicoding:managed:agents:start -->
# Nimi Coding Managed Block

- Canonical product authority lives under `.nimi/spec/**` (`*.authority.yaml` or `*.authority.md` only). Keep derived and local verification output under `.nimi/local/**`; it is never product authority.
- Invoke the pinned project-local CLI as `pnpm exec nimicoding` from the repository root (never a global `nimicoding` binary in `PATH`). Routine implementation against settled contracts needs no authority call; query on demand when editing `.nimi/spec/**` or resolving an authority, ownership, static-dependency, or explicit-link question.
- Before editing authority, running authority or code queries, or adding `@nimi-authority` markers, read `.nimi/methodology/authority-authoring.yaml` on demand for full commands, budgets, boundaries, and examples.
- After editing `.nimi/spec/**`, run `pnpm exec nimicoding authority fmt` on each changed file, then `pnpm exec nimicoding authority check .nimi/spec` on the complete canonical root. Refused, missing, or incomplete results supply no usable context; pause only decisions that depend on them.
<!-- nimicoding:managed:agents:end -->

<!-- nimi-app:managed:start -->
## Nimi App development

- For auditing adaptation feasibility or cost, creating, adapting, upgrading or releasing this App, read [the lifecycle skill](.agents/skills/nimi-app-lifecycle/SKILL.md) and only the relevant scenario. Audit-only requests do not begin implementation; prior reports remain evidence-dependent.
- `nimi.app.yaml` (`schema_version: 2`) is the sole declarative intent file (`carriers`, `locales.en`, `ai_slots`, `remote_access`, `surface_tone`, `storage_policy`, `build`), and `package.json` is the sole version source. Use `@nimiplatform/app-shell` (`<nimi-shell>`, `<nimi-status-pill>`, `<nimi-model-pill slot-id="...">`, `waitForNimiShell()`) and `nimiAppVitePlugin()` from `@nimiplatform/app-tools/vite`. Never import `@nimiplatform/app-shell/runtime` in `web`/`managed-web` carriers or use `<nimi-model-pill slot=...>`.
- Keep App-owned product behavior, Host code, business accounts and non-AI services with this repository. Declare registry versions for `@nimiplatform/sdk` and `@nimiplatform/app-shell`, plus `@nimiplatform/kit` for `native` Electron hosts or optional Kit UI and loopback OpenAI support. Keep the App's ranges when updating App Tools.
- Development and local `pack --target <t> --production` may consume complete local `.tgz` overrides; public `check --production`, `build --production`, `check/pack --storefront --production`, and `web-release` require published registry resolutions. `check` unconditionally verifies installed `node_modules` freshness for all `@nimiplatform/*` dependencies.
- App Tools owns its lifecycle skill, this block, managed release workflows and scaffold lock (for fresh scaffolds); preserve other instructions, product source and licenses. Existing adoption does not create a scaffold lock or redundant `.nimi/*.yaml` files.
- Maintain root `NIMI_APP.md` as the canonical English (`en`) user introduction (purpose, first steps, configuration, data handling, limitations and help) and `NIMI_APP.<lang>.md` for non-`en` locales; `NIMI_APP.en.md`, `metadata.readme` and README fallback are strictly forbidden. Sync never overwrites or recreates user introductions.
- Product-operation guides apply to their specific business tasks; they do not replace the Nimi development boundary.
- Reuse the user's confirmed scope and authorization. Report command checks separately from actual App journeys; unrun relevant paths remain NOT-VERIFIED.
<!-- nimi-app:managed:end -->

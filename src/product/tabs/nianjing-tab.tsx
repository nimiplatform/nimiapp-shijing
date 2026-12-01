import { relativeTimeShort } from '../datetime/relative-time.ts';
import { useProductCopy } from '../i18n/copy.ts';
// SJG-ASTRO-06 — NianJing phase + inflection mirror screen (W-c04
// timeline visualization).
//
// V2 layout (per the 年镜 redesign mockup):
//   1. Header strip — title + horizon meta + concern count +
//      「导入到问镜」/「生成长程相位」 actions + 上次生成 X 前.
//   2. Current-phase hero — a tinted overview card showing the
//      dominant *current* phase nature with per-concern chips on the
//      right pane (one row per active concern: label + nature chip +
//      band's year window). Rendered only when at least one concern
//      has a phase band covering today.
//   3. Filter row + legend — concern pills + 「编辑关注」shortcut on
//      the left, the five-tendency dot legend on the right, both in a
//      single capsule.
//   4. Long-horizon timeline card — year axis with a "现在" badge at
//      today's position, one lane per (optionally filtered) concern
//      tag with phase bands and inflection markers, a vertical dashed
//      now-line spanning the lanes, and a marker-legend strip at the
//      bottom of the card.
//   5. Concern focus bar — shared compact pill bar for activating /
//      archiving tags (full management lives in Settings → 关注).
//
// SJG-REMOVED-04: NO curves, K-line bars, luck-score curves, rankable
// numeric series, or aggregatable scores are introduced. The
// visualization is strictly band+marker, both as data primitives and
// as rendered visual primitives.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { NianJingMirrorOutput } from '../../domain/mirror-output.ts';
import type { ReadingGenerationFailure } from '../../domain/reading.ts';
import { generateReadingForStorage } from '../reading/generate-and-store.ts';
import { inputsSummaryStalenessForSpace } from '../astrology/inputs-summary-expiry.ts';
import { newReadingId } from '../ids/index.ts';
import { subjectMirrorReadiness } from '../subjects/natal-readiness.ts';
import { useShijingStore } from '../state/shijing-store.tsx';
import { longHorizonMirrorScopeNextTenYears } from './mirror-scope-helpers.ts';
import { ImportToShiJingButton } from './shared/import-to-shijing-button.tsx';
import { FailureBanner } from './shared/failure-banner.tsx';
import { GeneratingButton } from './shared/generating-button.tsx';
import { MirrorPageHeader } from './shared/mirror-page-header.tsx';
import { nianjingFreshnessView } from './nianjing/nianjing-staleness.ts';
import { buildNianJingDirectDisplayOutput } from './nianjing/nianjing-direct-output.ts';
import { NianJingReadyView } from './nianjing/nianjing-ready-view.tsx';
import { DetailDrawer } from './nianjing/nianjing-detail-drawer.tsx';
import { nowIso, type SelectedDetail } from './nianjing/nianjing-view-model.ts';
import type { ShijingSettingsPageId } from '../../contracts/ia-contract.ts';

export interface NianJingTabProps {
  readonly onRequestOpenSettings?: (page?: ShijingSettingsPageId) => void;
}

export function NianJingTab(props: NianJingTabProps) {
  const copy = useProductCopy();
  const tabCopy = copy.nianjingSurface.tab;
  const { state, replace_snapshot, runtime_ai_client, runtime_ready } = useShijingStore();
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<ReadingGenerationFailure | null>(null);
  const [filterTagId, setFilterTagId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] =
    useState<SelectedDetail | null>(null);
  // Two-state version toggle: viewing the latest reading vs the
  // immediate prior one. We don't surface "version 1 / N" pagination
  // — the user only ever needs to undo a single generate and come
  // back. If they ever re-generate, the toggle re-points at "the new
  // latest" automatically (see effect below).
  const [viewingPrevious, setViewingPrevious] = useState(false);
  const nianjingScope = useMemo(() => longHorizonMirrorScopeNextTenYears(), []);
  const activeTags = useMemo(
    () => state.snapshot.concern_tags.filter((t) => t.status === 'active'),
    [state.snapshot.concern_tags],
  );
  const activeTagIds = useMemo(() => activeTags.map((t) => t.id), [activeTags]);
  const currentMethodProfileId = state.snapshot.settings.method_profile_id;

  // All NianJing readings sorted newest-first. Computed once per
  // snapshot change so the toggle is stable across re-renders.
  const nianjingReadings = useMemo(
    () =>
      [...state.snapshot.readings]
        .filter(
          (r) =>
            r.mirror_kind === 'nianjing' &&
            (!currentMethodProfileId ||
              r.inputs_summary.method_profile.id === currentMethodProfileId),
        )
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    [state.snapshot.readings, currentMethodProfileId],
  );

  const hasPreviousReading = nianjingReadings.length >= 2;
  const latestNianjingReading = nianjingReadings[0];

  // When a new reading lands in the store (count grows), jump the
  // user to that new "latest". Otherwise a stale viewingPrevious=true
  // would silently hide their fresh generation behind the older one.
  const prevReadingCountRef = useRef(nianjingReadings.length);
  useEffect(() => {
    if (nianjingReadings.length > prevReadingCountRef.current) {
      setViewingPrevious(false);
    }
    prevReadingCountRef.current = nianjingReadings.length;
  }, [nianjingReadings.length]);

  // If the user asked for "上一版" but only one (or zero) reading
  // exists, fall back to the latest so the UI never points at undefined.
  const reading =
    viewingPrevious && hasPreviousReading
      ? nianjingReadings[1]
      : latestNianjingReading;

  const staleness = reading
    ? inputsSummaryStalenessForSpace({
        reading,
        space: state.snapshot,
        now: new Date(),
        expected_mirror_scope: nianjingScope,
        expected_concern_tag_refs: activeTagIds,
      })
    : { stale: false as const };
  const freshness = nianjingFreshnessView(staleness, copy.nianjingSurface.staleMessages);
  const selfNatalReady = subjectMirrorReadiness({
    subject: 'self',
    space: state.snapshot,
    mirror_kind: 'nianjing',
    mirror_scope: nianjingScope,
  }).ok;
  const directDisplay = useMemo(
    () =>
      selfNatalReady && activeTags.length > 0
        ? buildNianJingDirectDisplayOutput({
            space: state.snapshot,
            mirror_scope: nianjingScope,
            active_concern_tags: activeTags,
          })
        : null,
    [activeTags, nianjingScope, selfNatalReady, state.snapshot],
  );

  async function handleGenerate() {
    if (!runtime_ready || loading) return;
    setLoading(true);
    setFailure(null);
    try {
      const outcome = await generateReadingForStorage({
        id: newReadingId(),
        created_at: nowIso(),
        mirror_kind: 'nianjing',
        mirror_scope: nianjingScope,
        related_person_refs: [],
        concern_tag_refs: activeTagIds,
        space: state.snapshot,
        deps: { runtime_ai_client },
      });
      if (outcome.ok) {
        void replace_snapshot(outcome.next_space);
      } else {
        setFailure(outcome.failure);
      }
    } finally {
      setLoading(false);
    }
  }

  const persistedOutput =
    reading && freshness.render_output
      ? (reading.output as NianJingMirrorOutput)
      : null;
  const liveOutput = directDisplay?.ok ? directDisplay.output : null;
  const output = persistedOutput ?? liveOutput;
  const outputReading = persistedOutput ? reading : null;
  // Surface generation failures regardless of current readiness: a failure
  // recorded while inputs were broken must not vanish silently (the old
  // `selfNatalReady ?` gate swallowed the banner, leaving clicks feedback-free).
  const displayFailure =
    failure ??
    (!loading && activeTagIds.length > 0 && !output && directDisplay && !directDisplay.ok
      ? directDisplay.failure
      : null);
  const importableReadingId = freshness.can_import_to_consultation ? reading?.id ?? null : null;
  const generatedAgo = reading?.created_at ? relativeTimeShort(reading.created_at, copy.relativeTime) : null;
  const generatedAgoPrefix = viewingPrevious ? tabCopy.previousVersion : tabCopy.previous;
  const actionLabel = loading
    ? tabCopy.busy
    : importableReadingId
      ? tabCopy.update
      : output
        ? tabCopy.save
        : tabCopy.generate;

  return (
    <section
      className="shijing-tab shijing-nianjing"
      data-mirror-kind="nianjing"
      aria-label={copy.mirrorKindLabels.nianjing}
    >
      <MirrorPageHeader
        title={copy.mirrorKindLabels.nianjing}
        meta={generatedAgo ? <>{generatedAgoPrefix} {generatedAgo}</> : undefined}
        actions={(
          <>
            {importableReadingId ? <ImportToShiJingButton readingId={importableReadingId} /> : null}
            <GeneratingButton
              className="shijing-nianjing__generate"
              disabled={!runtime_ready || loading || !selfNatalReady || activeTagIds.length === 0}
              busy={loading}
              busyLabel={actionLabel}
              onClick={handleGenerate}
            >
              {actionLabel}
            </GeneratingButton>
          </>
        )}
        footer={hasPreviousReading ? (
          <button
            type="button"
            className="shijing-nianjing__version-toggle"
            onClick={() => setViewingPrevious((v) => !v)}
            aria-pressed={viewingPrevious}
          >
            {viewingPrevious ? tabCopy.current : tabCopy.older}
          </button>
        ) : undefined}
      />

      {!selfNatalReady ? (
        <p role="status" className="shijing-nianjing__notice">
          {tabCopy.missingNatal}
        </p>
      ) : activeTagIds.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="shijing-nianjing__notice shijing-nianjing__notice--action"
        >
          <span>
            <strong>{tabCopy.missingConcerns}</strong>
            {tabCopy.concernHint}
          </span>
          <button
            type="button"
            className="shijing-nianjing__notice-action"
            onClick={() => props.onRequestOpenSettings?.('concerns')}
          >
            {tabCopy.openConcerns}
          </button>
        </div>
      ) : null}
      {loading ? (
        <p role="status" className="shijing-nianjing__notice">{tabCopy.generating}</p>
      ) : null}
      {!loading && selfNatalReady && !displayFailure && !output && activeTagIds.length > 0 ? (
        <p role="status" className="shijing-nianjing__notice">
          {tabCopy.insufficient}
        </p>
      ) : null}
      {displayFailure ? <FailureBanner failure={displayFailure} onRetry={handleGenerate} /> : null}

      {output ? (
        <NianJingReadyView
          reading={outputReading}
          output={output}
          activeTags={activeTags}
          filterTagId={filterTagId}
          onFilterChange={setFilterTagId}
          onSelectDetail={setSelectedDetail}
        />
      ) : null}

      {selectedDetail ? (
        <DetailDrawer
          detail={selectedDetail}
          onClose={() => setSelectedDetail(null)}
          onOpenArchive={() => props.onRequestOpenSettings?.('memory')}
        />
      ) : null}
    </section>
  );
}

// SJG-IA-08 — 命镜 (Destiny Mirror) route shell.
//
// MingJing is a method-routed surface. The shell owns cross-route state,
// startup, persistence, and generation actions. Route components own
// method-specific deterministic modules.

import { useEffect, useMemo, useRef, useState } from 'react';
import { nimiToast } from '@nimiplatform/kit/ui';
import { useShijingStore } from '../state/shijing-store.tsx';
import { useProductCopy, type ProductCopy } from '../i18n/copy.ts';
import type { ShijingSettingsPageId } from '../../contracts/ia-contract.ts';
import type { ShijingSettingsFocusTarget } from '../settings/settings-page-view.tsx';
import type { NatalReadinessReason } from '../subjects/natal-readiness.ts';
import type { ShiJingSpace } from '../../domain/shijing-space.ts';
import type {
  MingJingMirrorOutput,
  MingJingQizhengNatalMirrorOutput,
  MingJingZiweiNatalMirrorOutput,
} from '../../domain/mirror-output.ts';
import type { ReadingGenerationFailure } from '../../domain/reading.ts';
import { buildMingJingRouteProjection } from '../astrology/mingjing-route-projection.ts';
import {
  inputsSummaryExpired,
} from '../astrology/inputs-summary-expiry.ts';
import {
  latestMingJingNatalReading,
} from '../reading/reading-selectors.ts';
import {
  generateReadingForStorage,
  type GenerateAndStoreOutcome,
} from '../reading/generate-and-store.ts';
import { newReadingId } from '../ids/index.ts';
import { ShijingOnboarding } from '../onboarding/shijing-onboarding.tsx';
import { mingJingReadiness } from './mingjing/mingjing-readiness.ts';
import { shouldRefreshMingJingReadingForAiReady } from './mingjing/mingjing-ai-refresh.ts';
import { persistenceReadyForAutoGeneration } from './auto-generation-readiness.ts';
import {
  initialMingJingStartupGuideDismissed,
  shouldShowMingJingStartupGuide,
} from './mingjing/mingjing-startup-guide.ts';
import {
  natalMirrorScopeForToday,
} from './mirror-scope-helpers.ts';
import { BaziMingJingRoute } from './mingjing/bazi-mingjing-route.tsx';
import { MingJingRectify } from './mingjing/mingjing-rectify.tsx';
import { MingJingRouteUnavailable } from './mingjing/mingjing-route-unavailable.tsx';
import { QizhengMingJingRoute } from './mingjing/qizheng-mingjing-route.tsx';
import { ZiweiMingJingRoute } from './mingjing/ziwei-mingjing-route.tsx';
import { MirrorPageHeader } from './shared/mirror-page-header.tsx';

function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function isBaziMingJingOutput(output: unknown): output is MingJingMirrorOutput {
  return (
    typeof output === 'object' &&
    output !== null &&
    (output as { mirror_kind?: unknown }).mirror_kind === 'mingjing' &&
    !Object.prototype.hasOwnProperty.call(output, 'output_kind')
  );
}

function isZiweiMingJingOutput(output: unknown): output is MingJingZiweiNatalMirrorOutput {
  return (
    typeof output === 'object' &&
    output !== null &&
    (output as { mirror_kind?: unknown }).mirror_kind === 'mingjing' &&
    (output as { output_kind?: unknown }).output_kind === 'ziwei_natal_brief'
  );
}

function isQizhengMingJingOutput(output: unknown): output is MingJingQizhengNatalMirrorOutput {
  return (
    typeof output === 'object' &&
    output !== null &&
    (output as { mirror_kind?: unknown }).mirror_kind === 'mingjing' &&
    (output as { output_kind?: unknown }).output_kind === 'qizheng_siyu_natal_brief'
  );
}

export interface MingJingTabProps {
  readonly onRequestOpenSettings?: (
    page?: ShijingSettingsPageId,
    focusTarget?: ShijingSettingsFocusTarget | null,
  ) => void;
  readonly startupGuideDismissed?: boolean;
  readonly onStartupGuideComplete?: () => void;
}

export function MingJingTab({
  onRequestOpenSettings,
  startupGuideDismissed: externalStartupGuideDismissed,
  onStartupGuideComplete,
}: MingJingTabProps) {
  const {
    state,
    replace_snapshot,
    runtime_ai_client,
    persistence_status,
    persistence_client,
    ai_config_ready,
    runtime_ready,
  } = useShijingStore();
  const copy = useProductCopy();
  const m = copy.mingjing;
  const space = state.snapshot;

  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<ReadingGenerationFailure | null>(null);
  const [showRectify, setShowRectify] = useState(false);
  const stagesRef = useRef<HTMLDivElement>(null);
  const scrollToStages = () =>
    stagesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const [localStartupGuideDismissed, setLocalStartupGuideDismissed] = useState(
    () => initialMingJingStartupGuideDismissed(space),
  );
  const startupGuideDismissed = externalStartupGuideDismissed ?? localStartupGuideDismissed;

  const readiness = useMemo(() => mingJingReadiness(space), [space]);
  const projection = useMemo(
    () => (readiness.ok ? buildMingJingRouteProjection({ space }) : null),
    [space, readiness.ok],
  );

  const reading = useMemo(
    () => latestMingJingNatalReading(space.readings, space.settings.method_profile_id),
    [space.readings, space.settings.method_profile_id],
  );
  const baziOutput = isBaziMingJingOutput(reading?.output) ? reading.output : null;
  const ziweiOutput = isZiweiMingJingOutput(reading?.output) ? reading.output : null;
  const qizhengOutput = isQizhengMingJingOutput(reading?.output) ? reading.output : null;

  // "Stale" = the recorded history changed since this reading, or it aged out.
  const stale = useMemo(() => {
    if (!reading) return false;
    const current = space.event_memories.map((e) => e.id).sort().join(',');
    const cited = [...reading.cited_event_memory_refs].sort().join(',');
    return current !== cited || inputsSummaryExpired(reading, new Date());
  }, [reading, space.event_memories]);

  async function handleGenerate(): Promise<GenerateAndStoreOutcome | null> {
    if (!runtime_ready || !projection || !projection.ok || loading) return null;
    setLoading(true);
    setFailure(null);
    try {
      const outcome = await generateReadingForStorage({
        id: newReadingId(),
        created_at: nowIso(),
        mirror_kind: 'mingjing',
        mirror_scope: natalMirrorScopeForToday(),
        related_person_refs: [],
        concern_tag_refs: [],
        cited_event_memory_refs: space.event_memories.map((e) => e.id),
        space,
        deps: { runtime_ai_client },
      });
      if (outcome.ok) {
        void replace_snapshot(outcome.next_space);
      } else {
        setFailure(outcome.failure);
      }
      return outcome;
    } finally {
      setLoading(false);
    }
  }

  // AI-ready edge refresh: when the user finishes AI setup and returns, the
  // app-level readiness flips false -> true. Refresh a missing, failed, or
  // stale reading immediately and announce it, instead of leaving the old
  // state on screen until the manual button is clicked.
  const generateRef = useRef(handleGenerate);
  generateRef.current = handleGenerate;
  const aiConfigReadyRef = useRef<boolean | null>(ai_config_ready);
  useEffect(() => {
    const previous = aiConfigReadyRef.current;
    aiConfigReadyRef.current = ai_config_ready;
    const shouldRefresh = shouldRefreshMingJingReadingForAiReady({
      previous,
      current: ai_config_ready,
      loading,
      projectionReady: projection?.ok === true,
      persistenceReady: runtime_ready && persistenceReadyForAutoGeneration({
        persistence_status,
        has_persistence_client: persistence_client !== null,
      }),
      hasReading: reading !== null,
      stale,
      hasFailure: failure !== null,
    });
    if (!shouldRefresh) return;
    const toastCopy = m.reading.aiReadyRefresh;
    nimiToast.info(toastCopy.refreshing);
    void generateRef.current().then((outcome) => {
      if (outcome?.ok) nimiToast.success(toastCopy.updated);
    });
  }, [
    ai_config_ready,
    loading,
    projection,
    persistence_status,
    persistence_client,
    runtime_ready,
    reading,
    stale,
    failure,
    m,
  ]);

  function handleSpaceChange(next: ShiJingSpace) {
    if (!runtime_ready) return;
    void replace_snapshot(next);
  }

  function handleStartupGuideComplete() {
    setLocalStartupGuideDismissed(true);
    onStartupGuideComplete?.();
  }

  if (shouldShowMingJingStartupGuide({ startupGuideDismissed })) {
    return (
      <section
        className="shijing-tab shijing-mingjing shijing-mingjing--onboarding"
        data-mirror-kind="mingjing"
      >
        <ShijingOnboarding onComplete={handleStartupGuideComplete} />
      </section>
    );
  }

  return (
    <section className="shijing-tab shijing-mingjing" data-mirror-kind="mingjing">
      {!readiness.ok ? (
        <>
          <MingJingSimpleHeader
            copy={m}
          />
          <div className="shijing-mingjing__blocked">
            {readiness.reason === 'mingjing_route_unavailable' ? (
              <MingJingRouteUnavailable
                copy={m}
                detail={readiness.detail}
                onSwitchRoute={() => onRequestOpenSettings?.('profile')}
              />
            ) : (
              <MingJingReadinessCard
                reason={readiness.reason}
                copy={m}
                onOpen={() => onRequestOpenSettings?.('profile')}
              />
            )}
            {readiness.reason === 'birth_time_required_for_method' ? (
              <MingJingRectify space={space} onSpaceChange={handleSpaceChange} />
            ) : null}
          </div>
        </>
      ) : !projection || !projection.ok ? (
        <>
          <MingJingSimpleHeader
            copy={m}
          />
          <div className="shijing-mingjing__failure" role="alert">
            <h2>{m.failureTitle}</h2>
            <p>{projection && !projection.ok ? (projection.error.detail ?? projection.error.kind) : ''}</p>
          </div>
        </>
      ) : (
        <>
          <MingJingSimpleHeader
            copy={m}
          />
          {projection.value.kind === 'bazi_ziping_v1' ? (
            <BaziMingJingRoute
              copy={m}
              chart={projection.value.chart}
              space={space}
              stagesRef={stagesRef}
              onSeeStages={scrollToStages}
              onSpaceChange={handleSpaceChange}
              natalReading={{
                output: baziOutput,
                stale,
                loading,
                failure,
                onGenerate: handleGenerate,
              }}
              rectification={{
                open: showRectify,
                onOpen: () => setShowRectify(true),
                onClose: () => setShowRectify(false),
              }}
            />
          ) : projection.value.kind === 'ziwei_sanhe_v1' ? (
            <ZiweiMingJingRoute
              chart={projection.value.chart}
              natalReading={{
                output: ziweiOutput,
                stale,
                loading,
                failure,
                onGenerate: handleGenerate,
              }}
            />
          ) : projection.value.kind === 'qizheng_siyu_guolao_v1' ? (
            <QizhengMingJingRoute
              chart={projection.value.chart}
              natalReading={{
                output: qizhengOutput,
                stale,
                loading,
                failure,
                onGenerate: handleGenerate,
              }}
            />
          ) : null}
        </>
      )}
    </section>
  );
}

function MingJingSimpleHeader({
  copy,
}: {
  readonly copy: ProductCopy['mingjing'];
}) {
  return (
    <MirrorPageHeader
      title={copy.title}
    />
  );
}

function MingJingReadinessCard({
  reason,
  copy,
  onOpen,
}: {
  readonly reason: NatalReadinessReason;
  readonly copy: ProductCopy['mingjing'];
  readonly onOpen: () => void;
}) {
  return (
    <div className="shijing-mingjing__readiness" role="status">
      <h2 className="shijing-mingjing__readiness-title">{copy.readiness.title}</h2>
      <p className="shijing-mingjing__readiness-body">{copy.readiness.reasons[reason] ?? copy.readiness.fallback}</p>
      <button type="button" className="shijing-mingjing__readiness-btn" onClick={onOpen}>
        {copy.readiness.button}
      </button>
    </div>
  );
}

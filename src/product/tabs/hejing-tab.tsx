import { useProductCopy } from '../i18n/copy.ts';
// HeJing (合镜) workbench — pattern-reading redesign.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ConfirmDialog, nimiToast } from '@nimiplatform/kit/ui';
import { DEFAULT_METHOD_PROFILE_ID } from '../../domain/algorithm.ts';
import type { EventMemory } from '../../domain/event-memory.ts';
import { isMingJingRelationshipMirrorOutput } from '../../domain/mirror-output.ts';
import type { Person } from '../../domain/person.ts';
import type { ReadingGenerationFailure } from '../../domain/reading.ts';
import { inputsSummaryStaleForSpace } from '../astrology/inputs-summary-expiry.ts';
import { AddPersonDialog } from '../persons/person-editor.tsx';
import { SjpSelect } from '../components/sjp-select.tsx';
import { newReadingId } from '../ids/index.ts';
import { deleteEventMemory } from '../memories/memory-editor-state.ts';
import { generateReadingForStorage } from '../reading/generate-and-store.ts';
import { latestMingJingRelationshipReading } from '../reading/reading-selectors.ts';
import { persistenceWriteSucceeded } from '../state/persistence-bridge.ts';
import { useShijingStore } from '../state/shijing-store.tsx';
import { useDeleteConfirmation } from '../state/use-delete-confirmation.ts';
import { relationshipNatalMirrorScopeForToday } from './mirror-scope-helpers.ts';
import { FailureBanner } from './shared/failure-banner.tsx';
import { useShijingNavigation } from '../navigation/app-navigation.tsx';
import { HeJingRelationshipTypeEmpty } from './hejing/hejing-empty-state.tsx';
import { HeJingImmersiveEmpty } from './hejing/hejing-immersive-empty.tsx';
import { HeJingPendingView } from './hejing/hejing-pending.tsx';
import { HeJingRecordDialog } from './hejing/hejing-record-dialog.tsx';
import {
  HeJingActionSection,
  HeJingOverviewSection,
  HeJingPatternsSection,
  HeJingRecentSection,
  HeJingTrackView,
  ICONS,
} from './hejing/hejing-sections.tsx';
import {
  buildHeJingWorkspaceFromPerson,
  hejingMethodSupportState,
  hejingPatternSupportState,
  hejingRelationshipTypeForPerson,
  hejingTrackRecords,
  hejingWorkspaceIdForPerson,
  hejingWorkspacesForRelationshipType,
  initialHeJingWorkspaceIdFromReadings,
  type HeJingRelationshipType,
  type HeJingTrackRecord,
} from './hejing/hejing-model.ts';

function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

type HeJingView = 'reading' | 'track';

// @nimi-authority: rule.shijing.ia.r009
export function HeJingTab() {
  const productCopy = useProductCopy();
  const copy = productCopy.hejingSurface;
  const HEJING_RELATIONSHIP_TYPES = copy.relationshipTypes;
  const { state, dispatch, replace_snapshot, runtime_ai_client, runtime_ready } = useShijingStore();
  const navigation = useShijingNavigation();
  const currentMethodProfileId = state.snapshot.settings.method_profile_id ?? DEFAULT_METHOD_PROFILE_ID;
  // Workspaces come from real Persons only — sample workspaces live exclusively
  // in `src/product/dev/` fixtures.
  const workspaces = useMemo(
    () => state.snapshot.persons.map((person) => buildHeJingWorkspaceFromPerson(person, copy)),
    [state.snapshot.persons, copy],
  );
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState(
    () =>
      initialHeJingWorkspaceIdFromReadings({
        workspaces,
        readings: state.snapshot.readings,
        method_profile_id: currentMethodProfileId,
      }),
  );
  const restoredGeneratedWorkspaceRef = useRef(false);
  const initialWorkspace = useMemo(
    () => workspaces.find((item) => item.id === selectedWorkspaceId) ?? workspaces[0] ?? null,
    [selectedWorkspaceId, workspaces],
  );
  const [selectedType, setSelectedType] = useState<HeJingRelationshipType>(
    initialWorkspace?.selectedRelationshipType ?? 'partner',
  );
  const filteredWorkspaces = useMemo(
    () => hejingWorkspacesForRelationshipType(workspaces, selectedType),
    [workspaces, selectedType],
  );
  const hasSelectedTypeWorkspaces = filteredWorkspaces.length > 0;
  const workspace = useMemo(
    () =>
      filteredWorkspaces.find((item) => item.id === selectedWorkspaceId)
      ?? filteredWorkspaces[0]
      ?? null,
    [filteredWorkspaces, selectedWorkspaceId],
  );
  const selectedTypeLabel = useMemo(
    () =>
      HEJING_RELATIONSHIP_TYPES.find((type) => type.id === selectedType)?.label
      ?? HEJING_RELATIONSHIP_TYPES[0].label,
    [selectedType, HEJING_RELATIONSHIP_TYPES],
  );
  const [view, setView] = useState<HeJingView>('reading');
  const [revealedRecordId, setRevealedRecordId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<ReadingGenerationFailure | null>(null);
  const [addPersonOpen, setAddPersonOpen] = useState(false);
  const [recordDialog, setRecordDialog] = useState<{ open: boolean; editing: EventMemory | null }>({
    open: false,
    editing: null,
  });
  const [confirmingDelete, setConfirmingDelete] = useDeleteConfirmation<HeJingTrackRecord>(runtime_ready);
  const methodSupport = useMemo(
    () => hejingMethodSupportState(currentMethodProfileId),
    [currentMethodProfileId],
  );
  const patternSupport = useMemo(
    () => hejingPatternSupportState(currentMethodProfileId),
    [currentMethodProfileId],
  );
  const selectedPersonRef = workspace?.personRef ?? null;
  const relationshipReading = useMemo(
    () =>
      selectedPersonRef
        ? latestMingJingRelationshipReading({
            readings: state.snapshot.readings,
            related_person_ref: selectedPersonRef,
            method_profile_id: currentMethodProfileId,
          })
        : undefined,
    [state.snapshot.readings, selectedPersonRef, currentMethodProfileId],
  );
  const relationshipOutput =
    relationshipReading && isMingJingRelationshipMirrorOutput(relationshipReading.output)
      ? relationshipReading.output
      : null;
  const hasGeneratedRelationship = Boolean(relationshipOutput);
  const isCurrentReadingStale = useCallback((now: Date) => {
    if (!relationshipReading || !selectedPersonRef) return true;
    return inputsSummaryStaleForSpace({
      reading: relationshipReading,
      space: state.snapshot,
      now,
      expected_mirror_scope: relationshipNatalMirrorScopeForToday(selectedPersonRef, now),
    });
  }, [relationshipReading, selectedPersonRef, state.snapshot]);
  const readingStale = useMemo(() => isCurrentReadingStale(new Date()), [isCurrentReadingStale]);
  const cachedWorkspaceId = useMemo(
    () =>
      initialHeJingWorkspaceIdFromReadings({
        workspaces,
        readings: state.snapshot.readings,
        method_profile_id: currentMethodProfileId,
      }),
    [workspaces, state.snapshot.readings, currentMethodProfileId],
  );
  const trackRecords = useMemo(
    () => (selectedPersonRef ? hejingTrackRecords(state.snapshot, selectedPersonRef) : []),
    [state.snapshot, selectedPersonRef],
  );
  const methodLabel = productCopy.citationDrawer.methodLabels[currentMethodProfileId]!;
  const statusText = (() => {
    if (!relationshipReading || !relationshipOutput) return copy.statusPending;
    if (readingStale) return copy.statusStale;
    return copy.statusGenerated(
      relationshipOutput.relationship_subject.anchor_year,
      relationshipReading.created_at.slice(0, 10),
    );
  })();

  useEffect(() => {
    if (restoredGeneratedWorkspaceRef.current) return;
    if (!cachedWorkspaceId) return;
    if (cachedWorkspaceId === selectedWorkspaceId) return;
    const cachedWorkspace = workspaces.find((item) => item.id === cachedWorkspaceId);
    if (!cachedWorkspace) return;
    if (cachedWorkspaceId === (workspaces[0]?.id ?? '')) return;
    restoredGeneratedWorkspaceRef.current = true;
    setSelectedType(cachedWorkspace.selectedRelationshipType);
    setSelectedWorkspaceId(cachedWorkspaceId);
  }, [cachedWorkspaceId, selectedWorkspaceId, workspaces]);

  useEffect(() => {
    if (!hasSelectedTypeWorkspaces) return;
    if (filteredWorkspaces.some((item) => item.id === selectedWorkspaceId)) return;
    setSelectedWorkspaceId(filteredWorkspaces[0].id);
  }, [filteredWorkspaces, hasSelectedTypeWorkspaces, selectedWorkspaceId]);

  function handleCreateHejing() {
    setAddPersonOpen(true);
  }

  function handleRelationshipPersonSaved(person: Person) {
    restoredGeneratedWorkspaceRef.current = true;
    setSelectedType(hejingRelationshipTypeForPerson(person));
    setSelectedWorkspaceId(hejingWorkspaceIdForPerson(person.id));
    setAddPersonOpen(false);
    setView('reading');
    setFailure(null);
  }

  function handleSelectRelationshipType(type: HeJingRelationshipType) {
    const nextWorkspace = hejingWorkspacesForRelationshipType(workspaces, type)[0];
    restoredGeneratedWorkspaceRef.current = true;
    setSelectedType(type);
    setView('reading');
    setFailure(null);
    if (nextWorkspace) setSelectedWorkspaceId(nextWorkspace.id);
  }

  function handleSelectWorkspace(workspaceId: string) {
    restoredGeneratedWorkspaceRef.current = true;
    setSelectedWorkspaceId(workspaceId);
    setView('reading');
    setFailure(null);
  }

  async function handleGenerateAdvice() {
    if (!runtime_ready || !selectedPersonRef || loading) return;
    setLoading(true);
    setFailure(null);
    try {
      const outcome = await generateReadingForStorage({
        id: newReadingId(),
        created_at: nowIso(),
        mirror_kind: 'mingjing',
        mirror_scope: relationshipNatalMirrorScopeForToday(selectedPersonRef),
        related_person_refs: [selectedPersonRef],
        concern_tag_refs: [],
        space: state.snapshot,
        deps: { runtime_ai_client },
      });
      if (!outcome.ok) {
        setFailure(outcome.failure);
        return;
      }
      const persistenceStatus = await replace_snapshot(outcome.next_space);
      if (!persistenceWriteSucceeded(persistenceStatus)) {
        nimiToast.danger(copy.persistenceFailureStatus);
        return;
      }
      setView('reading');
      nimiToast.success(copy.generatedStatus);
    } finally {
      setLoading(false);
    }
  }

  function handleConsultation() {
    if (!relationshipReading || !workspace) return;
    if (isCurrentReadingStale(new Date())) {
      nimiToast.danger(copy.statusStale);
      return;
    }
    dispatch({ type: 'shijing/import-source-reading', reading_id: relationshipReading.id });
    navigation.open({ id: 'shijing', newQuestion: true });
    nimiToast.success(copy.consultImported(workspace.displayName));
  }

  function openRecordDialog(editing: EventMemory | null = null) {
    setRecordDialog({ open: true, editing });
  }

  function handleEditTrackRecord(record: HeJingTrackRecord) {
    const memory = state.snapshot.event_memories.find((item) => item.id === record.id);
    if (memory) openRecordDialog(memory);
  }

  async function handleConfirmDelete() {
    if (!runtime_ready) return;
    const record = confirmingDelete;
    if (!record) return;
    const outcome = deleteEventMemory(state.snapshot, record.id);
    if (!outcome.ok) {
      nimiToast.danger(copy.recordDeleteError);
      setConfirmingDelete(null);
      return;
    }
    const persistenceStatus = await replace_snapshot(outcome.next_space);
    if (!persistenceWriteSucceeded(persistenceStatus)) {
      nimiToast.danger(copy.recordDeleteError);
      return;
    }
    nimiToast.success(copy.recordDeletedToast);
    setConfirmingDelete(null);
  }

  const isFirstRun = state.snapshot.persons.length === 0;
  const canGenerate = methodSupport.supported && patternSupport.supported;

  return (
    <section
      className={isFirstRun ? 'shijing-hejing' : 'shijing-tab shijing-hejing'}
      data-mirror-kind="hejing"
    >
      {isFirstRun ? (
        <HeJingImmersiveEmpty onCreate={handleCreateHejing} />
      ) : (
        <>
          <div className="shijing-hejing__controls">
            <RelationshipTypeTabs selectedType={selectedType} onSelect={handleSelectRelationshipType} disabled={loading} />
            {hasSelectedTypeWorkspaces && workspace ? (
              <div className="shijing-hejing__object-select">
                <SjpSelect
                  value={workspace.id}
                  aria-label={copy.selectAria}
                  className="shijing-hejing__object-select-trigger"
                  onValueChange={handleSelectWorkspace}
                  options={filteredWorkspaces.map((item) => ({
                    value: item.id,
                    label: item.selectorLabel,
                  }))}
                  disabled={loading}
                />
                <button type="button" className="shijing-hejing__add-person" onClick={handleCreateHejing} disabled={loading}>
                  {copy.addPersonEntry}
                </button>
              </div>
            ) : null}
          </div>

          {workspace ? (
            <>
              <div className="shijing-hejing__toolbar">
                <div className="shijing-hejing__toolbar-meta">
                  <div className="shijing-hejing__identity">
                    <h1 className="shijing-hejing__toolbar-name">{workspace.headline}</h1>
                    {workspace.relationLabel ? (
                      <span className="shijing-hejing__toolbar-relation">{workspace.relationLabel}</span>
                    ) : null}
                  </div>
                  <div className="shijing-hejing__reading-meta">
                    <span className="shijing-hejing__toolbar-method">
                      {copy.methodLabel} · {methodLabel}
                    </span>
                    <span
                      className="shijing-hejing__toolbar-status"
                      data-state={relationshipOutput ? (readingStale ? 'stale' : 'generated') : 'pending'}
                    >
                      {statusText}
                    </span>
                  </div>
                </div>
              </div>
              <div className="shijing-hejing__reading-nav">
                <div className="shijing-hejing__view-switch" role="group" aria-label={copy.viewSwitchAria}>
                  <button type="button" aria-pressed={view === 'reading'} data-active={view === 'reading' ? '' : undefined} onClick={() => setView('reading')}>
                    {copy.viewReading}
                  </button>
                  <button type="button" aria-pressed={view === 'track'} data-active={view === 'track' ? '' : undefined} onClick={() => setView('track')}>
                    {copy.viewTrack}<span className="shijing-hejing__record-count">{trackRecords.length}</span>
                  </button>
                </div>
                <div className="shijing-hejing__toolbar-actions">
                  {hasGeneratedRelationship && canGenerate ? (
                    <button type="button" className="is-ghost" onClick={handleGenerateAdvice} disabled={loading || !runtime_ready}>
                      {ICONS.refresh}
                      {loading ? copy.generatingAdvice : copy.regenerate}
                    </button>
                  ) : null}
                  {!hasGeneratedRelationship && view === 'reading' ? <button type="button" className="is-ghost" onClick={() => openRecordDialog()}>
                    {ICONS.pencil}
                    {copy.recordEntry}
                  </button> : null}
                </div>
              </div>

              {view === 'reading' ? (
                <>
                  {failure ? <FailureBanner failure={failure} onRetry={handleGenerateAdvice} /> : null}
                  {failure?.kind === 'patterns_unavailable' ? (
                    <p className="shijing-hejing__failure-guidance">{copy.patternFailureGuidance}</p>
                  ) : null}
                  {!methodSupport.supported ? (
                    <div className="shijing-hejing__unsupported" role="status">
                      <strong>{copy.unsupportedMethodTitle}</strong>
                      <p>{copy.unsupportedMethodBody}</p>
                      {methodSupport.detail ? <code>{methodSupport.detail}</code> : null}
                    </div>
                  ) : null}

                  {hasGeneratedRelationship && relationshipOutput ? (
                    <div className="shijing-hejing__reading-layout" key={relationshipReading?.id}>
                      <HeJingOverviewSection
                        output={relationshipOutput}
                        recentAvailable={relationshipOutput.recent_status.availability === 'available'}
                      />
                      <HeJingActionSection
                        action={relationshipOutput.action}
                        onRecord={() => openRecordDialog()}
                        consultation={!readingStale ? (
                          <button type="button" className="shijing-hejing__consult" onClick={handleConsultation}>
                            {copy.consultEntry}{ICONS.chevron}
                          </button>
                        ) : undefined}
                      />
                      <HeJingPatternsSection
                        patterns={relationshipOutput.patterns}
                        relatedName={workspace.displayName}
                        methodLabel={methodLabel}
                        onRecord={() => openRecordDialog()}
                      />
                      {relationshipOutput.recent_status.availability === 'available' ? (
                        <HeJingRecentSection window={relationshipOutput.recent_status.window} />
                      ) : null}
                    </div>
                  ) : (
                    <HeJingPendingView
                      workspace={workspace}
                      canGenerate={canGenerate}
                      patternSupported={patternSupport.supported}
                      loading={loading}
                      disabled={!runtime_ready}
                      onGenerate={handleGenerateAdvice}
                    />
                  )}
                </>
              ) : (
                <HeJingTrackView
                  records={trackRecords}
                  revealedRecordId={revealedRecordId}
                  deleteDisabled={!runtime_ready}
                  onRecord={() => openRecordDialog()}
                  onEdit={handleEditTrackRecord}
                  onDelete={setConfirmingDelete}
                />
              )}
            </>
          ) : (
            <HeJingRelationshipTypeEmpty
              typeLabel={selectedTypeLabel}
              onCreate={handleCreateHejing}
            />
          )}

          <footer className="shijing-hejing__footer">
            <p>{workspace?.disclaimer ?? copy.emptyTypeDisclaimer}</p>
          </footer>
        </>
      )}

      <AddPersonDialog
        open={addPersonOpen}
        title={copy.addPersonDialogTitle}
        onClose={() => setAddPersonOpen(false)}
        onSavedPerson={handleRelationshipPersonSaved}
      />

      {selectedPersonRef && workspace ? (
        <HeJingRecordDialog
          open={recordDialog.open}
          personRef={selectedPersonRef}
          personDisplayName={workspace.displayName}
          editing={recordDialog.editing}
          onClose={() => setRecordDialog({ open: false, editing: null })}
          onSaved={(recordId) => {
            setRevealedRecordId(recordId);
            setView('track');
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmingDelete !== null}
        title={copy.trackDeleteConfirmTitle}
        message={confirmingDelete ? copy.trackDeleteConfirmMessage(confirmingDelete.body) : ''}
        confirmLabel={copy.trackDeleteConfirmLabel}
        cancelLabel={copy.trackDeleteCancelLabel}
        confirmTone="danger"
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setConfirmingDelete(null)}
      />
    </section>
  );
}

function RelationshipTypeTabs({
  selectedType,
  onSelect,
  disabled,
}: {
  readonly selectedType: HeJingRelationshipType;
  readonly onSelect: (type: HeJingRelationshipType) => void;
  readonly disabled: boolean;
}) {
  const copy = useProductCopy().hejingSurface;
  return (
    <div className="shijing-hejing__type-tabs" role="group" aria-label={copy.relationshipType}>
      <span>{copy.relationshipType}</span>
      {copy.relationshipTypes.map((type) => (
        <button
          key={type.id}
          type="button"
          data-active={selectedType === type.id ? '' : undefined}
          aria-pressed={selectedType === type.id}
          disabled={disabled}
          onClick={() => onSelect(type.id)}
        >
          {type.label}
        </button>
      ))}
    </div>
  );
}

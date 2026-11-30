import type { MirrorKind } from '../../domain/mirror-scope.ts';
import type { Reading } from '../../domain/reading.ts';
import type { MethodProfileId } from '../../domain/algorithm.ts';
import type { ShiJingSpace } from '../../domain/shijing-space.ts';
import { inputsSummaryExpired, inputsSummaryStaleForSpace } from '../astrology/inputs-summary-expiry.ts';
import { relationshipNatalMirrorScopeForToday } from './mirror-scope-helpers.ts';

const DEFAULT_SOURCE_MIRROR_KINDS: readonly MirrorKind[] = ['rijing', 'yuejing', 'nianjing'];

export interface ResolveShiJingSourceReadingIdsInput {
  readonly imported_reading_ids: readonly string[];
  readonly readings: readonly Reading[];
  readonly method_profile_id?: MethodProfileId;
  readonly now?: Date;
}

function uniqueInOrder(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
  }
  return unique;
}

function freshEnough(reading: Reading, now: Date): boolean {
  return !inputsSummaryExpired(reading, now);
}

export function importedRelationshipSources(space: ShiJingSpace, importedIds: readonly string[], now: Date) {
  return importedIds.flatMap((id) => {
    const reading = space.readings.find((item) => item.id === id);
    if (reading?.mirror_scope.kind !== 'relationship_natal') return [];
    const { related_person_ref } = reading.mirror_scope;
    const stale = inputsSummaryStaleForSpace({
      reading, space, now,
      expected_mirror_scope: relationshipNatalMirrorScopeForToday(related_person_ref, now),
    });
    const person = space.persons.find((item) => item.id === related_person_ref.id);
    return [{ id, name: person?.display_name, date: reading.created_at.slice(0, 10), stale }];
  });
}

function latestFreshReadingForKind(
  readings: readonly Reading[],
  kind: MirrorKind,
  now: Date,
  methodProfileId?: MethodProfileId,
): Reading | undefined {
  return readings
    .filter(
      (reading) =>
        reading.mirror_kind === kind &&
        freshEnough(reading, now) &&
        (!methodProfileId || reading.inputs_summary.method_profile.id === methodProfileId),
    )
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
}

export function resolveShiJingSourceReadingIds(
  input: ResolveShiJingSourceReadingIdsInput,
): string[] {
  const now = input.now ?? new Date();
  const readingById = new Map(input.readings.map((reading) => [reading.id, reading] as const));
  const importedIds = uniqueInOrder(input.imported_reading_ids).filter((id) => {
    const reading = readingById.get(id);
    return reading != null && freshEnough(reading, now);
  });
  if (importedIds.length > 0) return importedIds;

  return DEFAULT_SOURCE_MIRROR_KINDS.flatMap((kind) => {
    const reading = latestFreshReadingForKind(
      input.readings,
      kind,
      now,
      input.method_profile_id,
    );
    return reading ? [reading.id] : [];
  });
}

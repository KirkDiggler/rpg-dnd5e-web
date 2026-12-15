import {
  validateDeclaration,
  type RoomGameplayData,
  type RoomPropDeclaration,
} from './roomDraft';
import type { KeyValueStorage } from './types';

// Deliberately narrower than the document codec: unknown provider fields
// belong to the original instance and must not travel to another site.
function fields({
  blocksMovement,
  blocksLineOfSight,
  footprint,
}: RoomPropDeclaration): RoomPropDeclaration {
  const { width, depth, offsetX, offsetZ } = footprint;
  return {
    blocksMovement,
    blocksLineOfSight,
    footprint: { width, depth, offsetX, offsetZ },
  };
}

export function uniformPreset(
  values: readonly (RoomPropDeclaration | undefined)[]
): RoomPropDeclaration | null {
  const first = values[0];
  if (!first) return null;
  const { footprint: f } = first;
  return values.every(
    (d) =>
      d &&
      d.blocksMovement === first.blocksMovement &&
      d.blocksLineOfSight === first.blocksLineOfSight &&
      d.footprint.width === f.width &&
      d.footprint.depth === f.depth &&
      d.footprint.offsetX === f.offsetX &&
      d.footprint.offsetZ === f.offsetZ
  )
    ? fields(first)
    : null;
}

/** Only called on fresh prop IDs, never on duplicate or arrangement paths. */
export function withPlacementPreset(
  room: RoomGameplayData,
  ids: Iterable<string>,
  preset: RoomPropDeclaration | null
): RoomGameplayData {
  if (!preset) return room;
  const propDeclarations = { ...room.propDeclarations };
  for (const id of ids) propDeclarations[id] ??= fields(preset);
  return { ...room, propDeclarations };
}

// Browser-local preference, not part of the site or its undo history. Keep
// storage and validation at this boundary, separate from placement policy.
const key = (ref: string) => `studio.placement-preset.v1:${ref}`;
type PresetRead =
  | { status: 'saved'; value: RoomPropDeclaration }
  | { status: 'empty' | 'invalid' | 'unavailable'; value: null };
export function readPreset(storage: KeyValueStorage, ref: string): PresetRead {
  let raw: string | null;
  try {
    raw = storage.getItem(key(ref));
  } catch {
    return { status: 'unavailable', value: null };
  }
  if (raw === null || raw === 'null') return { status: 'empty', value: null };
  try {
    return {
      status: 'saved',
      value: fields(validateDeclaration(JSON.parse(raw), ref)),
    };
  } catch {
    return { status: 'invalid', value: null };
  }
}

export function writePreset(
  storage: KeyValueStorage,
  ref: string,
  value: RoomPropDeclaration | null
): boolean {
  try {
    const serialized = JSON.stringify(
      value ? fields(validateDeclaration(value, ref)) : null
    );
    storage.setItem(key(ref), serialized);
    return storage.getItem(key(ref)) === serialized;
  } catch {
    return false;
  }
}

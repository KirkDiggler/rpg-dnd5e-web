import { resolveNpcAppearance } from '@/generated/npcAppearanceCatalog';
import {
  npcActivityProfile,
  unsupportedNpcDefault,
} from '@/npc-activities/activityProfile';
import { parseRef } from '@/utils/refs';
import { carryUnknownKeys, objectShape } from './strictShape';
import type { WorldScene } from './types';

/** Site-wide look lists. Neither membership nor a draw grants game rules. */
export interface CastRole {
  id: string;
  name: string;
  lookRefs: string[];
  defaultActivityRef?: string;
  /** Resting choices by exact appearance, scoped to this list. */
  lookIdles?: Record<string, string>;
}

export function validateCastRoles(value: unknown): CastRole[] {
  if (!Array.isArray(value)) throw new Error('scene.castRoles must be a list.');
  const ids = new Set<string>();
  return value.map((item, index) => {
    const path = `scene.castRoles[${index}]`;
    const row = objectShape(item, path);
    const { id, name, lookRefs } = row;
    if (typeof id !== 'string' || !id.trim() || id.length > 120 || ids.has(id))
      throw new Error(
        `${path}.id must be unique, nonblank text up to 120 characters.`
      );
    ids.add(id);
    if (typeof name !== 'string' || !name.trim() || name.length > 120)
      throw new Error(
        `${path}.name must be nonblank text up to 120 characters.`
      );
    if (
      !Array.isArray(lookRefs) ||
      lookRefs.some(
        (ref) => typeof ref !== 'string' || parseRef(ref)?.type !== 'npcs'
      ) ||
      new Set(lookRefs).size !== lookRefs.length
    )
      throw new Error(
        `${path}.lookRefs must contain distinct NPC appearance references.`
      );
    const idles = Object.hasOwn(row, 'lookIdles')
      ? Object.entries(objectShape(row.lookIdles, `${path}.lookIdles`))
      : [];
    const lookIdles = Object.fromEntries(
      idles.map(([ref, idle]) => {
        if (
          !lookRefs.includes(ref) ||
          typeof idle !== 'string' ||
          parseRef(idle)?.type !== 'activities'
        )
          throw new Error(
            `${path}.lookIdles must assign activity references to listed looks.`
          );
        return [ref, idle];
      })
    );
    const idle = row.defaultActivityRef;
    if (
      Object.hasOwn(row, 'defaultActivityRef') &&
      (typeof idle !== 'string' || parseRef(idle)?.type !== 'activities')
    )
      throw new Error(
        `${path}.defaultActivityRef must be an activity reference.`
      );
    return carryUnknownKeys(
      row,
      ['id', 'name', 'lookRefs', 'lookIdles', 'defaultActivityRef'],
      {
        ...(typeof idle === 'string' ? { defaultActivityRef: idle } : {}),
        ...(idles.length ? { lookIdles } : {}),
        id,
        name,
        lookRefs: [...lookRefs],
      }
    );
  });
}

export function availableRoleLook(
  roles: readonly CastRole[] | undefined,
  roleId: string,
  ref: string
): boolean {
  const role = roles?.find((entry) => entry.id === roleId);
  return (
    !!role?.lookRefs.includes(ref) &&
    !!resolveNpcAppearance(ref) &&
    !unsupportedNpcDefault({
      profile: npcActivityProfile({ appearanceRef: ref }),
      defaultActivityRef: role.lookIdles?.[ref],
    })
  );
}

/** Preview a single draw; the caller keeps the remainder only after placing. */
export function dealLook(
  refs: readonly string[],
  remaining: readonly string[],
  random: () => number
): { appearanceRef: string; remaining: string[] } {
  if (!refs.length) throw new Error('This cast list is empty.');
  if (refs.some((ref) => !resolveNpcAppearance(ref)))
    throw new Error('Remove unavailable looks before shuffling.');
  if (remaining.some((ref) => !refs.includes(ref)))
    throw new Error('This cast list changed. Choose it again.');
  const deck = remaining.length ? [...remaining] : [...refs];
  const [appearanceRef] = deck.splice(Math.floor(random() * deck.length), 1);
  return { appearanceRef: appearanceRef!, remaining: deck };
}

export function setCastRoles(
  scene: WorldScene,
  roles: readonly CastRole[]
): WorldScene {
  const next = { ...scene };
  if (roles.length) next.castRoles = validateCastRoles(roles);
  else delete next.castRoles;
  return next;
}

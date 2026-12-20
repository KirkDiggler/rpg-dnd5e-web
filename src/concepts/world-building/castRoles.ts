import { parseRef } from '@/utils/refs';
import { carryUnknownKeys, objectShape } from './strictShape';
import type { WorldScene } from './types';

/** Site-wide look lists. Neither membership nor a draw grants game rules. */
export interface CastRole {
  id: string;
  name: string;
  lookRefs: string[];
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
    return carryUnknownKeys(row, ['id', 'name', 'lookRefs'], {
      id,
      name,
      lookRefs: [...lookRefs],
    });
  });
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

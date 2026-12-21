import { NPC_ACTIVITY_PROFILES } from '@/generated/npcAppearanceCatalog';
import {
  npcActivityProfile,
  unsupportedNpcDefault,
} from '@/npc-activities/activityProfile';
import type { CastRole } from './castRoles';
import type { RoomDraft, RoomMonsterPlacement } from './roomDraft';
import { carryUnknownKeys, objectShape } from './strictShape';
import type { WorldScene } from './types';

export interface CastIdleSource {
  roleId: string;
  source: 'list' | 'look' | 'individual';
}

export const listActivities = new Map(
  NPC_ACTIVITY_PROFILES.flatMap((profile) =>
    Object.entries(profile.activities)
      .filter(([, entry]) => !entry.moving)
      .map(([ref, entry]) => [ref, entry.label] as const)
  )
);

export function validateCastIdleSources(
  value: unknown
): Record<string, CastIdleSource> {
  const path = 'scene.castIdleSources';
  return Object.fromEntries(
    Object.entries(objectShape(value, path)).map(([id, entry]) => {
      const row = objectShape(entry, `${path}.${id}`);
      const { roleId, source } = row;
      if (
        !id.trim() ||
        typeof roleId !== 'string' ||
        !roleId.trim() ||
        (source !== 'list' && source !== 'look' && source !== 'individual')
      )
        throw new Error(`${path}.${id} must name a list and an idle source.`);
      return [
        id,
        carryUnknownKeys(row, ['roleId', 'source'], {
          roleId,
          source,
        } satisfies CastIdleSource),
      ];
    })
  );
}

export function castIdleSource(scene: WorldScene, id: string) {
  const links = scene.castIdleSources;
  return links && Object.hasOwn(links, id) ? links[id] : undefined;
}

export function setCastIdleSource(
  scene: WorldScene,
  id: string,
  link?: CastIdleSource
): WorldScene {
  const old = castIdleSource(scene, id);
  if (old?.roleId === link?.roleId && old?.source === link?.source)
    return scene;
  const sources = { ...scene.castIdleSources };
  if (link)
    Object.defineProperty(sources, id, {
      value: { ...old, ...link },
      enumerable: true,
      configurable: true,
      writable: true,
    });
  else delete sources[id];
  const next = { ...scene };
  if (Object.keys(sources).length) next.castIdleSources = sources;
  else delete next.castIdleSources;
  return next;
}

export function supportsIdle(
  appearanceRef: string | undefined,
  defaultActivityRef: string | undefined
) {
  return !unsupportedNpcDefault({
    profile: npcActivityProfile({ appearanceRef }),
    defaultActivityRef,
  });
}

/** A collection suggestion only applies to compatible bodies. Exact look
 * overrides are validated separately and never silently substituted. */
export function idleForLook(role: CastRole, ref: string) {
  return (
    role.lookIdles?.[ref] ??
    (supportsIdle(ref, role.defaultActivityRef)
      ? role.defaultActivityRef
      : undefined)
  );
}

function category(
  scene: WorldScene,
  actor: RoomMonsterPlacement,
  roleId: string,
  idle: string
) {
  const link = castIdleSource(scene, actor.id);
  if (!link || link.roleId !== roleId) return;
  if (link.source === 'list' && !supportsIdle(actor.appearanceRef, idle))
    return 'unsupported';
  return link.source;
}

export function castIdleCounts(draft: RoomDraft, roleId: string, idle: string) {
  const counts = { list: 0, look: 0, individual: 0, unsupported: 0 };
  for (const actor of draft.room.monsterDeclarations) {
    const key = category(draft.scene, actor, roleId, idle);
    if (key) counts[key]++;
  }
  return counts;
}

export function changeCastIdle(
  draft: RoomDraft,
  roleId: string,
  idle: string,
  updateExisting: boolean
): RoomDraft {
  const roles = draft.scene.castRoles;
  if (!roles?.some((role) => role.id === roleId))
    throw new Error('Cast list no longer exists.');
  if (idle && !listActivities.has(idle))
    throw new Error('Choose an available resting activity.');
  const castRoles = roles.map((role) => {
    if (role.id !== roleId) return role;
    const next = { ...role };
    if (idle) next.defaultActivityRef = idle;
    else delete next.defaultActivityRef;
    return next;
  });
  const scene = { ...draft.scene, castRoles };
  if (!updateExisting) return { ...draft, scene };
  const monsterDeclarations = draft.room.monsterDeclarations.map((actor) => {
    if (category(scene, actor, roleId, idle) !== 'list') return actor;
    const next = { ...actor };
    if (idle) next.defaultActivityRef = idle;
    else delete next.defaultActivityRef;
    return next;
  });
  return { ...draft, scene, room: { ...draft.room, monsterDeclarations } };
}

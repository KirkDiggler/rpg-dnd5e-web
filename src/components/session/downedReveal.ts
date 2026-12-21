import { Standing } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import type { SightedMember } from './sightingEntities';

/** Delay only an observed UP → DOWNED transition. An unresolved swing is
 * not evidence that its target was standing. Never restore a missing body,
 * change visibility, or hide a fall the viewer has already seen. */
export function holdDownedReveal(
  entities: readonly SightedMember[],
  unresolvedTargets: ReadonlySet<string>,
  previous: readonly SightedMember[]
): readonly SightedMember[] {
  if (!unresolvedTargets.size) return entities;
  const standing = new Map(
    previous.map((body) => [body.subject, body.standing])
  );
  let changed = false;
  const held = entities.map((entity) => {
    if (
      entity.standing !== Standing.DOWNED ||
      !unresolvedTargets.has(entity.subject) ||
      standing.get(entity.subject) !== Standing.UP
    )
      return entity;
    changed = true;
    return { ...entity, standing: Standing.UP };
  });
  return changed ? held : entities;
}

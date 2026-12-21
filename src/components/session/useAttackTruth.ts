import {
  ClockKind,
  type Participant,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import type { CharacterData } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha2/encounter/types_pb';
import { useLayoutEffect, useRef } from 'react';
import { withHeldCharacterTruth } from './deathSaveTruthHold';

interface Snapshot {
  clock: ClockKind;
  round: number;
  participants: readonly Participant[];
  characterData: CharacterData | undefined;
}

/** Display only, inside the keyed session seat. Hold the last *painted* health,
 * never a reconstructed HP delta. Command selection uses the live turn instead. */
export function useAttackTruth(
  current: Snapshot,
  member: string,
  targets: ReadonlySet<string>
): Snapshot {
  const last = useRef(current);
  const prior = last.current;
  const previous = new Map(prior.participants.map((p) => [p.member, p]));
  const present = new Set(current.participants.map((p) => p.member));
  const waiting = prior.participants.some((p) => targets.has(p.member));
  // A disappearing combat strip can give away a last kill even when no
  // refreshed participant carries DOWNED. Keep that strip until settlement.
  const holdStrip =
    waiting &&
    prior.clock === ClockKind.TURN &&
    current.clock !== ClockKind.TURN;
  const rows = current.participants.map((p) => {
    const held = targets.has(p.member) && previous.get(p.member);
    return held ? { ...held, active: p.active } : p;
  });
  prior.participants.forEach((p, index) => {
    if (targets.has(p.member) && !present.has(p.member))
      rows.splice(index, 0, p);
  });
  const shown =
    targets.size === 0
      ? current
      : {
          clock: holdStrip ? prior.clock : current.clock,
          round: holdStrip ? prior.round : current.round,
          participants: holdStrip ? prior.participants : rows,
          characterData: targets.has(member)
            ? withHeldCharacterTruth(current.characterData, prior.characterData)
            : current.characterData,
        };
  useLayoutEffect(() => {
    last.current = shown;
  }, [shown]);
  return shown;
}

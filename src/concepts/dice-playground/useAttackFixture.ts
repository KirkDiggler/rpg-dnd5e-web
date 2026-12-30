import { create } from '@bufbuild/protobuf';
import {
  AttackActSchema,
  AttackOutcome,
  PartyKind,
  RollSchema,
  RollWindowOpenedSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { useEffect, useReducer, useRef, useState } from 'react';
import { AttackPlayback } from '../../components/session/combat-experience/attackPlayback';

const by = { kind: PartyKind.MEMBER, id: 'alice' };
const opening = create(RollSchema, {
  dice: [15],
  total: 20,
  terms: [{ count: 1, dieSize: 20, rolled: [15], faces: [15] }],
  modifiers: [{ source: 'Attack bonus', value: 5 }],
});
const windowRoll = create(RollWindowOpenedSchema, {
  audience: by,
  roll: opening,
});
const spent = create(RollSchema, {
  modifiers: opening.modifiers,
  dice: [15, 6],
  total: 26,
  terms: [
    ...opening.terms,
    {
      count: 1,
      dieSize: 6,
      rolled: [6],
      faces: [6],
      sourceName: 'Bardic Inspiration',
      sourceId: 'bella',
    },
  ],
});
export const hit = create(AttackActSchema, {
  by,
  roll: opening,
  outcome: AttackOutcome.HIT,
  damage: 11,
  damageComponents: [
    {
      roll: {
        total: 11,
        dice: [8],
        terms: [{ count: 1, dieSize: 8, rolled: [8], faces: [8] }],
        modifiers: [{ source: 'Damage bonus', value: 3 }],
      },
    },
  ],
});
export const miss = create(AttackActSchema, {
  by,
  outcome: AttackOutcome.MISS,
  roll: {
    total: 7,
    dice: [2],
    terms: [{ count: 1, dieSize: 20, rolled: [2], faces: [2] }],
    modifiers: [{ source: 'Attack bonus', value: 5 }],
  },
});

export const inspiredHit = create(AttackActSchema, { ...hit, roll: spent });

// The bench chooses between recorded outcomes. Only the real session dock can
// answer a live offer. The same director releases both groups in either case.
export function useAttackFixture() {
  const serial = useRef(0);
  const [play, setPlay] = useState<AttackPlayback>();
  const [, refresh] = useReducer((n) => n + 1, 0);
  useEffect(() => () => play?.cancel(), [play]);
  function start(kind: 'hit' | 'miss' | 'choice') {
    const next = new AttackPlayback(
      `swing-${serial.current++}`,
      kind === 'choice' ? windowRoll : kind === 'hit' ? hit : miss,
      'Alice',
      refresh
    );
    next.start();
    setPlay(next);
  }
  return {
    play,
    start,
    answer: (spend: boolean) => play?.appendOutcome(spend ? inspiredHit : hit),
  };
}

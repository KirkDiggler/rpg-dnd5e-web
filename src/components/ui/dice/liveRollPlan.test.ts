import type { ThrowCue } from '@/playback/liveDice';
import { create } from '@bufbuild/protobuf';
import { RollSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { expect, it } from 'vitest';
import { accent, liveRollPlan } from './liveRollPlan';

const cue: ThrowCue = {
  experienceId: 'swing',
  rollId: 'damage',
  id: 'instance',
  roller: { id: 'aldric', name: 'Aldric' },
  kind: 'damage',
  label: 'Damage',
  total: 18,
  rolls: [
    create(RollSchema, { terms: [{ dieSize: 8, count: 1, faces: [4] }] }),
    create(RollSchema, { modifiers: [{ source: 'Flat', value: 5 }] }),
    create(RollSchema, {
      terms: [
        {
          dieSize: 6,
          count: 2,
          rolled: [2, 3],
          faces: [6, 3],
          sourceId: 'mira',
          sourceName: 'Gift',
          rerolls: [
            { dieIndex: 0, before: 2, after: 6, sourceName: 'Second chance' },
          ],
        },
      ],
    }),
  ],
};
it('keeps component order, offsets later rerolls and never invents a contributor name', () => {
  const plan = liveRollPlan(cue);
  expect(plan.dice.map((d) => [d.sides, d.value])).toEqual([
    [8, 4],
    [6, 2],
    [6, 3],
  ]);
  expect(plan.rerolls[0]).toMatchObject({
    index: 1,
    label: 'Second chance',
    before: 2,
    after: 6,
  });
  expect(plan.dice[0].presentation?.owner).toBe('Aldric');
  expect(plan.dice[1].presentation).toMatchObject({
    appearance: accent('mira'),
    reason: 'Gift',
    owner: undefined,
  });
});
it('carries the sign on each die of a subtracted pool without changing the recorded faces', () => {
  const rolls = [
    create(RollSchema, {
      terms: [
        { dieSize: 20, count: 1, faces: [15] },
        {
          dieSize: 4,
          count: 2,
          faces: [3, 1],
          sourceRef: 'bane',
          subtract: true,
        },
      ],
    }),
  ];
  const { dice } = liveRollPlan({ ...cue, rolls });
  expect(dice.map((d) => [d.value, d.subtract])).toEqual([
    [15, false],
    [3, true],
    [1, true],
  ]);
  expect(dice[1].presentation?.owner).toBeUndefined();
});

it('rejects partial animation when one component is missing its face history', () => {
  const missing = create(RollSchema, { dice: [2], modifiers: [{ value: 5 }] });
  expect(() =>
    liveRollPlan({ ...cue, rolls: [cue.rolls[0], missing] })
  ).toThrow('Missing component history');
});

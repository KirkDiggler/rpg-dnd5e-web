import { create } from '@bufbuild/protobuf';
import { RollSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { expect, it } from 'vitest';
import { readRoll, recordedThrow } from './recorded';
import { shapeOf } from './shapes';

const example = () =>
  create(RollSchema, {
    terms: [
      { dieSize: 4, faces: [3], count: 1 },
      {
        dieSize: 6,
        rolled: [2, 5],
        faces: [1, 5],
        count: 2,
        rerolls: [
          {
            dieIndex: 0,
            before: 2,
            after: 1,
            sourceName: 'Great Weapon Fighting',
            sourceRef: 'style',
          },
        ],
      },
    ],
  });

it('keeps the label and caller icon on the right die through a 2 → 1 hop', async () => {
  const plan = readRoll(example(), (ref) =>
    ref === 'style' ? '⚔' : undefined
  );
  expect(plan.dice.map((d) => d.sides)).toEqual([4, 6, 6]);
  expect(plan.rerolls[0]).toMatchObject({
    index: 1,
    label: 'Great Weapon Fighting',
    icon: '⚔',
  });
  let seed = 47;
  const { rolls, cues } = await recordedThrow(
    plan,
    () => (seed = (seed * 16807) % 2147483647) / 2147483647
  );
  expect(rolls.map((r) => r.value)).toEqual([3, 1, 5]);
  const cue = cues[0];
  const die = rolls[1];
  const initial = die.frames[cue.start];
  expect(die.frames[cue.start + 15]).toBe(initial);
  for (const i of [0, 2])
    expect(
      rolls[i].frames
        .slice(cue.start)
        .every((f) => f === rolls[i].frames[cue.start])
    ).toBe(true);
  const top = (frame: number) =>
    shapeOf(6).faces.find(
      (f) =>
        f.normal.clone().applyQuaternion(die.frames[frame].rotation).y > 0.98
    )?.value;
  expect(top(cue.start)).toBe(2);
  expect(top(cue.end)).toBe(1);
  expect(
    Math.max(...die.frames.slice(cue.start).map((f) => f.position.y))
  ).toBeGreaterThan(initial.position.y + 0.5);
});
it('shows discarded dice and applies chained rerolls in recorded order', () => {
  const roll = create(RollSchema, {
    terms: [
      {
        dieSize: 20,
        count: 1,
        rolled: [5, 2],
        keptIndices: [1],
        faces: [19],
        rerolls: [
          { dieIndex: 1, before: 2, after: 7 },
          { dieIndex: 1, before: 7, after: 19 },
        ],
      },
    ],
  });
  const plan = readRoll(roll);
  expect(plan.dice.map((d) => d.kept)).toEqual([false, true]);
  expect(plan.rerolls.map((r) => r.after)).toEqual([7, 19]);
});
it.each([
  { keptIndices: [0] },
  { rerolls: [{ dieIndex: 0, before: 2, after: 2 }] },
])('rejects trace metadata without original dice: %j', (metadata) => {
  // Even a no-change reroll must not use the final face as its original.
  const roll = create(RollSchema, {
    terms: [{ dieSize: 6, count: 1, faces: [2], ...metadata }],
  });
  expect(() => readRoll(roll)).toThrow('Missing original dice');
});

it.each([0, 5])('rejects a pool of %i dice across terms', (count) => {
  const terms = Array.from({ length: count }, () => ({
    dieSize: 6,
    count: 1,
    faces: [2],
  }));
  expect(() => readRoll(create(RollSchema, { terms }))).toThrow(
    'Unsupported pool size'
  );
});

it('rejects a broken trace instead of inventing a result', () => {
  const roll = example();
  roll.terms[1].rerolls[0].before = 3;
  expect(() => readRoll(roll)).toThrow();
  const mismatch = example();
  mismatch.terms[1].faces[0] = 6;
  expect(() => readRoll(mismatch)).toThrow();
});

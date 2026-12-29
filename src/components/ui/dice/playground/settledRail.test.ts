import { expect, it } from 'vitest';
import { railWidth, settledRail } from './settledRail';
import { kinds, radius, shapeOf } from './shapes';
import { halfDepth, halfWidth } from './toss';
import type { Playback } from './TossTray';

it('lines up the final faces in order without changing the original throws or losing attribution', () => {
  const throws: Playback[] = [
    {
      rolls: [
        { sides: 20, value: 15, frames: [] },
        { sides: 20, value: 4, frames: [] },
      ],
      start: 100,
      duration: 200,
      kept: [true, false],
    },
    {
      rolls: [
        {
          sides: 6,
          value: 6,
          frames: [],
          presentation: { owner: 'Bella', reason: 'Bardic Inspiration' },
        },
      ],
      start: 350,
      duration: 200,
    },
  ];
  const rail = settledRail(throws);
  expect(rail.map((d) => [d.roll.value, d.kept])).toEqual([
    [15, true],
    [4, false],
    [6, true],
  ]);
  expect(rail[2].roll.presentation?.reason).toBe('Bardic Inspiration');
  expect(rail[0].position.z).toBeLessThan(rail[1].position.z);
  expect(throws[0].rolls[0].frames).toEqual([]);
});

it.each([1, 2, 3, 4, 5, 8])(
  'fits %i earlier dice on the rail with their recorded numbers facing up',
  (count) => {
    const rolls = Array.from({ length: count }, (_, i) => ({
      sides: kinds[i % kinds.length],
      value: (i % 4) + 1,
      frames: [],
    }));
    const parked = settledRail([{ start: 0, duration: 0, rolls }]);
    expect(parked).toHaveLength(count);
    for (const [i, die] of parked.entries()) {
      const { position, scale, rotation, roll } = die;
      const extent = radius * scale;
      expect(position.x - extent).toBeGreaterThan(-halfWidth);
      expect(position.x + extent).toBeLessThan(-halfWidth + railWidth);
      expect(Math.abs(position.z) + extent).toBeLessThan(halfDepth);
      const shape = shapeOf(roll.sides);
      expect(
        shape.faces
          .find((f) => f.value === roll.value)!
          .normal.clone()
          .applyQuaternion(rotation).y
      ).toBeCloseTo(1);
      expect(
        Math.min(
          ...shape.vertices.map(
            (v) => v.clone().applyQuaternion(rotation).y * scale + position.y
          )
        )
      ).toBeCloseTo(0);
      for (const prior of parked.slice(0, i))
        expect(position.distanceTo(prior.position)).toBeGreaterThan(2 * extent);
    }
  }
);

it('keeps the first die in place as up to three dice are parked', () => {
  const rolls = Array.from({ length: 3 }, () => ({
    sides: 20 as const,
    value: 1,
    frames: [],
  }));
  const positions = [1, 2, 3].map(
    (count) =>
      settledRail([{ start: 0, duration: 0, rolls: rolls.slice(0, count) }])[0]
        .position
  );
  expect(positions[1]).toEqual(positions[0]);
  expect(positions[2]).toEqual(positions[0]);
});

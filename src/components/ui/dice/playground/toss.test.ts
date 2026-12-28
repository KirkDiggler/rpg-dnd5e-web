import { expect, it } from 'vitest';
import { shapeOf } from './shapes';
import {
  dieScale,
  faces,
  halfDepth,
  halfWidth,
  landOn,
  radius,
  toss,
  tossHandful,
} from './toss';

it('settles five selectable d6s on the supplied faces in table order', async () => {
  let seed = 19;
  const rolls = await tossHandful(
    5,
    () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    6
  );
  const wanted = [3, 1, 5, 3, 2];
  expect(
    rolls.map((roll, i) => {
      const final = landOn(roll, wanted[i]).frames.at(-1)!;
      expect(Math.abs(final.position.x)).toBeLessThan(halfWidth);
      expect(Math.abs(final.position.z)).toBeLessThan(halfDepth);
      return shapeOf(6).faces.find(
        (f) => f.normal.clone().applyQuaternion(final.rotation).y > 0.98
      )?.value;
    })
  ).toEqual(wanted);
  await expect(tossHandful(6, Math.random, 6)).rejects.toThrow(
    'Invalid handful size'
  );
});

it('collides in one tray and preserves separate targets on a common timeline', async () => {
  const rolls = await tossHandful(4, () => 0.45);
  expect(rolls).toHaveLength(4);
  let closest = Infinity;
  rolls.forEach((roll, i) => {
    expect(roll.frames).toHaveLength(rolls[0].frames.length);
    const target = [1, 7, 17, 20][i];
    const aimed = landOn(roll, target);
    expect(
      faces
        .find((f) => f.value === target)
        ?.normal.clone()
        .applyQuaternion(aimed.frames[aimed.frames.length - 1].rotation).y
    ).toBeGreaterThan(0.98);
    for (const other of rolls.slice(0, i))
      roll.frames.forEach((frame, j) => {
        closest = Math.min(
          closest,
          frame.position.distanceTo(other.frames[j].position)
        );
      });
  });
  expect(closest).toBeLessThan(radius * dieScale(4) * 2);
  expect(closest).toBeGreaterThan(radius * dieScale(4) * 1.48);
});

it('lands on every requested face using a single d20 symmetry throughout the throw', async () => {
  const natural = await toss(() => 0.45);
  expect(() => landOn(natural, 21)).toThrow(RangeError);
  for (const { normal, value } of faces) {
    const roll = landOn(natural, value);
    expect(roll.value).toBe(value);
    expect(roll.frames.length).toBe(natural.frames.length);
    const offset = natural.frames[0].rotation
      .clone()
      .invert()
      .multiply(roll.frames[0].rotation);
    for (const f of faces) {
      const mapped = f.normal.clone().applyQuaternion(offset);
      expect(
        faces.some((other) => other.normal.distanceTo(mapped) < 1e-6)
      ).toBe(true);
    }
    roll.frames.forEach(({ position, rotation }, i) => {
      const original = natural.frames[i];
      expect(position.equals(original.position)).toBe(true);
      expect(
        rotation.angleTo(original.rotation.clone().multiply(offset))
      ).toBeLessThan(1e-6);
    });
    expect(
      normal
        .clone()
        .applyQuaternion(roll.frames[roll.frames.length - 1].rotation).y
    ).toBeGreaterThan(0.98);
  }
});

it('keeps the numbered d20 inside the tray and reports the face actually on top', async () => {
  expect(faces.map((f) => f.value).sort((a, b) => a - b)).toEqual(
    Array.from({ length: 20 }, (_, i) => i + 1)
  );
  for (const seed of [0.01, 0.23, 0.45, 0.65, 0.81, 0.99]) {
    const { frames, value } = await toss(() => seed);
    expect(frames.length).toBeGreaterThan(30);
    for (const { position: p } of frames) {
      expect(Math.abs(p.x)).toBeLessThan(halfWidth - radius * 0.75);
      expect(Math.abs(p.z)).toBeLessThan(halfDepth - radius * 0.75);
    }
    const last = frames[frames.length - 1];
    const ranked = faces
      .map((f) => ({
        value: f.value,
        height: f.normal.clone().applyQuaternion(last.rotation).y,
      }))
      .sort((a, b) => b.height - a.height);
    expect(ranked[0].value).toBe(value);
    expect(ranked[0].height - ranked[1].height).toBeGreaterThan(0.1);
  }
});

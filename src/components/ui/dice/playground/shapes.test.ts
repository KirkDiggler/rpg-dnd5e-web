import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { shapeOf } from './shapes';
import { CockedDieError, landOn, tossHandful } from './toss';

it('rejects an unreadable d8 rather than displaying a false result', async () => {
  await expect(tossHandful(1, () => 0.45, 8)).rejects.toBeInstanceOf(
    CockedDieError
  );
});

it.each([4, 6, 8, 10, 12, 20] as const)(
  'd%i reads its top and can rotate to every result without changing the hull',
  async (sides) => {
    const shape = shapeOf(sides);
    expect(shape.faces.map((f) => f.value).sort((a, b) => a - b)).toEqual(
      Array.from({ length: sides }, (_, i) => i + 1)
    );
    const [roll] = await tossHandful(
      1,
      () => (sides === 8 ? 0.23 : 0.45),
      sides
    );
    const vertices = Array.from({ length: shape.points.length / 3 }, (_, i) =>
      new Vector3().fromArray(shape.points, i * 3)
    );
    for (const face of shape.faces) {
      const aimed = landOn(roll, face.value);
      const pose = aimed.frames[aimed.frames.length - 1];
      expect(
        face.normal.clone().applyQuaternion(pose.rotation).y
      ).toBeGreaterThan(0.98);
      const offset = roll.frames[0].rotation
        .clone()
        .invert()
        .multiply(aimed.frames[0].rotation);
      for (const v of vertices) {
        const moved = v.clone().applyQuaternion(offset);
        expect(vertices.some((p) => p.distanceTo(moved) < 1e-5)).toBe(true);
      }
      if (sides === 4)
        expect(
          vertices.some((v) => v.clone().normalize().dot(face.normal) > 0.999)
        ).toBe(true);
    }
  }
);

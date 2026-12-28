import * as RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { shapeOf, type Sides } from './shapes';
export { radius } from './shapes';

export const halfWidth = 5,
  halfDepth = 3,
  fps = 60;
export const { faces } = shapeOf(20);
export interface Pose {
  position: Vector3;
  rotation: Quaternion;
}
export interface Throw {
  sides: Sides;
  frames: Pose[];
  value: number;
}
// Align a corner as well as the normal: aligning only the normals can leave
// the numbered mesh twisted relative to the collision hull.
function faceBasis(value: number, sides: Sides) {
  const { faces, points } = shapeOf(sides);
  const index = faces.findIndex((f) => f.value === value);
  if (index < 0) throw new RangeError(`Invalid d${sides} face`);
  const z = faces[index].normal.clone().normalize();
  const x = new Vector3()
    .fromArray(points, faces[index].indices[0] * 3)
    .projectOnPlane(z)
    .normalize();
  const y = new Vector3().crossVectors(z, x);
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(x, y, z)
  );
}

export function landOn(roll: Throw, value: number): Throw {
  const offset = faceBasis(roll.value, roll.sides)
    .multiply(faceBasis(value, roll.sides).invert())
    .normalize();
  return {
    value,
    sides: roll.sides,
    frames: roll.frames.map(({ position, rotation }) => ({
      position,
      rotation: rotation.clone().multiply(offset),
    })),
  };
}

let ready: Promise<void> | undefined;

// Local free throws only. This does not resolve game events.
export async function toss(random = Math.random): Promise<Throw> {
  return (await tossHandful(1, random))[0];
}

// The combat trace adapter still caps mixed groups at four. Five cubes fit
// the same staggered launch and are used by table hands.
export const maxDice = 4;
export const handfulLimit = (cubes: boolean) => (cubes ? 5 : maxDice);
export const dieScale = (count: number) => (count === 1 ? 1 : 0.76);
export class CockedDieError extends Error {}
export async function tossHandful(
  count: number,
  random = Math.random,
  sides: Sides = 20
): Promise<Throw[]> {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > handfulLimit(sides === 6)
  )
    throw new RangeError('Invalid handful size');
  return tossPool(Array<Sides>(count).fill(sides), random);
}

export async function tossPool(
  pool: readonly Sides[],
  random = Math.random
): Promise<Throw[]> {
  const count = pool.length;
  if (!count || count > handfulLimit(pool.every((s) => s === 6)))
    throw new RangeError('Invalid pool size');
  await (ready ??= RAPIER.init());
  const world = new RAPIER.World({ x: 0, y: -30, z: 0 });
  // Smaller steps keep fast throws from visibly clipping through the rim.
  const substeps = 4;
  world.timestep = 1 / (fps * substeps);
  try {
    const box = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      bounce: number
    ) =>
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(w, h, d)
          .setTranslation(x, y, z)
          .setRestitution(bounce)
          .setFriction(0.75)
      );
    box(0, -0.2, 0, halfWidth, 0.2, halfDepth, 0.22);
    for (const side of [-1, 1]) {
      box(side * (halfWidth + 0.1), 2, 0, 0.1, 2, halfDepth, 0.68);
      box(0, 2, side * (halfDepth + 0.1), halfWidth, 2, 0.1, 0.68);
    }
    const dice = pool.map((sides, index) => {
      const scaledPoints = shapeOf(sides).points.map(
        (p) => p * dieScale(count)
      );
      const row = Math.floor(index / 2);
      const z = count === 1 ? 1.65 : index % 2 === 0 ? 1.1 : -1.1;
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(-3.8 + 1.8 * row, 1.9, z)
          .setRotation(
            new Quaternion().setFromAxisAngle(
              new Vector3(0, 1, 0),
              random() * Math.PI * 2
            )
          )
          .setLinvel(
            13 + random() * 5 - row * 3,
            1 + random() * 2,
            -Math.sign(z) * (3 + random() * 6)
          )
          .setAngvel({
            x: -9 - random() * 12,
            y: random() * 20 - 10,
            z: -12 - random() * 14,
          })
          .setAngularDamping(1.25)
          .setLinearDamping(0.55)
          .setCcdEnabled(true)
      );
      const hull = RAPIER.ColliderDesc.convexHull(scaledPoints);
      if (!hull) throw new Error(`Invalid d${sides} hull`);
      world.createCollider(hull.setRestitution(0.48).setFriction(0.65), body);
      return { body, sides, frames: [] as Pose[] };
    });
    let still = 0;
    for (let step = 0; step < fps * 6; step++) {
      for (let i = 0; i < substeps; i++) world.step();
      let moving = false;
      for (const { body, frames } of dice) {
        const p = body.translation(),
          q = body.rotation();
        frames.push({
          position: new Vector3(p.x, p.y, p.z),
          rotation: new Quaternion(q.x, q.y, q.z, q.w).normalize(),
        });
        const v = body.linvel(),
          a = body.angvel();
        if (Math.hypot(v.x, v.y, v.z, a.x, a.y, a.z) >= 0.045) moving = true;
      }
      still = moving ? 0 : still + 1;
      if (still >= 6) break;
    }
    return dice.map(({ frames, sides }) => {
      const { faces } = shapeOf(sides);
      const up = new Vector3(0, 1, 0).applyQuaternion(
        frames[frames.length - 1].rotation.clone().invert()
      );
      // A die touching the rail can lean slightly. Reject ambiguous edge balances.
      const face = faces.find((f) => f.normal.dot(up) > 0.98);
      if (!face || still < 6)
        throw new CockedDieError('Die did not settle flat. Roll again.');
      return { frames, value: face.value, sides };
    });
  } finally {
    world.free();
  }
}

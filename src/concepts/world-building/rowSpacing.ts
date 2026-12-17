import type { WorldTransform } from './types';

/** Project a measured local X/Z box onto a row. Both angles are Three.js
 * Y rotations; neither the authored blocker nor elevation affects spacing. */
export function projectedSpan(
  bounds: { width: number; depth: number },
  yaw: number,
  rowYaw: number
) {
  const { width, depth } = bounds;
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(depth) ||
    width <= 0 ||
    depth <= 0
  )
    throw new Error('Row spacing requires valid mesh bounds.');
  const angle = yaw - rowYaw;
  return Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * depth;
}

/** Rank along the existing row, not in selection order. Walk both ways from
 * the first pick, which can be anywhere along the line. */
export function spacedRow(
  points: WorldTransform[],
  distance: number,
  span?: (index: number, rowYaw: number) => number,
  direction?: { x: number; z: number }
) {
  if (!Number.isFinite(distance) || distance < 0 || (!span && distance === 0))
    throw new Error('Invalid row distance.');
  const anchor = points[0];
  const offsets = points.map((p) => ({ x: p.x - anchor.x, z: p.z - anchor.z }));
  const end =
    direction ??
    offsets.reduce((a, b) =>
      Math.hypot(a.x, a.z) >= Math.hypot(b.x, b.z) ? a : b
    );
  const length = Math.hypot(end.x, end.z);
  if (!length)
    throw new Error(
      'Move one prop away from the others to establish a row direction.'
    );
  const x = end.x / length,
    z = end.z / length;
  const yaw = Math.atan2(-z, x);
  const order = offsets
    .map((p, i) => ({
      i,
      along: p.x * x + p.z * z,
      half: (span?.(i, yaw) ?? 0) / 2,
    }))
    .sort((a, b) => a.along - b.along);
  const start = order.findIndex((entry) => entry.i === 0);
  const targets = [...points];
  for (const direction of [-1, 1]) {
    let travel = 0;
    for (
      let k = start + direction;
      k >= 0 && k < order.length;
      k += direction
    ) {
      const { i, half } = order[k];
      travel += direction * (distance + half + order[k - direction].half);
      targets[i] = {
        ...points[i],
        x: anchor.x + x * travel,
        z: anchor.z + z * travel,
      };
    }
  }
  return targets;
}

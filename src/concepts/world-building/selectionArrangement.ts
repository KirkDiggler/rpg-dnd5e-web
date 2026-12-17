import {
  cubeToWorld,
  HEX_SIZE,
  worldToCube,
} from '@/components/hex-grid/hexMath';
import {
  compositionGuideBounds,
  type MeasuredWorldPropBounds,
} from './placementGuides';
import { projectedSpan, spacedRow } from './rowSpacing';
import {
  entityById,
  rotatedAround,
  selectionClosure,
  selectionPivot,
  selectionPropIds,
  topLevelSelectedIds,
} from './sceneState';
import type { WorldScene, WorldTransform } from './types';

type Axis = 'x' | 'z';
export type RowDirection = 'current' | Axis | 'hex';
export type SelectionOperation =
  | { kind: 'match' | 'reset' | 'snap' }
  | { kind: 'align' | 'distribute'; axis: Axis }
  | { kind: 'row'; spacing: number; direction?: RowDirection }
  | {
      kind: 'space';
      mode: 'edge' | 'custom';
      distance: number;
      direction?: RowDirection;
    }
  | { kind: 'gap'; axis: Axis; gap: number };

export function orderedRoots(scene: WorldScene, ids: readonly string[]) {
  const roots = new Set(topLevelSelectedIds(scene, ids));
  return [...new Set(ids)]
    .filter((id) => roots.has(id))
    .map((id) => entityById(scene, id)!);
}

const center = (p: WorldTransform) =>
  cubeToWorld(worldToCube(p, HEX_SIZE), HEX_SIZE);

/** Choose the grid line closest to the row already on the map, not the
 * camera's screen axes. Signed ranks let the first pick be in the middle. */
function nearestHexLine(points: WorldTransform[]) {
  const anchor = points[0];
  const directions = [
    { x: 1, z: 0 },
    { x: 0, z: 1 },
    { x: -1, z: 1 },
  ];
  const lines = directions.map(({ x, z }) => {
    const step = cubeToWorld({ x, y: -x - z, z }, HEX_SIZE);
    const projection = points.map(
      (p) => (p.x - anchor.x) * step.x + (p.z - anchor.z) * step.z
    );
    return {
      x,
      z,
      projection,
      step,
      score: projection.reduce((sum, n) => sum + n * n, 0),
    };
  });
  return lines.sort((a, b) => b.score - a.score)[0];
}

function rowVector(
  points: WorldTransform[],
  direction: RowDirection = 'current'
) {
  switch (direction) {
    case 'current':
      return undefined;
    case 'x':
      return { x: 1, z: 0 };
    case 'z':
      return { x: 0, z: 1 };
    case 'hex':
      return nearestHexLine(points).step;
  }
}

function hexRow(
  points: WorldTransform[],
  spacing: number,
  direction: RowDirection = 'hex'
) {
  if (!Number.isSafeInteger(spacing) || spacing < 1)
    throw new Error('Use a positive whole number of hexes.');
  // Hex distance and snapping are independent. Only an explicit grid row
  // moves the anchor onto a center or constrains the line to a hex axis.
  if (direction !== 'hex')
    return spacedRow(
      points,
      spacing * Math.sqrt(3) * HEX_SIZE,
      undefined,
      rowVector(points, direction)
    );
  const origin = worldToCube(points[0], HEX_SIZE);
  const { x, z, projection } = nearestHexLine(points);
  const order = points
    .map((_, i) => i)
    .sort((a, b) => projection[a] - projection[b]);
  const start = order.indexOf(0);
  const targets = [...points];
  order.forEach((index, rank) => {
    const steps = (rank - start) * spacing;
    const q = origin.x + x * steps,
      r = origin.z + z * steps;
    targets[index] = {
      ...points[index],
      ...cubeToWorld({ x: q, y: -q - r, z: r }, HEX_SIZE),
    };
  });
  return targets;
}

/** Repeated rows are ordinary groups. Expand only a single flat group for
 * explicit row spacing; other operations still treat the group as rigid. */
export function rowMembers(scene: WorldScene, ids: readonly string[]) {
  if (ids.length !== 1 || scene.groups.some((g) => g.parentId === ids[0]))
    return [];
  return scene.items
    .filter((i) => i.parentId === ids[0] && !i.supportId)
    .map((i) => i.id);
}

export function arrangeSelection(
  scene: WorldScene,
  ids: readonly string[],
  op: SelectionOperation,
  measured: ReadonlyMap<string, MeasuredWorldPropBounds> = new Map()
): WorldScene {
  const roots = orderedRoots(scene, ids);
  if (!roots.length) return scene;
  if (
    (op.kind === 'row' || op.kind === 'space') &&
    roots.length === 1 &&
    roots[0].kind === 'group'
  ) {
    const group = roots[0];
    const members = rowMembers(scene, [group.id]);
    if (members.length < 2) return scene;
    const next = arrangeSelection(scene, members, op, measured);
    const pivot = selectionPivot(next, members)!;
    return {
      ...next,
      groups: next.groups.map((g) =>
        g.id === group.id
          ? { ...g, transform: { ...g.transform, x: pivot.x, z: pivot.z } }
          : g
      ),
    };
  }
  const points = roots.map((root) => root.transform);
  const anchor = points[0];
  const targets =
    op.kind === 'row'
      ? hexRow(points, op.spacing, op.direction)
      : op.kind === 'space'
        ? spacedRow(
            points,
            op.distance,
            op.mode === 'custom'
              ? undefined
              : (i, yaw) => {
                  const root = roots[i];
                  const measurement = measured.get(root.id);
                  if (
                    root.kind !== 'prop' ||
                    !measurement ||
                    measurement.assetRef !== root.assetRef
                  )
                    throw new Error(
                      'Edge spacing needs loaded mesh bounds for each prop. Select a single row or individual props.'
                    );
                  return projectedSpan(
                    measurement.bounds,
                    root.transform.rotationY,
                    yaw
                  );
                },
            rowVector(points, op.direction)
          )
        : points.map((p) => ({ ...p }));
  if (op.kind === 'snap') targets.forEach((p) => Object.assign(p, center(p)));
  if (op.kind === 'reset' || op.kind === 'match')
    for (const p of targets)
      p.rotationY = op.kind === 'reset' ? 0 : anchor.rotationY;
  if ('axis' in op) {
    const axis = op.axis;
    const order = points
      .map((_, i) => i)
      .sort((a, b) => points[a][axis] - points[b][axis]);
    if (op.kind === 'align') for (const p of targets) p[axis] = anchor[axis];
    if (op.kind === 'distribute' && order.length > 2) {
      const lo = points[order[0]][axis],
        hi = points[order[order.length - 1]][axis];
      order.slice(1, -1).forEach((i, k) => {
        targets[i][axis] = lo + ((hi - lo) * (k + 1)) / (order.length - 1);
      });
    }
    if (op.kind === 'gap') {
      if (!Number.isFinite(op.gap) || op.gap < 0)
        throw new Error('Use a non-negative edge gap.');
      const dimension = axis === 'x' ? 0 : 2;
      const edges = roots.map((root) => {
        const members = selectionPropIds(scene, [root.id]);
        const bounds = compositionGuideBounds(
          {
            ...scene,
            items: scene.items.filter((item) => members.has(item.id)),
          },
          measured
        );
        if (!bounds)
          throw new Error(
            'Edge spacing needs loaded mesh bounds for every selected object.'
          );
        const offset = bounds.center[dimension] - root.transform[axis],
          half = bounds.size[dimension] / 2;
        return { low: offset - half, high: offset + half };
      });
      for (const direction of [-1, 1]) {
        const near = direction === 1 ? 'low' : 'high',
          far = direction === 1 ? 'high' : 'low';
        for (
          let k = order.indexOf(0) + direction;
          k >= 0 && k < order.length;
          k += direction
        ) {
          const i = order[k],
            previous = order[k - direction];
          targets[i][axis] =
            targets[previous][axis] +
            edges[previous][far] +
            direction * op.gap -
            edges[i][near];
        }
      }
    }
  }
  // One plan against the original scene. Never move a shared descendant twice.
  const transforms = new Map<string, WorldTransform>();
  roots.forEach((root, i) => {
    const pivot = points[i],
      target = targets[i];
    for (const id of selectionClosure(scene, [root.id])) {
      if (transforms.has(id))
        throw new Error(
          'These selections share a supported item. Arrange them separately.'
        );
      if (id === root.id) {
        transforms.set(id, target);
        continue;
      }
      const original = entityById(scene, id)!.transform;
      const p =
        target.rotationY === pivot.rotationY
          ? original
          : rotatedAround(original, pivot, target.rotationY - pivot.rotationY);
      transforms.set(id, {
        ...p,
        x: p.x + (target.x - pivot.x),
        z: p.z + (target.z - pivot.z),
      });
    }
  });
  const update = <T extends { id: string; transform: WorldTransform }>(
    item: T
  ) => {
    const transform = transforms.get(item.id);
    return transform ? { ...item, transform } : item;
  };
  return {
    ...scene,
    items: scene.items.map(update),
    groups: scene.groups.map(update),
  };
}

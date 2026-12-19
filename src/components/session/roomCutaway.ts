import type { WallFogStretch } from '@/concepts/world-building/StructuralWallSurfaces';
import {
  coordToKey,
  cubeToWorld,
  getHexNeighbors,
  type CubeCoord,
} from '../hex-grid/hexMath';
import type { CellState } from './cellKnowledge';

type Point = { x: number; z: number };
interface Wall {
  id: string;
  start: Point;
  end: Point;
  stretches?: readonly WallFogStretch[];
}
interface Input {
  walls: Wall[];
  seat: CubeCoord;
  size: number;
  state: ReadonlyMap<string, CellState>;
  floor: { has(key: string): boolean };
}
type Span = { from: number; to: number };
export interface CutSection {
  normal: Point;
  spans: Span[];
}

function measure(wall: Wall) {
  const { start, end } = wall;
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  const x = (end.x - start.x) / length,
    z = (end.z - start.z) / length;
  const along = (p: Point) => (p.x - start.x) * x + (p.z - start.z) * z;
  const side = (p: Point) => (p.z - start.z) * x - (p.x - start.x) * z;
  return { wall, length, x, z, along, side, spans: [] as Span[] };
}
// A room boundary survives opening a door. This is deliberately not a pathfinder.
function crosses(
  l: ReturnType<typeof measure>,
  a: Point,
  b: Point,
  join: number
) {
  const u = l.side(a),
    v = l.side(b);
  if (u * v > 0 || u === v) return false;
  const t = l.along(a) + ((l.along(b) - l.along(a)) * u) / (u - v);
  return t >= -join && t <= l.length + join;
}
// A cell's projected width may straddle a partition even when its centre
// doesn't. Stop at the junction, including a small authored joint clearance.
function contact(
  l: ReturnType<typeof measure>,
  nearby: ReturnType<typeof measure>[],
  t: number,
  size: number,
  join: number
) {
  let from = Math.max(0, t - size),
    to = Math.min(l.length, t + size);
  for (const other of nearby) {
    if (other === l) continue;
    const slope = other.x * l.z - other.z * l.x;
    if (Math.abs(slope) < 1e-6) continue;
    const at = -other.side(l.wall.start) / slope;
    if (at <= from || at >= to) continue;
    const distance = other.along({
      x: l.wall.start.x + at * l.x,
      z: l.wall.start.z + at * l.z,
    });
    if (distance < -join || distance > other.length + join) continue;
    if (at < t) from = at;
    else to = at;
  }
  return { from, to };
}

function merge(spans: Span[]) {
  const out: Span[] = [];
  for (const s of spans.sort((a, b) => a.from - b.from)) {
    const prev = out.at(-1);
    if (prev && prev.to >= s.from) prev.to = Math.max(prev.to, s.to);
    else out.push(s);
  }
  return out;
}

/** Contact with the connected, currently seen floor is only a candidate. The
 * observer's fog stretches have the last word, including gaps on long walls. */
export function roomCutaway({ walls, seat, size, state, floor }: Input) {
  const result = new Map<string, CutSection>();
  const key = coordToKey(seat);
  if (!walls.length || state.get(key) !== 'seen' || !floor.has(key))
    return result;
  const lines = walls.map(measure).filter((l) => l.length > 0);
  const queue = [seat],
    visited = new Set([key]),
    origin = cubeToWorld(seat, size);
  // The gatehouse T joins end 0.25 units short of the facade's centreline.
  const join = 0.35 * size;
  for (const here of queue) {
    const a = cubeToWorld(here, size);
    const nearby = lines.filter(
      (l) =>
        Math.abs(l.side(a)) <= size * 2.35 &&
        l.along(a) >= -2.35 * size &&
        l.along(a) <= l.length + 2.35 * size
    );
    for (const l of nearby) {
      const t = l.along(a);
      if (t < 0 || t > l.length || l.side(a) * l.side(origin) <= 0) continue;
      const foot = { x: l.wall.start.x + t * l.x, z: l.wall.start.z + t * l.z };
      if (nearby.some((other) => other !== l && crosses(other, a, foot, 0)))
        continue;
      l.spans.push(contact(l, nearby, t, size, join));
    }
    for (const next of getHexNeighbors(here)) {
      const k = coordToKey(next);
      if (visited.has(k) || state.get(k) !== 'seen' || !floor.has(k)) continue;
      const b = cubeToWorld(next, size);
      if (nearby.some((l) => crosses(l, a, b, join))) continue;
      visited.add(k);
      queue.push(next);
    }
  }
  for (const l of lines) {
    const stretches = l.wall.stretches?.filter((s) => s.state === 'seen');
    const spans = merge(l.spans).flatMap((s) =>
      stretches
        ? stretches
            .map((f) => ({
              from: Math.max(s.from, f.from * l.length),
              to: Math.min(s.to, f.to * l.length),
            }))
            .filter((r) => r.to > r.from)
        : [s]
    );
    const sign = Math.sign(l.side(origin));
    // Bound the shader's uniform array on fragmented visibility. Never join
    // across missing knowledge to meet the budget: keep this wall intact.
    if (spans.length && spans.length <= 16 && sign)
      result.set(l.wall.id, {
        spans,
        normal: { x: -l.z * sign, z: l.x * sign },
      });
  }
  return result;
}

/** Both vectors face into the room when this wall is in front. Hysteresis
 * avoids toggling on every small movement parallel to a wall. */
export function nearSide(
  { normal }: CutSection,
  view: Point,
  previous: boolean
) {
  const horizontal = Math.hypot(view.x, view.z);
  return (
    horizontal > 1e-6 &&
    view.x * normal.x + view.z * normal.z >
      horizontal * (previous ? 0.035 : 0.095)
  );
}

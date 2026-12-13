import { useId, useMemo } from 'react';
import { HEX_SIZE } from '../../components/hex-grid/hexMath';
import type { RoomHexCell } from '../world-building/roomDraft';

const halfWidth = (Math.sqrt(3) * HEX_SIZE) / 2;
const width = 2 * halfWidth;
const ink = '#2d414e';

// Pointy hexes in integer half-widths and half-radii. Each corner starts
// the edge facing (dq, dr). Shared vertices match exactly even below zero.
const sides = [
  [1, -1, 1, -1],
  [0, -2, 0, -1],
  [-1, -1, -1, 0],
  [-1, 1, -1, 1],
  [0, 2, 0, 1],
  [1, 1, 1, 0],
] as const;

function silhouette(cells: readonly RoomHexCell[]): string {
  const rows = new Map<number, Set<number>>();
  for (const { q, r } of cells) {
    let row = rows.get(r);
    if (!row) {
      row = new Set();
      rows.set(r, row);
    }
    row.add(q);
  }
  // At a hex vertex only three cells meet. If the vertex is on the
  // boundary, exactly one exposed edge enters it and one leaves it.
  const next = new Map<string, string>();
  for (const { q, r } of cells) {
    const corner = (i: number) => {
      const [x, z] = sides[i % 6]!;
      return `${(2 * q + r + x) * halfWidth},${((3 * r + z) * HEX_SIZE) / 2}`;
    };
    for (const [i, [, , dq, dr]] of sides.entries()) {
      if (!rows.get(r + dr)?.has(q + dq)) next.set(corner(i), corner(i + 1));
    }
  }
  const rings: string[] = [];
  for (const first of next.keys()) {
    const points: string[] = [];
    let point = first;
    do {
      points.push(point);
      const end = next.get(point);
      if (!end) throw new Error('Open Layout grid boundary');
      next.delete(point);
      point = end;
    } while (point !== first);
    rings.push(`M${points.join(' ')}Z`);
  }
  return rings.join('');
}

/** One two-row tile in world space. The two vertical strokes on the
 * tile seam each contribute half a line. Only line width follows zoom. */
const tile = `M${halfWidth} 0V${HEX_SIZE / 2}L0 ${HEX_SIZE}V${2 * HEX_SIZE}L${halfWidth} ${2.5 * HEX_SIZE}V${3 * HEX_SIZE} M${halfWidth} ${HEX_SIZE / 2}L${width} ${HEX_SIZE}V${2 * HEX_SIZE}L${halfWidth} ${2.5 * HEX_SIZE}`;

export function LayoutGrid({
  cells,
  committed,
  scale,
}: {
  cells: readonly RoomHexCell[];
  committed: ReadonlySet<string>;
  scale: number;
}): React.JSX.Element {
  const id = useId();
  const workspace = useMemo(() => silhouette(cells), [cells]);
  const floor = useMemo(
    () => silhouette(cells.filter(({ q, r }) => committed.has(`${q},${r}`))),
    [cells, committed]
  );
  return (
    <>
      <defs>
        <pattern
          id={id}
          patternUnits="userSpaceOnUse"
          width={width}
          height={3 * HEX_SIZE}
        >
          <path d={tile} stroke={ink} strokeWidth={1 / scale} fill="none" />
        </pattern>
      </defs>
      <path
        data-grid="workspace"
        d={workspace}
        fillRule="evenodd"
        fill="#182633"
      />
      <path data-grid="floor" d={floor} fillRule="evenodd" fill="#44687a" />
      <path
        d={workspace}
        fillRule="evenodd"
        fill={`url(#${id})`}
        stroke={ink}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

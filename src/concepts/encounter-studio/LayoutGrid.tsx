import { useId, useMemo, type ReactNode } from 'react';
import { HEX_SIZE } from '../../components/hex-grid/hexMath';
import type { RoomHexCell } from '../world-building/roomDraft';
import { silhouette } from './layoutSilhouette';

const halfWidth = (Math.sqrt(3) * HEX_SIZE) / 2;
const width = 2 * halfWidth;
const ink = '#2d414e';

/** One two-row tile in world space. The two vertical strokes on the
 * tile seam each contribute half a line. Only line width follows zoom. */
const tile = `M${halfWidth} 0V${HEX_SIZE / 2}L0 ${HEX_SIZE}V${2 * HEX_SIZE}L${halfWidth} ${2.5 * HEX_SIZE}V${3 * HEX_SIZE} M${halfWidth} ${HEX_SIZE / 2}L${width} ${HEX_SIZE}V${2 * HEX_SIZE}L${halfWidth} ${2.5 * HEX_SIZE}`;

export function LayoutGrid({
  cells,
  committed,
  scale,
  children,
}: {
  cells: readonly RoomHexCell[];
  committed: ReadonlySet<string>;
  scale: number;
  children?: ReactNode;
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
      {children}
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

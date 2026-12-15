import type { GroundCatalogSnapshot } from '@/rendering/groundCatalog';
import { useId, useMemo, useState } from 'react';
import {
  groundTilesFromRegions,
  hasGroundAppearance,
} from '../world-building/regionGroundTiles';
import type { RoomHexCell, RoomRegion } from '../world-building/roomDraft';
import { silhouette } from './layoutSilhouette';

/** World-anchored texture feedback for the same cell assignments the 3D view uses. */
export function LayoutGroundOverlay({
  cells,
  regions,
  catalog,
}: {
  cells: readonly RoomHexCell[];
  regions: readonly RoomRegion[];
  catalog?: GroundCatalogSnapshot;
}): React.JSX.Element {
  const namespace = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [failedImages, setFailedImages] = useState<ReadonlySet<string>>(
    new Set()
  );
  // Coverage changes with the document, not with the camera or image status.
  const surfaces = useMemo(() => {
    if (!hasGroundAppearance(regions)) return [];
    const assignments = new Map(
      groundTilesFromRegions(regions).map(({ cell, ref }) => [
        `${cell.x},${cell.z}`,
        ref,
      ])
    );
    const byMaterial = new Map<string, RoomHexCell[]>();
    for (const cell of cells) {
      const ref = assignments.get(`${cell.q},${cell.r}`);
      if (ref === undefined) continue;
      const group = byMaterial.get(ref) ?? [];
      group.push(cell);
      byMaterial.set(ref, group);
    }
    return Array.from(byMaterial, ([ref, group]) => ({
      ref,
      d: silhouette(group),
    }));
  }, [regions, cells]);
  if (surfaces.length === 0)
    return <g aria-label="Ground appearances" pointerEvents="none" />;
  const styles = catalog?.status === 'ready' ? catalog.catalog.styles : [];
  const indexed = new Map(
    styles.map((style, index) => [
      style.ref,
      { style, id: `ground-${namespace}-${index}` },
    ])
  );
  return (
    <g aria-label="Ground appearances" pointerEvents="none">
      <defs>
        {styles.map((style, index) => (
          <pattern
            key={style.ref}
            id={`ground-${namespace}-${index}`}
            patternUnits="userSpaceOnUse"
            x={0}
            y={0}
            width={style.worldUnitsPerRepeat}
            height={style.worldUnitsPerRepeat}
          >
            <image
              href={`/models/synty/${style.diffuse}`}
              x={0}
              y={0}
              width={style.worldUnitsPerRepeat}
              height={style.worldUnitsPerRepeat}
              preserveAspectRatio="none"
              transform={`translate(0 ${style.worldUnitsPerRepeat}) scale(1 -1)`}
              onError={() =>
                setFailedImages((old) => new Set([...old, style.sha256]))
              }
            />
          </pattern>
        ))}
      </defs>
      {surfaces.map(({ ref, d }) => {
        const resource = indexed.get(ref);
        const available = resource && !failedImages.has(resource.style.sha256);
        return (
          <path
            key={ref}
            d={d}
            fillRule="evenodd"
            data-ground-ref={ref}
            data-ground-error={!available || undefined}
            fill={available ? `url(#${resource.id})` : '#d850a0'}
          >
            <title>
              {available
                ? resource.style.displayName
                : `Ground appearance unavailable: ${ref}`}
            </title>
          </path>
        );
      })}
    </g>
  );
}

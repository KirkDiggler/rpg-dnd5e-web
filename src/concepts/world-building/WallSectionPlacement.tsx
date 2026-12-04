import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import { Html } from '@react-three/drei';
import { useState, type ReactNode } from 'react';
import type { StudioWallEditing } from '../encounter-studio/studioSession';
import {
  wallDirectionYaw,
  wallLength,
  wallMidpoint,
} from './structuralWallEditing';
import type { StructuralWall } from './structuralWalls';
import { doorAlongWall } from './studioDoorEditing';
import type { WorldPoint } from './types';
import { addWallSection } from './wallSectionEditing';
export interface SectionPlacement {
  ref: string;
  editing: Pick<StudioWallEditing, 'select' | 'edit' | 'reportRefusal'>;
}
/** Hit-test the authored wall, not its displayed replacement. Both hover and click use the same static fitter. */
export function WallSectionPlacement({
  walls,
  placement,
  children,
}: {
  walls: readonly StructuralWall[];
  placement: SectionPlacement;
  children: (preview: StructuralWall | null) => ReactNode;
}) {
  const [hover, setHover] = useState<{
    source: StructuralWall;
    preview: StructuralWall | null;
    error?: string;
    point: WorldPoint;
  } | null>(null);
  const fit = (wall: StructuralWall, point: WorldPoint, id: string) =>
    addWallSection(wall, {
      id,
      assetRef: placement.ref,
      position: doorAlongWall(wall, point),
    });
  const current = hover && walls.includes(hover.source) ? hover : null;
  return (
    <>
      {children(current?.preview ?? null)}
      {current?.error && (
        <Html
          position={[
            current.point.x,
            DUNGEON_SURFACE_Y + current.source.appearance.height,
            current.point.z,
          ]}
          style={{ pointerEvents: 'none' }}
        >
          <span role="status">{current.error}</span>
        </Html>
      )}
      {walls.map((w) => {
        const p = wallMidpoint(w);
        return (
          <mesh
            key={w.id}
            name={`section-hit-${w.id}`}
            position={[
              p.x,
              DUNGEON_SURFACE_Y +
                w.appearance.elevation +
                w.appearance.height / 2,
              p.z,
            ]}
            rotation={[0, wallDirectionYaw(w), 0]}
            onPointerMove={(e) => {
              if (e.buttons) return;
              e.stopPropagation();
              const point = { x: e.point.x, z: e.point.z };
              try {
                setHover({
                  source: w,
                  point,
                  preview: fit(w, point, 'preview-section'),
                });
              } catch (error) {
                setHover({
                  source: w,
                  point,
                  preview: null,
                  error: error instanceof Error ? error.message : String(error),
                });
              }
            }}
            onPointerOut={() => setHover(null)}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              try {
                const next = fit(w, e.point, `section-${crypto.randomUUID()}`);
                if (placement.editing.select(w.id))
                  placement.editing.edit(next);
                setHover(null);
              } catch (error) {
                placement.editing.reportRefusal(
                  error instanceof Error ? error.message : String(error)
                );
              }
            }}
          >
            <boxGeometry
              args={[
                wallLength(w),
                w.appearance.height,
                w.appearance.thickness,
              ]}
            />
            <meshBasicMaterial
              transparent
              opacity={0}
              depthWrite={false}
              colorWrite={false}
            />
          </mesh>
        );
      })}
    </>
  );
}

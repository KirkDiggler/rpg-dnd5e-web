import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import { Html } from '@react-three/drei';
import { Suspense } from 'react';
import type { WorldBuildingCatalogEntry } from './catalog';
import type { WorldProp, WorldTransform } from './types';
import { WorldPropModel } from './WorldPropModel';

export function RepeatPlacementCount({ count }: { count: number }) {
  return (
    <output className="wb-repeat-preview-count" aria-live="polite">
      {count} {count === 1 ? 'piece' : 'pieces'}
    </output>
  );
}

export function RepeatPlacementPreview({
  entry,
  transforms,
  materialOverrides,
}: {
  materialOverrides?: WorldProp['materialOverrides'];
  entry: WorldBuildingCatalogEntry;
  transforms: readonly WorldTransform[];
}) {
  if (transforms.length === 0) return null;
  const last = transforms[transforms.length - 1]!;
  const dimensions =
    entry.source === 'generated' ? entry.asset.boundsMeters : undefined;
  return (
    <group
      name="repeat-placement-preview"
      userData={{ count: transforms.length }}
    >
      {transforms.map((transform, index) => (
        <group key={index} name={`repeat-preview-copy-${index}`}>
          <Suspense fallback={null}>
            <ErrorBoundary fallback={null}>
              <WorldPropModel
                entry={entry}
                materialOverrides={materialOverrides}
                position={[transform.x, transform.y, transform.z]}
                rotationY={transform.rotationY}
              />
            </ErrorBoundary>
          </Suspense>
          <mesh
            position={[transform.x, DUNGEON_SURFACE_Y + 0.04, transform.z]}
            rotation={[-Math.PI / 2, 0, transform.rotationY]}
            raycast={() => null}
          >
            <planeGeometry args={[dimensions?.[0] ?? 1, 0.08]} />
            <meshBasicMaterial
              color="#67e8f9"
              transparent
              opacity={0.85}
              depthTest={false}
            />
          </mesh>
        </group>
      ))}
      <Html
        position={[
          last.x,
          DUNGEON_SURFACE_Y + (dimensions?.[1] ?? 1) + 0.25,
          last.z,
        ]}
        center
      >
        <RepeatPlacementCount count={transforms.length} />
      </Html>
    </group>
  );
}

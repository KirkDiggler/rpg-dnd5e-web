import type {
  Position,
  SightArea,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { Billboard, Text } from '@react-three/drei';
import { Suspense, useMemo } from 'react';
import { createHexShape } from '../hex-grid/hexGeometry';
import { cubeToWorld } from '../hex-grid/hexMath';
import { NON_INTERACTIVE_FOOTPRINT_RAYCAST } from './AreaFootprintPreview';
import { positionToCube } from './positionBridge';

const AREA_Y = 0.24;
const AREA_COLOR = '#94a3b8';
const AREA_OPACITY = 0.5;

function AreaMaterial() {
  return (
    <meshBasicMaterial
      color={AREA_COLOR}
      transparent
      opacity={AREA_OPACITY}
      depthWrite={false}
    />
  );
}

function AreaLabel({ name }: { name: string }) {
  return (
    <Billboard position={[0, 0.9, 0]}>
      <Suspense fallback={null}>
        <Text
          fontSize={0.42}
          color="white"
          outlineColor="#1e293b"
          outlineWidth={0.04}
          raycast={NON_INTERACTIVE_FOOTPRINT_RAYCAST}
        >
          {name || 'Fog'}
        </Text>
      </Suspense>
    </Billboard>
  );
}

/**
 * An area the server sends as its cells (a Fog Cloud: rpg-project#1859):
 * each listed cell is filled with the same tint the radius disc uses, and
 * the name floats over the FIRST listed cell. The client neither derives a
 * centre from the cells nor fills between them: it draws exactly the cells.
 */
function CellArea({
  area,
  cells,
  hexSize,
}: {
  area: SightArea;
  cells: readonly Position[];
  hexSize: number;
}) {
  const shape = useMemo(() => createHexShape(hexSize, 1), [hexSize]);
  const label = cubeToWorld(positionToCube(cells[0]!), hexSize);
  return (
    <group name={`sight-area-${area.id}`}>
      {cells.map((cell, index) => {
        const at = cubeToWorld(positionToCube(cell), hexSize);
        return (
          <mesh
            key={`${cell.x}:${cell.y}:${index}`}
            name={`sight-area-${area.id}-cell`}
            position={[at.x, AREA_Y, at.z]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={NON_INTERACTIVE_FOOTPRINT_RAYCAST}
          >
            <shapeGeometry args={[shape]} />
            <AreaMaterial />
          </mesh>
        );
      })}
      <group position={[label.x, AREA_Y, label.z]}>
        <AreaLabel name={area.name} />
      </group>
    </group>
  );
}

/** Temporary art for the provider's current, member-local sight volumes. */
export function SightAreaOverlay({
  areas,
  hexSize,
}: {
  areas: readonly SightArea[];
  hexSize: number;
}) {
  return (
    <group name="sight-areas">
      {areas.map((area) => {
        // The cells, when the server lists them, are the area.
        const cells = area.cells ?? [];
        if (cells.length > 0)
          return (
            <CellArea
              key={area.id}
              area={area}
              cells={cells}
              hexSize={hexSize}
            />
          );
        if (
          !area.center ||
          !Number.isFinite(area.radiusFeet) ||
          area.radiusFeet <= 0
        )
          return null;
        const center = cubeToWorld(positionToCube(area.center), hexSize);
        return (
          <group
            key={area.id}
            name={`sight-area-${area.id}`}
            position={[center.x, AREA_Y, center.z]}
          >
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              raycast={NON_INTERACTIVE_FOOTPRINT_RAYCAST}
            >
              <circleGeometry
                args={[(area.radiusFeet * Math.sqrt(3) * hexSize) / 5, 48]}
              />
              <AreaMaterial />
            </mesh>
            <AreaLabel name={area.name} />
          </group>
        );
      })}
    </group>
  );
}

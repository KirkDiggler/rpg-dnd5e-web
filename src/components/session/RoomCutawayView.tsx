import { useDialValues } from '@/feel/dialStore';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import { WallCutBinding, createWallCut } from '@/rendering/wallCutawayMaterial';
import { useFrame } from '@react-three/fiber';
import {
  createContext,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import * as THREE from 'three';
import type { CubeCoord } from '../hex-grid/hexMath';
import type { Scene3D } from './atlasToScene3D';
import { nearSide, roomCutaway, type CutSection } from './roomCutaway';
import type { StructuralWallRenderUnit } from './structuralLayout';

const Sections = createContext<ReadonlyMap<string, CutSection> | null>(null);
export function RoomCutawayView({
  scene,
  seat,
  size,
  children,
}: {
  scene: Scene3D;
  seat: CubeCoord;
  size: number;
  children: ReactNode;
}) {
  const {
    structuralWalls,
    structuralWallStretches,
    rememberedStructuralWallIds,
    floorTiles,
    cellKnowledge,
  } = scene;
  const { x, y, z } = seat;
  const sections = useMemo(() => {
    if (!cellKnowledge || !structuralWalls?.length) return null;
    return roomCutaway({
      seat: { x, y, z },
      size,
      floor: floorTiles,
      state: cellKnowledge.state,
      walls: structuralWalls.map(({ id, surface }) => ({
        id,
        ...surface.line,
        stretches: rememberedStructuralWallIds?.has(id)
          ? []
          : structuralWallStretches?.get(id),
      })),
    });
  }, [
    cellKnowledge,
    structuralWalls,
    structuralWallStretches,
    rememberedStructuralWallIds,
    floorTiles,
    x,
    y,
    z,
    size,
  ]);
  return <Sections.Provider value={sections}>{children}</Sections.Provider>;
}

type Unit = StructuralWallRenderUnit;
/** Keep the wall and its model mounted when it ceases to border this room.
 * Never wrap doors, fallback diagnostics, or the editor in this treatment. */
export function RoomWall({
  unit,
  children,
}: {
  unit: Unit;
  children: ReactNode;
}) {
  const section = useContext(Sections)?.get(unit.id);
  const { start, end } = unit.surface.line;
  // The same stretch can survive many fresh observer snapshots. Key by value
  // to avoid retiring the materials on each step inside the same room.
  const ranges = JSON.stringify(section?.spans);
  const binding = useMemo(
    () =>
      ranges
        ? createWallCut(
            { start: { x: start.x, z: start.z }, end: { x: end.x, z: end.z } },
            JSON.parse(ranges)
          )
        : null,
    [ranges, start.x, start.z, end.x, end.z]
  );
  return (
    <WallCutBinding.Provider value={binding}>
      {children}
      {section && binding && (
        <WallTrace unit={unit} section={section} binding={binding} />
      )}
    </WallCutBinding.Provider>
  );
}

function WallTrace({
  unit,
  section,
  binding,
}: {
  unit: Unit;
  section: CutSection;
  binding: ReturnType<typeof createWallCut>;
}) {
  const values = useDialValues();
  const { height, elevation } = unit.surface.appearance;
  const base = DUNGEON_SURFACE_Y + elevation;
  const positions = useMemo(() => {
    const { axis, spans } = binding;
    const points: number[] = [];
    const point = (d: number, y: number) => [
      axis.z + d * axis.x,
      y,
      axis.w + d * axis.y,
    ];
    for (let i = 0; i < spans.length; i += 2) {
      const a = point(spans[i], base),
        b = point(spans[i + 1], base),
        c = point(spans[i + 1], base + height),
        d = point(spans[i], base + height);
      points.push(...a, ...b, ...b, ...c, ...c, ...d, ...d, ...a);
    }
    return new Float32Array(points);
  }, [binding, base, height]);
  const line =
    useRef<THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>>(
      null
    );
  const motion = useRef({ near: false, amount: 0, view: new THREE.Vector3() });
  useFrame(({ camera, invalidate }, dt) => {
    const state = motion.current;
    const mode = values.wallCut;
    state.near =
      mode !== 'off' &&
      nearSide(section, camera.getWorldDirection(state.view), state.near);
    const duration = Number(values.wallTransition);
    const step = duration > 0 ? Math.min(0.05, dt) / duration : 1;
    state.amount = THREE.MathUtils.clamp(
      state.amount + (state.near ? step : -step),
      0,
      1
    );
    binding.limits.set(
      base + (mode === 'outline' ? -0.08 : Number(values.wallFoundation)),
      1 - state.amount * (1 - Number(values.wallOpacity))
    );
    if (line.current) {
      line.current.visible = mode !== 'foundation' && state.amount > 0;
      line.current.material.opacity = state.amount * Number(values.wallOutline);
    }
    if (state.amount !== Number(state.near)) invalidate();
  });
  return (
    <lineSegments
      name={`room-outline-${unit.id}`}
      ref={line}
      raycast={() => {}}
    >
      <bufferGeometry key={positions.join(',')}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        transparent
        depthWrite={false}
        color={0xffdba2}
        toneMapped={false}
      />
    </lineSegments>
  );
}

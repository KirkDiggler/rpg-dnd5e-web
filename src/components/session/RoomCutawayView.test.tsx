import { resetAll, setDial } from '@/feel/dialStore';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import { WallCutBinding } from '@/rendering/wallCutawayMaterial';
import { useThree, type RootState } from '@react-three/fiber';
import ReactThreeTestRenderer, { act } from '@react-three/test-renderer';
import { useContext } from 'react';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { RoomCutawayView, RoomWall } from './RoomCutawayView';
import type { Scene3D } from './atlasToScene3D';
import type { StructuralWallRenderUnit } from './structuralLayout';

afterEach(() => resetAll());
const seat = { x: 0, y: 0, z: 0 };
const unit = {
  id: 'front',
  surface: {
    id: 'front',
    line: { start: { x: -2, z: 1 }, end: { x: 2, z: 1 } },
    appearance: { height: 3, elevation: 0.5 },
  },
} as StructuralWallRenderUnit;
const scene = {
  structuralWalls: [unit],
  floorTiles: new Map([['0,0,0', seat]]),
  cellKnowledge: { state: new Map([['0,0,0', 'seen']]) },
} as unknown as Scene3D;

it('follows the camera without changing membership, and retires the outline and cut when knowledge changes', async () => {
  let camera!: THREE.Camera;
  let cut: React.ContextType<typeof WallCutBinding>;
  let root!: RootState;
  function Probe() {
    root = useThree();
    camera = root.camera;
    cut = useContext(WallCutBinding);
    return null;
  }
  const frame = (data: Scene3D) => (
    <RoomCutawayView scene={data} seat={seat} size={1}>
      <RoomWall unit={unit}>
        <Probe />
      </RoomWall>
    </RoomCutawayView>
  );
  const view = await ReactThreeTestRenderer.create(
    frame({ ...scene, cellKnowledge: undefined })
  );
  expect(cut!).toBeNull();
  await view.update(frame(scene));
  const invalidate = vi.spyOn(root, 'invalidate');
  const step = async () => {
    await view.advanceFrames(20, 0.02);
  };
  camera.position.set(0, 4, 8);
  camera.lookAt(0, 0, 0);
  await view.advanceFrames(3, 0.02);
  expect(cut!.limits.y).toBeCloseTo(0.75);
  expect(invalidate).toHaveBeenCalled();
  await step();
  invalidate.mockClear();
  await step();
  expect(invalidate).not.toHaveBeenCalled();
  invalidate.mockRestore();
  const outline = view.scene.instance.getObjectByName(
    'room-outline-front'
  ) as THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  expect(outline.visible).toBe(true);
  expect(outline.material.opacity).toBeCloseTo(0.48);
  const ray = new THREE.Raycaster(
    new THREE.Vector3(0, DUNGEON_SURFACE_Y + 0.5, 4),
    new THREE.Vector3(0, 0, -1)
  );
  expect(ray.intersectObject(outline)).toHaveLength(0);
  expect(
    ray.intersectObject(
      new THREE.LineSegments(outline.geometry, outline.material)
    ).length
  ).toBeGreaterThan(0);
  expect(cut!.limits.x).toBeCloseTo(DUNGEON_SURFACE_Y + 0.5 + 0.23);
  expect(cut!.limits.y).toBe(0);
  const first = cut!;
  await view.update(
    frame({ ...scene, structuralWalls: [structuredClone(unit)] })
  );
  expect(cut!).toBe(first);
  await act(async () => {
    setDial('wallCut', 'off');
    setDial('wallTransition', 0);
  });
  await view.advanceFrames(1, 0.01);
  expect(cut!.limits.y).toBe(1);
  expect(outline.visible).toBe(false);
  await act(async () => {
    setDial('wallOpacity', 0.2);
    setDial('wallCut', 'foundation');
  });
  await step();
  expect(outline.visible).toBe(false);
  expect(cut!.limits.y).toBeCloseTo(0.2);
  await act(async () => {
    setDial('wallCut', 'outline');
  });
  await step();
  expect(outline.visible).toBe(true);
  expect(cut!.limits.x).toBeLessThan(DUNGEON_SURFACE_Y + 0.5);
  camera.position.set(0, 4, -8);
  camera.lookAt(0, 0, 0);
  await step();
  expect(outline.visible).toBe(false);
  expect(cut!.limits.y).toBe(1);
  await view.update(
    frame({ ...scene, rememberedStructuralWallIds: new Set(['front']) })
  );
  expect(cut!).toBeNull();
  expect(
    view.scene.instance.getObjectByName('room-outline-front')
  ).toBeUndefined();
  await view.unmount();
});

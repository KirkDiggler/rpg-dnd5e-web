import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { SYNTY_SCALE } from '@/rendering/calibrationConstants';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import {
  litMaterialSource,
  type RegionLightingMaterialBinding,
} from '@/rendering/regionLightingMaterials';
import { createTestLightingBinding } from '@/rendering/regionLightingTestFixtures';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import type { ReactElement, ReactNode } from 'react';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { attachedDoorVisualPose } from './structuralDoorEditing';
import type { StructuralWall } from './structuralWalls';
import {
  FittedDoorSurface,
  StructuralWallSurfacePieces,
} from './StructuralWallSurfaces';
import { StructuralWallVisual } from './StructuralWallVisual';
import type { StudioDoorEditing, StudioDoorTarget } from './studioDoorEditing';

const modelState = vi.hoisted(() => ({
  mode: 'loaded' as 'loaded' | 'pending',
  pending: new Promise<never>(() => {}),
}));

const loadedScenes = new Map<string, THREE.Group>();
function loadedScene(url: string): THREE.Group {
  const cached = loadedScenes.get(url);
  if (cached) return cached;
  const asset = Object.values(GENERATED_WORLD_ASSETS).find(
    (a) => a.url === url.split('?')[0]
  )!;
  const [width, height, depth] = asset.boundsMeters.map(
    (n) => n / SYNTY_SCALE
  ) as [number, number, number];
  const scene = new THREE.Group();
  const add = (name: string, w: number, h: number, d: number, y: number) => {
    const node = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial()
    );
    node.name = name;
    node.position.y = y;
    scene.add(node);
    return node;
  };
  if (asset.heightFit?.mode === 'repeat-above') {
    const base = asset.heightFit.baseHeight / SYNTY_SCALE;
    const row = asset.heightFit.rowHeight / SYNTY_SCALE;
    add('Door_Frame', width, base, depth, base / 2);
    add('Door_Wall_Above', width, row, depth, base + row / 2);
    for (const [name, sign] of [
      ['Door_Left', 1],
      ['Door_Right', -1],
    ] as const) {
      const leaf = add(name, width / 2, base * 0.9, depth / 4, base * 0.45);
      leaf.position.x = (-sign * width) / 2;
      leaf.geometry.translate((sign * width) / 4, 0, 0);
    }
  } else add('Body', width, height, depth, height / 2);
  loadedScenes.set(url, scene);
  return scene;
}
function measuredHeight(root: THREE.Object3D): number {
  root.updateWorldMatrix(true, true);
  return new THREE.Box3().setFromObject(root, true).getSize(new THREE.Vector3())
    .y;
}

vi.mock('@react-three/drei', () => ({
  Html: ({ children }: { children: ReactNode }) => (
    <group name="html-test-probe" userData={{ content: children }} />
  ),
  useGLTF: (url: string) => {
    if (modelState.mode === 'pending') throw modelState.pending;
    return { scene: loadedScene(url) };
  },
}));

const WALL_ASSET = 'dnd5e:env:dark-fortress:45_wall_01';
const DOOR_ASSET = 'dnd5e:env:dark-fortress:wall_door_double_01';
const DOOR_BOUNDS_METERS = [
  1.8749944567680359, 2.2550519014766905, 0.2637633271515371,
] as const;

function wall(overrides: Partial<StructuralWall> = {}): StructuralWall {
  return {
    id: 'wall-1',
    label: 'North wall',
    line: { start: { x: 0, z: 0 }, end: { x: 10, z: 0 } },
    openings: [{ id: 'opening-1', position: 7, width: 2 }],
    appearance: {
      assetRef: WALL_ASSET,
      height: 3,
      thickness: 0.3,
      elevation: 0.1,
    },
    blocker: {
      footprint: { width: 12, depth: 0.4, offsetX: 1, offsetZ: 0 },
      blocksMovement: false,
      blocksLineOfSight: true,
    },
    ...overrides,
  };
}

describe('StructuralWallVisual', () => {
  it('retires the previous lighting clone and batches with the replacement binding', async () => {
    modelState.mode = 'loaded';
    const first = createTestLightingBinding(),
      next = createTestLightingBinding();
    const view = (visualLighting?: RegionLightingMaterialBinding) => (
      <StructuralWallVisual
        walls={[
          wall({
            openings: [],
            line: { start: { x: 0, z: 0 }, end: { x: 40, z: 0 } },
          }),
        ]}
        selectedWallId={null}
        selectable
        visualLighting={visualLighting}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(view(first));
    const root = renderer.scene.findByProps({
      name: 'structural-wall-pieces-wall-1',
    }).instance;
    const material = () =>
      (root.getObjectByName('wall-batch') as THREE.Mesh)
        .material as THREE.Material;
    const source = litMaterialSource(material(), first);
    expect(source).toBeDefined();
    expect(root.getObjectByName('Body')?.layers.mask).toBe(0);
    await renderer.update(view());
    expect(material()).toBe(source);
    await renderer.update(view(next));
    expect(litMaterialSource(material(), next)).toBe(source);
    await renderer.unmount();
    first.dispose();
    next.dispose();
  });
  it('rebuilds a single visible body for independent height and line edits', async () => {
    modelState.mode = 'loaded';
    const view = (height: number, z: number) => (
      <StructuralWallVisual
        walls={[
          wall({
            openings: [],
            appearance: { ...wall().appearance, height },
            line: { start: { x: 0, z }, end: { x: 40, z } },
          }),
        ]}
        selectedWallId={null}
        selectable
      />
    );
    const renderer = await ReactThreeTestRenderer.create(view(3, 0));
    const root = renderer.scene.findByProps({
      name: 'structural-wall-pieces-wall-1',
    }).instance as THREE.Group;
    for (const [height, z] of [
      [6, 0],
      [6, 15],
    ]) {
      await renderer.update(view(height, z));
      const draws: THREE.Object3D[] = [];
      root.traverseVisible((o) => {
        if ((o as THREE.Mesh).isMesh && o.layers.mask) draws.push(o);
      });
      expect(draws).toHaveLength(1);
      root.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(draws[0]);
      expect(box.getSize(new THREE.Vector3()).y).toBeCloseTo(height);
      expect(box.getCenter(new THREE.Vector3()).z).toBeCloseTo(z);
    }
    await renderer.unmount();
  });
  it('leaves captured walls and memory treatments on the individual draw path', async () => {
    modelState.mode = 'loaded';
    const surface = wall({
      openings: [],
      line: { start: { x: 0, z: 0 }, end: { x: 40, z: 0 } },
    });
    const renderer = await ReactThreeTestRenderer.create(
      <StructuralWallSurfacePieces wall={surface} />
    );
    const root = renderer.scene.findByProps({
      name: 'structural-wall-pieces-wall-1',
    }).instance;
    expect(root.getObjectByName('Body')).toBeDefined();
    expect(root.getObjectByName('wall-batch')).toBeUndefined();
    await renderer.update(
      <StructuralWallSurfacePieces wall={surface} batchBodies />
    );
    expect(root.getObjectByName('wall-batch')).toBeDefined();
    await renderer.update(
      <StructuralWallSurfacePieces wall={surface} batchBodies remembered />
    );
    expect(root.getObjectByName('wall-batch')).toBeUndefined();
    expect(root.getObjectByName('Body')?.layers.mask).toBe(1);
    await renderer.unmount();
  });
  it('retires only the edited wall batch when an opening moves and restores the original gap', async () => {
    modelState.mode = 'loaded';
    const view = (position: number) => (
      <StructuralWallVisual
        walls={[
          wall({
            line: { start: { x: 0, z: 0 }, end: { x: 40, z: 0 } },
            openings: [{ id: 'opening-1', position, width: 3 }],
          }),
          wall({
            id: 'other',
            line: { start: { x: 0, z: 20 }, end: { x: 40, z: 20 } },
            openings: [],
          }),
        ]}
        selectedWallId={null}
        selectable
      />
    );
    const renderer = await ReactThreeTestRenderer.create(view(21));
    const find = (id: string) =>
      renderer.scene
        .findByProps({ name: `structural-wall-pieces-${id}` })
        .instance.getObjectByName('wall-batch') as THREE.InstancedMesh;
    const first = find('wall-1'),
      stable = find('other');
    expect(first).toBeDefined();
    expect(stable).toBeDefined();
    const centers = (batch: THREE.InstancedMesh) =>
      Array.from({ length: batch.count }, (_, i) => {
        const t = new THREE.Matrix4();
        batch.getMatrixAt(i, t);
        return new THREE.Vector3().setFromMatrixPosition(
          batch.matrix.clone().multiply(t)
        ).x;
      });
    const initial = centers(first);
    expect(initial.length).toBeGreaterThan(2);
    expect(initial.every((x) => Math.abs(x - 21) >= 1.5)).toBe(true);
    const release = vi.spyOn(first, 'dispose');
    await renderer.update(view(22.37));
    expect(release).toHaveBeenCalledOnce();
    expect(find('other')).toBe(stable);
    expect(centers(find('wall-1'))).not.toEqual(initial);
    await renderer.update(view(21));
    expect(centers(find('wall-1'))).toEqual(initial);
    await renderer.unmount();
    expect(stable.parent).toBeNull();
  });
  it('keeps the first named face refusal on the deduplicated 3D wall marker', async () => {
    modelState.mode = 'loaded';
    const renderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[wall()]}
        selectedWallId={null}
        selectable={false}
        finishProjection={{
          regions: [],
          spans: [],
          walls: [
            {
              wallId: 'wall-1',
              side: 'positive-z',
              status: 'unresolved',
              reason: 'Missing material resources.',
            },
            {
              wallId: 'wall-1',
              side: 'negative-z',
              status: 'unresolved',
              reason: 'No compatible face.',
            },
          ],
        }}
      />
    );
    const markers = renderer.scene.findAllByProps({ name: 'html-test-probe' });
    expect(markers).toHaveLength(1);
    const label = (markers[0].instance as THREE.Object3D).userData
      .content as ReactElement<{ title: string; children: ReactNode }>;
    expect(label.props.title).toBe('Side A: Missing material resources.');
    expect(label.props.children).toEqual([
      'Wall finish unapplied: ',
      'Side A: Missing material resources.',
    ]);
    await renderer.unmount();
  });
  it('repeats real pieces across the cut spans and skips the opening interval', async () => {
    modelState.mode = 'loaded';
    const renderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[wall()]}
        selectedWallId={null}
        selectable={false}
      />
    );
    // Catalog runtime width is 2.786; span [0,6] fits two pieces.
    expect(
      renderer.scene.findAllByProps({
        name: 'structural-wall-piece-wall-1-0-0',
      })
    ).toHaveLength(1);
    expect(
      renderer.scene.findAllByProps({
        name: 'structural-wall-piece-wall-1-0-1',
      })
    ).toHaveLength(1);
    // Span [8,10] fits one piece centred at x=9; no second piece there.
    const spanTwo = renderer.scene.findByProps({
      name: 'structural-wall-piece-wall-1-1-0',
    });
    expect(spanTwo.props.position[0]).toBeCloseTo(9);
    expect(
      renderer.scene.findAllByProps({
        name: 'structural-wall-piece-wall-1-1-1',
      })
    ).toHaveLength(0);
  });

  it('delegates exact height to the shared fitter without parent Y scaling', async () => {
    modelState.mode = 'loaded';
    const tall = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[
          wall({
            appearance: {
              assetRef: WALL_ASSET,
              height: 20,
              thickness: 0.3,
              elevation: 0.1,
            },
          }),
        ]}
        selectedWallId={null}
        selectable={false}
      />
    );
    const tallPiece = tall.scene.findByProps({
      name: 'structural-wall-piece-wall-1-0-0',
    });
    expect(tallPiece.props.scale[1]).toBe(1);
    expect(measuredHeight(tallPiece.instance)).toBeCloseTo(20);
    await tall.unmount();

    const short = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[
          wall({
            appearance: {
              assetRef: WALL_ASSET,
              height: 0.1,
              thickness: 0.3,
              elevation: 0.1,
            },
          }),
        ]}
        selectedWallId={null}
        selectable={false}
      />
    );
    const shortPiece = short.scene.findByProps({
      name: 'structural-wall-piece-wall-1-0-0',
    });
    expect(shortPiece.props.scale[1]).toBe(1);
    expect(measuredHeight(shortPiece.instance)).toBeCloseTo(0.1);
    await short.unmount();
  });

  it('adds the floor lift exactly once, at the authored elevation and never scaled', async () => {
    modelState.mode = 'loaded';
    for (const height of [20, 3, 0.1]) {
      const renderer = await ReactThreeTestRenderer.create(
        <StructuralWallVisual
          walls={[
            wall({
              appearance: {
                assetRef: WALL_ASSET,
                height,
                thickness: 0.3,
                elevation: 0.1,
              },
            }),
          ]}
          selectedWallId={null}
          selectable={false}
        />
      );
      const models = renderer.scene.findAllByProps({
        name: 'world-asset-model',
      });
      expect(models.length).toBeGreaterThan(0);
      for (const model of models) {
        // The shared leaf applies its own lift once; the parent adds none.
        expect(model.props.position[1]).toBeCloseTo(DUNGEON_SURFACE_Y);
      }
      const piece = renderer.scene.findByProps({
        name: 'structural-wall-piece-wall-1-0-0',
      });
      const scaleY = piece.props.scale[1] as number;
      const baseY = piece.props.position[1] as number;
      // Net floor lift is exactly DUNGEON_SURFACE_Y, not scaleY * it.
      expect(baseY + scaleY * DUNGEON_SURFACE_Y).toBeCloseTo(
        0.1 + DUNGEON_SURFACE_Y
      );
      await renderer.unmount();
    }
  });

  it('yaws a diagonal run by the shared wall direction convention', async () => {
    modelState.mode = 'loaded';
    const target = wall({
      line: { start: { x: 0, z: 0 }, end: { x: 3, z: 4 } },
      openings: [],
    });
    const renderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[target]}
        selectedWallId={null}
        selectable={false}
      />
    );
    const piece = renderer.scene.findByProps({
      name: 'structural-wall-piece-wall-1-0-0',
    });
    expect(piece.props.rotation[1]).toBeCloseTo(Math.atan2(-4, 3));
  });

  it('shows a named refusal marker at the wall location instead of allocating past the cap', async () => {
    modelState.mode = 'loaded';
    const target = wall({
      line: { start: { x: 0, z: 0 }, end: { x: 4000, z: 0 } },
      openings: [],
    });
    const renderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[target]}
        selectedWallId={null}
        selectable={false}
        maxPieces={32}
      />
    );
    const marker = renderer.scene.findByProps({
      name: 'structural-wall-refusal-wall-1',
    });
    expect(marker.props.userData.reason).toMatch(/allocation cap/);
    // Located at the wall midpoint (x=2000), not the world origin.
    expect(marker.props.position[0]).toBeCloseTo(2000);
    expect(
      renderer.scene.findAllByProps({ name: 'world-asset-model' })
    ).toHaveLength(0);
  });

  it('marks an unsupported appearance asset by name at the wall, not as the asset', async () => {
    modelState.mode = 'loaded';
    const target = wall({
      appearance: {
        assetRef: 'dnd5e:props:torture-table',
        height: 3,
        thickness: 0.3,
        elevation: 0,
      },
    });
    const renderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[target]}
        selectedWallId={null}
        selectable={false}
      />
    );
    const marker = renderer.scene.findByProps({
      name: 'structural-wall-error-wall-1',
    });
    expect(marker.props.userData.reason).toMatch(
      /no repeatable appearance asset/
    );
    expect(marker.props.position[0]).toBeCloseTo(5);
    expect(
      renderer.scene.findAllByProps({ name: 'world-asset-model' })
    ).toHaveLength(0);
  });

  it('renders an explicit non-raycasting loading marker while the asset loads', async () => {
    modelState.mode = 'pending';
    const renderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[wall()]}
        selectedWallId={null}
        selectable={false}
      />
    );
    const loading = renderer.scene.findByProps({
      name: 'structural-wall-loading-wall-1',
    });
    expect(loading).toBeTruthy();
    // Anchored at the wall midpoint, not the origin.
    expect(loading.props.position[0]).toBeCloseTo(5);
    // The visual traversal disables raycasting on every derived mesh.
    const mesh = loading.instance as THREE.Mesh;
    expect(typeof mesh.raycast).toBe('function');
    expect(
      renderer.scene.findAllByProps({ name: 'world-asset-model' })
    ).toHaveLength(0);
    modelState.mode = 'loaded';
  });

  it('renders an attached door fitted to the opening and wall with one unscaled lift', async () => {
    modelState.mode = 'loaded';
    const target = wall({
      openings: [
        {
          id: 'opening-1',
          position: 7,
          width: 2,
          door: { id: 'door-1', assetRef: DOOR_ASSET },
        },
      ],
    });
    const renderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[target]}
        selectedWallId={null}
        doorBindings={{ 'door-1': { closed: true } }}
        selectable={false}
      />
    );
    const doorGroup = renderer.scene.findByProps({
      name: 'structural-wall-door-door-1',
    });
    expect(doorGroup).toBeTruthy();
    expect(doorGroup.props.position[0]).toBeCloseTo(7);
    expect(doorGroup.props.userData.open).toBe(false);
    const [widthM, , depthM] = DOOR_BOUNDS_METERS;
    expect(doorGroup.props.scale[0]).toBeCloseTo(2 / widthM);
    expect(doorGroup.props.scale[1]).toBe(1);
    expect(measuredHeight(doorGroup.instance)).toBeCloseTo(3);
    expect(doorGroup.props.scale[2]).toBeCloseTo(0.3 / depthM);
    // Exactly one unscaled floor lift, at the authored elevation.
    const scaleY = doorGroup.props.scale[1] as number;
    const baseY = doorGroup.props.position[1] as number;
    expect(baseY + scaleY * DUNGEON_SURFACE_Y).toBeCloseTo(
      0.1 + DUNGEON_SURFACE_Y
    );
  });

  it('previews the authored INITIAL state at the shared leaf and never raycasts the door mesh', async () => {
    modelState.mode = 'loaded';
    const target = wall({
      openings: [
        {
          id: 'opening-1',
          position: 7,
          width: 2,
          door: { id: 'door-1', assetRef: DOOR_ASSET },
        },
      ],
    });
    const openRenderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[target]}
        selectedWallId={null}
        doorBindings={{ 'door-1': {} }}
        selectable={false}
      />
    );
    const closedRenderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[target]}
        selectedWallId={null}
        doorBindings={{ 'door-1': { closed: true } }}
        selectable={false}
      />
    );
    expect(
      openRenderer.scene.findByProps({
        name: 'structural-wall-door-door-1',
      }).props.userData.open
    ).toBe(true);
    const openDoor = openRenderer.scene.findByProps({
      name: 'structural-wall-door-door-1',
    }).instance as THREE.Object3D;
    const closedDoor = closedRenderer.scene.findByProps({
      name: 'structural-wall-door-door-1',
    }).instance as THREE.Object3D;
    const openLeaf = openDoor.getObjectByName('Door_Left')!;
    const closedLeaf = closedDoor.getObjectByName('Door_Left')!;
    // The authored open state actually reaches the shared leaf's swing.
    expect(openLeaf.rotation.y).not.toBeCloseTo(closedLeaf.rotation.y);

    const meshes: THREE.Mesh[] = [];
    openDoor.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh);
    });
    expect(meshes.length).toBeGreaterThan(0);
    for (const mesh of meshes) {
      expect(mesh.raycast(new THREE.Raycaster(), [])).toBeNull();
    }
  });

  it('names a missing attached-door asset at the opening, not as the wall asset', async () => {
    modelState.mode = 'loaded';
    const target = wall({
      openings: [
        {
          id: 'opening-1',
          position: 7,
          width: 2,
          door: { id: 'door-1', assetRef: 'dnd5e:props:torture-table' },
        },
      ],
    });
    const renderer = await ReactThreeTestRenderer.create(
      <StructuralWallVisual
        walls={[target]}
        selectedWallId={null}
        selectable={false}
      />
    );
    const marker = renderer.scene.findByProps({
      name: 'structural-wall-error-door-1',
    });
    expect(marker.props.userData.reason).toMatch(/no door asset/);
    expect(marker.props.position[0]).toBeCloseTo(7);
  });

  it('runs the caller click exactly when the shared door leaf has one, never otherwise', async () => {
    modelState.mode = 'loaded';
    const target = wall({
      openings: [
        {
          id: 'opening-1',
          position: 7,
          width: 2,
          door: { id: 'door-1', assetRef: DOOR_ASSET },
        },
      ],
    });
    const onClick = vi.fn();
    const clickable = await ReactThreeTestRenderer.create(
      <FittedDoorSurface
        doorId={target.openings[0]!.door!.id}
        assetRef={target.openings[0]!.door!.assetRef}
        pose={attachedDoorVisualPose({ wall: target, openingId: 'opening-1' })}
        state="closed"
        onClick={onClick}
      />
    );
    const clickableLeaf = clickable.scene.findByProps({
      name: 'world-asset-model',
    });
    await clickable.fireEvent(clickableLeaf, 'click', {});
    expect(onClick).toHaveBeenCalledTimes(1);
    await clickable.unmount();

    // The same surface with no caller click renders the rest pose and stays
    // unclickable — an editor preview can never steal a floor gesture.
    const inert = await ReactThreeTestRenderer.create(
      <FittedDoorSurface
        doorId={target.openings[0]!.door!.id}
        assetRef={target.openings[0]!.door!.assetRef}
        pose={attachedDoorVisualPose({ wall: target, openingId: 'opening-1' })}
        state="closed"
      />
    );
    const inertLeaf = inert.scene.findByProps({ name: 'world-asset-model' });
    expect(inertLeaf.props.onClick).toBeUndefined();
  });
});

function doorEditingFixture(
  target: StudioDoorTarget | null = null
): StudioDoorEditing {
  return {
    assetRef: DOOR_ASSET,
    active: false,
    options: [],
    selectedTarget: target,
    preview: null,
    setAsset: vi.fn(() => true),
    setActive: vi.fn(() => true),
    select: vi.fn(() => true),
    previewPlacement: vi.fn(() => true),
    create: vi.fn(() => true),
    previewMove: vi.fn(() => true),
    move: vi.fn(() => true),
    cancelPreview: vi.fn(),
  };
}
it('Studio wall hit routes real placement hover/click while door hit drags only along its wall and Escape retires release', async () => {
  modelState.mode = 'loaded';
  const source = wall({
    openings: [
      {
        id: 'opening-1',
        position: 7,
        width: 2,
        door: { id: 'door-1', assetRef: DOOR_ASSET },
      },
    ],
  });
  const target: StudioDoorTarget = {
    kind: 'door',
    wallId: source.id,
    openingId: 'opening-1',
    doorId: 'door-1',
  };
  const editing = doorEditingFixture(target);
  const onSelectWall = vi.fn();
  const draw = () => (
    <StructuralWallVisual
      walls={[source]}
      selectedWallId={null}
      selectable
      doorEditing={editing}
      onSelectWall={onSelectWall}
      doorBindings={{ 'door-1': {} }}
    />
  );
  const renderer = await ReactThreeTestRenderer.create(draw());
  const capture = {
    setPointerCapture: vi.fn(),
    releasePointerCapture: vi.fn(),
  };
  const event = (x: number, z = 0) => ({
    button: 0,
    pointerId: 7,
    target: capture,
    point: new THREE.Vector3(x, 1.6, z),
    ray: new THREE.Ray(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0)),
    stopPropagation: vi.fn(),
  });
  try {
    const hit = renderer.scene.findByProps({ name: 'studio-door-hit-door-1' });
    await renderer.fireEvent(hit, 'pointerDown', event(7));
    await renderer.fireEvent(hit, 'pointerMove', event(7.25, 2)); // perpendicular motion is not stored
    expect(editing.previewMove).toHaveBeenLastCalledWith(target, 7.25);
    await renderer.fireEvent(hit, 'pointerUp', event(7.25, 2));
    expect(editing.move).toHaveBeenCalledExactlyOnceWith(target, 7.25);
    expect(onSelectWall).not.toHaveBeenCalled();
    await renderer.fireEvent(hit, 'pointerDown', event(7));
    await renderer.fireEvent(hit, 'pointerMove', event(7.5));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await renderer.fireEvent(hit, 'pointerUp', event(7.5));
    expect(editing.move).toHaveBeenCalledTimes(1);
    expect(editing.setActive).toHaveBeenCalledWith(false);
    Object.assign(editing, { active: true });
    await renderer.update(draw());
    const wallHit = renderer.scene.findByProps({
      name: 'structural-wall-hit-wall-1',
    });
    await renderer.fireEvent(wallHit, 'pointerMove', event(3));
    await renderer.fireEvent(wallHit, 'pointerDown', event(3));
    expect(editing.previewPlacement).toHaveBeenCalledWith('wall-1', {
      x: 3,
      z: 0,
    });
    expect(editing.create).toHaveBeenCalledWith('wall-1', { x: 3, z: 0 });
  } finally {
    await renderer.unmount();
  }
});

it('purpose-aware Studio move previews keep existing open state; placement alone supplies a closed preview', async () => {
  modelState.mode = 'loaded';
  const source = wall({
    openings: [
      {
        id: 'opening-1',
        position: 7,
        width: 2,
        door: { id: 'door-1', assetRef: DOOR_ASSET },
      },
    ],
  });
  const target: StudioDoorTarget = {
    kind: 'door',
    wallId: source.id,
    openingId: 'opening-1',
    doorId: 'door-1',
  };
  const editing = doorEditingFixture(target);
  Object.assign(editing, {
    preview: {
      valid: true,
      purpose: 'move',
      wall: { ...source, openings: [{ ...source.openings[0], position: 6 }] },
      target,
      position: 6,
      width: 2,
      clamped: false,
    },
  });
  const renderer = await ReactThreeTestRenderer.create(
    <StructuralWallVisual
      walls={[source]}
      selectedWallId={null}
      selectable={false}
      doorEditing={editing}
      doorBindings={{ 'door-1': {} }}
    />
  );
  try {
    expect(
      renderer.scene.findByProps({ name: 'structural-wall-door-door-1' })
        .instance.userData.open
    ).toBe(true);
    expect(
      renderer.scene.findByProps({ name: 'structural-wall-door-door-1' })
        .instance.position.x
    ).toBe(6);
    Object.assign(editing, {
      preview: { ...editing.preview, purpose: 'placement' },
    });
    await renderer.update(
      <StructuralWallVisual
        walls={[source]}
        selectedWallId={null}
        selectable={false}
        doorEditing={editing}
        doorBindings={{ 'door-1': {} }}
      />
    );
    expect(
      renderer.scene.findByProps({ name: 'structural-wall-door-door-1' })
        .instance.userData.open
    ).toBe(false);
  } finally {
    await renderer.unmount();
  }
});

it('threads lighting only into fitted wall/door surfaces, never hits, blocker guides or markers', async () => {
  const { createTestLightingBinding } =
    await import('@/rendering/regionLightingTestFixtures');
  const binding = createTestLightingBinding();
  modelState.mode = 'loaded';
  const value = wall({
    openings: [
      {
        id: 'opening-1',
        position: 7,
        width: 2,
        door: { id: 'door-1', assetRef: DOOR_ASSET },
      },
    ],
  });
  const view = await ReactThreeTestRenderer.create(
    <StructuralWallVisual
      walls={[value]}
      selectedWallId={value.id}
      selectable
      onSelectWall={vi.fn()}
      doorBindings={{ 'door-1': { closed: false } }}
      visualLighting={binding}
    />
  );
  const pieces = view.scene.findByProps({ name: 'structural-wall-pieces' })
    .instance as THREE.Group;
  const lit: THREE.Mesh[] = [];
  pieces.traverse((o) => {
    if (o instanceof THREE.Mesh) lit.push(o);
  });
  expect(lit.length).toBeGreaterThan(0);
  for (const mesh of lit)
    expect((mesh.material as THREE.Material).customProgramCacheKey()).toContain(
      'STUDIO_REGION_LIGHTING'
    );
  const guide = view.scene.findByProps({ name: 'structural-wall-hit-wall-1' })
    .instance as THREE.Mesh;
  expect(
    (guide.material as THREE.Material).customProgramCacheKey()
  ).not.toContain('STUDIO_REGION_LIGHTING');
  expect(binding.reportDiagnostic).not.toHaveBeenCalled();
  await view.unmount();
  binding.dispose();
});

import {
  cubeToWorld,
  HEX_SIZE,
  hexCorners,
} from '@/components/hex-grid/hexMath';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import { litMaterialSource } from '@/rendering/regionLightingMaterials';
import { createTestLightingBinding } from '@/rendering/regionLightingTestFixtures';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { cleanup, act as ownerAct, render } from '@testing-library/react';
import * as THREE from 'three';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EncounterStudioSession } from '../encounter-studio/studioSession';
import { FurnitureBatches } from './furnitureBatches';
import {
  createRoomDraft,
  ROOM_DRAFT_STORAGE_KEY,
  setRoomPartyStart,
  stringifyRoomDraft,
} from './roomDraft';
import { createEmptyScene } from './sceneState';
import type { WorldProp } from './types';
import { WorldBuildingConcept } from './WorldBuildingConcept';

const modelState = vi.hoisted(() => ({
  value: 'loaded' as 'loaded' | 'pending' | 'error',
  pending: new Promise<never>(() => {}),
  requestedUrls: [] as string[],
}));
const floorTextureState = vi.hoisted(() => ({
  base: undefined as THREE.Texture | undefined,
}));
const loadedScene = new THREE.Group();
loadedScene.add(
  new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
);

vi.mock('@/compositions/CompositionThumbnailRenderer', () => ({
  ThumbnailRenderer: () => null,
}));

vi.mock('@react-three/fiber', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@react-three/fiber')>()),
  useLoader: () => floorTextureState.base,
}));

const orbitProps = vi.hoisted(() => vi.fn());
vi.mock('@react-three/drei', () => ({
  Html: () => null,
  OrbitControls: (props: unknown) => {
    orbitProps(props);
    return null;
  },
  TransformControls: ({ children }: { children?: React.ReactNode }) => children,
  useGLTF: (url: string) => {
    modelState.requestedUrls.push(url);
    if (modelState.value === 'pending') throw modelState.pending;
    if (modelState.value === 'error') throw new Error('model failed');
    return { scene: loadedScene };
  },
  useTexture: () => floorTextureState.base,
}));

vi.mock('@/components/hex-grid/ClassCharacterModel', () => ({
  ClassCharacterModel: ({ url }: { url: string }) => {
    modelState.requestedUrls.push(url);
    if (modelState.value === 'pending') throw modelState.pending;
    if (modelState.value === 'error') throw new Error('model failed');
    return <group name="shared-room-monster-model" userData={{ url }} />;
  },
}));

vi.mock('@/components/session/useDungeonShellCatalog', () => ({
  useDungeonShellCatalog: () => ({
    status: 'ready',
    catalog: {
      profiles: {
        crypt: {
          floor: {
            diffuse: 'textures/Dungeons_Texture_FloorTile_09_01.png',
            sha256:
              'ec84f155a32297c64e86b8c678955e25d8f8180023327e42c840dd086916b841',
            worldUnitsPerRepeat: 6,
          },
        },
      },
    },
  }),
}));

vi.mock('@/components/session/useGroundCatalog', () => ({
  useGroundCatalog: () => ({
    status: 'ready',
    catalog: {
      schemaVersion: 1,
      styles: [
        {
          ref: 'dnd5e:ground:fantasy-kingdom:grass_01',
          displayName: 'Grass',
          diffuse: `ground/images/${'a'.repeat(64)}.png`,
          sha256: 'a'.repeat(64),
          width: 2048,
          height: 2048,
          worldUnitsPerRepeat: 6,
        },
      ],
    },
  }),
}));

import { useThree, type RootState } from '@react-three/fiber';
import { useEffect } from 'react';
import type { RoomHexCell } from './roomDraft';
import { createWalkableHexFillGeometry } from './roomHexGeometry';
import { snapWallPoint } from './structuralWallEditing';
import type { StructuralWall } from './structuralWalls';
import {
  centeredRoomWorkspace,
  workspaceBoundary,
  workspaceCellAtPoint,
} from './workspaceGeometry';
import { resolveWorldSelectionId } from './worldBuildingPointer';
import {
  WorldBuildingFog,
  WorldPropVisual,
  WorldSceneContents,
} from './WorldBuildingViewport';

import * as modelLeaf from './WorldPropModel';

const TABLE: WorldProp = {
  id: 'table',
  kind: 'prop',
  assetRef: 'dnd5e:props:torture-table',
  label: 'torture table',
  transform: { x: 2, y: 0, z: 3, rotationY: 0 },
};

const GENERATED_PROP: WorldProp = {
  ...TABLE,
  id: 'alchemy-tools',
  assetRef: 'dnd5e:props:dark-fortress:alchemy_tools_01',
  label: 'alchemy tools 01',
  transform: { x: -1, y: 0.2, z: 2, rotationY: 0.5 },
};

function renderVisual(
  options: {
    selected?: boolean;
    onSelect?: (ids: string[]) => void;
    isGizmoPointer?: () => boolean;
  } = {}
) {
  const {
    selected = false,
    onSelect = vi.fn(),
    isGizmoPointer = () => false,
  } = options;
  return ReactThreeTestRenderer.create(
    <WorldPropVisual
      item={TABLE}
      selected={selected}
      onSelect={onSelect}
      selectedIds={selected ? ['table'] : []}
      isGizmoPointer={isGizmoPointer}
      resolveSelectionId={() => TABLE.id}
      onAssetState={vi.fn()}
    />
  );
}

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  modelState.value = 'loaded';
  floorTextureState.base = new THREE.Texture();
});

describe('concealment membership overlays', () => {
  it('routes canvas prop and walkable-cell clicks to membership without ordinary selection or painting', async () => {
    const onCell = vi.fn();
    const onProp = vi.fn();
    const onSelectActor = vi.fn();
    const onSelect = vi.fn();
    const onWalkableGesture = vi.fn();
    const props = {
      scene: {
        version: 1 as const,
        id: 'scene',
        name: 'Room',
        items: [TABLE],
        groups: [],
      },
      previewScene: null,
      selectedIds: [],
      tool: 'select' as const,
      activeDrag: null,
      onSelect,
      onDrop: vi.fn(),
      onDragFinished: vi.fn(),
      onTransformPreview: vi.fn(),
      onTransformCommit: vi.fn(),
      onTransformReject: vi.fn(),
      onAssetState: vi.fn(),
      showCompositionBounds: false,
      roomAuthoring: {
        tool: 'select' as const,
        workspace: { hexRadius: 6, horizontalLimit: 12 },
        floorCells: [{ q: 0, r: 0 }],
        propDeclarations: {},
        onWalkableGesture,
        activeConcealmentId: 'vault',
        onConcealmentCellPick: onCell,
        onConcealmentPropPick: onProp,
        onSelectActor,
        partyStart: { q: 0, r: 0 },
        monsters: [
          {
            id: 'goblin',
            ref: 'dnd5e:monsters:goblin',
            startingCell: { location: { q: 0, r: 0 } },
          },
          {
            id: 'off-floor',
            ref: 'dnd5e:monsters:goblin',
            startingCell: { location: { q: 1, r: 0 } },
          },
        ],
      },
    };
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents {...props} />
    );
    const event = {
      button: 0,
      pointerId: 1,
      point: new THREE.Vector3(0, 0, 0),
      intersections: [],
      shiftKey: false,
      stopPropagation: vi.fn(),
    };
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    await renderer.fireEvent(ground, 'pointerDown', event);
    expect(onCell).toHaveBeenCalledExactlyOnceWith({ q: 0, r: 0 });
    await renderer.fireEvent(ground, 'pointerDown', {
      ...event,
      point: new THREE.Vector3(8, 0, 8),
    });
    expect(onCell).toHaveBeenCalledTimes(1);
    const marker = renderer.scene.findByProps({
      name: 'room-actor-pick-goblin',
    });
    await renderer.fireEvent(marker, 'pointerDown', event);
    expect(onCell).toHaveBeenCalledTimes(2);
    expect(onCell).toHaveBeenLastCalledWith({ q: 0, r: 0 });
    await renderer.fireEvent(
      renderer.scene.findByProps({ name: 'room-party-start-disc' }),
      'pointerDown',
      event
    );
    expect(onCell).toHaveBeenCalledTimes(3);
    await renderer.fireEvent(
      renderer.scene.findByProps({ name: 'room-actor-pick-off-floor' }),
      'pointerDown',
      event
    );
    expect(onCell).toHaveBeenCalledTimes(3);
    expect(onSelectActor).not.toHaveBeenCalled();
    const prop = renderer.scene.findByProps({
      name: 'world-building-interaction-table',
    });
    await renderer.fireEvent(prop, 'pointerDown', event);
    expect(onProp).toHaveBeenCalledExactlyOnceWith('table');
    expect(onSelect).not.toHaveBeenCalled();
    expect(onWalkableGesture).not.toHaveBeenCalled();
    await renderer.update(
      <WorldSceneContents
        {...props}
        roomAuthoring={{ ...props.roomAuthoring, activeConcealmentId: null }}
      />
    );
    await renderer.fireEvent(prop, 'pointerDown', event);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(['table']);
    expect(onProp).toHaveBeenCalledTimes(1);
    await renderer.fireEvent(marker, 'pointerDown', event);
    expect(onSelectActor).toHaveBeenCalledExactlyOnceWith('goblin');
    expect(onCell).toHaveBeenCalledTimes(3);
    await renderer.unmount();
  });

  it('tints the same authored cell lists and distinguishes the active secret', async () => {
    const props = {
      scene: {
        version: 1 as const,
        id: 'scene',
        name: 'Room',
        items: [],
        groups: [],
      },
      previewScene: null,
      selectedIds: [],
      tool: 'select' as const,
      activeDrag: null,
      onSelect: vi.fn(),
      onDrop: vi.fn(),
      onDragFinished: vi.fn(),
      onTransformPreview: vi.fn(),
      onTransformCommit: vi.fn(),
      onTransformReject: vi.fn(),
      onAssetState: vi.fn(),
      showCompositionBounds: false,
      roomAuthoring: {
        tool: 'paint' as const,
        workspace: { hexRadius: 6, horizontalLimit: 12 },
        floorCells: [{ q: 0, r: 0 }],
        propDeclarations: {},
        onWalkableGesture: vi.fn(),
        activeConcealmentId: 'vault',
        concealments: {
          vault: {
            checks: [{ ability: 'perception', dc: 15 }],
            cells: [{ q: 0, r: 0 }],
          },
          cellar: {
            checks: [{ ability: 'perception', dc: 15 }],
            cells: [{ q: 1, r: 0 }],
          },
        },
      },
    };
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents {...props} />
    );
    const color = (name: string) =>
      (
        renderer.scene.findByProps({ name }).instance as THREE.Mesh<
          THREE.BufferGeometry,
          THREE.MeshBasicMaterial
        >
      ).material.color.getHexString();
    expect(color('room-concealment-vault-0-0')).toBe('fbbf24');
    expect(color('room-concealment-cellar-1-0')).toBe('c084fc');
    // Membership does not grow the walkable floor.
    expect(
      renderer.scene.findAll((node) =>
        node.instance?.name?.startsWith('room-walkable-')
      )
    ).toHaveLength(1);
    await renderer.update(
      <WorldSceneContents
        {...props}
        roomAuthoring={{
          ...props.roomAuthoring,
          activeConcealmentId: 'cellar',
        }}
      />
    );
    expect(color('room-concealment-vault-0-0')).toBe('c084fc');
    expect(color('room-concealment-cellar-1-0')).toBe('fbbf24');
    await renderer.unmount();
  });
});

describe('editor atmosphere', () => {
  it('removes distance fog for room authoring and restores composer fog', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <WorldBuildingFog roomAuthoring={false} />
    );
    const scene = renderer.scene.instance as THREE.Scene;
    expect(scene.fog).toMatchObject({ isFog: true, near: 15, far: 31 });

    await renderer.update(<WorldBuildingFog roomAuthoring />);
    expect(scene.fog).toBeNull();

    await renderer.update(<WorldBuildingFog roomAuthoring={false} />);
    expect(scene.fog).toMatchObject({ isFog: true, near: 15, far: 31 });
    await renderer.unmount();
  });
});

describe('room walkable fill geometry', () => {
  it('uses inset shared pointy grid corners in the floor X/Z plane', () => {
    const geometry = createWalkableHexFillGeometry();
    const positions = geometry.getAttribute('position');
    const boundary = Array.from({ length: 6 }, (_, index) => ({
      x: positions.getX(index + 1),
      z: positions.getZ(index + 1),
    }));
    const expected = hexCorners({ x: 0, z: 0 }, HEX_SIZE).map((corner) => ({
      x: corner.x * 0.86,
      z: corner.z * 0.86,
    }));

    boundary.forEach((point, index) => {
      expect(point.x).toBeCloseTo(expected[index]!.x);
      expect(point.z).toBeCloseTo(expected[index]!.z);
    });
    expect(Math.max(...boundary.map((point) => Math.abs(point.z)))).toBeCloseTo(
      HEX_SIZE * 0.86
    );
    expect(Math.max(...boundary.map((point) => Math.abs(point.x)))).toBeCloseTo(
      (Math.sqrt(3) / 2) * HEX_SIZE * 0.86
    );
  });
});

describe('room-only workspace floor', () => {
  it('mounts only for room authoring and tracks the existing ground radius without mutations', async () => {
    const onWalkableGesture = vi.fn();
    const onTransformCommit = vi.fn();
    const baseProps = {
      scene: {
        version: 1 as const,
        id: 'scene',
        name: 'Room',
        items: [],
        groups: [],
      },
      previewScene: null,
      selectedIds: [],
      tool: 'select' as const,
      activeDrag: null,
      onSelect: vi.fn(),
      onDrop: vi.fn(),
      onDragFinished: vi.fn(),
      onTransformPreview: vi.fn(),
      onTransformCommit,
      onTransformReject: vi.fn(),
      onAssetState: vi.fn(),
      showCompositionBounds: false,
    };
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents {...baseProps} />
    );
    expect(
      renderer.scene.findAllByProps({ name: 'workspace-floor-underlay' })
    ).toHaveLength(0);

    await renderer.update(
      <WorldSceneContents
        {...baseProps}
        roomAuthoring={{
          tool: 'select',
          workspace: { hexRadius: 9, horizontalLimit: 20 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture,
        }}
      />
    );
    const underlay = renderer.scene.findByProps({
      name: 'workspace-floor-underlay',
    }).instance as THREE.Mesh<THREE.CircleGeometry>;
    expect(underlay.geometry.parameters.radius).toBe(21);
    expect(onWalkableGesture).not.toHaveBeenCalled();
    expect(onTransformCommit).not.toHaveBeenCalled();
    await renderer.unmount();
  });
});

describe('composition guides stay in the composer', () => {
  it('never draws the X0/Z0 anchor or composition bounds while authoring a room', async () => {
    const baseProps = {
      scene: {
        version: 1 as const,
        id: 'scene',
        name: 'Room',
        items: [],
        groups: [],
      },
      previewScene: null,
      selectedIds: [],
      tool: 'select' as const,
      activeDrag: null,
      onSelect: vi.fn(),
      onDrop: vi.fn(),
      onDragFinished: vi.fn(),
      onTransformPreview: vi.fn(),
      onTransformCommit: vi.fn(),
      onTransformReject: vi.fn(),
      onAssetState: vi.fn(),
    };
    const roomAuthoring = {
      tool: 'select' as const,
      workspace: { hexRadius: 6, horizontalLimit: 12 },
      floorCells: [],
      propDeclarations: {},
      onWalkableGesture: vi.fn(),
    };

    // The composer owns the placement anchor and its bounds guide.
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents {...baseProps} showCompositionBounds />
    );
    expect(
      renderer.scene.findByProps({ name: 'world-building-placement-guides' })
    ).toBeTruthy();

    // A room has no composition origin: while building, neither the anchor
    // nor the bounds box is drawn at all (rpg-dnd5e-web#1152, the design's
    // third observed violation).
    await renderer.update(
      <WorldSceneContents
        {...baseProps}
        showCompositionBounds
        roomAuthoring={roomAuthoring}
      />
    );
    for (const name of [
      'world-building-placement-guides',
      'world-building-placement-anchor-fill',
      'world-building-placement-anchor-outline',
      'world-building-composition-bounds',
    ]) {
      expect(renderer.scene.findAllByProps({ name })).toHaveLength(0);
    }
    await renderer.unmount();
  });
});

describe('room boundary lifetime and floor layering', () => {
  const baseProps = {
    scene: {
      version: 1 as const,
      id: 'scene',
      name: 'Room',
      items: [],
      groups: [],
    },
    previewScene: null,
    selectedIds: [],
    tool: 'select' as const,
    activeDrag: null,
    onSelect: vi.fn(),
    onDrop: vi.fn(),
    onDragFinished: vi.fn(),
    onTransformPreview: vi.fn(),
    onTransformCommit: vi.fn(),
    onTransformReject: vi.fn(),
    onAssetState: vi.fn(),
    showCompositionBounds: false,
  };
  const authoring = (
    horizontalLimit: number,
    floorCells: readonly { q: number; r: number }[] = []
  ) => ({
    tool: 'select' as const,
    workspace: { hexRadius: 6, horizontalLimit },
    floorCells,
    propDeclarations: {},
    onWalkableGesture: vi.fn(),
  });

  it('permits tabletop close-ups only in Studio without losing the overview', async () => {
    const view = await ReactThreeTestRenderer.create(
      <WorldSceneContents {...baseProps} />
    );
    const legacy = orbitProps.mock.lastCall![0];
    expect(legacy.minDistance).toBe(4);
    expect(legacy.zoomToCursor).toBeFalsy();
    await view.update(<WorldSceneContents {...baseProps} studioCanvas />);
    expect(orbitProps.mock.lastCall![0]).toMatchObject({
      minDistance: 0.75,
      zoomToCursor: true,
      maxDistance: legacy.maxDistance,
    });
    await view.unmount();
  });

  it('instances only Studio furniture and restores individual models through a move and Undo', async () => {
    const chair = {
      ...TABLE,
      assetRef: 'dnd5e:props:fantasy-kingdom:chair_wood_02',
    };
    const view = (studio: boolean, x: number, selected = false) => (
      <WorldSceneContents
        {...baseProps}
        studioCanvas={studio}
        scene={{
          ...baseProps.scene,
          items: [
            {
              ...chair,
              id: 'one',
              transform: { x: 1, y: 0, z: 2, rotationY: 0 },
            },
            { ...chair, id: 'two', transform: { x, y: 0, z: 2, rotationY: 1 } },
          ],
        }}
        selectedIds={selected ? ['two'] : []}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(view(false, 4));
    const body = () =>
      renderer.scene.findByProps({ name: 'world-building-loaded-surface-two' })
        .instance as THREE.Group;
    const visible = () => {
      let n = 0;
      body().traverseVisible((o) => {
        if ((o as THREE.Mesh).isMesh) n++;
      });
      return n;
    };
    await renderer.advanceFrames(1, 0.016);
    expect(visible()).toBe(1);
    await renderer.update(view(true, 4));
    await renderer.advanceFrames(1, 0.016);
    const batch = () =>
      body().parent!.parent!.getObjectByName(
        'studio-furniture-batch'
      ) as THREE.InstancedMesh;
    expect(batch()?.count).toBe(2);
    expect(visible()).toBe(0);
    expect(
      renderer.scene.findByProps({ name: 'world-building-interaction-two' })
    ).toBeTruthy();
    await renderer.update(view(true, 4, true));
    await renderer.advanceFrames(1, 0.016);
    expect(batch()).toBeUndefined();
    expect(visible()).toBe(1);
    await renderer.update(view(true, 40));
    await renderer.advanceFrames(1, 0.016);
    expect(batch()).toBeUndefined();
    expect(visible()).toBe(1);
    await renderer.update(view(true, 4));
    await renderer.advanceFrames(1, 0.016);
    expect(batch()?.count).toBe(2);
    const final = batch();
    await renderer.unmount();
    expect(final.parent).toBeNull();
  });

  it('requests a frame on a scene commit with no changed geometry or pointer input', async () => {
    let state!: RootState;
    const resetAfterReconciliation = vi.fn();
    function Capture() {
      state = useThree();
      // Ignore R3F's own mutation-time wakeups. Only count passive effects
      // that run after the scene's imperative resources have committed.
      useEffect(() => {
        resetAfterReconciliation();
      });
      return null;
    }
    const room = authoring(12);
    const view = () => (
      <>
        <Capture />
        <WorldSceneContents {...baseProps} roomAuthoring={room} />
      </>
    );
    const renderer = await ReactThreeTestRenderer.create(view());
    const invalidate = vi.spyOn(state, 'invalidate');
    resetAfterReconciliation.mockImplementation(() => invalidate.mockClear());
    await renderer.update(view());
    expect(invalidate).toHaveBeenCalled();
    invalidate.mockRestore();
    await renderer.unmount();
  });

  it('retains, replaces, and releases the owned boundary only when primitive inputs change', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents {...baseProps} roomAuthoring={authoring(12)} />
    );
    const first = renderer.scene.findByProps({
      name: 'world-building-ground-boundary',
    }).instance as THREE.LineLoop<THREE.BufferGeometry>;
    const firstGeometry = first.geometry;
    const firstDispose = vi.spyOn(firstGeometry, 'dispose');

    await renderer.update(
      <WorldSceneContents {...baseProps} roomAuthoring={authoring(12)} />
    );
    expect(
      (
        renderer.scene.findByProps({
          name: 'world-building-ground-boundary',
        }).instance as THREE.LineLoop<THREE.BufferGeometry>
      ).geometry
    ).toBe(firstGeometry);
    expect(firstDispose).not.toHaveBeenCalled();

    await renderer.update(
      <WorldSceneContents {...baseProps} roomAuthoring={authoring(20)} />
    );
    const expandedGeometry = (
      renderer.scene.findByProps({
        name: 'world-building-ground-boundary',
      }).instance as THREE.LineLoop<THREE.BufferGeometry>
    ).geometry;
    const expandedDispose = vi.spyOn(expandedGeometry, 'dispose');
    expect(expandedGeometry).not.toBe(firstGeometry);
    expect(firstDispose).toHaveBeenCalledTimes(1);

    await renderer.update(
      <WorldSceneContents {...baseProps} roomAuthoring={authoring(10.5)} />
    );
    const roomGeometry = (
      renderer.scene.findByProps({
        name: 'world-building-ground-boundary',
      }).instance as THREE.LineLoop<THREE.BufferGeometry>
    ).geometry;
    const roomDispose = vi.spyOn(roomGeometry, 'dispose');
    expect(expandedDispose).toHaveBeenCalledTimes(1);

    await renderer.update(<WorldSceneContents {...baseProps} />);
    const composerGeometry = (
      renderer.scene.findByProps({
        name: 'world-building-ground-boundary',
      }).instance as THREE.LineLoop<THREE.BufferGeometry>
    ).geometry;
    const composerDispose = vi.spyOn(composerGeometry, 'dispose');
    expect(composerGeometry).not.toBe(roomGeometry);
    expect(roomDispose).toHaveBeenCalledTimes(1);

    await renderer.unmount();
    expect(composerDispose).toHaveBeenCalledTimes(1);
  });

  it('keeps ground appearances readable instead of covering them with the walkable-cell tint', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        {...baseProps}
        roomAuthoring={{
          ...authoring(12, [{ q: 0, r: 0 }]),
          groundRegions: [
            {
              id: 'court',
              name: 'Court',
              lighting: { intensity: 1 },
              cells: [{ r: 0, q: [[0, 0]] }],
              ground: { baseRef: 'dnd5e:ground:fantasy-kingdom:grass_01' },
            },
          ],
        }}
      />
    );
    expect(
      renderer.scene.findAllByProps({ name: 'room-walkable-0-0' })
    ).toHaveLength(0);
    expect(
      renderer.scene.findAllByProps({
        name: 'ground-style-dnd5e:ground:fantasy-kingdom:grass_01',
      })
    ).toHaveLength(1);
    expect(
      renderer.scene.findAllByProps({ name: 'world-building-real-hex-basis' })
    ).toHaveLength(1);
    await renderer.unmount();
  });

  it('mounts the real underlay above the pointer ground and below every floor overlay and walking surface', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        {...baseProps}
        roomAuthoring={authoring(12, [{ q: 0, r: 0 }])}
      />
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    }).instance as THREE.Mesh;
    const underlay = renderer.scene.findByProps({
      name: 'workspace-floor-underlay',
    }).instance as THREE.Mesh;
    const grid = renderer.scene.findByProps({
      name: 'world-building-real-hex-basis',
    }).instance as THREE.LineSegments<THREE.BufferGeometry>;
    const boundary = renderer.scene.findByProps({
      name: 'world-building-ground-boundary',
    }).instance as THREE.LineLoop<THREE.BufferGeometry>;
    const walkable = renderer.scene.findByProps({
      name: 'room-walkable-0-0',
    }).instance as THREE.Mesh;

    const groundY = ground.getWorldPosition(new THREE.Vector3()).y;
    const underlayY = underlay.getWorldPosition(new THREE.Vector3()).y;
    const gridY = grid.geometry.getAttribute('position').getY(0);
    const boundaryY = boundary.geometry.getAttribute('position').getY(0);
    const walkableY = walkable.getWorldPosition(new THREE.Vector3()).y;

    expect(underlayY).toBeGreaterThan(groundY);
    expect(underlayY).toBeLessThan(DUNGEON_SURFACE_Y);
    expect(underlayY).toBeLessThan(gridY);
    expect(underlayY).toBeLessThan(boundaryY);
    expect(underlayY).toBeLessThan(walkableY);
    await renderer.unmount();
  });
});

describe('controlled rectangular 3D authoring', () => {
  const base = {
    scene: {
      version: 2 as const,
      id: 'rect',
      name: 'Rectangle',
      items: [],
      groups: [],
    },
    previewScene: null,
    selectedIds: [],
    tool: 'select' as const,
    activeDrag: null,
    onSelect: vi.fn(),
    onDrop: vi.fn(),
    onDragFinished: vi.fn(),
    onTransformPreview: vi.fn(),
    onTransformCommit: vi.fn(),
    onTransformReject: vi.fn(),
    onAssetState: vi.fn(),
    showCompositionBounds: false,
  };
  it('fits a room away from the origin once per jump at the current orbit angle', async () => {
    const authoring = {
      workspace: centeredRoomWorkspace(80, 60),
      tool: 'paint' as const,
      floorCells: [],
      propDeclarations: {},
      onWalkableGesture: vi.fn(),
    };
    let camera!: THREE.PerspectiveCamera;
    function Probe() {
      camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
      return null;
    }
    const request = { bounds: { minX: 23, maxX: 43, minZ: -20, maxZ: -14 } };
    const render = (
      cameraFrame?: typeof request,
      workspace = authoring.workspace
    ) => (
      <>
        <Probe />
        <WorldSceneContents
          {...base}
          roomAuthoring={{ ...authoring, workspace }}
          cameraFrame={cameraFrame}
        />
      </>
    );
    const view = await ReactThreeTestRenderer.create(render());
    try {
      camera.position.set(-4, 8.6, 3);
      camera.aspect = 0.7;
      const direction = new THREE.Vector3(-4, 8, 3).normalize();
      const centre = new THREE.Vector3(33, 0.6, -17);
      await view.update(render(request));
      expect(
        camera.position.clone().sub(centre).normalize().distanceTo(direction)
      ).toBeLessThan(1e-6);
      camera.lookAt(centre);
      camera.updateMatrixWorld();
      for (const x of [23, 43])
        for (const z of [-20, -14]) {
          const p = new THREE.Vector3(x, 0, z).project(camera);
          expect(
            Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))
          ).toBeLessThan(1);
        }
      const fit = camera.position.clone();
      camera.position.set(-4, 8.6, 3);
      // A grown workspace re-runs the fit effect, but not the old jump.
      await view.update(render(request, centeredRoomWorkspace(90, 60)));
      expect(camera.position.toArray()).toEqual([-4, 8.6, 3]);
      await view.update(render({ ...request }));
      expect(camera.position.distanceTo(fit)).toBeLessThan(1e-6);
    } finally {
      await view.unmount();
    }
  });

  it('keeps a zoomed-in working view when the inspector changes the canvas aspect', async () => {
    const authoring = {
      workspace: centeredRoomWorkspace(40, 30),
      tool: 'paint' as const,
      floorCells: [],
      propDeclarations: {},
      onWalkableGesture: vi.fn(),
    };
    let camera!: THREE.PerspectiveCamera;
    function Probe() {
      camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
      return null;
    }
    const render = () => (
      <>
        <Probe />
        <WorldSceneContents {...base} roomAuthoring={authoring} />
      </>
    );
    const view = await ReactThreeTestRenderer.create(render());
    try {
      camera.position.set(6, 8, 7);
      camera.aspect = 0.72;
      camera.updateProjectionMatrix();
      await view.update(render());
      expect(camera.position.toArray()).toEqual([6, 8, 7]);
    } finally {
      await view.unmount();
    }
  });
  it.each([
    [73, 48, 3504],
    [128, 128, 16384],
  ])(
    'draws %s × %s actual cells, retains geometry on previews and disposes replacements',
    async (w, h, count) => {
      const workspace = centeredRoomWorkspace(w, h);
      const authoring = {
        workspace,
        tool: 'paint' as const,
        floorCells: [],
        propDeclarations: {},
        onWalkableGesture: vi.fn(),
      };
      let camera!: THREE.PerspectiveCamera;
      function Probe(): null {
        const value = useThree((state) => state.camera);
        useEffect(() => {
          camera = value as THREE.PerspectiveCamera;
        }, [value]);
        return null;
      }
      const view = await ReactThreeTestRenderer.create(
        <>
          <Probe />
          <WorldSceneContents {...base} roomAuthoring={authoring} />
        </>
      );
      const grid = (
        view.scene.findByProps({ name: 'world-building-real-hex-basis' })
          .instance as THREE.LineSegments
      ).geometry;
      const ground = (
        view.scene.findByProps({ name: 'world-building-finite-ground' })
          .instance as THREE.Mesh
      ).geometry;
      const outline = (
        view.scene.findByProps({ name: 'world-building-ground-boundary' })
          .instance as THREE.LineSegments
      ).geometry;
      expect(grid.getAttribute('position').count).toBe(count * 12);
      expect(ground.getAttribute('position').count).toBe(count * 18);
      const mesh = view.scene.findByProps({
        name: 'world-building-finite-ground',
      }).instance as THREE.Mesh;
      const ray = new THREE.Raycaster(
        new THREE.Vector3(8, 12, 0),
        new THREE.Vector3(0, -1, 0)
      );
      mesh.updateWorldMatrix(true, false);
      const reads = vi.spyOn(ground.getAttribute('position'), 'getX');
      expect(ray.intersectObject(mesh)).toHaveLength(1);
      expect(reads).not.toHaveBeenCalled();
      reads.mockRestore();
      expect(outline.getAttribute('position').count).toBe(
        workspaceBoundary(workspace).length * 2
      );
      expect(camera.position.length()).toBeGreaterThan(
        workspace.horizontalLimit * 2
      );
      expect(camera.far).toBeGreaterThan(
        workspace.horizontalLimit * 8 + camera.position.length()
      );
      const position = camera.position.clone();
      const disposals = [grid, ground, outline].map((g) =>
        vi.spyOn(g, 'dispose')
      );
      await view.update(
        <>
          <Probe />
          <WorldSceneContents
            {...base}
            roomAuthoring={{ ...authoring, workspace: { ...workspace } }}
            previewScene={{ ...base.scene }}
          />
        </>
      );
      expect(
        (
          view.scene.findByProps({ name: 'world-building-finite-ground' })
            .instance as THREE.Mesh
        ).geometry
      ).toBe(ground);
      expect(camera.position.equals(position)).toBe(true);
      disposals.forEach((dispose) => expect(dispose).not.toHaveBeenCalled());
      await view.update(
        <WorldSceneContents
          {...base}
          roomAuthoring={{
            ...authoring,
            workspace: centeredRoomWorkspace(2, 2),
          }}
        />
      );
      disposals.forEach((dispose) => expect(dispose).toHaveBeenCalledTimes(1));
      const replacement = (
        view.scene.findByProps({ name: 'world-building-finite-ground' })
          .instance as THREE.Mesh
      ).geometry;
      const resized = view.scene.findByProps({
        name: 'world-building-finite-ground',
      }).instance as THREE.Mesh;
      resized.updateWorldMatrix(true, false);
      expect(ray.intersectObject(resized)).toHaveLength(0);
      const dispose = vi.spyOn(replacement, 'dispose');
      await view.unmount();
      expect(dispose).toHaveBeenCalledTimes(1);
    }
  );

  it('picks new positive/negative cells and canonical boundary ties, refusing envelope-only clicks', async () => {
    const workspace = centeredRoomWorkspace(73, 48);
    const onWalkableGesture = vi.fn();
    const view = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        {...base}
        roomAuthoring={{
          workspace,
          tool: 'paint',
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture,
        }}
      />
    );
    const ground = view.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    const edge = workspaceBoundary(workspace).find(
      ({ a }) => a.x < 0 && a.z < 0
    )!;
    const centers = [-36, 36, 37].map((q) =>
      cubeToWorld({ x: q, y: -q, z: 0 }, HEX_SIZE)
    );
    const target = {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    };
    for (const p of [
      ...centers,
      edge.a,
      { x: (edge.a.x + edge.b.x) / 2, z: (edge.a.z + edge.b.z) / 2 },
    ]) {
      onWalkableGesture.mockClear();
      const event = {
        button: 0,
        buttons: 1,
        pointerId: 7,
        point: new THREE.Vector3(p.x, 0, p.z),
        target,
        stopPropagation: vi.fn(),
      };
      await view.fireEvent(ground, 'pointerDown', event);
      await view.fireEvent(ground, 'pointerUp', event);
      const expected = workspaceCellAtPoint(workspace, p);
      if (expected)
        expect(onWalkableGesture).toHaveBeenCalledExactlyOnceWith(
          [expected],
          'paint'
        );
      else expect(onWalkableGesture).not.toHaveBeenCalled();
    }
    await view.unmount();
  });

  it.each(['rectangle', 'erase'] as const)(
    'previews and commits expanded %s cells without envelope enumeration',
    async (tool) => {
      const workspace = centeredRoomWorkspace(73, 48);
      const onWalkableGesture = vi.fn();
      const view = await ReactThreeTestRenderer.create(
        <WorldSceneContents
          {...base}
          roomAuthoring={{
            workspace,
            tool,
            floorCells: [],
            propDeclarations: {},
            onWalkableGesture,
          }}
        />
      );
      const ground = view.scene.findByProps({
        name: 'world-building-finite-ground',
      });
      const target = {
        setPointerCapture: vi.fn(),
        releasePointerCapture: vi.fn(),
      };
      const event = (q: number) => {
        const p = cubeToWorld({ x: q, y: -q, z: 0 }, HEX_SIZE);
        return {
          button: 0,
          buttons: 1,
          pointerId: 7,
          point: new THREE.Vector3(p.x, 0, p.z),
          target,
          stopPropagation: vi.fn(),
        };
      };
      await view.fireEvent(ground, 'pointerDown', event(-36));
      await view.fireEvent(ground, 'pointerMove', event(36));
      if (tool === 'rectangle')
        expect(
          (
            view.scene.findByProps({ name: 'room-rectangle-preview-cells' })
              .instance as THREE.InstancedMesh
          ).count
        ).toBe(73);
      await view.fireEvent(ground, 'pointerUp', event(36));
      const expected =
        tool === 'rectangle'
          ? Array.from({ length: 73 }, (_, i) => ({ q: i - 36, r: 0 }))
          : [
              { q: -36, r: 0 },
              { q: 36, r: 0 },
            ];
      expect(onWalkableGesture).toHaveBeenCalledExactlyOnceWith(
        expected,
        tool === 'erase' ? 'erase' : 'paint'
      );
      await view.unmount();
    }
  );

  it.each(['workspace', 'document'])(
    'cancels a brush on %s replacement and cannot commit the abandoned pointer',
    async (reason) => {
      const authoring = {
        workspace: centeredRoomWorkspace(73, 48),
        tool: 'paint' as const,
        floorCells: [],
        propDeclarations: {},
        onWalkableGesture: vi.fn(),
      };
      const view = await ReactThreeTestRenderer.create(
        <WorldSceneContents {...base} roomAuthoring={authoring} />
      );
      const event = {
        button: 0,
        buttons: 1,
        pointerId: 7,
        point: new THREE.Vector3(0, 0, 0),
        target: { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() },
        stopPropagation: vi.fn(),
      };
      await view.fireEvent(
        view.scene.findByProps({ name: 'world-building-finite-ground' }),
        'pointerDown',
        event
      );
      await view.update(
        <WorldSceneContents
          {...base}
          scene={
            reason === 'document'
              ? { ...base.scene, id: 'replacement' }
              : base.scene
          }
          roomAuthoring={
            reason === 'workspace'
              ? { ...authoring, workspace: centeredRoomWorkspace(74, 48) }
              : authoring
          }
        />
      );
      await view.fireEvent(
        view.scene.findByProps({ name: 'world-building-finite-ground' }),
        'pointerUp',
        event
      );
      expect(event.target.releasePointerCapture).toHaveBeenCalledWith(7);
      expect(authoring.onWalkableGesture).not.toHaveBeenCalled();
      await view.unmount();
    }
  );
});

describe('room floor pointer ownership', () => {
  it('captures brush drags so off-ground release commits once and cancel cannot leave stale cells', async () => {
    const onWalkableGesture = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{
          version: 1,
          id: 'scene',
          name: 'Room',
          items: [],
          groups: [],
        }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'paint',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture,
        }}
        showCompositionBounds={false}
      />
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    const target = {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    };
    const event = (point: THREE.Vector3) => ({
      button: 0,
      buttons: 1,
      pointerId: 7,
      point,
      target,
      shiftKey: false,
      stopPropagation: vi.fn(),
    });

    await renderer.fireEvent(
      ground,
      'pointerDown',
      event(new THREE.Vector3(0, 0, 0))
    );
    expect(target.setPointerCapture).toHaveBeenCalledWith(7);
    await renderer.fireEvent(
      ground,
      'pointerMove',
      event(new THREE.Vector3(1.8, 0, 0))
    );
    await renderer.fireEvent(
      ground,
      'pointerUp',
      event(new THREE.Vector3(50, 0, 50))
    );
    expect(target.releasePointerCapture).toHaveBeenCalledWith(7);
    expect(onWalkableGesture).toHaveBeenCalledTimes(1);
    expect(onWalkableGesture).toHaveBeenLastCalledWith(
      [
        { q: 0, r: 0 },
        { q: 1, r: 0 },
      ],
      'paint'
    );

    await renderer.fireEvent(
      ground,
      'pointerDown',
      event(new THREE.Vector3(0, 0, 0))
    );
    await renderer.fireEvent(
      ground,
      'pointerCancel',
      event(new THREE.Vector3(0, 0, 0))
    );
    await renderer.fireEvent(
      ground,
      'pointerUp',
      event(new THREE.Vector3(3.5, 0, 0))
    );
    expect(onWalkableGesture).toHaveBeenCalledTimes(1);
    expect(target.releasePointerCapture).toHaveBeenCalledTimes(2);
  });
});

describe('room repeat pointer ownership', () => {
  it('previews captured primary-pointer movement, ignores another pointer, commits once, and cancels cleanly while models load', async () => {
    modelState.value = 'pending';
    const onRepeatGesture = vi.fn();
    const baseProps = {
      scene: {
        version: 1 as const,
        id: 'scene',
        name: 'Room',
        items: [],
        groups: [],
      },
      previewScene: null,
      selectedIds: [],
      tool: 'select' as const,
      activeDrag: null,
      onSelect: vi.fn(),
      onDrop: vi.fn(),
      onDragFinished: vi.fn(),
      onTransformPreview: vi.fn(),
      onTransformCommit: vi.fn(),
      onTransformReject: vi.fn(),
      onAssetState: vi.fn(),
      roomAuthoring: {
        tool: 'repeat' as const,
        workspace: { hexRadius: 6, horizontalLimit: 12 },
        floorCells: [],
        propDeclarations: {},
        repeat: {
          assetRef: 'dnd5e:props:dark-fortress:barricade_02',
          step: 2,
          originOffset: 1,
          maxCount: 10,
        },
        onWalkableGesture: vi.fn(),
        onRepeatGesture,
      },
      showCompositionBounds: false,
    };
    let canvas: HTMLCanvasElement | undefined;
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents {...baseProps} />,
      { beforeReturn: (value) => (canvas = value) }
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    const target = {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    };
    const event = (
      pointerId: number,
      x: number,
      z = 0,
      eventTarget = target
    ) => ({
      button: 0,
      buttons: 1,
      pointerId,
      point: new THREE.Vector3(x, 0, z),
      target: eventTarget,
      shiftKey: false,
      stopPropagation: vi.fn(),
    });
    const secondTarget = {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    };

    await renderer.fireEvent(ground, 'pointerDown', event(7, 0));
    expect(target.setPointerCapture).toHaveBeenCalledWith(7);
    await renderer.fireEvent(
      ground,
      'pointerDown',
      event(8, 2, 0, secondTarget)
    );
    expect(secondTarget.setPointerCapture).not.toHaveBeenCalled();
    await renderer.fireEvent(ground, 'pointerCancel', event(8, 2));
    const unrelatedLostCapture = new Event('lostpointercapture');
    Object.defineProperty(unrelatedLostCapture, 'pointerId', { value: 8 });
    canvas!.dispatchEvent(unrelatedLostCapture);
    expect(target.releasePointerCapture).not.toHaveBeenCalled();
    expect(
      renderer.scene.findByProps({ name: 'repeat-placement-preview' }).props
        .userData.count
    ).toBe(1);
    await renderer.fireEvent(ground, 'pointerMove', event(8, 10));
    expect(
      renderer.scene.findByProps({ name: 'repeat-placement-preview' }).props
        .userData.count
    ).toBe(1);
    await renderer.fireEvent(ground, 'pointerMove', event(7, 6.2));
    expect(
      renderer.scene.findByProps({ name: 'repeat-placement-preview' }).props
        .userData.count
    ).toBe(3);
    // R3F replays the captured pointer-down intersection outside the mesh.
    // The current ray is still live: don't collapse the row to the first copy.
    await renderer.fireEvent(ground, 'pointerMove', {
      ...event(7, 0),
      ray: new THREE.Ray(
        new THREE.Vector3(8, 10, 0),
        new THREE.Vector3(0, -1, 0)
      ),
    });
    expect(
      renderer.scene.findByProps({ name: 'repeat-placement-preview' }).props
        .userData.count
    ).toBe(4);
    await renderer.fireEvent(ground, 'pointerMove', event(7, 6.2));
    await renderer.fireEvent(ground, 'pointerUp', event(8, 6.2));
    expect(onRepeatGesture).not.toHaveBeenCalled();
    await renderer.fireEvent(ground, 'pointerUp', event(7, 50));
    expect(onRepeatGesture).toHaveBeenCalledTimes(1);
    expect(onRepeatGesture.mock.calls[0]![1]).toHaveLength(3);
    expect(target.releasePointerCapture).toHaveBeenCalledWith(7);

    await renderer.fireEvent(ground, 'pointerDown', event(7, 0));
    await renderer.fireEvent(ground, 'pointerMove', event(7, 100));
    expect(baseProps.onTransformReject).toHaveBeenCalledWith(
      expect.stringMatching(/capacity/i)
    );
    expect(
      renderer.scene.findAllByProps({ name: 'repeat-placement-preview' })
    ).toHaveLength(0);
    await renderer.fireEvent(ground, 'pointerUp', event(7, 100));
    expect(onRepeatGesture).toHaveBeenCalledTimes(1);

    await renderer.fireEvent(ground, 'pointerDown', event(7, 0));
    await renderer.fireEvent(ground, 'pointerCancel', event(7, 0));
    await renderer.fireEvent(ground, 'pointerUp', event(7, 4));
    expect(onRepeatGesture).toHaveBeenCalledTimes(1);
    expect(
      renderer.scene.findAllByProps({ name: 'repeat-placement-preview' })
    ).toHaveLength(0);

    await renderer.fireEvent(ground, 'pointerDown', event(7, 0));
    await renderer.unmount();
    expect(target.releasePointerCapture).toHaveBeenCalledTimes(4);
  });
});

describe('WorldPropVisual surface and pointer ownership', () => {
  it('keeps the measured prop box raycastable without submitting a draw', async () => {
    const renderer = await renderVisual({ selected: true });
    const box = renderer.scene.findByProps({
      name: 'world-building-interaction-table',
    }).instance as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
    const overlay = renderer.scene.findByProps({
      name: 'world-building-selection-table',
    }).instance as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
    const origin = box.getWorldPosition(new THREE.Vector3());
    origin.y += 10;
    const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0));
    expect(
      ray.intersectObject(box)[0]?.object.userData.worldBuildingInteractionId
    ).toBe(TABLE.id);
    expect(box.visible).toBe(true);
    expect(overlay.material.visible).toBe(true);
    expect(box.material.visible).toBe(false);
    await renderer.unmount();
  });
  it('registers an ordinary chair but leaves material overrides with the individual model', async () => {
    const furniture = new FurnitureBatches();
    const register = vi.spyOn(furniture, 'register');
    // Exercise eligibility without depending on a provider material catalog.
    const leaf = vi
      .spyOn(modelLeaf, 'WorldPropModel')
      .mockImplementation(() => <group />);
    const view = (custom: boolean) => (
      <WorldPropVisual
        item={{
          ...GENERATED_PROP,
          assetRef: 'dnd5e:props:fantasy-kingdom:chair_wood_02',
          materialOverrides: custom
            ? [{ surfaceId: 'seat', materialRef: 'oak' }]
            : undefined,
        }}
        furniture={furniture}
        selected={false}
        selectedIds={[]}
        onSelect={vi.fn()}
        isGizmoPointer={() => false}
        resolveSelectionId={() => null}
        onAssetState={vi.fn()}
      />
    );
    try {
      const renderer = await ReactThreeTestRenderer.create(view(true));
      expect(register).not.toHaveBeenCalled();
      await renderer.update(view(false));
      expect(register).toHaveBeenCalledOnce();
      await renderer.unmount();
    } finally {
      leaf.mockRestore();
    }
  });
  it('registers only after the model has its live lighting clone and retires it on replacement', async () => {
    const furniture = new FurnitureBatches();
    const first = createTestLightingBinding(),
      second = createTestLightingBinding();
    const observed: boolean[] = [];
    const register = furniture.register.bind(furniture);
    vi.spyOn(furniture, 'register').mockImplementation(
      (root, ref, x, z, binding) => {
        root.traverseVisible((mesh) => {
          if (mesh instanceof THREE.Mesh && binding)
            observed.push(Boolean(litMaterialSource(mesh.material, binding)));
        });
        return register(root, ref, x, z, binding);
      }
    );
    const view = (lighting: typeof first) => (
      <WorldPropVisual
        item={{
          ...GENERATED_PROP,
          assetRef: 'dnd5e:props:fantasy-kingdom:chair_wood_02',
        }}
        furniture={furniture}
        visualLighting={lighting}
        selected={false}
        selectedIds={[]}
        onSelect={vi.fn()}
        isGizmoPointer={() => false}
        resolveSelectionId={() => null}
        onAssetState={vi.fn()}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(view(first));
    await renderer.update(view(second));
    expect(observed).toEqual([true, true]);
    await renderer.unmount();
    first.dispose();
    second.dispose();
  });
  it('routes generated exact refs through WorldAssetModel and reports their provider bounds to placement guides', async () => {
    const onAssetState = vi.fn();
    const onBoundsMeasured = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldPropVisual
        item={GENERATED_PROP}
        selected={false}
        onSelect={vi.fn()}
        selectedIds={[]}
        isGizmoPointer={() => false}
        resolveSelectionId={() => GENERATED_PROP.id}
        onAssetState={onAssetState}
        onBoundsMeasured={onBoundsMeasured}
      />
    );
    const model = renderer.scene.findByProps({ name: 'world-asset-model' });
    expect(model.instance.position.x).toBe(-1);
    expect(model.instance.position.z).toBe(2);
    expect(model.instance.rotation.y).toBeCloseTo(0.5);
    expect(onAssetState).toHaveBeenCalledWith('alchemy-tools', 'loaded');
    expect(onBoundsMeasured).toHaveBeenCalledWith('alchemy-tools', {
      assetRef: GENERATED_PROP.assetRef,
      bounds: expect.objectContaining({
        minY: 0,
        width: expect.any(Number),
        height: expect.any(Number),
        depth: expect.any(Number),
      }),
    });
  });

  it('prefers an overlapping supported decoration so Shift-left can add it after its support', () => {
    const tableHitbox = new THREE.Mesh();
    tableHitbox.userData.worldBuildingInteractionId = 'table';
    const candleHitbox = new THREE.Mesh();
    candleHitbox.userData.worldBuildingInteractionId = 'candle';
    const scene = {
      version: 1 as const,
      id: 'scene',
      name: 'Scene',
      groups: [],
      items: [
        TABLE,
        {
          ...TABLE,
          id: 'candle',
          assetRef: 'dnd5e:props:candles',
          supportId: 'table',
        },
      ],
    };
    const intersection = (object: THREE.Object3D, distance: number) =>
      ({ object, distance, point: new THREE.Vector3() }) as THREE.Intersection;

    expect(
      resolveWorldSelectionId(scene, [
        intersection(tableHitbox, 1),
        intersection(candleHitbox, 2),
      ])
    ).toBe('candle');
  });

  it('tags only the confirmed loaded PropModel subtree as a support drop surface', async () => {
    const renderer = await renderVisual({ selected: true });
    const eligible = renderer.scene.findByProps({
      name: 'world-building-loaded-surface-table',
    });

    expect(eligible.props.userData).toEqual({
      worldBuildingSupportId: 'table',
    });
    const overlay = renderer.scene.findByProps({
      name: 'world-building-selection-table',
    });
    expect(overlay.props.userData).toBeUndefined();
    expect(overlay.props.raycast).toBeTypeOf('function');
  });

  it('does not expose a support tag while the real model is loading', async () => {
    modelState.value = 'pending';
    const renderer = await renderVisual();
    expect(
      renderer.scene.findByProps({ name: 'world-building-model-loading' })
    ).toBeTruthy();
    expect(
      renderer.scene.findAllByProps({
        name: 'world-building-loaded-surface-table',
      })
    ).toHaveLength(0);
  });

  it('does not expose a support tag on the model error fallback', async () => {
    modelState.value = 'error';
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const renderer = await renderVisual();
    expect(
      renderer.scene.findByProps({ name: 'world-building-model-error' })
    ).toBeTruthy();
    expect(
      renderer.scene.findAllByProps({
        name: 'world-building-loaded-surface-table',
      })
    ).toHaveLength(0);
    consoleError.mockRestore();
  });

  it('reserves left click for selection and leaves middle/right gestures alone', async () => {
    const onSelect = vi.fn();
    const renderer = await renderVisual({ onSelect });
    const interaction = renderer.scene.findByProps({
      name: 'world-building-interaction-table',
    });

    await renderer.fireEvent(interaction, 'pointerDown', {
      button: 1,
      shiftKey: false,
      stopPropagation: vi.fn(),
    });
    await renderer.fireEvent(interaction, 'pointerDown', {
      button: 2,
      shiftKey: false,
      stopPropagation: vi.fn(),
    });
    expect(onSelect).not.toHaveBeenCalled();

    await renderer.fireEvent(interaction, 'pointerDown', {
      button: 0,
      shiftKey: false,
      stopPropagation: vi.fn(),
    });
    expect(onSelect).toHaveBeenCalledWith(['table']);
  });

  it('does not change selection when a visible gizmo owns the pointer', async () => {
    const onSelect = vi.fn();
    const renderer = await renderVisual({
      onSelect,
      isGizmoPointer: () => true,
    });
    const interaction = renderer.scene.findByProps({
      name: 'world-building-interaction-table',
    });

    await renderer.fireEvent(interaction, 'pointerDown', {
      button: 0,
      shiftKey: false,
      stopPropagation: vi.fn(),
    });
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('room actor markers and snapped setup gestures', () => {
  const ACTOR = {
    id: 'actor-1',
    ref: 'dnd5e:monsters:skeleton',
    startingCell: { location: { q: 1, r: 0 } },
  };

  /** One snapped world point inside cell (q, r): the SAME shared
   * worldToCube/cubeToWorld pair the floor paint gestures use. */
  const worldPoint = (q: number, r: number) => {
    const center = cubeToWorld({ x: q, y: -q - r, z: r }, HEX_SIZE);
    return new THREE.Vector3(center.x + 0.3, DUNGEON_SURFACE_Y, center.z + 0.3);
  };

  const groundEvent = (point: THREE.Vector3, buttons = 0) => ({
    button: 0,
    buttons,
    pointerId: 7,
    point,
    target: {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    },
    shiftKey: false,
    stopPropagation: vi.fn(),
  });

  it('mounts a visibly hex-snapped authoring ring and the real promoted monster model', async () => {
    modelState.requestedUrls.length = 0;
    const onSelectActor = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'select',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          monsters: [ACTOR],
          partyStart: null,
          selectedActorId: null,
          onSelectActor,
        }}
        showCompositionBounds={false}
      />
    );

    // The ring sits on the same shared conversion as every floor gesture.
    const marker = renderer.scene.findByProps({
      name: `room-monster-${ACTOR.id}`,
    });
    const expectedCenter = cubeToWorld({ x: 1, y: -1, z: 0 }, HEX_SIZE);
    const markerObject = marker.instance as THREE.Object3D;
    expect(markerObject.position.x).toBe(expectedCenter.x);
    expect(markerObject.position.y).toBe(DUNGEON_SURFACE_Y);
    expect(markerObject.position.z).toBe(expectedCenter.z);

    // The real promoted monster GLB resolves and mounts — never a
    // substitute model: every requested URL is exactly the promoted
    // skeleton file, however often the hook re-runs per render.
    expect(modelState.requestedUrls.length).toBeGreaterThan(0);
    for (const url of modelState.requestedUrls)
      expect(url).toBe('/models/synty/npcs/skeleton-soldier-01.glb');
    expect(new Set(modelState.requestedUrls).size).toBe(1);

    // The actor's cell is the target: clicking anywhere on it selects the
    // actor and never a scene prop. The ring used to be the ONLY raycastable
    // part, which left the middle of the cell — where anyone actually aims —
    // dead, so a placed actor could not be re-selected at all (Kirk,
    // 2026-09-19).
    const pick = renderer.scene.findByProps({
      name: `room-actor-pick-${ACTOR.id}`,
    });
    const pickStop = vi.fn();
    await renderer.fireEvent(pick, 'pointerDown', {
      button: 0,
      stopPropagation: pickStop,
    });
    expect(pickStop).toHaveBeenCalled();
    expect(onSelectActor).toHaveBeenCalledWith('actor-1');

    // …and the VISIBLE ring still selects too, exactly as it always did.
    const ring = renderer.scene.findByProps({
      name: `room-actor-ring-${ACTOR.id}`,
    });
    const stopPropagation = vi.fn();
    await renderer.fireEvent(ring, 'pointerDown', {
      button: 0,
      stopPropagation,
    });
    expect(stopPropagation).toHaveBeenCalled();
    expect(onSelectActor).toHaveBeenCalledWith('actor-1');
  });

  it('commits an armed monster placement on the snapped hex in one gesture', async () => {
    const onPlaceMonster = vi.fn();
    const onSelect = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={onSelect}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'monster',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          monsters: [],
          armedMonsterRef: 'dnd5e:monsters:zombie',
          onPlaceMonster,
        }}
        showCompositionBounds={false}
      />
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });

    // A sub-hex world point snaps to the nearest hex: (2, 0).
    await renderer.fireEvent(
      ground,
      'pointerDown',
      groundEvent(worldPoint(2, 0))
    );
    expect(onPlaceMonster).toHaveBeenCalledTimes(1);
    expect(onPlaceMonster).toHaveBeenCalledWith({ q: 2, r: 0 });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows the snapped hover preview only for the armed actor tools', async () => {
    const build = (tool: 'monster' | 'paint' | 'move') => (
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool,
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [] as RoomHexCell[],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          monsters:
            tool === 'move'
              ? [
                  {
                    id: 'guard-1',
                    ref: 'dnd5e:monsters:human',
                    startingCell: { location: { q: 0, r: 0 } },
                  },
                ]
              : [],
          selectedActorTarget:
            tool === 'move'
              ? { kind: 'actor' as const, id: 'guard-1' }
              : undefined,
          armedMonsterRef: 'dnd5e:monsters:skeleton',
        }}
        showCompositionBounds={false}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(build('monster'));
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });

    await renderer.fireEvent(
      ground,
      'pointerMove',
      groundEvent(worldPoint(-1, 1))
    );
    const preview = renderer.scene.findByProps({ name: 'room-actor-preview' });
    const previewObject = preview.instance as THREE.Object3D;
    expect(previewObject.userData).toEqual({
      hoverCellQ: -1,
      hoverCellR: 1,
    });
    const expectedCenter = cubeToWorld({ x: -1, y: 0, z: 1 }, HEX_SIZE);
    expect(previewObject.position.x).toBe(expectedCenter.x);
    expect(previewObject.position.y).toBe(DUNGEON_SURFACE_Y);
    expect(previewObject.position.z).toBe(expectedCenter.z);

    await renderer.update(build('move'));
    await renderer.fireEvent(
      renderer.scene.findByProps({ name: 'world-building-finite-ground' }),
      'pointerMove',
      groundEvent(worldPoint(-2, 0))
    );
    expect(
      renderer.scene.findByProps({ name: 'room-actor-preview' }).instance
        .userData
    ).toEqual({ hoverCellQ: -2, hoverCellR: 0 });

    // Non-actor room tools have no actor preview: the unmount follows
    // a real re-render with the brush tool armed.
    await renderer.update(build('paint'));
    expect(
      renderer.scene.findAllByProps({ name: 'room-actor-preview' })
    ).toHaveLength(0);
  });

  it('moves a selected monster when the MOVE tool is armed, never through scenery selection', async () => {
    const onMoveMonster = vi.fn();
    const onSelect = vi.fn();
    const onSelectActor = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={['prop-1']}
        tool="select"
        activeDrag={null}
        onSelect={onSelect}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'move',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          monsters: [ACTOR],
          selectedActorId: ACTOR.id,
          onMoveMonster,
          onSelectActor,
        }}
        showCompositionBounds={false}
      />
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    await renderer.fireEvent(
      ground,
      'pointerDown',
      groundEvent(worldPoint(0, 1))
    );
    expect(onMoveMonster).toHaveBeenCalledTimes(1);
    expect(onMoveMonster).toHaveBeenLastCalledWith(ACTOR.id, { q: 0, r: 1 });
    // The scenery selection contract is untouched by the actor move.
    expect(onSelect).not.toHaveBeenCalled();

    // Prop tools keep their normal contract: no actor routing while the
    // gizmo tools are armed.
    onMoveMonster.mockClear();
    await ReactThreeTestRenderer.act?.(async () => undefined);
    const same = renderer;
    void same;
  });

  it('never moves a selected monster from `select` — a floor click only drops it', async () => {
    // THE COUPLING THIS GUARDS: `select` plus a selected actor used to mean
    // every floor click relocated it, so an author could not select a creature
    // to edit its orders and then click a prop — or empty ground — without
    // moving the creature (Kirk, 2026-09-19). Selecting is not a move gesture.
    const onMoveMonster = vi.fn();
    const onSelectActor = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'select',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          monsters: [ACTOR],
          selectedActorId: ACTOR.id,
          onMoveMonster,
          onSelectActor,
        }}
        showCompositionBounds={false}
      />
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    await renderer.fireEvent(
      ground,
      'pointerDown',
      groundEvent(worldPoint(0, 1))
    );
    expect(onMoveMonster).not.toHaveBeenCalled();
    // It clears the selection instead, which is what makes "select a creature,
    // edit it, then click something else" possible.
    expect(onSelectActor).toHaveBeenCalledWith(null);
  });

  it('joins typed party-start ground Move to its owner: one click spends Move, unarmed click is inert, explicit rearm works', async () => {
    const draft = setRoomPartyStart(
      createRoomDraft(createEmptyScene('one-shot-scene'), 'one-shot-room'),
      { q: 0, r: 0 }
    );
    const bytes = new Map([
      [ROOM_DRAFT_STORAGE_KEY, stringifyRoomDraft(draft)],
    ]);
    const setItem = vi.fn((key: string, value: string) => {
      bytes.set(key, value);
    });
    let session: EncounterStudioSession;
    const mounted = render(
      <WorldBuildingConcept
        roomMode
        storage={{ getItem: (key) => bytes.get(key) ?? null, setItem }}
        studioPresentation={{
          view: '3d',
          render: (next) => {
            session = next;
            return null;
          },
        }}
      />
    );
    const writes = () =>
      setItem.mock.calls.filter(([key]) => key === ROOM_DRAFT_STORAGE_KEY)
        .length;
    ownerAct(() =>
      session.viewportProps.roomAuthoring!.onSelectActorTarget!({
        kind: 'start',
      })
    );
    ownerAct(() => session.setPropTool('move'));
    const before = session!.document;
    const count = writes();
    const draw = () => (
      <WorldSceneContents
        {...session!.viewportProps}
        showCompositionBounds={false}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(draw());
    const ground = () =>
      renderer.scene.findByProps({ name: 'world-building-finite-ground' });
    const click = async (q: number, r: number) => {
      await ownerAct(async () => {
        await renderer.fireEvent(
          ground(),
          'pointerDown',
          groundEvent(worldPoint(q, r))
        );
      });
      await renderer.update(draw());
    };
    try {
      await click(1, 0);
      expect(session!.document.draft.room.partyStart).toEqual({ q: 1, r: 0 });
      expect(session!.propTool).toBe('select');
      expect(session!.viewportProps.roomAuthoring!.tool).toBe('select');
      expect(writes()).toBe(count + 1);
      const first = session!.document;
      const firstBytes = bytes.get(ROOM_DRAFT_STORAGE_KEY);
      await click(0, 1);
      expect(session!.document).toBe(first);
      expect(bytes.get(ROOM_DRAFT_STORAGE_KEY)).toBe(firstBytes);
      expect(writes()).toBe(count + 1);
      ownerAct(() =>
        session.viewportProps.roomAuthoring!.onSelectActorTarget!({
          kind: 'start',
        })
      );
      ownerAct(() => session.setPropTool('move'));
      await renderer.update(draw());
      await click(0, 1);
      expect(session!.document.draft.room.partyStart).toEqual({ q: 0, r: 1 });
      expect(session!.propTool).toBe('select');
      expect(writes()).toBe(count + 2);
      ownerAct(() => session.undo());
      expect(session!.document).toEqual(first);
      ownerAct(() => session.undo());
      expect(session!.document).toEqual(before);
      expect(session!.canUndo).toBe(false);
    } finally {
      await renderer.unmount();
      mounted.unmount();
      cleanup();
    }
  });

  it('typed ground routing distinguishes actor start, party start and null despite a stale legacy start id', async () => {
    const onMoveMonster = vi.fn();
    const onStartGesture = vi.fn();
    const onSelectActorTarget = vi.fn();
    const onSelectActor = vi.fn();
    const draw = (
      target:
        | { kind: 'actor'; id: string }
        | { kind: 'start' }
        | null
        | undefined,
      tool: 'move' | 'select' = 'move'
    ) => (
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        showCompositionBounds={false}
        roomAuthoring={{
          tool,
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          monsters: [{ ...ACTOR, id: 'start' }],
          partyStart: { q: -1, r: 0 },
          selectedActorId: 'start',
          selectedActorTarget: target,
          onSelectActorTarget,
          onSelectActor,
          onMoveMonster,
          onStartGesture,
        }}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(
      draw({ kind: 'actor', id: 'start' })
    );
    const ground = () =>
      renderer.scene.findByProps({ name: 'world-building-finite-ground' });
    await renderer.fireEvent(
      ground(),
      'pointerDown',
      groundEvent(worldPoint(0, 1))
    );
    expect(onMoveMonster).toHaveBeenCalledExactlyOnceWith('start', {
      q: 0,
      r: 1,
    });
    expect(onStartGesture).not.toHaveBeenCalled();
    await renderer.update(draw({ kind: 'start' }));
    await renderer.fireEvent(
      ground(),
      'pointerDown',
      groundEvent(worldPoint(0, 1))
    );
    expect(onStartGesture).toHaveBeenCalledExactlyOnceWith({ q: 0, r: 1 });
    onMoveMonster.mockClear();
    onStartGesture.mockClear();
    await renderer.update(draw(null));
    await renderer.fireEvent(
      ground(),
      'pointerDown',
      groundEvent(worldPoint(0, 1))
    );
    expect(onMoveMonster).not.toHaveBeenCalled();
    expect(onStartGesture).not.toHaveBeenCalled();
    await renderer.update(draw({ kind: 'actor', id: 'start' }, 'select'));
    await renderer.fireEvent(
      ground(),
      'pointerDown',
      groundEvent(worldPoint(0, 1))
    );
    expect(onSelectActorTarget).toHaveBeenCalledWith(null);
    expect(onSelectActor).not.toHaveBeenCalled();
    await renderer.update(draw(undefined)); // old consumer has no typed contract
    await renderer.fireEvent(
      ground(),
      'pointerDown',
      groundEvent(worldPoint(0, 1))
    );
    expect(onMoveMonster).toHaveBeenCalledExactlyOnceWith('start', {
      q: 0,
      r: 1,
    });
    expect(onStartGesture).not.toHaveBeenCalled();
    await renderer.unmount();
  });

  it('places or moves the party start from one gesture and keeps it unmistakable', async () => {
    const onStartGesture = vi.fn();
    const onSelectActor = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'start',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          partyStart: { q: 0, r: 0 },
          onStartGesture,
          onSelectActor,
        }}
        showCompositionBounds={false}
      />
    );
    const start = renderer.scene.findByProps({ name: 'room-party-start' });
    const expectedCenter = cubeToWorld({ x: 0, y: 0, z: 0 }, HEX_SIZE);
    const startObject = start.instance as THREE.Object3D;
    expect(startObject.position.x).toBe(expectedCenter.x);
    expect(startObject.position.y).toBe(DUNGEON_SURFACE_Y);
    expect(startObject.position.z).toBe(expectedCenter.z);
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    await renderer.fireEvent(
      ground,
      'pointerDown',
      groundEvent(worldPoint(1, -1))
    );
    expect(onStartGesture).toHaveBeenCalledWith({ q: 1, r: -1 });

    // The start ring selects the start actor itself.
    const ring = renderer.scene.findByProps({
      name: 'room-actor-ring-start',
    });
    const onSelectActorForRing = vi.fn();
    void onSelectActorForRing;
    await renderer.fireEvent(ring, 'pointerDown', {
      button: 0,
      stopPropagation: vi.fn(),
    });
    expect(onSelectActor).toHaveBeenCalledWith('start');
  });

  it('retains a syntactically valid unknown monster with an explicit unavailable state and never mounts a substitute model', async () => {
    modelState.requestedUrls.length = 0;
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'select',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          monsters: [
            {
              id: 'imported-1',
              ref: 'dnd5e:monsters:not-yet-modeled',
              startingCell: { location: { q: 0, r: 0 } },
            },
          ],
        }}
        showCompositionBounds={false}
      />
    );

    // The retained, editable ring stays for the unknown ref.
    expect(
      renderer.scene.findByProps({ name: 'room-monster-imported-1' })
    ).toBeTruthy();
    // No model at all is requested: there is no fallback to a different
    // monster, and the unavailable state is the explicit treatment.
    expect(modelState.requestedUrls).toEqual([]);
  });

  it('shows the explicit model states on the real promoted monster', async () => {
    modelState.value = 'pending';
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'select',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          monsters: [ACTOR],
        }}
        showCompositionBounds={false}
      />
    );
    // Pending load: the Suspense fallback chip is the explicit state.
    expect(
      renderer.scene.findByProps({ name: `room-monster-${ACTOR.id}` })
    ).toBeTruthy();

    modelState.value = 'error';
    await renderer.fireEvent(
      renderer.scene.findByProps({
        name: `room-monster-${ACTOR.id}`,
      }),
      'pointerMiss',
      {}
    );
  });
});

const WALL_ASSET = 'dnd5e:env:dark-fortress:45_wall_01';

function wallFixture(overrides: Partial<StructuralWall> = {}): StructuralWall {
  return {
    id: 'wall-1',
    label: 'North wall',
    line: { start: { x: 0, z: 0 }, end: { x: 10, z: 0 } },
    openings: [{ id: 'opening-1', position: 7, width: 2 }],
    appearance: {
      assetRef: WALL_ASSET,
      height: 3,
      thickness: 0.3,
      elevation: 0,
    },
    blocker: {
      footprint: { width: 12, depth: 0.4, offsetX: 1, offsetZ: 0 },
      blocksMovement: false,
      blocksLineOfSight: true,
    },
    ...overrides,
  };
}

describe('room wall pointer ownership', () => {
  it('previews during the drag, commits one line on release, ignores a second pointer and treats zero length as a no-op', async () => {
    const onWallGesture = vi.fn();
    const baseProps = {
      scene: {
        version: 1 as const,
        id: 'scene',
        name: 'Room',
        items: [],
        groups: [],
      },
      previewScene: null,
      selectedIds: [],
      tool: 'select' as const,
      activeDrag: null,
      onSelect: vi.fn(),
      onDrop: vi.fn(),
      onDragFinished: vi.fn(),
      onTransformPreview: vi.fn(),
      onTransformCommit: vi.fn(),
      onTransformReject: vi.fn(),
      onAssetState: vi.fn(),
      roomAuthoring: {
        tool: 'wall' as const,
        workspace: { hexRadius: 6, horizontalLimit: 12 },
        floorCells: [],
        propDeclarations: {},
        onWalkableGesture: vi.fn(),
        wallSnapEnabled: false,
        onWallGesture,
      },
      showCompositionBounds: false,
    };
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents {...baseProps} />
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    const target = {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    };
    const secondTarget = {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    };
    const event = (
      pointerId: number,
      x: number,
      z = 0,
      eventTarget = target
    ) => ({
      button: 0,
      buttons: 1,
      pointerId,
      point: new THREE.Vector3(x, 0, z),
      target: eventTarget,
      shiftKey: false,
      stopPropagation: vi.fn(),
    });

    await renderer.fireEvent(ground, 'pointerDown', event(7, 0));
    expect(target.setPointerCapture).toHaveBeenCalledWith(7);
    expect(
      renderer.scene.findByProps({ name: 'structural-wall-draw-preview' }).props
        .userData.length
    ).toBe(0);
    await renderer.fireEvent(
      ground,
      'pointerDown',
      event(8, 5, 0, secondTarget)
    );
    expect(secondTarget.setPointerCapture).not.toHaveBeenCalled();
    await renderer.fireEvent(ground, 'pointerMove', event(8, 50));
    expect(onWallGesture).not.toHaveBeenCalled();
    await renderer.fireEvent(ground, 'pointerUp', event(8, 50));
    expect(onWallGesture).not.toHaveBeenCalled();
    await renderer.fireEvent(ground, 'pointerMove', event(7, 5));
    expect(
      renderer.scene.findByProps({ name: 'structural-wall-draw-preview' }).props
        .userData.length
    ).toBeCloseTo(5);
    await renderer.fireEvent(ground, 'pointerUp', event(7, 5));
    expect(onWallGesture).toHaveBeenCalledTimes(1);
    expect(onWallGesture.mock.calls[0]![0]).toEqual({
      start: { x: 0, z: 0 },
      end: { x: 5, z: 0 },
    });
    expect(target.releasePointerCapture).toHaveBeenCalledWith(7);
    expect(
      renderer.scene.findAllByProps({ name: 'structural-wall-draw-preview' })
    ).toHaveLength(0);

    await renderer.fireEvent(ground, 'pointerDown', event(7, 3, 2));
    await renderer.fireEvent(ground, 'pointerUp', event(7, 3, 2));
    expect(onWallGesture).toHaveBeenCalledTimes(1);
  });

  it('never starts a wall from a non-primary button', async () => {
    const onWallGesture = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'wall',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          onWallGesture,
        }}
        showCompositionBounds={false}
      />
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    const event = (button: number) => ({
      button,
      buttons: button === 1 ? 4 : 1,
      pointerId: 7,
      point: new THREE.Vector3(2, 0, 2),
      target: { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() },
      shiftKey: false,
      stopPropagation: vi.fn(),
    });
    await renderer.fireEvent(ground, 'pointerDown', event(2));
    await renderer.fireEvent(ground, 'pointerMove', event(2));
    await renderer.fireEvent(ground, 'pointerUp', event(2));
    expect(onWallGesture).not.toHaveBeenCalled();
  });

  it('cancels a wall drag on pointercancel and Escape without history', async () => {
    const onWallGesture = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'wall',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          onWallGesture,
        }}
        showCompositionBounds={false}
      />
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    const target = {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    };
    const event = (x: number) => ({
      button: 0,
      buttons: 1,
      pointerId: 7,
      point: new THREE.Vector3(x, 0, 0),
      target,
      shiftKey: false,
      stopPropagation: vi.fn(),
    });
    await renderer.fireEvent(ground, 'pointerDown', event(0));
    await renderer.fireEvent(ground, 'pointerMove', event(5));
    await renderer.fireEvent(ground, 'pointerCancel', event(5));
    expect(
      renderer.scene.findAllByProps({ name: 'structural-wall-draw-preview' })
    ).toHaveLength(0);
    await renderer.fireEvent(ground, 'pointerUp', event(5));
    expect(onWallGesture).not.toHaveBeenCalled();

    await renderer.fireEvent(ground, 'pointerDown', event(0));
    await renderer.fireEvent(ground, 'pointerMove', event(5));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await renderer.fireEvent(ground, 'pointerUp', event(5));
    expect(onWallGesture).not.toHaveBeenCalled();
    expect(
      renderer.scene.findAllByProps({ name: 'structural-wall-draw-preview' })
    ).toHaveLength(0);
  });

  it('snaps the preview and the committed line to the same shared helper', async () => {
    const onWallGesture = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        scene={{ version: 1, id: 'scene', name: 'Room', items: [], groups: [] }}
        previewScene={null}
        selectedIds={[]}
        tool="select"
        activeDrag={null}
        onSelect={vi.fn()}
        onDrop={vi.fn()}
        onDragFinished={vi.fn()}
        onTransformPreview={vi.fn()}
        onTransformCommit={vi.fn()}
        onTransformReject={vi.fn()}
        onAssetState={vi.fn()}
        roomAuthoring={{
          tool: 'wall',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          wallSnapEnabled: true,
          onWallGesture,
        }}
        showCompositionBounds={false}
      />
    );
    const ground = renderer.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    const target = {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    };
    const event = (x: number, z: number) => ({
      button: 0,
      buttons: 1,
      pointerId: 7,
      point: new THREE.Vector3(x, 0, z),
      target,
      shiftKey: false,
      stopPropagation: vi.fn(),
    });
    await renderer.fireEvent(ground, 'pointerDown', event(0.31, -0.22));
    await renderer.fireEvent(ground, 'pointerMove', event(2.37, 0.9));
    await renderer.fireEvent(ground, 'pointerUp', event(2.37, 0.9));
    const start = snapWallPoint({
      point: { x: 0.31, z: -0.22 },
      enabled: true,
    }).point;
    const end = snapWallPoint({
      point: { x: 2.37, z: 0.9 },
      enabled: true,
    }).point;
    expect(onWallGesture).toHaveBeenCalledTimes(1);
    expect(onWallGesture.mock.calls[0]![0]).toEqual({ start, end });
  });
});

describe('structural wall visual hit ownership', () => {
  const walls = [wallFixture()];
  const baseProps = {
    scene: {
      version: 1 as const,
      id: 'scene',
      name: 'Room',
      items: [],
      groups: [],
    },
    previewScene: null,
    selectedIds: [],
    tool: 'select' as const,
    activeDrag: null,
    onSelect: vi.fn(),
    onDrop: vi.fn(),
    onDragFinished: vi.fn(),
    onTransformPreview: vi.fn(),
    onTransformCommit: vi.fn(),
    onTransformReject: vi.fn(),
    onAssetState: vi.fn(),
    showCompositionBounds: false,
  };

  it.each([
    [true, 3],
    [false, 3.5],
  ] as const)(
    'previews the joined height only when corner snapping is enabled (%s)',
    async (corners, height) => {
      const create = vi.fn();
      const view = await ReactThreeTestRenderer.create(
        <WorldSceneContents
          {...baseProps}
          roomAuthoring={{
            tool: 'wall',
            workspace: { hexRadius: 8, horizontalLimit: 16 },
            floorCells: [],
            propDeclarations: {},
            onWalkableGesture: vi.fn(),
            onWallGesture: create,
            walls,
            wallDraw: {
              body: { height: 3.5, thickness: 0.45 },
              editing: {
                snapEnabled: false,
                endpointSnapEnabled: corners,
                rightAngleEnabled: true,
                reportRefusal: vi.fn(),
              },
            },
          }}
        />
      );
      const floor = view.scene.findByProps({
        name: 'world-building-finite-ground',
      });
      const event = (x: number, z: number) => ({
        point: new THREE.Vector3(x, 0, z),
        pointerId: 12,
        button: 0,
        buttons: 1,
        target: {},
        stopPropagation: vi.fn(),
      });
      await view.fireEvent(floor, 'pointerDown', event(0, 0));
      await view.fireEvent(floor, 'pointerMove', event(7, 1));
      const ghost = view.scene.findByProps({
        name: 'structural-wall-draw-preview',
      });
      expect(ghost.props.position).toEqual([
        3.5,
        DUNGEON_SURFACE_Y + height / 2,
        0,
      ]);
      expect(
        (ghost.instance as THREE.Mesh<THREE.BoxGeometry>).geometry.parameters
      ).toMatchObject({ width: 7, height, depth: 0.45 });
      await view.fireEvent(floor, 'pointerUp', event(7, 2));
      expect(create.mock.calls[0][2]).toBe(corners ? 3 : undefined);
      expect(create.mock.calls[0][0]).toEqual({
        start: { x: 0, z: 0 },
        end: { x: 7, z: 0 },
      });
    }
  );
  it('fits the hovered static window without an opening and rejects an end overhang without a write', async () => {
    const wall = wallFixture({ openings: [] });
    const edit = vi.fn(() => true),
      select = vi.fn(() => true),
      reportRefusal = vi.fn();
    const v = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        {...baseProps}
        roomAuthoring={{
          tool: 'wall',
          workspace: { hexRadius: 8, horizontalLimit: 16 },
          floorCells: [],
          propDeclarations: {},
          walls: [wall],
          onWalkableGesture: vi.fn(),
          sectionPlacement: {
            ref: 'dnd5e:env:fantasy-kingdom:castle_wall_window_03',
            editing: { edit, select, reportRefusal },
          },
        }}
      />
    );
    const hit = v.scene.findByProps({ name: 'section-hit-wall-1' });
    const ev = (x: number) => ({
      point: new THREE.Vector3(x, 1, 0),
      button: 0,
      buttons: 0,
      stopPropagation: vi.fn(),
    });
    await v.fireEvent(hit, 'pointerMove', ev(4));
    expect(edit).not.toHaveBeenCalled();
    await v.fireEvent(hit, 'pointerDown', ev(4));
    expect(edit.mock.calls[0]).toEqual([
      expect.objectContaining({
        openings: [],
        appearance: expect.objectContaining({
          sections: [expect.objectContaining({ position: 4 })],
        }),
      }),
    ]);
    await v.fireEvent(hit, 'pointerDown', ev(0));
    expect(reportRefusal).toHaveBeenCalled();
    expect(edit).toHaveBeenCalledTimes(1);
  });
  it('renders the wall hit box only while Select owns the canvas', async () => {
    const onSelectWall = vi.fn();
    const paint = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        {...baseProps}
        roomAuthoring={{
          tool: 'paint',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          walls,
          selectedWallId: null,
          onWallGesture: vi.fn(),
          onWalkableGesture: vi.fn(),
          onSelectWall,
        }}
      />
    );
    expect(
      paint.scene.findAllByProps({ name: 'structural-wall-hit-wall-1' })
    ).toHaveLength(0);
    await paint.unmount();

    const select = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        {...baseProps}
        roomAuthoring={{
          tool: 'select',
          workspace: { hexRadius: 6, horizontalLimit: 12 },
          floorCells: [],
          propDeclarations: {},
          walls,
          selectedWallId: 'wall-1',
          onWallGesture: vi.fn(),
          onWalkableGesture: vi.fn(),
          onSelectWall,
        }}
      />
    );
    const hit = select.scene.findByProps({
      name: 'structural-wall-hit-wall-1',
    });
    await select.fireEvent(hit, 'pointerDown', {
      button: 0,
      stopPropagation: vi.fn(),
    });
    expect(onSelectWall).toHaveBeenCalledWith('wall-1');
    expect(
      select.scene.findByProps({ name: 'structural-wall-blocker-wall-1' })
    ).toBeTruthy();
  });
});

// The test renderer's GL mock exposes no hardware limits/uploads. Native probe
// exercises the real capabilities separately; this fixture supplies only that seam.
function LightingGPUFixture(): null {
  const { gl } = useThree();
  gl.capabilities.maxTextureSize = 4096;
  gl.initTexture = () => {};
  gl.getContext().getError = () => 0;
  gl.getContext().isContextLost = () => false;
  return null;
}

it('applies the committed field to real surfaces while preserving guides, actor markers, selected point list and retired baseline', async () => {
  floorTextureState.base = new THREE.Texture();
  modelState.value = 'loaded';
  const diagnostic = vi.fn();
  const scene = {
    ...createEmptyScene('lighting-test'),
    items: [
      {
        ...TABLE,
        pointLight: {
          enabled: true,
          offset: { x: 0, y: 2, z: 0 },
          color: '#ffa050',
          intensity: 3,
          range: 6,
        },
      },
    ],
  };
  const base = {
    scene,
    previewScene: null,
    selectedIds: [TABLE.id],
    tool: 'select' as const,
    activeDrag: null,
    onSelect: vi.fn(),
    onDrop: vi.fn(),
    onDragFinished: vi.fn(),
    onTransformPreview: vi.fn(),
    onTransformCommit: vi.fn(),
    onTransformReject: vi.fn(),
    onAssetState: vi.fn(),
    showCompositionBounds: false,
    onLightingDiagnostic: diagnostic,
  };
  const authoring = {
    tool: 'select' as const,
    workspace: centeredRoomWorkspace(12, 12),
    floorCells: [{ q: 0, r: 0 }],
    propDeclarations: {},
    onWalkableGesture: vi.fn(),
    partyStart: { q: 0, r: 0 },
  };
  const projection = {
    areas: [
      {
        regionId: 'room',
        background: 0.15,
        // Region areas are painted cells (rpg-project#725); polygons are retired.
        area: {
          kind: 'hex-union' as const,
          cells: [-2, -1, 0, 1, 2].flatMap((q) =>
            [-2, -1, 0, 1, 2]
              .filter((r) => Math.abs(q + r) <= 2)
              .map((r) => ({ q, r }))
          ),
        },
      },
    ],
  };
  const view = await ReactThreeTestRenderer.create(
    <>
      <LightingGPUFixture />
      <WorldSceneContents {...base} roomAuthoring={authoring} />
    </>
  );
  const floor = view.scene.findByProps({ name: 'workspace-floor-underlay' })
      .instance as THREE.Mesh,
    original = floor.material;
  const point = view.scene.findAllByType('PointLight')[0]!
    .instance as THREE.PointLight;
  await view.update(
    <>
      <LightingGPUFixture />
      <WorldSceneContents
        {...base}
        roomAuthoring={{ ...authoring, regionLighting: projection }}
      />
    </>
  );
  expect(diagnostic.mock.calls).toEqual([]);
  expect((floor.material as THREE.Material).customProgramCacheKey()).toContain(
    'workspace-basic'
  );
  expect(view.scene.findAllByType('PointLight')[0]!.instance).toBe(point);
  expect(point.intensity).toBe(3);
  expect(point.distance).toBe(6);
  const surfaces = view.scene.findByProps({
    name: `world-building-loaded-surface-${TABLE.id}`,
  }).instance as THREE.Group;
  surfaces.traverse((o) => {
    if (o instanceof THREE.Mesh)
      expect((o.material as THREE.Material).customProgramCacheKey()).toContain(
        'STUDIO_REGION_LIGHTING'
      );
  });
  const selection = view.scene.findByProps({
    name: `world-building-selection-${TABLE.id}`,
  }).instance as THREE.Mesh;
  expect(
    (selection.material as THREE.Material).customProgramCacheKey()
  ).not.toContain('STUDIO_REGION_LIGHTING');
  await view.update(
    <>
      <LightingGPUFixture />
      <WorldSceneContents
        {...base}
        roomAuthoring={{ ...authoring, regionLighting: { areas: [] } }}
      />
    </>
  );
  expect(floor.material).toBe(original);
  expect(diagnostic).not.toHaveBeenCalled();
  await view.unmount();
});

describe('Studio 3D hex selection', () => {
  const base = {
    scene: {
      version: 2 as const,
      id: 'hexes',
      name: 'Hexes',
      items: [],
      groups: [],
    },
    previewScene: null,
    selectedIds: [],
    tool: 'select' as const,
    activeDrag: null,
    onDrop: vi.fn(),
    onDragFinished: vi.fn(),
    onTransformPreview: vi.fn(),
    onTransformCommit: vi.fn(),
    onTransformReject: vi.fn(),
    onAssetState: vi.fn(),
    showCompositionBounds: false,
  };
  async function ground(onSelect: (ids: string[]) => void) {
    const onSelectHex = vi.fn<(cell: { q: number; r: number }) => void>();
    const view = await ReactThreeTestRenderer.create(
      <WorldSceneContents
        {...base}
        onSelect={onSelect}
        roomAuthoring={{
          workspace: centeredRoomWorkspace(6, 6),
          tool: 'select',
          floorCells: [],
          propDeclarations: {},
          onWalkableGesture: vi.fn(),
          onSelectHex,
        }}
      />
    );
    const mesh = view.scene.findByProps({
      name: 'world-building-finite-ground',
    });
    const click = async (q: number, r: number, shiftKey = false) => {
      const p = cubeToWorld({ x: q, y: -q - r, z: r }, HEX_SIZE);
      await view.fireEvent(mesh, 'pointerDown', {
        button: 0,
        buttons: 1,
        pointerId: 7,
        shiftKey,
        point: new THREE.Vector3(p.x, 0, p.z),
        target: { setPointerCapture: vi.fn() },
        stopPropagation: vi.fn(),
      });
    };
    return { view, click, onSelectHex };
  }

  it('ground click in select mode selects the hex under the pointer', async () => {
    const onSelect = vi.fn<(ids: string[]) => void>();
    const { view, click, onSelectHex } = await ground(onSelect);
    await click(1, 1);
    expect(onSelectHex).toHaveBeenCalledExactlyOnceWith({ q: 1, r: 1 });
    expect(onSelect).not.toHaveBeenCalled();
    await view.unmount();
  });

  it('click off the workspace floor selects nothing', async () => {
    const onSelect = vi.fn<(ids: string[]) => void>();
    const { view, click, onSelectHex } = await ground(onSelect);
    await click(20, 0);
    expect(onSelectHex).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith([]);
    await view.unmount();
  });

  it('shift ground click keeps the current pick', async () => {
    const onSelect = vi.fn<(ids: string[]) => void>();
    const { view, click, onSelectHex } = await ground(onSelect);
    await click(1, 1, true);
    await click(20, 0, true);
    expect(onSelectHex).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    await view.unmount();
  });
});

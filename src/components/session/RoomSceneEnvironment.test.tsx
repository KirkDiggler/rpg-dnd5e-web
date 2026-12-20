import { type RoomWorkspace } from '@/concepts/world-building/workspaceGeometry';
import { ClearanceBinding, ClearanceView } from '@/rendering/clearanceMaterial';
import type { MaterialChannelAdjustment } from '@/rendering/materialChannelTypes';
import { PlayerClearance } from '@/rendering/playerClearance';
import {
  DoorState,
  type DoorInfo,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { useContext } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * RoomSceneEnvironment render tests. The canonical room presentation
 * must reach the SHARED World Building leaves exactly once, at the exact
 * already-world-posed source poses (negative/fractional x/z, continuous
 * yaw, visual-only height), over the whole workspace Crypt floor at the
 * authoring radius — with named load/error states instead of silent
 * losses or substituted assets, and no group/support re-transform.
 */
const hoisted = vi.hoisted(() => ({
  catalogStatus: 'ready' as 'idle' | 'loading' | 'ready' | 'failed',
  leafMode: 'ready' as 'ready' | 'pending' | 'error',
  legacyLeafCalls: [] as Array<{
    name: string;
    variant: unknown;
    position: [number, number, number];
    rotationY: number;
    heightScale: number;
  }>,
  generatedLeafCalls: [] as Array<{
    materialChannels?: readonly MaterialChannelAdjustment[];
    assetRef: string;
    position: [number, number, number];
    rotationY: number;
    heightScale: number;
  }>,
  floorSurfaceCalls: [] as Array<{
    radius: number;
    workspace: RoomWorkspace;
    profile: unknown;
  }>,
}));

vi.mock('@/components/session/useDungeonShellCatalog', () => ({
  useDungeonShellCatalog: () => {
    if (hoisted.catalogStatus === 'ready') {
      return {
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
      };
    }
    return { status: hoisted.catalogStatus };
  },
}));

vi.mock('@/concepts/world-building/WorkspaceFloorUnderlay', () => ({
  WorkspaceFloorSurface: ({
    radius,
    workspace,
    profile,
  }: {
    radius: number;
    workspace: RoomWorkspace;
    profile: unknown;
  }) => {
    hoisted.floorSurfaceCalls.push({ radius, workspace, profile });
    return <group name="stub-workspace-floor-surface" />;
  },
}));

vi.mock('@/components/hex-grid/PropModel', () => ({
  PropModel: ({
    variant,
    position,
    rotationY,
    heightScale,
  }: {
    variant: unknown;
    position: [number, number, number];
    rotationY: number;
    heightScale: number;
  }) => {
    hoisted.legacyLeafCalls.push({
      name: 'stub-legacy-prop',
      variant,
      position,
      rotationY,
      heightScale,
    });
    if (hoisted.leafMode === 'error') throw new Error('legacy asset failed');
    if (hoisted.leafMode === 'pending') throw new Promise<never>(() => {});
    return <group name="stub-legacy-prop" />;
  },
}));

vi.mock('@/components/hex-grid/WorldAssetModel', () => ({
  WorldAssetModel: ({
    materialChannels,
    assetRef,
    position,
    rotationY,
    heightScale,
  }: {
    materialChannels?: readonly MaterialChannelAdjustment[];
    assetRef: string;
    position: [number, number, number];
    rotationY: number;
    heightScale: number;
  }) => {
    const clearance = useContext(ClearanceBinding);
    hoisted.generatedLeafCalls.push({
      ...(materialChannels ? { materialChannels } : {}),
      assetRef,
      position,
      rotationY,
      heightScale,
    });
    if (hoisted.leafMode === 'error') throw new Error('asset failed');
    if (hoisted.leafMode === 'pending') throw new Promise<never>(() => {});
    return (
      <group name="stub-world-asset" userData={{ clearance: !!clearance }} />
    );
  },
}));

import { castleRectangleCells } from '@/concepts/encounter-studio/fixtures/castleWorkspace';
import { WORLD_BUILDING_CATALOG_BY_REF } from '@/concepts/world-building/catalog';
import { contentWorkspace } from '@/concepts/world-building/contentGrid';
import {
  createRoomDraft,
  paintCells,
  type RoomScenePresentation,
} from '@/concepts/world-building/roomDraft';
import { RoomSceneEnvironment, RoomSceneItem } from './RoomSceneEnvironment';

const presentation: RoomScenePresentation = {
  coordinateFrame: {
    horizontalPlane: 'world-xz' as const,
    verticalAxis: 'world-y-up' as const,
    distanceUnit: 'world-scene-unit' as const,
    hexRadius: 1 as const,
    footprintFrame: 'owner-local-xz' as const,
  },
  // No stored workspace (rpg-project#725 R3): an unpainted room; the floor
  // grid is derived from the content (the scene items here).
  room: createRoomDraft(
    { version: 1, id: 'scene-1', name: 'Workshop', items: [], groups: [] },
    'room-1'
  ).room,
  scene: {
    version: 1 as const,
    id: 'scene-1',
    name: 'Workshop',
    items: [
      {
        id: 'table',
        kind: 'prop' as const,
        assetRef: 'dnd5e:props:torture-table',
        label: 'Table',
        transform: { x: -2.25, y: 0, z: 1.3, rotationY: 0.37 },
        heightScale: 1.5,
        parentId: 'furniture',
      },
      {
        id: 'candles',
        kind: 'prop' as const,
        assetRef: 'dnd5e:props:candles',
        label: 'Candles',
        transform: { x: -2.1, y: 1.2, z: 1.25, rotationY: 0.37 },
        parentId: 'furniture',
        supportId: 'table',
        pointLight: {
          enabled: true,
          offset: { x: 0, y: 0.5, z: 0 },
          color: '#ff9d52',
          intensity: 1.1,
          range: 2.6,
        },
      },
      {
        id: 'fort-wall',
        kind: 'prop' as const,
        assetRef: 'dnd5e:env:dark-fortress:45_wall_01',
        label: 'Fort wall',
        transform: { x: 1.5, y: 0, z: -0.75, rotationY: -0.4 },
      },
    ],
    groups: [
      {
        id: 'furniture',
        kind: 'group' as const,
        label: 'Furniture',
        transform: { x: -2.175, y: 0.6, z: 1.275, rotationY: 0.37 },
      },
    ],
  },
};

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  hoisted.catalogStatus = 'ready';
  hoisted.leafMode = 'ready';
  hoisted.legacyLeafCalls = [];
  hoisted.generatedLeafCalls = [];
  hoisted.floorSurfaceCalls = [];
});

function nodes(
  renderer: Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>,
  name: string
) {
  return renderer.scene.findAll((node) => node.instance?.name === name);
}

describe('RoomSceneEnvironment', () => {
  it('only gives the live room prop clearance, not memory, supplied, closed or role-defined doors', async () => {
    const item = {
      id: 'item',
      kind: 'prop' as const,
      label: 'pillar',
      assetRef: 'dnd5e:props:keep-regalia:heraldic_banner_pillar_01',
      transform: { x: 0, y: 0, z: 4, rotationY: 0 },
    };
    const closed = new Map([
      ['keep/item', { state: DoorState.CLOSED } as DoorInfo],
    ]);
    const rendered = await ReactThreeTestRenderer.create(
      <ClearanceView.Provider value={new PlayerClearance()}>
        <RoomSceneItem item={item} />
        <RoomSceneItem item={item} remembered />
        <RoomSceneItem item={item} suppliedDoorId="unobserved" />
        <RoomSceneItem item={item} dungeonKey="keep" doors={closed} />
        <RoomSceneItem
          item={{
            ...item,
            assetRef: 'dnd5e:env:dark-fortress:wall_door_double_01',
          }}
        />
      </ClearanceView.Provider>
    );
    const bindings: boolean[] = [];
    rendered.scene.instance.traverse((o) => {
      if (o.name === 'stub-world-asset') bindings.push(o.userData.clearance);
    });
    expect(bindings).toEqual([true, false, false, false, false]);
    await rendered.unmount();
  });
  it('passes captured prop channels through the shared catalog/model adapters', async () => {
    const captured = structuredClone(presentation);
    const materialChannels: MaterialChannelAdjustment[] = [
      {
        targetId: 'body',
        normal: { mode: 'scale', multiplier: 1 },
        emissive: { mode: 'off' },
      },
    ];
    captured.scene.items[2].materialChannels = materialChannels;
    const renderer = await ReactThreeTestRenderer.create(
      <RoomSceneEnvironment presentation={captured} />
    );
    expect(hoisted.generatedLeafCalls[0].materialChannels).toEqual(
      materialChannels
    );
    await renderer.unmount();
  });
  it('renders each canonical item exactly once through the shared leaves at the exact source poses', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <RoomSceneEnvironment presentation={presentation} />
    );

    expect(hoisted.legacyLeafCalls).toHaveLength(2);
    const [table, candles] = hoisted.legacyLeafCalls;
    // The exact catalog entry's variant reaches the legacy leaf — no
    // substitute, no re-derived variant.
    const tableEntry = WORLD_BUILDING_CATALOG_BY_REF.get(
      'dnd5e:props:torture-table'
    );
    expect(tableEntry?.source).toBe('legacy');
    if (tableEntry?.source === 'legacy') {
      expect(table!.variant).toBe(tableEntry.variant);
    }
    // Negative/fractional source position, continuous yaw, visual-only
    // height — verbatim, with the shared leaf adding the one surface lift
    // and nothing else.
    expect(table!.position).toEqual([-2.25, 0, 1.3]);
    expect(table!.rotationY).toBe(0.37);
    expect(table!.heightScale).toBe(1.5);
    expect(candles!.position).toEqual([-2.1, 1.2, 1.25]);
    expect(candles!.rotationY).toBe(0.37);
    // Missing heightScale means normal height — passed as 1, not invented.
    expect(candles!.heightScale).toBe(1);

    expect(hoisted.generatedLeafCalls).toHaveLength(1);
    expect(hoisted.generatedLeafCalls[0]).toEqual({
      assetRef: 'dnd5e:env:dark-fortress:45_wall_01',
      position: [1.5, 0, -0.75],
      rotationY: -0.4,
      heightScale: 1,
    });

    // The furniture group record stays intact in the data but is NOT a
    // render node: three items, three leaf calls, and no leaf ever saw
    // the group's own pose applied a second time.
    expect(
      hoisted.legacyLeafCalls.length + hoisted.generatedLeafCalls.length
    ).toBe(3);
    expect(
      hoisted.legacyLeafCalls.every(
        (call) =>
          call.position[0] !== -2.175 &&
          call.position[1] !== 0.6 &&
          call.position[2] !== 1.275
      )
    ).toBe(true);
    expect(
      renderer.scene.findAll(
        (node) => node.instance?.name === 'room-scene-item-furniture'
      )
    ).toHaveLength(0);
  });

  it('passes the grid derived from a rectangular floor only through the optional author-preview floor gate', async () => {
    // The grid is derived from the painted floor, never stored (rpg-project#725 R3).
    const rectangular: RoomScenePresentation = {
      ...presentation,
      room: paintCells(
        { ...presentation, version: 3, id: 'room-1', name: 'Room' },
        castleRectangleCells()
      ).room,
    };
    const view = await ReactThreeTestRenderer.create(
      <RoomSceneEnvironment presentation={rectangular} />
    );
    expect(hoisted.floorSurfaceCalls[0]!.workspace).toEqual(
      contentWorkspace(rectangular)
    );
    expect(
      (hoisted.floorSurfaceCalls[0]!.workspace as { widthHexes: number })
        .widthHexes
    ).toBeGreaterThanOrEqual(73);
    hoisted.floorSurfaceCalls.length = 0;
    await view.update(
      <RoomSceneEnvironment
        presentation={rectangular}
        renderWorkspaceFloor={false}
        hiddenPlacedIds={new Set(['table'])}
      />
    );
    expect(
      view.scene.findAllByProps({ name: 'stub-workspace-floor-surface' })
    ).toHaveLength(0);
    expect(hoisted.floorSurfaceCalls).toHaveLength(0);
    await view.unmount();
  });

  it('presents the whole derived-grid Crypt floor at the grid radius through the shared surface', async () => {
    await ReactThreeTestRenderer.create(
      <RoomSceneEnvironment presentation={presentation} />
    );

    // The disc is sized from the derived grid (rpg-project#725 R3).
    const derived = contentWorkspace(presentation);
    expect(hoisted.floorSurfaceCalls).toHaveLength(1);
    expect(hoisted.floorSurfaceCalls[0]!.radius).toBe(
      derived.horizontalLimit + 1
    );
    expect(hoisted.floorSurfaceCalls[0]!.workspace).toEqual(derived);
    expect(hoisted.floorSurfaceCalls[0]!.profile).toEqual({
      diffuse: 'textures/Dungeons_Texture_FloorTile_09_01.png',
      sha256:
        'ec84f155a32297c64e86b8c678955e25d8f8180023327e42c840dd086916b841',
      worldUnitsPerRepeat: 6,
    });
  });

  it.each([
    ['loading', 'room-scene-floor-loading'],
    ['failed', 'room-scene-floor-error'],
  ] as const)(
    'names the workspace floor %s state instead of silently losing it',
    async (catalogStatus, markerName) => {
      hoisted.catalogStatus = catalogStatus;
      const renderer = await ReactThreeTestRenderer.create(
        <RoomSceneEnvironment presentation={presentation} />
      );
      expect(nodes(renderer, markerName)).toHaveLength(1);
      // The canonical items still render while the floor reports.
      expect(nodes(renderer, 'stub-legacy-prop')).toHaveLength(2);
    }
  );

  it('names per-item loading and error states without substituting assets', async () => {
    hoisted.leafMode = 'pending';
    let renderer = await ReactThreeTestRenderer.create(
      <RoomSceneEnvironment presentation={presentation} />
    );
    expect(nodes(renderer, 'room-scene-item-loading-candles')).toHaveLength(1);
    expect(nodes(renderer, 'room-scene-item-error-candles')).toHaveLength(0);

    hoisted.leafMode = 'error';
    renderer = await ReactThreeTestRenderer.create(
      <RoomSceneEnvironment presentation={presentation} />
    );
    expect(nodes(renderer, 'room-scene-item-error-candles')).toHaveLength(1);
    // The failure is a named marker mesh carrying the item identity —
    // never a different model standing in.
    const marker = renderer.scene.find(
      (node) => node.instance?.name === 'room-scene-item-error-candles'
    );
    expect(
      (marker.instance as unknown as { userData: Record<string, unknown> })
        .userData
    ).toMatchObject({
      itemId: 'candles',
      assetRef: 'dnd5e:props:candles',
      status: 'error',
    });
  });

  it('suppresses a placed prop absent from the viewer’s atlas (rpg-dnd5e-web#1182)', async () => {
    // `table` is a placement this viewer cannot see (reserve / held /
    // concealed); the scene bytes are the author's truth, the atlas is the
    // player's. Its leaf never runs, while scenery beside it still draws.
    const renderer = await ReactThreeTestRenderer.create(
      <RoomSceneEnvironment
        presentation={presentation}
        hiddenPlacedIds={new Set(['table'])}
      />
    );

    // One legacy leaf remains (the candles), the hidden table is gone.
    expect(hoisted.legacyLeafCalls).toHaveLength(1);
    expect(hoisted.legacyLeafCalls[0]!.position).toEqual([-2.1, 1.2, 1.25]);
    // Scenery (the fort wall, never a placement) still draws.
    expect(hoisted.generatedLeafCalls).toHaveLength(1);
    expect(
      renderer.scene.findAll(
        (node) => node.instance?.name === 'room-scene-item-table'
      )
    ).toHaveLength(0);
  });

  it('hides nothing when no placements are withheld', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <RoomSceneEnvironment
        presentation={presentation}
        hiddenPlacedIds={new Set()}
      />
    );
    expect(hoisted.legacyLeafCalls).toHaveLength(2);
    expect(hoisted.generatedLeafCalls).toHaveLength(1);
    expect(
      renderer.scene.findAll(
        (node) => node.instance?.name === 'room-scene-item-table'
      )
    ).toHaveLength(1);
  });
});

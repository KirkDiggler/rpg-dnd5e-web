import type { DungeonShellFloorProfile } from '@/rendering/dungeonShellManifest';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { RoomRegion } from './roomDraft';

const textureState = vi.hoisted(() => ({
  base: undefined as THREE.Texture | undefined,
  mode: 'ready' as 'ready' | 'pending' | 'error',
  pending: new Promise<never>(() => {}),
}));

function readFixtureTexture() {
  if (textureState.mode === 'pending') throw textureState.pending;
  if (textureState.mode === 'error') throw new Error('texture failed');
  return textureState.base;
}
vi.mock('@react-three/drei', () => ({
  useTexture: vi.fn(readFixtureTexture),
}));
vi.mock('@react-three/fiber', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@react-three/fiber')>()),
  useLoader: readFixtureTexture,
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

import {
  WorkspaceFloorSurface,
  WorkspaceFloorUnderlay,
} from './WorkspaceFloorUnderlay';
import { createWorkspaceFloorGeometry } from './workspaceFloorGeometry';
import { centeredRoomWorkspace } from './workspaceGeometry';

const PROFILE: DungeonShellFloorProfile = {
  diffuse: 'textures/Dungeons_Texture_FloorTile_09_01.png',
  sha256: 'ec84f155a32297c64e86b8c678955e25d8f8180023327e42c840dd086916b841',
  worldUnitsPerRepeat: 6,
};

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

describe('workspace floor underlay', () => {
  it('replaces the old underlay with region-resolved ground rather than stacking surfaces', async () => {
    textureState.mode = 'ready';
    textureState.base = new THREE.Texture();
    const regions: RoomRegion[] = [
      {
        id: 'court',
        name: 'Court',
        lighting: { intensity: 1 },
        cells: [{ r: 0, q: [[0, 1]] }],
        ground: { baseRef: 'dnd5e:ground:fantasy-kingdom:grass_01' },
      },
    ];
    const view = await ReactThreeTestRenderer.create(
      <WorkspaceFloorUnderlay
        workspace={centeredRoomWorkspace(3, 3)}
        regions={regions}
      />
    );
    const ground = view.scene.findByProps({
      name: 'ground-style-dnd5e:ground:fantasy-kingdom:grass_01',
    }).instance as THREE.Mesh;
    expect(ground.geometry.getAttribute('position').count).toBe(12);
    expect(
      view.scene.findAllByProps({ name: 'workspace-floor-underlay' })
    ).toHaveLength(0);
    await view.unmount();
  });
  it('keeps ground geometry through cloned edits and new lighting, replacing it for paint, membership and removal', async () => {
    textureState.mode = 'ready';
    textureState.base = new THREE.Texture();
    const grass = 'dnd5e:ground:fantasy-kingdom:grass_01';
    const { createTestLightingBinding } =
      await import('@/rendering/regionLightingTestFixtures');
    const binding = createTestLightingBinding();
    const workspace = centeredRoomWorkspace(7, 7);
    const region: RoomRegion = {
      id: 'court',
      name: 'Court',
      lighting: { intensity: 1 },
      cells: [{ r: 0, q: [[0, 2]] }],
      ground: { paint: [{ ref: grass, cells: [{ r: 0, q: [[0, 0]] }] }] },
    };
    const render = (r: RoomRegion, lit = false) => (
      <WorkspaceFloorUnderlay
        workspace={workspace}
        regions={[structuredClone(r)]}
        visualLighting={lit ? binding : undefined}
      />
    );
    const view = await ReactThreeTestRenderer.create(render(region));
    const mesh = () => {
      // Moving the first painted cell changes the order of keyed surfaces.
      // Count the actual Three objects, not the test renderer’s wrapper list.
      const matches = (view.scene.instance as THREE.Scene).getObjectsByProperty(
        'name',
        `ground-style-${grass}`
      );
      expect(matches).toHaveLength(1);
      return matches[0] as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshBasicMaterial
      >;
    };
    const first = mesh().geometry,
      dispose = vi.spyOn(first, 'dispose'),
      material = mesh().material;
    await view.update(render({ ...region, name: 'New name' }, true));
    expect(mesh().geometry).toBe(first);
    expect(dispose).not.toHaveBeenCalled();
    expect(mesh().material).not.toBe(material);
    await view.update(render(region));
    expect(mesh().geometry).toBe(first);
    const moved: RoomRegion = {
      ...region,
      ground: { paint: [{ ref: grass, cells: [{ r: 0, q: [[1, 1]] }] }] },
    };
    await view.update(render(moved));
    expect(dispose).toHaveBeenCalledOnce();
    expect(mesh().geometry.getAttribute('position').getX(0)).toBeCloseTo(
      first.getAttribute('position').getX(0) + Math.sqrt(3)
    );
    // Toggle only the base. The same explicit paint must survive both edits.
    await view.update(
      render({ ...moved, ground: { ...moved.ground, baseRef: grass } })
    );
    expect(mesh().geometry.getAttribute('position').count).toBe(18);
    await view.update(render(moved));
    expect(mesh().geometry.getAttribute('position').count).toBe(6);
    expect(
      view.scene.instance.getObjectsByProperty('name', 'ground-style-default')
    ).toHaveLength(1);
    await view.update(render({ ...region, ground: { baseRef: grass } }));
    expect(mesh().geometry.getAttribute('position').count).toBe(18);
    await view.update(
      render({
        ...region,
        ground: { baseRef: grass },
        cells: [{ r: 0, q: [[1, 2]] }],
      })
    );
    expect(mesh().geometry.getAttribute('position').count).toBe(12);
    const last = vi.spyOn(mesh().geometry, 'dispose');
    await view.update(render({ ...region, ground: undefined }));
    expect(last).toHaveBeenCalledOnce();
    await view.unmount();
    binding.dispose();
  });
  it('batches rectangle cells and disposes geometry replacements without retiring the still-live texture', async () => {
    textureState.mode = 'ready';
    const base = new THREE.Texture();
    textureState.base = base;
    const clone = vi.spyOn(base, 'clone');
    const workspace = centeredRoomWorkspace(73, 48);
    const view = await ReactThreeTestRenderer.create(
      <WorkspaceFloorSurface workspace={workspace} profile={PROFILE} />
    );
    const mesh = view.scene.findByProps({ name: 'workspace-floor-underlay' })
      .instance as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    const first = mesh.geometry;
    const owned = mesh.material.map!;
    const dispose = vi.spyOn(first, 'dispose'),
      disposeTexture = vi.spyOn(owned, 'dispose');
    expect(first.getAttribute('position').count).toBe(3504 * 18);
    await view.update(
      <WorkspaceFloorSurface workspace={{ ...workspace }} profile={PROFILE} />
    );
    expect(mesh.geometry).toBe(first);
    expect(dispose).not.toHaveBeenCalled();
    await view.update(
      <WorkspaceFloorSurface
        workspace={centeredRoomWorkspace(128, 128)}
        profile={PROFILE}
      />
    );
    expect(mesh.geometry.getAttribute('position').count).toBe(16384 * 18);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(clone).toHaveBeenCalledTimes(1);
    expect(disposeTexture).not.toHaveBeenCalled();
    const disposeLast = vi.spyOn(mesh.geometry, 'dispose');
    await view.unmount();
    expect(disposeLast).toHaveBeenCalledTimes(1);
    expect(disposeTexture).toHaveBeenCalledTimes(1);
  });
  it.each(['pending', 'error'] as const)(
    'keeps the interactive plain ground present when texture loading is %s',
    async (mode) => {
      textureState.mode = mode;
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const renderer = await ReactThreeTestRenderer.create(
        <>
          <mesh name="world-building-finite-ground" />
          <WorkspaceFloorUnderlay radius={13} />
        </>
      );

      expect(
        renderer.scene.findByProps({ name: 'world-building-finite-ground' })
      ).toBeTruthy();
      expect(
        renderer.scene.findAllByProps({ name: 'workspace-floor-underlay' })
      ).toHaveLength(0);

      await renderer.unmount();
      consoleError.mockRestore();
      textureState.mode = 'ready';
    }
  );

  it('covers the six-sided ground and keeps absolute-world UV density as it grows', () => {
    const small = createWorkspaceFloorGeometry(13, 6);
    const large = createWorkspaceFloorGeometry(21, 6);

    expect(small.parameters.segments).toBe(6);
    expect(large.parameters.segments).toBe(6);

    for (const geometry of [small, large]) {
      const position = geometry.getAttribute('position');
      const uv = geometry.getAttribute('uv');
      for (let index = 0; index < position.count; index += 1) {
        expect(uv.getX(index)).toBeCloseTo(position.getX(index) / 6);
        // The mesh rotates -PI/2 around X, so local +Y is world -Z.
        expect(uv.getY(index)).toBeCloseTo(-position.getY(index) / 6);
      }
    }

    small.dispose();
    large.dispose();
  });

  it('configures and disposes only an owned texture clone', async () => {
    const base = new THREE.Texture();
    const owned = new THREE.Texture();
    base.wrapS = THREE.ClampToEdgeWrapping;
    base.wrapT = THREE.ClampToEdgeWrapping;
    base.repeat.set(1, 1);
    const clone = vi.spyOn(base, 'clone').mockReturnValue(owned);
    const dispose = vi.spyOn(owned, 'dispose');
    textureState.base = base;
    textureState.mode = 'ready';

    const renderer = await ReactThreeTestRenderer.create(
      <WorkspaceFloorSurface radius={13} profile={PROFILE} />
    );
    const floor = renderer.scene.findByProps({
      name: 'workspace-floor-underlay',
    });

    expect(clone).toHaveBeenCalledTimes(1);
    expect(
      (floor.instance as THREE.Mesh<THREE.CircleGeometry>).geometry.parameters
        .radius
    ).toBe(13);
    expect(base.wrapS).toBe(THREE.ClampToEdgeWrapping);
    expect(base.wrapT).toBe(THREE.ClampToEdgeWrapping);
    expect(base.repeat.toArray()).toEqual([1, 1]);
    expect(owned.wrapS).toBe(THREE.RepeatWrapping);
    expect(owned.wrapT).toBe(THREE.RepeatWrapping);
    expect(dispose).not.toHaveBeenCalled();

    const surface = floor.instance as THREE.Mesh<
      THREE.CircleGeometry,
      THREE.Material
    >;
    surface.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(0, 10, 0),
      new THREE.Vector3(0, -1, 0)
    );
    const control = new THREE.Mesh(surface.geometry, surface.material);
    control.position.copy(surface.position);
    control.rotation.copy(surface.rotation);
    control.updateMatrixWorld(true);
    expect(raycaster.intersectObject(control).length).toBeGreaterThan(0);
    expect(raycaster.intersectObject(surface)).toHaveLength(0);

    await renderer.unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});

it('owns only a cloned Basic receiver, retaining native map/tint flags across uniform updates and restoring baseline', async () => {
  const { createTestLightingBinding } =
    await import('@/rendering/regionLightingTestFixtures');
  const binding = createTestLightingBinding();
  textureState.mode = 'ready';
  textureState.base = new THREE.Texture();
  const view = await ReactThreeTestRenderer.create(
    <WorkspaceFloorSurface
      workspace={centeredRoomWorkspace(12, 12)}
      profile={PROFILE}
    />
  );
  const mesh = view.scene.findByProps({ name: 'workspace-floor-underlay' })
      .instance as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>,
    source = mesh.material,
    map = source.map;
  await view.update(
    <WorkspaceFloorSurface
      workspace={centeredRoomWorkspace(12, 12)}
      profile={PROFILE}
      visualLighting={binding}
    />
  );
  const owned = mesh.material;
  expect(owned).not.toBe(source);
  expect(owned.map).toBe(map);
  expect(owned.color.equals(source.color)).toBe(true);
  expect(owned.toneMapped).toBe(false);
  expect(owned.customProgramCacheKey()).toContain('workspace-basic');
  const dispose = vi.spyOn(owned, 'dispose');
  binding.uniforms.rlPointCount.value = 1;
  await view.update(
    <WorkspaceFloorSurface
      workspace={centeredRoomWorkspace(12, 12)}
      profile={PROFILE}
      visualLighting={binding}
    />
  );
  expect(mesh.material).toBe(owned);
  await view.update(
    <WorkspaceFloorSurface
      workspace={centeredRoomWorkspace(12, 12)}
      profile={PROFILE}
    />
  );
  expect(mesh.material).toBe(source);
  expect(dispose).toHaveBeenCalledOnce();
  await view.unmount();
  binding.dispose();
});

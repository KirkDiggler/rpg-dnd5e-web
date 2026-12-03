import { WORLD_BUILDING_CATALOG_BY_REF } from '@/concepts/world-building/catalog';
import { WorldPropModel } from '@/concepts/world-building/WorldPropModel';
import { createTestLightingBinding } from '@/rendering/regionLightingTestFixtures';
import type { WorldMaterialCatalogState } from '@/rendering/useWorldMaterialCatalog';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { GENERATED_PROP_MODEL_IDENTITIES } from './generatedPropCatalog';

const state = vi.hoisted(() => ({
  scene: null as THREE.Group | null,
  companion: null as THREE.Group | null,
  texture: null as THREE.Texture | null,
  catalog: null as WorldMaterialCatalogState | null,
}));
vi.mock('@react-three/drei', () => ({
  useGLTF: (url: string) => ({
    scene: url.includes('flame') ? state.companion : state.scene,
  }),
}));
vi.mock('@react-three/fiber', async (original) => ({
  ...(await original<typeof import('@react-three/fiber')>()),
  useLoader: () => [state.texture],
}));
vi.mock('@/rendering/useWorldMaterialCatalog', () => ({
  useWorldMaterialCatalog: () => state.catalog,
}));

it('uses the shared atlas treatment for legacy props, retaining installed Original, companions and per-instance ownership', async () => {
  const ref = 'dnd5e:props:plushie:skeleton-dog';
  const model = GENERATED_PROP_MODEL_IDENTITIES[ref];
  const original = new THREE.Texture();
  original.wrapS = original.wrapT = THREE.RepeatWrapping;
  original.magFilter = THREE.NearestFilter;
  original.minFilter = THREE.NearestMipmapNearestFilter;
  original.flipY = false;
  original.colorSpace = THREE.SRGBColorSpace;
  const source = new THREE.MeshStandardMaterial({
    map: original,
    normalMap: new THREE.Texture(),
    emissiveMap: new THREE.Texture(),
    emissiveIntensity: 2,
    opacity: 0.6,
    transparent: true,
    alphaTest: 0.2,
  });
  source.name = 'SyntyAtlas';
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 3), source);
  mesh.name = 'SM_Prop_Plushie_02';
  state.scene = new THREE.Group();
  state.scene.add(mesh);
  const flame = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.3),
    new THREE.MeshStandardMaterial({ color: 'orange' })
  );
  flame.name = 'flame';
  state.companion = new THREE.Group();
  state.companion.add(flame);
  const selected = new THREE.Texture();
  state.texture = selected;
  const material = {
    ref: 'dnd5e:material:dark-fortress:palette_c',
    displayName: 'C',
    family: 'source-color',
    mapping: 'authored-uv' as const,
    normal: null,
    emissive: null,
    baseColor: {
      url: '/selected.png',
      sha256: 'b'.repeat(64),
      sizeBytes: 4,
      width: 1,
      height: 1,
    },
  };
  state.catalog = {
    status: 'ready',
    message: 'ready',
    catalog: {
      kind: 'candidate',
      catalogSha256: 'c'.repeat(64),
      materials: [],
      surfaces: [],
      atlas: {
        materials: [material],
        collections: [],
        bindings: [
          {
            assetRef: ref,
            glbSha256: model.glbSha256,
            surfaces: [
              {
                id: 'body',
                node: mesh.name,
                material: source.name,
                texCoord: 0,
                defaultBaseColorSha256: 'a'.repeat(64),
                sampler: {
                  wrapS: 10497,
                  wrapT: 10497,
                  magFilter: 9728,
                  minFilter: 9984,
                },
                compatibleFamilies: ['source-color'],
                suggestedCollections: [],
              },
            ],
          },
        ],
      },
    },
  };
  const base = WORLD_BUILDING_CATALOG_BY_REF.get(ref)!;
  if (base.source !== 'legacy') throw Error('Expected legacy dog');
  const entry = {
    ...base,
    variant: {
      ...base.variant,
      companions: [{ name: 'flame', file: 'props/flame.glb' }],
    },
  };
  const overrides = [{ surfaceId: 'body', materialRef: material.ref }];
  const lighting = createTestLightingBinding();
  const view = (chosen: boolean, remembered = false) => (
    <>
      <WorldPropModel
        entry={entry}
        position={[0, 0, 0]}
        rotationY={0.3}
        targetHeight={3}
        materialOverrides={chosen ? overrides : []}
        remembered={remembered}
        visualLighting={remembered ? lighting : undefined}
      />
      <WorldPropModel
        entry={entry}
        position={[4, 0, 0]}
        rotationY={0}
        targetHeight={3}
      />
    </>
  );
  const renderer = await ReactThreeTestRenderer.create(view(true));
  const dogs = () =>
    renderer.scene
      .findAllByType('Mesh')
      .map(
        (n) =>
          n.instance as THREE.Mesh<
            THREE.BufferGeometry,
            THREE.MeshStandardMaterial
          >
      )
      .filter((n) => n.name === mesh.name);
  expect(dogs()).toHaveLength(2);
  expect(dogs()[0].material.map!.source).toBe(selected.source);
  expect(dogs()[1].material).toBe(source);
  expect(dogs()[0].geometry).toBe(mesh.geometry);
  expect(dogs()[0].material.normalMap).toBe(source.normalMap);
  expect(dogs()[0].material.emissiveMap).toBe(source.emissiveMap);
  expect(dogs()[0].material.emissiveIntensity).toBe(2);
  expect(dogs()[0].material.opacity).toBe(0.6);
  expect(dogs()[0].material.alphaTest).toBe(0.2);
  expect(source.map).toBe(original);
  const flames = renderer.scene
    .findAllByType('Mesh')
    .map((n) => n.instance as THREE.Mesh)
    .filter((n) => n.name === 'flame');
  expect(flames).toHaveLength(2);
  expect(flames.every((n) => n.material === flame.material)).toBe(true);
  renderer.scene.instance.updateMatrixWorld(true);
  const transform = dogs()[0].matrixWorld.clone();
  await renderer.update(view(true, true));
  expect(dogs()[0].material.map!.source).toBe(selected.source);
  expect(dogs()[0].material.customProgramCacheKey()).toContain(
    'STUDIO_REGION_LIGHTING'
  );
  await renderer.update(view(false));
  expect(dogs().every((n) => n.material === source)).toBe(true);
  renderer.scene.instance.updateMatrixWorld(true);
  expect(dogs()[0].matrixWorld.equals(transform)).toBe(true);
  expect(source.map).toBe(original);
  await renderer.unmount();
  lighting.dispose();
});

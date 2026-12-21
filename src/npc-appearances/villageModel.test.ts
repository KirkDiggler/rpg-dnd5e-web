import { VILLAGE } from '@/generated/npcAppearanceCatalog';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Texture,
} from 'three';
import { expect, it, vi } from 'vitest';
import { prepareVillageModel } from './villageModel';

function mockAtlasContext() {
  const canvas: {
    getContext(
      id: '2d'
    ): Pick<CanvasRenderingContext2D, 'drawImage' | 'fillRect'> | null;
  } = HTMLCanvasElement.prototype;
  return vi
    .spyOn(canvas, 'getContext')
    .mockReturnValue({ drawImage: vi.fn(), fillRect: vi.fn() });
}

it.each([
  ['elven:commoner-male-01', 'Hair_04', true],
  ['pirate:captain-03', 'Hair_F_09', true],
  ['elven:priestess-female-01', 'Hair_04', false],
  ['pirate:female-01', 'Hair_F_09', false],
  ['elven:commoner-male-01', 'Hair_05', false],
  ['pirate:captain-03', 'Hair_F_08', false],
  ['viking:leader-male-01', 'Hair_04', false],
] as const)(
  'fits %s %s in standing and downed mesh space without changing shared geometry',
  (id, hair, adjust) => {
    const { realms } = VILLAGE;
    const ref = realms.variant(`dnd5e:npcs:${id}`, { hair }).assetRef;
    const body = realms.family(ref)!.body.body;
    const choice = realms.choice(ref)!;
    const root = new Group();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([1, 0, 0], 3));
    geometry.setAttribute('uv', new Float32BufferAttribute([0, 0], 2));
    for (const name of [body, hair, choice.beard, choice.ear].filter(Boolean)) {
      const mesh = new Mesh(geometry, new MeshStandardMaterial());
      mesh.name = name;
      root.add(mesh);
    }
    for (const downed of [false, true]) {
      const ready = prepareVillageModel(root, ref, new Texture(), downed);
      const positions = (name: string) =>
        (ready.scene.getObjectByName(name) as Mesh).geometry.getAttribute(
          'position'
        );
      expect(positions(hair).getX(0)).toBeCloseTo(adjust ? 1.06 : 1);
      expect(positions(hair).getY(0)).toBeCloseTo(
        adjust ? (downed ? -1.2 : 0.012) : 0,
        5
      );
      expect(positions(body).getX(0)).toBe(1);
      expect(geometry.getAttribute('position').getY(0)).toBe(0);
      ready.dispose();
    }
  }
);

it.each([
  ['dungeons-realms:hero-female-01', 'Hair_Wild_01', 0.022, 0.813],
  ['dungeons-realms:hero-male-01', 'Hair_Wild_02', 0.022, 0.813],
  ['dungeons-realms:nomad-male-02', 'Hair_Wild_01', 0.49, 0.509],
  ['retarget:dungeons-realms-nomad-male-01', 'Hair_Wild_02', 0.49, 0.509],
] as const)(
  'colors %s ears from the face and %s from the hair swatch',
  (id, hair, u, v) => {
    const { realms } = VILLAGE;
    const ref = realms.variant(`dnd5e:npcs:${id}`, {
      hair,
      ear: 'Ear_01',
      color: 'Black',
    }).assetRef;
    const root = new Group();
    const body = realms.family(ref)!.body.body;
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      'uv',
      new Float32BufferAttribute([0.0648, 0.821, 0.0663, 0.8219], 2)
    );
    for (const name of [body, hair, 'Ear_01']) {
      const mesh = new Mesh(geometry, new MeshStandardMaterial());
      mesh.name = name;
      root.add(mesh);
    }
    const atlas = new Texture(document.createElement('canvas'));
    const mock = mockAtlasContext();
    try {
      for (const down of [false, true]) {
        const ready = prepareVillageModel(root, ref, atlas, down);
        const attr = (name: string, key: string) =>
          (ready.scene.getObjectByName(name) as Mesh).geometry.getAttribute(
            key
          );
        for (const i of [0, 1]) {
          expect(attr(hair, 'color').getX(i)).toBeLessThan(0.1);
          expect(attr('Ear_01', 'uv').getX(i)).toBeCloseTo(u, 5);
          expect(attr('Ear_01', 'uv').getY(i)).toBeCloseTo(v, 5);
          expect(attr(body, 'color').getX(i)).toBe(1);
        }
        expect(geometry.getAttribute('uv').getX(0)).toBeCloseTo(0.0648, 5);
        ready.dispose();
      }
    } finally {
      mock.mockRestore();
    }
  }
);

it('colors Dungeon Pack goblin hair on the body and swaps only the ponytail pair', () => {
  const { realms } = VILLAGE;
  const ref = 'dnd5e:npcs:retarget:dungeon-pack-goblin-female';
  const original = realms.variant(ref, { color: 'Black' });
  const fitted = realms.variant(original.assetRef, { hair: 'Goblin_Hair_01' });
  const root = new Group();
  const body = realms.family(ref)!.body.body;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      [0.05, 0.802, 0.051, 0.809, 0.305, 0.644, 0.138, 0.556],
      2
    )
  );
  for (const name of [body, 'Goblin_Hair_01']) {
    const mesh = new Mesh(geometry, new MeshStandardMaterial());
    mesh.name = name;
    root.add(mesh);
  }
  const atlas = new Texture(document.createElement('canvas'));
  const mock = mockAtlasContext();
  try {
    for (const look of [original, fitted])
      for (const down of [false, true]) {
        const ready = prepareVillageModel(root, look.assetRef, atlas, down);
        const colors = (
          ready.scene.getObjectByName(body) as Mesh
        ).geometry.getAttribute('color');
        expect(colors.getX(0)).toBeLessThan(0.1);
        expect(colors.getX(1)).toBeLessThan(0.1);
        expect(colors.getX(2)).toBe(1);
        expect(colors.getX(3)).toBe(1);
        expect(!!ready.scene.getObjectByName('Goblin_Hair_01')).toBe(
          look === fitted
        );
        ready.dispose();
      }
  } finally {
    mock.mockRestore();
  }
  expect(original.standingUrl).toContain('/retarget-v1/');
  expect(fitted.standingUrl).toContain('/goblin-fit-v1/');
  expect(fitted.downedUrl).toContain('/goblin-fit-v1/');
  expect(realms.variant(fitted.assetRef, { hair: '' }).assetRef).toBe(
    original.assetRef
  );
});

it('keeps bald, bearded and clean-shaven looks independent and grounds only selected parts', () => {
  const root = new Group();
  const shared = new MeshStandardMaterial();
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute([0.05, 0.803, 0.026, 0.812, 0.6, 0.6], 2)
  );
  const { recipe } = VILLAGE;
  for (const name of [recipe.body, ...recipe.hair, ...recipe.beard]) {
    const mesh = new Mesh(geometry, shared);
    mesh.name = name;
    root.add(mesh);
  }
  const ref = VILLAGE.variant(recipe.family, {
    hair: '',
    beard: 'Beard_01',
    color: 'White',
  }).assetRef;
  const other = VILLAGE.variant(recipe.family, {
    hair: 'Hair_04',
    beard: '',
    color: 'Black',
  }).assetRef;
  const texture = new Texture();
  const a = prepareVillageModel(root, ref, texture, true);
  const b = prepareVillageModel(root, other, texture, false);
  expect(a.scene.getObjectByName('Hair_04')).toBeUndefined();
  expect(a.scene.getObjectByName('Beard_01')).toBeTruthy();
  expect(b.scene.getObjectByName('Beard_01')).toBeUndefined();
  a.scene.scale.setScalar(0.75);
  a.scene.updateMatrixWorld(true);
  expect(
    a.scene.getObjectByName(recipe.body)!.matrixWorld.elements[13]
  ).toBeCloseTo(0.75 * recipe.groundShift[recipe.body]!, 6);
  expect(b.scene.position.y).toBe(0);
  const body = b.scene.getObjectByName(recipe.body) as Mesh;
  expect(body.geometry.getAttribute('color').getX(0)).toBeLessThan(0.1);
  expect(body.geometry.getAttribute('color').getX(2)).toBe(1);
  expect(geometry.hasAttribute('color')).toBe(false);
  expect(shared.map).toBeNull();
  expect(texture.flipY).toBe(true);
  expect(root.children).toHaveLength(10);
  a.dispose();
  b.dispose();
  root.remove(root.children[0]!);
  expect(() => prepareVillageModel(root, ref, texture, false)).toThrow(
    /missing/i
  );
});

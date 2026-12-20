import { VILLAGE } from '@/generated/npcAppearanceCatalog';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Texture,
} from 'three';
import { expect, it } from 'vitest';
import { prepareVillageModel } from './villageModel';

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

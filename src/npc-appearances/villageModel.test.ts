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

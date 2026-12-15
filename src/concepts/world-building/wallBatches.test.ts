import { cloneRegionLightingMaterial } from '@/rendering/regionLightingMaterials';
import { createTestLightingBinding } from '@/rendering/regionLightingTestFixtures';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { batchWallBodies } from './wallBatches';

function fixture() {
  const root = new THREE.Group();
  root.position.set(2000, 0, 3000);
  root.rotation.y = 0.25;
  const geometry = new THREE.PlaneGeometry(2, 3),
    material = new THREE.MeshStandardMaterial();
  const items = [-4, 4].map((x) => {
    const piece = new THREE.Group();
    piece.userData.wallBody = true;
    piece.position.x = x;
    const mesh = new THREE.Mesh(geometry, material);
    piece.add(mesh);
    root.add(piece);
    return mesh;
  });
  const detail = new THREE.Mesh(geometry, material);
  root.add(detail);
  return { root, a: items[0], b: items[1], detail, geometry, material };
}
it('instances repeated parts without hiding child details, sections or owning source buffers', () => {
  const { root, a, b, detail, geometry, material } = fixture();
  const child = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  a.add(child);
  const dispose = vi.spyOn(geometry, 'dispose'),
    release = vi.spyOn(material, 'dispose');
  const retire = batchWallBodies(root);
  const batch = root.getObjectByName('wall-batch') as THREE.InstancedMesh;
  expect(batch.isInstancedMesh).toBe(true);
  expect(batch.count).toBe(2);
  expect(batch.geometry).toBe(geometry);
  expect(a.layers.mask).toBe(0);
  expect(b.layers.mask).toBe(0);
  expect(a.visible).toBe(true);
  expect(child.layers.mask).toBe(1);
  expect(detail.layers.mask).toBe(1);
  const instance = new THREE.Matrix4();
  batch.getMatrixAt(1, instance);
  root.updateMatrixWorld();
  batch.matrixWorld
    .clone()
    .multiply(instance)
    .elements.forEach((n, i) =>
      expect(n).toBeCloseTo(b.matrixWorld.elements[i], 8)
    );
  const freed = vi.spyOn(batch, 'dispose');
  retire();
  expect(a.layers.mask).toBe(1);
  expect(b.layers.mask).toBe(1);
  expect(batch.parent).toBeNull();
  expect(freed).toHaveBeenCalledOnce();
  expect(dispose).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
});
it('keeps fitted faces separate across a doorway with their own UVs, UV2 and local positions', () => {
  const { root, b, geometry } = fixture();
  geometry.setAttribute('uv2', geometry.attributes.uv.clone());
  b.geometry = geometry.clone();
  b.geometry.attributes.uv.setX(0, 7);
  b.geometry.attributes.uv2.setX(0, 12);
  const retire = batchWallBodies(root);
  const batch = root.getObjectByName('wall-batch') as THREE.Mesh;
  const g = batch.geometry;
  expect(g.attributes.position.count).toBe(8);
  expect(g.attributes.uv.getX(4)).toBe(7);
  expect(g.attributes.uv2.getX(4)).toBe(12);
  expect(geometry.attributes.uv.getX(0)).toBe(0);
  const pt = new THREE.Vector3().fromBufferAttribute(g.attributes.position, 4);
  expect(pt.length()).toBeLessThan(20);
  expect(pt.applyMatrix4(batch.matrix).x).toBeCloseTo(3);
  expect(g.index?.count).toBe(12);
  const freed = vi.spyOn(g, 'dispose');
  retire();
  expect(freed).toHaveBeenCalledOnce();
});
it('combines lighting clones only under their own exact shared binding', () => {
  const { root, a, b, material } = fixture(),
    binding = createTestLightingBinding(),
    other = createTestLightingBinding();
  const lit = (owner: typeof binding) => {
    const result = cloneRegionLightingMaterial(material, owner, 'lit');
    if (result.status !== 'ready') throw Error();
    return result.material as THREE.MeshStandardMaterial;
  };
  a.material = lit(binding);
  b.material = lit(other);
  const undo = batchWallBodies(root, binding);
  expect(root.getObjectByName('wall-batch')).toBeUndefined();
  undo();
  b.material = lit(binding);
  const retire = batchWallBodies(root, binding);
  expect(root.getObjectByName('wall-batch')).toBeDefined();
  retire();
  binding.dispose();
  other.dispose();
});
it.each([
  'hook',
  'glass',
  'mirrored',
  'different material',
  'custom layer',
  'partial draw',
] as const)('falls back without suppressing originals for %s', (kind) => {
  const { root, a, b, material } = fixture();
  if (kind === 'hook') material.onBeforeCompile = () => {};
  if (kind === 'glass') material.transparent = true;
  if (kind === 'mirrored') b.scale.x = -1;
  if (kind === 'different material') b.material = material.clone();
  if (kind === 'custom layer') b.layers.set(2);
  if (kind === 'partial draw') b.geometry.setDrawRange(0, 3);
  const retire = batchWallBodies(root);
  expect(root.getObjectByName('wall-batch')).toBeUndefined();
  expect(a.layers.mask).toBe(1);
  retire();
});

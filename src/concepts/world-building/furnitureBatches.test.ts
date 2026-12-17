import { cloneRegionLightingMaterial } from '@/rendering/regionLightingMaterials';
import { createTestLightingBinding } from '@/rendering/regionLightingTestFixtures';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { FurnitureBatches } from './furnitureBatches';
import { dropTargetFromIntersections } from './worldBuildingPointer';

function fixture() {
  const geometry = new THREE.BoxGeometry(2, 1, 2),
    material = new THREE.MeshStandardMaterial();
  const batches = new FurnitureBatches();
  const make = (x: number) => {
    const root = new THREE.Group();
    root.position.set(x, 1, -2);
    root.userData.worldBuildingSupportId = `table${x}`;
    const mesh = new THREE.Mesh(geometry, material);
    root.add(mesh);
    return { root, mesh };
  };
  const add = (x: number) => {
    const part = make(x);
    const leave = batches.register(part.root, 'table', x, -2);
    return { ...part, leave };
  };
  const draws = () => batches.group.children as THREE.InstancedMesh[];
  return { geometry, material, batches, make, add, draws };
}
it('uses local matrices and only retires the changed spatial batch', () => {
  const { geometry, material, batches, add, draws } = fixture();
  const a = add(-2002),
    b = add(-2005);
  b.mesh.rotation.y = 0.7;
  add(1);
  add(5);
  batches.flush();
  expect(draws()).toHaveLength(2);
  const [first, other] = draws();
  const m = new THREE.Matrix4();
  first.getMatrixAt(1, m);
  expect(Math.abs(m.elements[12])).toBeLessThan(33);
  first.updateWorldMatrix(true, false);
  first.matrixWorld
    .clone()
    .multiply(m)
    .elements.forEach((n, i) =>
      expect(n).toBeCloseTo(b.mesh.matrixWorld.elements[i], 5)
    );
  expect(first.count).toBe(2);
  expect(first.frustumCulled).toBe(true);
  const dispose = vi.spyOn(first, 'dispose'),
    source = vi.spyOn(geometry, 'dispose'),
    mat = vi.spyOn(material, 'dispose');
  b.leave();
  batches.flush();
  expect(draws()).toEqual([other]);
  expect(a.mesh.visible).toBe(true);
  expect(b.mesh.visible).toBe(true);
  expect(dispose).toHaveBeenCalledOnce();
  expect(source).not.toHaveBeenCalled();
  expect(mat).not.toHaveBeenCalled();
});
it('subdivides dense cells for close-up culling without splitting sparse furniture', () => {
  const { batches, add, draws } = fixture();
  for (let i = 0; i < 40; i++) add(i * 0.75);
  add(34);
  add(59);
  batches.flush();
  expect(
    draws()
      .map((draw) => draw.count)
      .sort((a, b) => a - b)
  ).toEqual([2, 18, 22]);
  const dense = draws().filter((draw) => draw.count > 2);
  for (const draw of dense) {
    draw.computeBoundingSphere();
    expect(draw.boundingSphere!.radius).toBeLessThan(11);
  }
});

it('keeps original tabletop hits without adding a second placement surface', () => {
  const { add, batches, draws } = fixture();
  const a = add(4);
  add(10);
  batches.flush();
  expect(a.mesh.visible).toBe(false);
  expect(draws()).toHaveLength(1);
  const ray = new THREE.Raycaster(
    new THREE.Vector3(4, 9, -2),
    new THREE.Vector3(0, -1, 0)
  );
  batches.group.updateWorldMatrix(true, true);
  expect(ray.intersectObject(batches.group, true)).toHaveLength(0);
  expect(
    dropTargetFromIntersections(
      { kind: 'prop', id: 'cup' },
      ray.intersectObject(a.root, true),
      0
    )
  ).toEqual({
    kind: 'surface',
    point: { x: 4, y: 1.5, z: -2 },
    supportId: 'table4',
  });
});
it('does not batch across boundaries or exact assets, and never resurrects a source removed before flush', () => {
  const { make, add, batches, draws } = fixture();
  const left = add(-1),
    right = add(0);
  const gone = add(2);
  gone.leave();
  batches.register(make(3).root, 'not-table', 3, -2);
  batches.flush();
  expect(draws()).toHaveLength(0);
  expect(left.mesh.visible && right.mesh.visible).toBe(true);
});
it('keeps unsupported geometry, child hierarchies and custom shading on the original path', () => {
  const { make, batches, draws } = fixture();
  for (let i = 0; i < 2; i++) {
    const { root, mesh } = make(i);
    mesh.add(new THREE.Group());
    const hooked = mesh.clone(false);
    hooked.onBeforeRender = () => {};
    const mirrored = mesh.clone(false);
    mirrored.scale.x = -1;
    const shear = mesh.clone(false);
    shear.matrixAutoUpdate = false;
    shear.matrix.makeShear(1, 0, 0, 0, 0, 0);
    const different = mesh.clone(false);
    different.material = different.material.clone();
    const uncullable = mesh.clone(false);
    uncullable.frustumCulled = false;
    root.add(hooked, mirrored, shear, different, uncullable);
    batches.register(root, 'table', i, -2);
  }
  batches.flush();
  expect(draws()).toHaveLength(0);
});
it('requires the same live lighting binding even when clones share a source', () => {
  const { make, batches, draws, material } = fixture();
  const first = createTestLightingBinding(),
    other = createTestLightingBinding();
  for (const [i, binding] of [first, other, first].entries()) {
    const { root, mesh } = make(i);
    const lit = cloneRegionLightingMaterial(material, binding, 'lit');
    if (lit.status !== 'ready') throw Error();
    mesh.material = lit.material as THREE.MeshStandardMaterial;
    batches.register(root, 'table', i, -2, binding);
  }
  batches.flush();
  expect(draws()).toHaveLength(1);
  expect(draws()[0].count).toBe(2);
  first.dispose();
  other.dispose();
});

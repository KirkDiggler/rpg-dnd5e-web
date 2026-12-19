// @vitest-environment node
import { cubeToWorld, HEX_SIZE } from '@/components/hex-grid/hexMath';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createGroundBoundaryGeometry } from './groundBoundaryGeometry';
import { cellsInWorldRectangle } from './roomDraft';
import {
  createWorkspaceFloorGeometry,
  workspaceFloorRaycast,
} from './workspaceFloorGeometry';
import {
  anchoredRoomWorkspace,
  centeredRoomWorkspace,
  containsWorkspaceCell,
  workspaceBoundary,
  workspaceCellAtPoint,
  workspaceCells,
} from './workspaceGeometry';
import { createWorkspaceRectangleSelection } from './workspaceRectangleSelection';

describe('batched rectangle presentation geometry', () => {
  it('hits the closed cell union, not its enclosing rectangle or the infinite plane', () => {
    const ws = centeredRoomWorkspace(1, 1);
    const mesh = new THREE.Mesh(createWorkspaceFloorGeometry(ws, 6));
    mesh.raycast = workspaceFloorRaycast(ws);
    const read = vi.spyOn(mesh.geometry.getAttribute('position'), 'getX');
    const cast = (x: number, y: number, near = 0, far = Infinity) =>
      new THREE.Raycaster(
        new THREE.Vector3(x, y, 5),
        new THREE.Vector3(0, 0, -1),
        near,
        far
      ).intersectObject(mesh);
    expect(cast(0, 1)).toHaveLength(1);
    expect(cast(Math.sqrt(3) / 2, 0)).toHaveLength(1);
    expect(cast(0.8, 0.9)).toHaveLength(0);
    expect(cast(0, 1.001)).toHaveLength(0);
    expect(cast(0, 0, 5, 5)).toHaveLength(1);
    expect(cast(0, 0, 5.01)).toHaveLength(0);
    expect(cast(0, 0, 0, 4.99)).toHaveLength(0);
    expect(
      new THREE.Raycaster(
        new THREE.Vector3(0, 0, -1),
        new THREE.Vector3(0, 0, 1)
      ).intersectObject(mesh)
    ).toHaveLength(0);
    expect(
      new THREE.Raycaster(
        new THREE.Vector3(),
        new THREE.Vector3(1, 0, 0)
      ).intersectObject(mesh)
    ).toHaveLength(0);
    expect(read).not.toHaveBeenCalled();
    expect(workspaceFloorRaycast({ hexRadius: 6, horizontalLimit: 12 })).toBe(
      THREE.Mesh.prototype.raycast
    );
    expect(workspaceFloorRaycast(undefined)).toBe(THREE.Mesh.prototype.raycast);
  });
  it('agrees with the drawn triangles under an oblique ray, offset rows and a transformed floor', () => {
    const ws = anchoredRoomWorkspace({
      minCol: -9,
      minRow: -3,
      widthHexes: 5,
      heightHexes: 4,
    });
    const mesh = new THREE.Mesh(createWorkspaceFloorGeometry(ws, 6));
    mesh.position.set(5, 0.188, -4);
    mesh.rotation.set(-Math.PI / 2, 0.1, 0.3);
    mesh.scale.set(2, 1.25, 0.75);
    mesh.updateMatrixWorld();
    const fast = workspaceFloorRaycast(ws);
    for (const { q, r } of workspaceCells(ws)) {
      const p = cubeToWorld({ x: q, y: -q - r, z: r }, HEX_SIZE);
      const target = mesh.localToWorld(
        new THREE.Vector3(p.x + 0.17, -p.z + 0.1, 0)
      );
      const origin = target.clone().add(new THREE.Vector3(4, 12, 3));
      const cast = new THREE.Raycaster(
        origin,
        target.clone().sub(origin).normalize()
      );
      mesh.raycast = THREE.Mesh.prototype.raycast;
      const expected = cast.intersectObject(mesh)[0];
      mesh.raycast = fast;
      const hits = cast.intersectObject(mesh);
      expect(hits).toHaveLength(1);
      expect(hits[0].object).toBe(mesh);
      expect(hits[0].distance).toBeCloseTo(expected.distance, 9);
      expect(hits[0].point.distanceTo(expected.point)).toBeLessThan(1e-9);
    }
  });
  it.each([
    [73, 48, 3504],
    [128, 128, 16384],
  ])(
    'builds one %s × %s cell plane and the real union boundary',
    (w, h, count) => {
      const workspace = centeredRoomWorkspace(w, h);
      const ground = createWorkspaceFloorGeometry(workspace, 6);
      const boundary = createGroundBoundaryGeometry(workspace);
      expect(ground.getAttribute('position').count).toBe(count * 18);
      expect(boundary.getAttribute('position').count).toBe(
        workspaceBoundary(workspace).length * 2
      );
      const mesh = new THREE.Mesh(ground, new THREE.MeshBasicMaterial());
      mesh.rotation.x = -Math.PI / 2;
      mesh.updateMatrixWorld(true);
      for (const cell of [
        workspaceCells(workspace)[0]!,
        { q: -36, r: 0 },
        { q: 36, r: 0 },
      ]) {
        const p = cubeToWorld(
          { x: cell.q, y: -cell.q - cell.r, z: cell.r },
          HEX_SIZE
        );
        expect(workspaceCellAtPoint(workspace, p)).toEqual(cell);
        const ray = new THREE.Raycaster(
          new THREE.Vector3(p.x, 10, p.z),
          new THREE.Vector3(0, -1, 0)
        );
        expect(ray.intersectObject(mesh).length).toBeGreaterThan(0);
      }
      if (h === 48) {
        const p = cubeToWorld({ x: 37, y: -37, z: 0 }, HEX_SIZE);
        expect(workspaceCellAtPoint(workspace, p)).toBeNull();
        expect(
          new THREE.Raycaster(
            new THREE.Vector3(p.x, 10, p.z),
            new THREE.Vector3(0, -1, 0)
          ).intersectObject(mesh)
        ).toHaveLength(0);
      }
      const positions = ground.getAttribute('position'),
        uv = ground.getAttribute('uv');
      for (const i of [0, 15, positions.count - 1]) {
        expect(uv.getX(i)).toBeCloseTo(positions.getX(i) / 6);
        expect(uv.getY(i)).toBeCloseTo(-positions.getY(i) / 6);
        expect(ground.getAttribute('normal').getZ(i)).toBeCloseTo(1);
      }
      ground.dispose();
      boundary.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  );

  // The document helper is unbounded now (rpg-project#725): the drawn grid's
  // memoized selection is exactly its cells among the helper's.
  it('memoizable rectangle center selection is the document helper clipped to the grid, in both variants', () => {
    for (const workspace of [
      centeredRoomWorkspace(73, 48),
      { hexRadius: 6, horizontalLimit: 12 },
    ]) {
      const select = createWorkspaceRectangleSelection(workspace);
      for (const [a, b] of [
        [
          { x: -64, z: -36 },
          { x: 64, z: 36 },
        ],
        [
          { x: -20, z: -13 },
          { x: 4, z: 3 },
        ],
        [
          { x: 0, z: 0 },
          { x: 0, z: 0 },
        ],
      ]) {
        expect(select(a!, b!)).toEqual(
          cellsInWorldRectangle(a!, b!).filter((cell) =>
            containsWorkspaceCell(workspace, cell)
          )
        );
      }
      expect(select({ x: NaN, z: 0 }, { x: 1, z: 1 })).toEqual([]);
    }
  });
});

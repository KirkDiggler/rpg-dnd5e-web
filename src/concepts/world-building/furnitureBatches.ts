import type { RegionLightingMaterialBinding } from '@/rendering/regionLightingMaterials';
import * as THREE from 'three';
import { compatibleSource, hasShear } from './wallBatches';

// A view-local draw partition, not a room boundary or a saved coordinate.
const SIZE = 32;
// Sparse models pay more in extra draws than they save by finer culling.
const DENSE_PARTS = 32;
type Lighting = RegionLightingMaterialBinding | undefined;
interface Cell {
  origin: THREE.Vector3;
  members: Map<THREE.Group, Lighting>;
  draws: THREE.InstancedMesh[];
  hidden: THREE.Mesh[];
}

/** Retain the actual model for support raycasts. Only duplicate submissions
 * disappear; an instance index never becomes a document or picking ID. */
export class FurnitureBatches {
  readonly group = new THREE.Group();
  private readonly cells = new Map<string, Cell>();
  private readonly dirty = new Set<Cell>();

  register(
    root: THREE.Group,
    ref: string,
    x: number,
    z: number,
    lighting?: Lighting
  ) {
    const col = Math.floor(x / SIZE),
      row = Math.floor(z / SIZE);
    const key = `${col},${row}:${ref}`;
    let cell = this.cells.get(key);
    if (!cell) {
      cell = {
        origin: new THREE.Vector3(col * SIZE, 0, row * SIZE),
        members: new Map(),
        draws: [],
        hidden: [],
      };
      this.cells.set(key, cell);
    }
    cell.members.set(root, lighting);
    this.dirty.add(cell);
    return () => {
      this.retire(cell);
      cell.members.delete(root);
      if (cell.members.size) this.dirty.add(cell);
      else {
        this.dirty.delete(cell);
        this.cells.delete(key);
      }
    };
  }

  private retire(cell: Cell) {
    for (const mesh of cell.hidden) mesh.visible = true;
    for (const draw of cell.draws) {
      this.group.remove(draw);
      draw.dispose();
    }
    cell.draws.length = cell.hidden.length = 0;
  }

  // Coalesce simultaneous loads, edits and removals before the next draw.
  flush() {
    for (const cell of this.dirty) {
      this.retire(cell);
      if (cell.members.size < 2) continue;
      const byBinding = new Map<Lighting, Map<string, THREE.Mesh[]>>();
      for (const [root, lighting] of cell.members) {
        root.updateWorldMatrix(true, true);
        let groups = byBinding.get(lighting);
        if (!groups) {
          groups = new Map();
          byBinding.set(lighting, groups);
        }
        root.traverseVisible((mesh) => {
          if (
            !(mesh instanceof THREE.Mesh) ||
            mesh.children.length ||
            !mesh.frustumCulled
          )
            return;
          const source = compatibleSource(mesh, lighting);
          if (
            !source ||
            !(mesh.matrixWorld.determinant() > 0) ||
            !mesh.matrixWorld.elements.every(Number.isFinite) ||
            hasShear(mesh.matrixWorld)
          )
            return;
          const key = `${mesh.geometry.uuid}:${source.uuid}:${mesh.castShadow}:${mesh.receiveShadow}`;
          const list = groups.get(key) ?? [];
          list.push(mesh);
          groups.set(key, list);
        });
      }
      for (const groups of byBinding.values()) {
        for (const list of groups.values()) {
          if (list.length < DENSE_PARTS) {
            this.draw(cell, list);
            continue;
          }
          const quadrants: THREE.Mesh[][] = [[], [], [], []];
          for (const mesh of list) {
            const e = mesh.matrixWorld.elements;
            const east = e[12] >= cell.origin.x + SIZE / 2;
            const south = e[14] >= cell.origin.z + SIZE / 2;
            quadrants[Number(east) + 2 * Number(south)].push(mesh);
          }
          for (const quadrant of quadrants) this.draw(cell, quadrant);
        }
      }
    }
    this.dirty.clear();
  }

  private draw(cell: Cell, list: THREE.Mesh[]) {
    if (list.length < 2) return;
    const first = list[0];
    const draw = new THREE.InstancedMesh(
      first.geometry,
      first.material,
      list.length
    );
    draw.name = 'studio-furniture-batch';
    draw.position.copy(cell.origin);
    draw.castShadow = first.castShadow;
    draw.receiveShadow = first.receiveShadow;
    draw.raycast = () => {};
    const relative = new THREE.Matrix4().makeTranslation(
      -cell.origin.x,
      0,
      -cell.origin.z
    );
    const local = new THREE.Matrix4();
    list.forEach((mesh, i) => {
      draw.setMatrixAt(i, local.multiplyMatrices(relative, mesh.matrixWorld));
      // Three raycasts invisible leaves, but would skip a disabled layer.
      mesh.visible = false;
      cell.hidden.push(mesh);
    });
    this.group.add(draw);
    cell.draws.push(draw);
  }
}

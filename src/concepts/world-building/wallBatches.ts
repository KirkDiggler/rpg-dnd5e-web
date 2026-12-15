import {
  litMaterialSource,
  type RegionLightingMaterialBinding,
} from '@/rendering/regionLightingMaterials';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

interface Part {
  mesh: THREE.Mesh;
  local: THREE.Matrix4;
}

// Keep only plain rigid draws. In particular never substitute a texture name or
// a program key for the material owner: a different finish is a different draw.
function compatibleSource(
  mesh: THREE.Mesh,
  lighting?: RegionLightingMaterialBinding
) {
  const { geometry: g, material: m } = mesh;
  if (
    mesh.constructor !== THREE.Mesh ||
    Array.isArray(m) ||
    !(m instanceof THREE.MeshStandardMaterial) ||
    !m.visible ||
    m.transparent ||
    m.clippingPlanes?.length ||
    m.type !== 'MeshStandardMaterial' ||
    mesh.layers.mask !== 1 ||
    mesh.renderOrder !== 0 ||
    mesh.morphTargetInfluences ||
    g.drawRange.start !== 0 ||
    g.drawRange.count !== Infinity ||
    Object.keys(g.morphAttributes).length ||
    mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
    mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender
  )
    return;
  if (lighting) return litMaterialSource(m, lighting);
  if (
    m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile &&
    m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey
  )
    return m;
}

function assemble(parts: Part[]) {
  const { mesh: first } = parts[0];
  // A single local origin keeps small fitted coordinates precise even at the
  // edge of the keep. The original vertex channels survive the door cut.
  const origin = parts[0].local.clone();
  const inverse = origin.clone().invert();
  const relative = parts.map(({ local }) => inverse.clone().multiply(local));
  let batch: THREE.Mesh;
  if (parts.every(({ mesh }) => mesh.geometry === first.geometry)) {
    // Three's instanced normal transform does not support shear.
    if (
      relative.some((m) => {
        const x = new THREE.Vector3(),
          y = x.clone(),
          z = x.clone();
        m.extractBasis(x, y, z);
        return (
          Math.max(Math.abs(x.dot(y)), Math.abs(y.dot(z)), Math.abs(z.dot(x))) >
          1e-6
        );
      })
    )
      return;
    const instances = new THREE.InstancedMesh(
      first.geometry,
      first.material,
      parts.length
    );
    relative.forEach((m, i) => instances.setMatrixAt(i, m));
    batch = instances;
  } else {
    const geometries = parts.map(({ mesh }, i) =>
      mesh.geometry.clone().applyMatrix4(relative[i])
    );
    const merged = mergeGeometries(geometries);
    if (!merged) return;
    batch = new THREE.Mesh(merged, first.material);
  }
  batch.name = 'wall-batch';
  batch.matrixAutoUpdate = false;
  batch.matrix.copy(origin);
  batch.matrixWorldNeedsUpdate = true;
  batch.raycast = () => {};
  batch.castShadow = first.castShadow;
  batch.receiveShadow = first.receiveShadow;
  return batch;
}

/** Own only derived draws, never GLTF buffers or the model's material. */
export function batchWallBodies(
  root: THREE.Group,
  lighting?: RegionLightingMaterialBinding
): () => void {
  const buckets = new Map<string, Part[]>();
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  for (const piece of root.children) {
    if (!piece.userData.wallBody) continue;
    piece.traverseVisible((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const source = compatibleSource(object, lighting);
      if (!source) return;
      const local = inverse.clone().multiply(object.matrixWorld);
      if (!(local.determinant() > 0) || !local.elements.every(Number.isFinite))
        return;
      const g = object.geometry;
      const layout = Object.keys(g.attributes)
        .sort()
        .map((k) => {
          const a = g.attributes[k];
          return [k, a.itemSize, a.normalized, a.array.constructor.name];
        });
      const key = JSON.stringify([
        source.uuid,
        object.castShadow,
        object.receiveShadow,
        !!g.index,
        layout,
      ]);
      const bucket = buckets.get(key) ?? [];
      bucket.push({ mesh: object, local });
      buckets.set(key, bucket);
    });
  }
  const cleanups: Array<() => void> = [];
  for (const parts of buckets.values()) {
    if (parts.length < 2) continue;
    const batch = assemble(parts);
    if (!batch) continue;
    root.add(batch);
    // visible=false also hides children (including wall caps). Layers apply
    // only to this mesh, leaving the rest of the hierarchy untouched.
    for (const { mesh } of parts) mesh.layers.disableAll();
    cleanups.push(() => {
      root.remove(batch);
      for (const { mesh } of parts) mesh.layers.set(0);
      if (batch instanceof THREE.InstancedMesh) batch.dispose();
      else batch.geometry.dispose();
    });
  }
  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}

import { VILLAGE } from '@/generated/npcAppearanceCatalog';
import { useGLTF, useTexture } from '@react-three/drei';
import { useEffect, useMemo, type ReactNode } from 'react';
import {
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  SkinnedMesh,
  SRGBColorSpace,
  type Group,
  type Object3D,
  type Texture,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

/** Immutable inputs from drei's cache; this look owns only its selected geometry,
 * material instances and atlas view. No topology or color leaks to another actor. */
export function prepareVillageModel(
  source: Group,
  ref: string,
  atlas: Texture,
  downed: boolean
) {
  const { recipe, choice } = VILLAGE;
  const look = choice(ref);
  if (!look || !VILLAGE.looks.has(ref))
    throw new Error('Unknown modular appearance');
  const family = VILLAGE.bodyFor(ref)!;
  const names = [family.body, look.hair, look.beard].filter(Boolean);
  for (const name of names)
    if (!(source.getObjectByName(name) instanceof Mesh))
      throw new Error(`Missing Village slot: ${name}`);
  const scene = clone(source);
  const map = atlas.clone();
  map.flipY = false;
  map.colorSpace = SRGBColorSpace;
  map.needsUpdate = true;
  const skin = new Color(recipe.skin[look.skin]!);
  const hair = new Color(recipe.colors[look.color]!);
  const dispose: Array<() => void> = [() => map.dispose()];
  const remove: Mesh[] = [];
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (node instanceof SkinnedMesh)
      dispose.push(() => node.skeleton.dispose());
    if (!names.includes(node.name)) {
      remove.push(node);
      return;
    }
    const geometry = node.geometry.clone();
    const uv = geometry.getAttribute('uv');
    const rgb = new Float32BufferAttribute(
      new Float32Array(uv.count * 3).fill(1),
      3
    );
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i);
      const inside = (boxes: number[][]) =>
        boxes.some(
          ([x0, x1, y0, y1]) => u >= x0! && u <= x1! && v >= y0! && v <= y1!
        );
      const color = inside(recipe.regions.hair)
        ? hair
        : inside(recipe.regions.skin)
          ? skin
          : null;
      if (color) rgb.setXYZ(i, color.r, color.g, color.b);
    }
    geometry.setAttribute('color', rgb);
    node.geometry = geometry;
    const material = (node.material as MeshStandardMaterial).clone();
    material.map = map;
    material.vertexColors = true;
    node.material = material;
    dispose.push(() => {
      geometry.dispose();
      material.dispose();
    });
  });
  for (const part of remove) part.removeFromParent();
  if (downed) {
    // Apply below the model root so world scale also scales the ground shift.
    const ground = Math.max(...names.map((n) => family.models.groundShift[n]!));
    for (const child of scene.children) child.position.y += ground;
  }
  return { scene, dispose: () => dispose.forEach((release) => release()) };
}

export function VillageSource({
  url,
  appearanceRef,
  children,
}: {
  url: string;
  appearanceRef: string;
  children: (scene: Object3D) => ReactNode;
}) {
  const look = VILLAGE.looks.get(appearanceRef);
  if (!look || (url !== look.standingUrl && url !== look.downedUrl))
    throw new Error('Unverified Village model');
  const { scene } = useGLTF(url);
  const atlas = useTexture(
    VILLAGE.recipe.root + VILLAGE.recipe.outfits[look.look!.style]!
  );
  const prepared = useMemo(
    () =>
      prepareVillageModel(scene, appearanceRef, atlas, url === look.downedUrl),
    [scene, appearanceRef, atlas, url, look]
  );
  useEffect(() => prepared.dispose, [prepared]);
  return children(prepared.scene);
}

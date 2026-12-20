import { VILLAGE } from '@/generated/npcAppearanceCatalog';
import { useGLTF, useTexture } from '@react-three/drei';
import { useEffect, useMemo, type ReactNode } from 'react';
import {
  CanvasTexture,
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

// Measured wider crowns in the pinned realms-v1 pairs. Match provider mesh
// names, never infer fit from an appearance ref or the wearer's chosen hair color.
const wideElfHeads = new Set([
  'SM_Chr_Commoner_Male_01',
  'SM_Chr_King_Male_01',
  'SM_Chr_Knight_Male_01',
  'SM_Chr_Nobility_Male_01',
  'SM_Chr_Scholar_Male_01',
  'SM_Chr_Soldier_Male_01',
]);
const widePirateHeads = new Set([
  'SM_Chr_Captain_01',
  'SM_Chr_Captain_02',
  'SM_Chr_Captain_03',
  'SM_Chr_Captain_04',
  'SM_Chr_Male_01',
  'SM_Chr_Male_02',
  'SM_Chr_Male_03',
]);

/** Immutable inputs from drei's cache; this look owns only its selected geometry,
 * material instances and atlas view. No topology or color leaks to another actor. */
export function prepareVillageModel(
  source: Group,
  ref: string,
  atlas: Texture,
  downed: boolean
) {
  const { recipe, choice } = VILLAGE;
  const realm = VILLAGE.realms.family(ref);
  const realmLook = VILLAGE.realms.choice(ref);
  const look = realmLook ?? choice(ref);
  const family = VILLAGE.bodyFor(ref);
  if (!look || (!realm && (!family || !VILLAGE.looks.has(ref))))
    throw new Error('Unknown modular appearance');
  const body = realm?.body.body ?? family!.body;
  const groundShift = realm?.group.groundShift ?? family!.models.groundShift;
  const names = [body, look.hair, look.beard, realmLook?.ear ?? ''].filter(
    Boolean
  );
  for (const name of names)
    if (!(source.getObjectByName(name) instanceof Mesh))
      throw new Error(`Missing Village slot: ${name}`);
  const scene = clone(source);
  const map = atlas.clone();
  map.flipY = false;
  map.colorSpace = SRGBColorSpace;
  map.needsUpdate = true;
  const skin = new Color(
    look.skin === 'A' && realm?.body.skin
      ? realm.body.skin
      : recipe.skin[look.skin]!
  );
  const hair = new Color(recipe.colors[look.color]!);
  const dispose: Array<() => void> = [() => map.dispose()];
  const remove: Mesh[] = [];
  let hairMap: Texture | undefined;
  // Only attachment materials use this neutral atlas. Never bleach a shared
  // body, an ear, a beard clasp or the cached source texture.
  const dungeons = realm?.group.pack === 'Dungeons Realms';
  const wildHair =
    dungeons && (look.hair === 'Hair_Wild_01' || look.hair === 'Hair_Wild_02');
  const boxes = wildHair
    ? [[0.062, 0.069, 0.818, 0.825]]
    : realm?.group.pack === 'Goblin War Camp'
      ? [[0.058, 0.071, 0.797, 0.816]]
      : realm?.group.pack === 'Dark Fantasy'
        ? [
            [0.044, 0.055, 0.797, 0.816],
            [0.076, 0.083, 0.797, 0.816],
          ]
        : [[0.044, 0.055, 0.797, 0.816]];
  function neutralHair() {
    if (hairMap) return hairMap;
    const canvas = document.createElement('canvas');
    const image = atlas.image as HTMLImageElement;
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    context.fillStyle = '#fff';
    for (const [l, r, t, b] of boxes)
      context.fillRect(
        Math.floor(l! * canvas.width),
        Math.floor(t! * canvas.height),
        Math.ceil((r! - l!) * canvas.width) + 1,
        Math.ceil((b! - t!) * canvas.height) + 1
      );
    const result = new CanvasTexture(canvas);
    result.flipY = false;
    result.colorSpace = SRGBColorSpace;
    dispose.push(() => result.dispose());
    hairMap = result;
    return result;
  }
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (node instanceof SkinnedMesh)
      dispose.push(() => node.skeleton.dispose());
    if (!names.includes(node.name)) {
      remove.push(node);
      return;
    }
    const geometry = node.geometry.clone();
    if (
      (realm?.group.id === 'elven' &&
        node.name === 'Hair_04' &&
        wideElfHeads.has(body)) ||
      (realm?.group.id === 'pirate' &&
        node.name === 'Hair_F_09' &&
        widePirateHeads.has(body))
    ) {
      // Apply before skinning. pose_downed bakes head-up (+Y metres) into
      // local -Y centimetres. Neither axis here changes static floor height.
      geometry.scale(1.06, 1, 1);
      geometry.translate(0, downed ? -1.2 : 0.012, 0);
    }
    const slotTint =
      realm?.group.native &&
      !realm.village &&
      !realm.pirate &&
      (node.name === look.hair ||
        node.name === look.beard ||
        (realm.dungeonGoblin && node.name === body));
    const uv = geometry.getAttribute('uv');
    // Ear_01 ships with a fixed Nomad shadow cell. Sample the wearer's
    // cheek instead, on the cloned ear only, in either pose.
    if (dungeons && node.name === 'Ear_01') {
      const hero = body === 'Chr_Hero_Female_01' || body === 'Chr_Hero_Male_01';
      for (let i = 0; i < uv.count; i++) {
        if (hero) uv.setXY(i, 0.022, 0.813);
        else if (body.startsWith('Chr_Nomad_')) uv.setXY(i, 0.49, 0.509);
      }
    }
    const rgb = new Float32BufferAttribute(
      new Float32Array(uv.count * 3).fill(1),
      3
    );
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i);
      if (realm?.group.native && !realm.village && !realm.pirate) {
        if (
          slotTint &&
          boxes.some(([l, r, t, b]) => u >= l! && u <= r! && v >= t! && v <= b!)
        )
          rgb.setXYZ(i, hair.r, hair.g, hair.b);
        continue;
      }
      if (realm && !realm.village) {
        const x = u * 4096,
          y = v * 4096;
        const pigment = realm.pirate
          ? u >= 0.044 && u <= 0.055 && v >= 0.798 && v <= 0.814
          : realm.group.regions.some(
              ([l, t, r, b]) => x >= l! && y >= t! && x < r! && y < b!
            );
        if (pigment) {
          const shade =
            realm.group.id === 'viking' && y >= 3690
              ? y >= 3772
                ? 0.55
                : 0.78
              : 1;
          rgb.setXYZ(i, hair.r * shade, hair.g * shade, hair.b * shade);
        } else if (
          node.name === body &&
          realm.cells.has(Math.floor(y) * 4096 + Math.floor(x))
        )
          rgb.setXYZ(i, skin.r, skin.g, skin.b);
        continue;
      }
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
    material.map = slotTint ? neutralHair() : map;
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
    const ground = Math.max(...names.map((n) => groundShift[n]!));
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
  const look =
    VILLAGE.looks.get(appearanceRef) ?? VILLAGE.realms.get(appearanceRef);
  if (!look || (url !== look.standingUrl && url !== look.downedUrl))
    throw new Error('Unverified Village model');
  const { scene } = useGLTF(url);
  const atlas = useTexture(
    VILLAGE.realms.has(appearanceRef)
      ? VILLAGE.realms.atlas(appearanceRef)
      : VILLAGE.recipe.root + VILLAGE.recipe.outfits[look.look!.style]!
  );
  const prepared = useMemo(
    () =>
      prepareVillageModel(scene, appearanceRef, atlas, url === look.downedUrl),
    [scene, appearanceRef, atlas, url, look]
  );
  useEffect(() => prepared.dispose, [prepared]);
  return children(prepared.scene);
}

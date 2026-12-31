import { resolveWorldAtlasMaterials } from '@/rendering/worldAtlasCatalog';
import type {
  MaterialOverride,
  WorldAtlasCatalog,
} from '@/rendering/worldMaterialTypes';
import type { RegionPresentation } from './authoringRegions';
import { WORLD_BUILDING_CATALOG_BY_REF } from './catalog';
import { validateMaterialOverrides } from './materialOverrides';
import type { RoomDraft } from './roomDraft';
import { carryUnknownKeys, objectShape } from './strictShape';
import type { WorldScene } from './types';

/** An empty selection is explicitly Original. Never save a thumbnail or a ranking. */
export interface PropLook {
  ref: string;
  overrides: MaterialOverride[];
}
export function readLooks(value: unknown, path = 'propPalette'): PropLook[] {
  if (!Array.isArray(value)) throw Error(`${path}: expected a list.`);
  return value.map((raw, index) => {
    const at = `${path}[${index}]`;
    const row = objectShape(raw, at);
    if (typeof row.ref !== 'string' || !row.ref.trim())
      throw Error(`${at}: missing prop ref.`);
    return carryUnknownKeys(row, ['ref', 'overrides'], {
      ref: row.ref,
      overrides: validateMaterialOverrides(row.overrides, `${at}.overrides`),
    });
  });
}
export function lookKey(look: PropLook) {
  return JSON.stringify([
    look.ref,
    look.overrides
      .map((o) => [o.surfaceId, o.materialRef])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  ]);
}
export function mergeLooks(current: PropLook[], add: PropLook[]): PropLook[] {
  const byKey = new Map(current.map((l) => [lookKey(l), l]));
  for (const l of add)
    if (!byKey.has(lookKey(l))) byKey.set(lookKey(l), structuredClone(l));
  return [...byKey.values()];
}
export function setPalette(
  draft: RoomDraft,
  id: string,
  looks: PropLook[]
): RoomDraft {
  return editPresentation(draft, id, (entry) => {
    if (looks.length) entry.propPalette = structuredClone(looks);
    else delete entry.propPalette;
  });
}
export function editPresentation(
  draft: RoomDraft,
  id: string,
  edit: (entry: RegionPresentation) => void
): RoomDraft {
  if (!draft.room.regions.some((r) => r.id === id))
    throw Error('Region no longer exists.');
  const regions = { ...draft.scene.regionPresentation };
  const entry = { ...regions[id] };
  edit(entry);
  if (Object.keys(entry).length) regions[id] = entry;
  else delete regions[id];
  const scene: WorldScene = {
    ...draft.scene,
    version: draft.scene.version < 3 ? 3 : draft.scene.version,
    regionPresentation: regions,
  };
  if (!Object.keys(regions).length) delete scene.regionPresentation;
  return { ...draft, scene };
}
export function canPlaceLook(look: PropLook, atlas?: WorldAtlasCatalog) {
  const entry = WORLD_BUILDING_CATALOG_BY_REF.get(look.ref);
  if (!entry) return false;
  if (!look.overrides.length) return true;
  if (entry.source !== 'generated') return false;
  try {
    return !!resolveWorldAtlasMaterials({
      assetRef: look.ref,
      glbSha256: entry.asset.glbSha256,
      overrides: look.overrides,
      atlas,
    });
  } catch {
    return false;
  }
}
export function applyLook(
  scene: WorldScene,
  ids: Iterable<string>,
  look?: PropLook
): WorldScene {
  if (!look?.overrides.length) return scene;
  const added = new Set(ids);
  return {
    ...scene,
    items: scene.items.map((item) =>
      added.has(item.id) && item.assetRef === look.ref
        ? { ...item, materialOverrides: structuredClone(look.overrides) }
        : item
    ),
  };
}

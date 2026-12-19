import type { WorldAtlasCatalog } from '@/rendering/worldMaterialTypes';
import {
  WORLD_BUILDING_CATALOG,
  WORLD_BUILDING_CATALOG_BY_REF,
  type WorldBuildingCatalogEntry,
} from './catalog';
import { readDiscoveryPick, workshopOrigin } from './discoveryBridge';
import { canPlaceLook, lookKey, type PropLook } from './regionPalette';
export interface LibraryLook {
  entry: WorldBuildingCatalogEntry;
  look: PropLook;
  option: string;
  key: string;
  image?: string;
  facts: Record<string, string>;
  terms: string;
  colors: string[];
  description: string;
}
export const originals: LibraryLook[] = WORLD_BUILDING_CATALOG.map((entry) => {
  const look = { ref: entry.ref, overrides: [] };
  return {
    entry,
    look,
    option: 'Original',
    image: entry.thumbnail,
    key: lookKey(look),
    facts: {},
    terms: '',
    colors: [],
    description: '',
  };
});
export function readLibrary(
  raw: unknown,
  atlas?: WorldAtlasCatalog
): LibraryLook[] {
  if (!Array.isArray(raw)) return [];
  const rows: LibraryLook[] = [];
  for (const r of raw) {
    const look = readDiscoveryPick(
      { type: 'studio.pick.v1', look: r?.look },
      atlas
    );
    if (!look) continue;
    const entry = WORLD_BUILDING_CATALOG_BY_REF.get(look.ref)!;
    if (
      r.sha &&
      entry.source === 'generated' &&
      entry.asset.glbSha256 !== r.sha
    )
      continue;
    if (
      typeof r.option !== 'string' ||
      (r.option === 'Original') !== !look.overrides.length
    )
      continue;
    const image =
      typeof r.image === 'string' &&
      /^(?:photos\/|look-)[\w-]+\.png$/.test(r.image)
        ? `${workshopOrigin}/${r.image}`
        : entry.thumbnail;
    const facts = Object.fromEntries(
      Object.entries(r.facts ?? {}).filter(
        (pair): pair is [string, string] => typeof pair[1] === 'string'
      )
    );
    const colors = Array.isArray(r.colors)
      ? r.colors
          .filter(
            (c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)
          )
          .slice(0, 6)
      : [];
    rows.push({
      look,
      entry,
      option: r.option,
      key: lookKey(look),
      image,
      colors,
      facts,
      terms: typeof r.terms === 'string' ? r.terms : '',
      description: typeof r.description === 'string' ? r.description : '',
    });
  }
  return rows;
}
// Losing search resources must not change what Inspect shows for a saved prop.
export function includeSavedLooks(
  rows: LibraryLook[],
  looks: PropLook[],
  atlas?: WorldAtlasCatalog
) {
  if (!looks.length) return rows;
  const indexed = new Map(rows.map((r) => [r.key, r]));
  for (const look of looks) {
    const key = lookKey(look);
    if (indexed.has(key) || !canPlaceLook(look, atlas)) continue;
    const entry = WORLD_BUILDING_CATALOG_BY_REF.get(look.ref)!;
    const names = look.overrides.map(
      (o) =>
        atlas?.materials.find((m) => m.ref === o.materialRef)?.displayName ??
        o.materialRef
    );
    indexed.set(key, {
      key,
      entry,
      look,
      option: [...new Set(names)].join(' + ') || 'Original',
      facts: {},
      colors: [],
      terms: '',
      description: '',
    });
  }
  return indexed.size === rows.length ? rows : [...indexed.values()];
}
const aliases = new Map([
  ['aged', 'worn'],
  ['weathered', 'worn'],
  ['split', 'cracked'],
  ['unadorned', 'plain'],
  ['decorative', 'ornate'],
]);
export function searchLibrary(
  rows: LibraryLook[],
  query: string,
  filters: Record<string, string>
) {
  const found = new Map<string, LibraryLook>();
  const words = query.toLowerCase().trim().split(/\s+/);
  const facets = Object.entries(filters).filter(([, v]) => v);
  for (const row of rows) {
    const { entry, option, terms, facts } = row;
    if (found.has(entry.ref) || facets.some(([k, v]) => facts[k] !== v))
      continue;
    const text = [
      entry.label,
      entry.ref,
      terms,
      option,
      ...Object.values(facts).filter((v) => v !== 'unknown' && v !== 'none'),
    ]
      .join(' ')
      .toLowerCase();
    if (
      words.every((w) =>
        /^\d+$/.test(w)
          ? entry.label.split(/\W+/).includes(w)
          : text.includes(w) || text.includes(aliases.get(w) ?? w)
      )
    )
      found.set(entry.ref, row);
  }
  return [...found.values()];
}

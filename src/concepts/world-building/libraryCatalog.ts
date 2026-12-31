import type { WorldAtlasCatalog } from '@/rendering/worldMaterialTypes';
import {
  WORLD_BUILDING_CATALOG,
  WORLD_BUILDING_CATALOG_BY_REF,
  type WorldBuildingCatalogEntry,
} from './catalog';
import { readDiscoveryPick, workshopOrigin } from './discoveryBridge';
import { readReview, type IndexReview } from './indexReview';
import {
  matchesPhrase,
  readAssignment,
  readTraits,
  traitKeys,
  widthCm,
  type Assignment,
  type Traits,
} from './libraryVocabulary';
import { canPlaceLook, lookKey, type PropLook } from './regionPalette';
export interface LibraryLook {
  review?: IndexReview;
  assignment?: Assignment;
  traits?: Traits;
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
    const review =
      import.meta.env.DEV &&
      (entry.source === 'generated'
        ? entry.asset.glbSha256 === r.sha
        : entry.label === r.catalogLabel) &&
      r.review?.sha === r.sha
        ? readReview(r.review)
        : undefined;
    rows.push({
      review,
      look,
      entry,
      option: r.option,
      key: lookKey(look),
      image,
      colors,
      facts,
      traits:
        entry.source === 'generated' && entry.asset.glbSha256 === r.sha
          ? readTraits(r.traits)
          : review &&
              (review.patch.quality ||
                review.patch.style ||
                review.patch.material)
            ? {
                quality: review.patch.quality ?? [],
                style: review.patch.style ?? [],
                material: review.patch.material ?? [],
              }
            : undefined,
      assignment: (
        entry.source === 'generated'
          ? entry.asset.glbSha256 === r.sha
          : entry.label === r.catalogLabel
      )
        ? readAssignment(r.assignment)
        : undefined,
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
export interface LibraryHit extends LibraryLook {
  group?: 'Direct matches' | 'Suggested alternatives';
  reason?: string;
}
export const chipKeys = [...traitKeys, 'type', 'use', 'condition'] as const;
type ChipKey = (typeof chipKeys)[number];
function chipValues(row: LibraryLook, key: ChipKey): string[] {
  switch (key) {
    case 'type':
      return row.assignment ? [row.assignment.type] : [];
    case 'use':
      return row.assignment?.uses ?? [];
    case 'condition':
      return row.facts.condition && row.facts.condition !== 'unknown'
        ? [row.facts.condition]
        : [];
    default:
      return row.traits?.[key] ?? [];
  }
}
export function searchWithCounts(
  rows: LibraryLook[],
  query: string,
  filters: Record<string, string>
) {
  const direct = new Map<string, LibraryHit>();
  const alternatives = new Map<string, LibraryHit>();
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const { width, ...appearance } = filters;
  const required = chipKeys
    .filter((k) => filters[k])
    .map((key) => ({ key, any: filters[key].split('|') }));
  const refs = Object.fromEntries(
    chipKeys.map((key) => [key, new Map<string, Set<string>>()])
  ) as Record<ChipKey, Map<string, Set<string>>>;
  for (const key of chipKeys) delete appearance[key];
  const facets = Object.entries(appearance).filter(([, v]) => v);
  for (const row of rows) {
    const { entry, option, terms, facts } = row;
    const a = row.assignment;
    const groups = chipKeys.map((key) => ({
      key,
      values: chipValues(row, key),
    }));
    for (const { key, values } of groups)
      for (const value of values)
        if (!refs[key].has(value)) refs[key].set(value, new Set());
    if (
      facets.some(([k, v]) => facts[k] !== v) ||
      (width && !((widthCm(row) ?? Infinity) <= Number(width)))
    )
      continue;
    // A look missing just one group can still contribute to that group's counts.
    const missed = required.filter(
      ({ key, any }) => !chipValues(row, key).some((v) => any.includes(v))
    );
    if (missed.length > 1) continue;
    const text = !words.length
      ? ''
      : [
          entry.label,
          entry.ref,
          terms,
          ...(row.traits ? traitKeys.flatMap((k) => row.traits![k]) : []),
          option,
          ...Object.values(facts).filter(
            (v) => v !== 'unknown' && v !== 'none'
          ),
        ]
          .join(' ')
          .toLowerCase();
    const literal = (w: string) =>
      /^\d+$/.test(w)
        ? entry.label.split(/\W+/).includes(w)
        : text.includes(w) || text.includes(aliases.get(w) ?? w);
    const exact =
      words.every(literal) ||
      (a &&
        (matchesPhrase(words, a.names, literal) ||
          matchesPhrase(words, a.uses, literal)));
    const suggestion = exact
      ? undefined
      : a?.alternatives.find((x) => matchesPhrase(words, x.phrases, literal));
    if (!exact && !suggestion) continue;
    for (const { key, values } of groups) {
      if (missed.length && missed[0].key !== key) continue;
      for (const value of values) refs[key].get(value)!.add(entry.ref);
    }
    if (missed.length || direct.has(entry.ref)) continue;
    if (exact) {
      alternatives.delete(entry.ref);
      direct.set(
        entry.ref,
        words.length ? { ...row, group: 'Direct matches' } : row
      );
    } else if (suggestion && !alternatives.has(entry.ref)) {
      alternatives.set(entry.ref, {
        ...row,
        group: 'Suggested alternatives',
        reason: suggestion.reason,
      });
    }
  }
  const counts = Object.fromEntries(
    chipKeys.map((key) => [
      key,
      new Map([...refs[key]].map(([value, ids]) => [value, ids.size])),
    ])
  ) as Record<ChipKey, Map<string, number>>;
  return {
    results: [...direct.values(), ...alternatives.values()],
    counts,
  };
}
export function searchLibrary(
  rows: LibraryLook[],
  query: string,
  filters: Record<string, string>
) {
  return searchWithCounts(rows, query, filters).results;
}

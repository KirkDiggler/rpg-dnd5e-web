import type { GeneratedNpcAppearance } from '@/generated/npcAppearanceCatalog';

import { createRealmCatalog, type RealmRelease } from './realmLooks';
export interface VillageChoice {
  style: string;
  skin: string;
  hair: string;
  beard: string;
  color: string;
}
interface Body {
  family: string;
  body: string;
  displayName: string;
  defaultHair: string;
}
interface Models {
  root: string;
  sha256: Record<string, string>;
  groundShift: Record<string, number>;
  partsSha256: string;
}
export interface VillageRecipe extends Models {
  tintTriangles: Record<string, Record<string, Record<string, number>>>;
  family: string;
  prefix: string;
  body: string;
  hair: string[];
  beard: string[];
  colors: Record<string, string>;
  skin: Record<string, string>;
  outfits: Record<string, string>;
  regions: { skin: number[][]; hair: number[][] };
  roster?: Models & { bodies: Body[] };
  realms?: RealmRelease;
  fantasy?: RealmRelease;
  retarget?: RealmRelease & {
    upgrades: RealmRelease['groups'];
    goblinFit?: Pick<RealmRelease, 'root' | 'files'>;
    headFits?: readonly Pick<RealmRelease, 'root' | 'files'>[];
  };
  coverage?: RealmRelease & { entries: GeneratedNpcAppearance[] };
}
const key = (c: VillageChoice) =>
  JSON.stringify([c.style, c.skin, c.hair, c.beard, c.color]);

/** Axis order and the reserved pilot ordinals are immutable in v1. All bodies
 * share one choice table. Only requested looks allocate a full presentation. */
export function createVillageCatalog(
  recipe: VillageRecipe,
  originals: readonly GeneratedNpcAppearance[]
) {
  const base = originals.find((a) => a.assetRef === recipe.family);
  if (!base) throw new Error('Village default look missing');
  const pilot = {
    family: recipe.family,
    body: recipe.body,
    displayName: base.displayName,
    defaultHair: 'Hair_02',
  };
  const axes: VillageChoice[] = [];
  const indexByChoice = new Map<string, number>();
  for (const style of Object.keys(recipe.outfits))
    for (const skin of Object.keys(recipe.skin))
      for (const hair of ['', ...recipe.hair])
        for (const beard of ['', ...recipe.beard])
          for (const color of Object.keys(recipe.colors)) {
            const c = Object.freeze({ style, skin, hair, beard, color });
            indexByChoice.set(key(c), axes.length);
            axes.push(c);
          }
  const defaults = (body: Body) => ({
    style: '01',
    skin: 'A',
    hair: body.defaultHair,
    beard: '',
    color: 'Brown',
  });
  const pilotRefs = new Map<number, string>();
  const cache = new Map<string, GeneratedNpcAppearance>();
  for (const old of originals) {
    if (old.look?.familyRef !== recipe.family) continue;
    const idx = indexByChoice.get(
      key({
        ...defaults(pilot),
        style: old.look.style,
        skin: old.look.skinPalette,
      })
    );
    if (idx === undefined)
      throw new Error('Unrecognized original Village look');
    pilotRefs.set(idx, old.assetRef);
    cache.set(old.assetRef, old);
  }
  type Family = Body & { models: Models; refs: string[] };
  const entries = new Map<string, { family: Family; index: number }>();
  const modular = new Set<string>();
  for (const body of [pilot, ...(recipe.roster?.bodies ?? [])]) {
    const original = body === pilot;
    const family: Family = {
      ...body,
      models: original ? recipe : recipe.roster!,
      refs: [],
    };
    const prefix = original ? recipe.prefix : `${body.family}-v1-`;
    const start = indexByChoice.get(key(defaults(body)));
    if (start === undefined)
      throw new Error('Missing Village starting hairstyle');
    for (let i = 0; i < axes.length; i++) {
      const old = original ? pilotRefs.get(i) : undefined;
      const ref =
        old ??
        (i === start ? body.family : prefix + String(i + 1).padStart(4, '0'));
      if (entries.has(ref)) throw new Error('Duplicate Village look');
      family.refs.push(ref);
      entries.set(ref, { family, index: i });
      if (!old) modular.add(ref);
    }
  }
  function get(ref: string): GeneratedNpcAppearance | undefined {
    const entry = entries.get(ref);
    if (!entry || !modular.has(ref)) return undefined;
    const existing = cache.get(ref);
    if (existing) return existing;
    const { family, index } = entry;
    const { style, skin, hair, beard, color } = axes[index]!;
    const { models } = family;
    const look = Object.freeze({
      ...base!,
      assetRef: ref,
      sourceName: family.body,
      manifestId: `${family.family === pilot.family ? base!.manifestId : family.body}-v1-${index + 1}`,
      displayName:
        ref === family.family
          ? family.displayName
          : `${family.displayName} · ${style} ${skin} · ${hair ? hair.replace('_', ' ') : 'Bald'}${beard ? ' + beard' : ''} · ${color}`,
      standingUrl: models.root + 'standing.glb',
      downedUrl: models.root + 'downed.glb',
      standingSha256: models.sha256['standing.glb']!,
      downedSha256: models.sha256['downed.glb']!,
      look: Object.freeze({
        familyRef: family.family,
        style,
        skinPalette: skin,
      }),
    });
    cache.set(ref, look);
    return look;
  }
  function variant(
    ref: string,
    patch: Partial<VillageChoice>
  ): GeneratedNpcAppearance {
    const entry = entries.get(ref);
    if (!entry) throw new Error('Unsupported Village look.');
    const index = indexByChoice.get(key({ ...axes[entry.index]!, ...patch }));
    const id = index === undefined ? undefined : entry.family.refs[index];
    const result = id && (cache.get(id) ?? get(id));
    if (!result) throw new Error('Unsupported Village look.');
    return result;
  }
  function palette(ref: string) {
    return Object.keys(recipe.outfits).flatMap((style) =>
      Object.keys(recipe.skin).map((skin) => variant(ref, { style, skin }))
    );
  }
  const realms = createRealmCatalog(recipe, base);
  const embedded = new Map(
    recipe.coverage?.entries.map((e) => [e.assetRef, Object.freeze(e)] as const)
  );
  return {
    realms,
    embedded,
    recipe,
    variant,
    palette,
    looks: {
      size: modular.size,
      keys: () => modular.keys(),
      has: (ref: string) => modular.has(ref),
      get,
    },
    rosterLooks:
      recipe.roster?.bodies.flatMap((body) => palette(body.family)) ?? [],
    choice: (ref: string) => {
      const entry = entries.get(ref);
      return entry && axes[entry.index];
    },
    bodyFor: (ref: string) => entries.get(ref)?.family,
  };
}

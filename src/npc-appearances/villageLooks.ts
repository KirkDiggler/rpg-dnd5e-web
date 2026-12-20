import type { GeneratedNpcAppearance } from '@/generated/npcAppearanceCatalog';

export interface VillageChoice {
  style: string;
  skin: string;
  hair: string;
  beard: string;
  color: string;
}
export interface VillageRecipe {
  partsSha256: string;
  tintTriangles: Record<string, Record<string, Record<string, number>>>;
  family: string;
  prefix: string;
  root: string;
  body: string;
  hair: string[];
  beard: string[];
  colors: Record<string, string>;
  skin: Record<string, string>;
  outfits: Record<string, string>;
  groundShift: Record<string, number>;
  regions: { skin: number[][]; hair: number[][] };
  sha256: Record<string, string>;
}
const key = (c: VillageChoice) =>
  JSON.stringify([c.style, c.skin, c.hair, c.beard, c.color]);

/** Expand only the approved v1 axes. Incoming identities are looked up, not decoded. */
export function createVillageCatalog(
  recipe: VillageRecipe,
  originals: readonly GeneratedNpcAppearance[]
) {
  const base = originals.find((a) => a.assetRef === recipe.family);
  if (!base) throw new Error('Village default look missing');
  const choices = new Map<string, VillageChoice>();
  const looks = new Map<string, GeneratedNpcAppearance>();
  const byParts = new Map<string, GeneratedNpcAppearance>();
  for (const old of originals) {
    if (old.look?.familyRef !== recipe.family) continue;
    const c = {
      style: old.look.style,
      skin: old.look.skinPalette,
      hair: 'Hair_02',
      beard: '',
      color: 'Brown',
    };
    choices.set(old.assetRef, c);
    byParts.set(key(c), old);
  }
  let ordinal = 0;
  for (const style of Object.keys(recipe.outfits))
    for (const skin of Object.keys(recipe.skin))
      for (const hair of ['', ...recipe.hair])
        for (const beard of ['', ...recipe.beard])
          for (const color of Object.keys(recipe.colors)) {
            const choice = Object.freeze({ style, skin, hair, beard, color });
            const assetRef = recipe.prefix + String(++ordinal).padStart(4, '0');
            // Reserve the original pilot combinations without creating aliases.
            if (byParts.has(key(choice))) continue;
            if (choices.has(assetRef))
              throw new Error('Duplicate Village look');
            const look = Object.freeze({
              ...base,
              assetRef,
              manifestId: `${base.manifestId}-v1-${ordinal}`,
              displayName: `${base.displayName} · ${style} ${skin} · ${hair ? hair.replace('_', ' ') : 'Bald'}${beard ? ' + beard' : ''} · ${color}`,
              standingUrl: recipe.root + 'standing.glb',
              downedUrl: recipe.root + 'downed.glb',
              standingSha256: recipe.sha256['standing.glb']!,
              downedSha256: recipe.sha256['downed.glb']!,
              look: Object.freeze({
                familyRef: recipe.family,
                style,
                skinPalette: skin,
              }),
            });
            choices.set(assetRef, choice);
            looks.set(assetRef, look);
            byParts.set(key(choice), look);
          }
  function variant(
    ref: string,
    patch: Partial<VillageChoice>
  ): GeneratedNpcAppearance {
    const current = choices.get(ref);
    const result = current && byParts.get(key({ ...current, ...patch }));
    if (!result) throw new Error('Unsupported Village look.');
    return result;
  }
  return {
    recipe,
    looks: looks as ReadonlyMap<string, GeneratedNpcAppearance>,
    choice: (ref: string) => choices.get(ref),
    variant,
  };
}

import type { GeneratedNpcAppearance } from '@/generated/npcAppearanceCatalog';
import type { VillageChoice, VillageRecipe } from './villageLooks';

interface RealmBody {
  family: string;
  body: string;
  displayName: string;
  hair: string[];
  beards: string[];
  ears: string[];
  defaultHair: string;
  defaultBeard: string;
  ear: string;
  color: string;
  cells?: number[];
  skin?: string;
}
interface RealmGroup {
  id: string;
  native?: boolean;
  jointCount?: number;
  clips?: string[];
  palette?: string;
  baseHash?: string;
  pack: string;
  maps: string[];
  bodies: RealmBody[];
  regions: number[][];
  groundShift: Record<string, number>;
}
export interface RealmRelease {
  root: string;
  files: Record<string, string>;
  groups: RealmGroup[];
}
type Choice = VillageChoice & { ear: string };
const keys = ['style', 'skin', 'hair', 'beard', 'ear', 'color'] as const;

/** Freeze the exact IDs in provider axis order. No incoming string is split or
 * interpreted as a path, slot, or ordinal. Only visible looks need full records. */
export function createRealmCatalog(
  recipe: VillageRecipe,
  donor: GeneratedNpcAppearance
) {
  const releases = [
    recipe.realms,
    recipe.fantasy,
    recipe.coverage,
    recipe.retarget,
  ];
  const families = new Map<string, ReturnType<typeof makeFamily>>();
  const exact = new Map<string, number>();
  const cache = new Map<string, GeneratedNpcAppearance>();
  const rows: ReturnType<typeof makeFamily>[] = [];
  function makeFamily(
    group: RealmGroup,
    body: RealmBody,
    release: RealmRelease
  ) {
    const pirate = group.id === 'pirate' || group.palette === 'pirate';
    const village = group.palette === 'village';
    const upgraded = !!group.baseHash;
    // Append head combinations after the original native style/skin ordinals.
    const order = upgraded
      ? (['hair', 'beard', 'ear', 'color', 'style', 'skin'] as const)
      : keys;
    const defaults: Choice = {
      style: '01',
      skin: 'A',
      hair: body.defaultHair,
      beard: body.defaultBeard,
      ear: body.ear,
      color: body.color,
    };
    const axes = {
      style: group.palette
        ? Object.keys(recipe.outfits)
        : [...new Set(group.maps.map((code) => code.slice(0, 2)))],
      skin: village
        ? Object.keys(recipe.skin)
        : pirate
          ? body.cells
            ? Object.keys(recipe.skin)
            : ['A']
          : [...new Set(group.maps.map((code) => code.slice(3)))],
      hair: ['', ...body.hair],
      beard: ['', ...body.beards],
      ear: ['', ...body.ears],
      color: body.hair.length ? Object.keys(recipe.colors) : [body.color],
    };
    function ordinal(c: Choice) {
      return order.reduce((n, k) => {
        const i = axes[k].indexOf(c[k]);
        if (i < 0) throw new Error('Unsupported realm choice');
        return n * axes[k].length + i;
      }, 0);
    }
    const start = ordinal(defaults);
    const count = keys.reduce((n, k) => n * axes[k].length, 1);
    function id(i: number) {
      return i === start
        ? body.family
        : `${body.family}-v1-${String(i + 1).padStart(5, '0')}`;
    }
    function at(i: number) {
      const choice = { ...defaults };
      for (let j = order.length - 1; j >= 0; j--) {
        const k = order[j]!;
        choice[k] = axes[k][i % axes[k].length]!;
        i = Math.floor(i / axes[k].length);
      }
      return choice;
    }
    return {
      body,
      group,
      axes,
      defaults,
      count,
      id,
      at,
      ordinal,
      pirate,
      village,
      warcampGoblin: group.pack === 'Goblin War Camp',
      dungeonGoblin:
        group.pack === 'Dungeon Pack' && body.hair.includes('Goblin_Hair_01'),
      release,
      cells: new Set(body.cells),
    };
  }
  // The numeric value indexes a local table, never an untrusted ordinal.
  let stride = 1;
  for (const release of releases) {
    if (!release) continue;
    for (const original of release.groups) {
      const group =
        recipe.retarget?.upgrades.find((g) => g.id === original.id) ?? original;
      if (
        group.baseHash &&
        release.files[group.id + '-standing.glb'] !== group.baseHash
      )
        throw new Error('Unverified head extension');
      for (const body of group.bodies) {
        const row = makeFamily(group, body, release);
        rows.push(row);
        families.set(body.family, row);
        stride = Math.max(stride, row.count);
      }
    }
  }
  rows.forEach((row, n) => {
    for (let i = 0; i < row.count; i++) {
      const ref = row.id(i);
      if (exact.has(ref)) throw new Error('Duplicate realm look');
      exact.set(ref, n * stride + i);
    }
  });
  function family(ref: string) {
    const key = exact.get(ref);
    return key === undefined ? undefined : rows[Math.floor(key / stride)];
  }
  function choice(ref: string) {
    const key = exact.get(ref);
    return key === undefined
      ? undefined
      : rows[Math.floor(key / stride)]!.at(key % stride);
  }
  function get(ref: string): GeneratedNpcAppearance | undefined {
    const hit = cache.get(ref);
    if (hit) return hit;
    const row = family(ref);
    if (!row) return;
    const { body, group, release } = row;
    const { style, skin, hair, beard, ear, color } = choice(ref)!;
    const standing = `${group.id}-standing.glb`,
      downed = `${group.id}-downed.glb`;
    const fittedPair = recipe.retarget?.headFits?.find((fit) =>
      Object.hasOwn(fit.files, standing)
    );
    const models =
      fittedPair ??
      (row.dungeonGoblin && hair && recipe.retarget?.goblinFit
        ? recipe.retarget.goblinFit
        : group.baseHash && (hair || beard || ear)
          ? recipe.retarget!
          : release);
    const displayName =
      ref === body.family
        ? body.displayName
        : [
            body.displayName,
            `${style} ${skin}`,
            row.dungeonGoblin
              ? hair
                ? 'Ponytail'
                : 'Original'
              : body.hair.length
                ? hair.replaceAll('_', ' ') || 'Bald'
                : '',
            beard.replace('_', ' '),
            ear.replace(/Ear_\w+_/, 'Ears '),
            body.hair.length ? color : '',
          ]
            .filter(Boolean)
            .join(' · ');
    const look = Object.freeze({
      ...donor,
      releaseId:
        release === recipe.retarget
          ? 'retarget-v1'
          : release === recipe.coverage
            ? 'coverage-v1'
            : group.native
              ? 'fantasy-v1'
              : 'realms-v1',
      animationClips: group.clips ?? donor.animationClips,
      jointCount: group.jointCount ?? donor.jointCount,
      rootWrapper:
        release === recipe.retarget
          ? 'Target skeleton; static mesh in metres.'
          : group.native
            ? `Standing ${group.jointCount === 55 ? 'Root' : 'Armature'}; downed Root; centimetres to metres.`
            : donor.rootWrapper,
      assetRef: ref,
      manifestId: ref,
      displayName,
      sourceName: body.body,
      sourcePack:
        release === recipe.retarget
          ? `polygon-${group.pack.toLowerCase().replaceAll(' ', '-')}`
          : group.id === 'kingdom-extra'
            ? 'polygon-fantasy-kingdom'
            : group.native
              ? `polygon-${group.id}`
              : `polygon-${group.id}-realm`,
      standingUrl: models.root + standing,
      downedUrl: models.root + downed,
      standingSha256: models.files[standing]!,
      downedSha256: models.files[downed]!,
      look: Object.freeze({ familyRef: body.family, style, skinPalette: skin }),
    });
    cache.set(ref, look);
    return look;
  }
  function variant(ref: string, patch: Partial<Choice>) {
    const row = family(ref);
    if (!row) throw new Error('Unknown realm look');
    return get(row.id(row.ordinal({ ...choice(ref)!, ...patch })))!;
  }
  function palette(ref: string) {
    const row = family(ref)!;
    return row.axes.style.flatMap((style) =>
      row.axes.skin.map((skin) => variant(ref, { style, skin }))
    );
  }
  function atlas(ref: string) {
    const row = family(ref)!;
    const { style, skin } = choice(ref)!;
    if (row.village) return recipe.root + recipe.outfits[style]!;
    if (row.group.palette === 'pirate')
      return `${recipe.realms!.root}pirate-${style}_A.png`;
    return `${row.release.root}${row.group.id}-${style}_${row.pirate ? 'A' : skin}.png`;
  }
  return {
    get,
    choice,
    family,
    variant,
    atlas,
    palette,
    has: (ref: string) => exact.has(ref),
    rosterLooks: [...families.keys()].flatMap(palette),
  };
}

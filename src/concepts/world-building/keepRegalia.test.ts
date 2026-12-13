import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { GENERATED_WORLD_ATLAS_BINDINGS } from '@/generated/worldMaterialCatalog';
import { describe, expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

const prefix = 'dnd5e:props:keep-regalia:';
const regalia = [
  {
    ref: `${prefix}grand_lily_fountain_01`,
    displayName: 'Grand Lily Fountain',
    bounds: [10, 6.03283, 9.49255],
    targets: [
      ['SM_Env_Fountain_01', 'Grand_Basin'],
      ['SM_Env_Fountain_Lillies_01', 'Grand_Lilies'],
      ['SM_Env_Fountain_Statue_01', 'Grand_Tiers'],
    ],
  },
  {
    ref: `${prefix}heraldic_banner_pillar_01`,
    displayName: 'Heraldic Banner Pillar',
    bounds: [2.61449, 7.5, 2.61446],
    targets: [
      ['SM_Bld_Castle_Pillar_Stone_04', 'Grand_Stone'],
      ['SM_Prop_Banner_02', 'Grand_Banner'],
    ],
  },
];

describe('Grand forecourt props', () => {
  it('offers only complete compositions, not loose parts', () => {
    expect(
      Object.keys(GENERATED_WORLD_ASSETS)
        .filter((ref) => ref.startsWith(prefix))
        .sort()
    ).toEqual(regalia.map(({ ref }) => ref));
  });

  it.each(regalia)(
    'offers $displayName once at authored size with only textured targets',
    ({ ref, displayName, bounds, targets }) => {
      const asset = GENERATED_WORLD_ASSETS[ref];
      expect(asset).toBeDefined();
      expect(asset.displayName).toBe(displayName);
      bounds.forEach((value, i) =>
        expect(asset.boundsMeters[i]).toBeCloseTo(value, 4)
      );
      expect(asset.thumbnail?.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(asset.thumbnail?.url).toContain(`?v=${asset.thumbnail?.sha256}`);
      const entries = WORLD_BUILDING_CATALOG.filter((row) => row.ref === ref);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        asset,
        source: 'generated',
        category: 'props',
        supportsDecoration: false,
        thumbnail: asset.thumbnail?.url,
      });
      const bindings = GENERATED_WORLD_ATLAS_BINDINGS.filter(
        (row) => row.assetRef === ref
      );
      expect(bindings).toHaveLength(1);
      expect(bindings[0].glbSha256).toBe(asset.glbSha256);
      const surfaces = bindings[0].surfaces;
      expect(new Set(surfaces.map((s) => s.id)).size).toBe(targets.length);
      expect(surfaces.map((s) => [s.node, s.material]).sort()).toEqual(targets);
    }
  );
});

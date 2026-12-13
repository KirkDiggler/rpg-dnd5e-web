import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { GENERATED_WORLD_ATLAS_BINDINGS } from '@/generated/worldMaterialCatalog';
import { describe, expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

const prefix = 'dnd5e:props:keep-monuments:';
const monuments = ['Hero', 'Knight'].map((subject) => ({
  subject,
  ref: `${prefix}monument_${subject.toLowerCase()}_01`,
}));

describe('fitted forecourt monuments', () => {
  it('adds only the two compositions without replacing their smaller parts', () => {
    expect(
      Object.keys(GENERATED_WORLD_ASSETS)
        .filter((ref) => ref.startsWith(prefix))
        .sort()
    ).toEqual(monuments.map(({ ref }) => ref).sort());
    for (const part of ['hero', 'knight', 'plinth']) {
      expect(
        GENERATED_WORLD_ASSETS[`dnd5e:props:fantasy-kingdom:statue_${part}_01`]
      ).toBeDefined();
    }
  });

  it.each(monuments)(
    'offers one grounded 9 m Colossal $subject with separate pedestal and figure targets',
    ({ ref, subject }) => {
      const asset = GENERATED_WORLD_ASSETS[ref];
      expect(asset).toBeDefined();
      expect(asset.boundsMeters[1]).toBeCloseTo(9, 5);
      expect(asset.displayName).toBe(`Colossal ${subject}`);
      const entries = WORLD_BUILDING_CATALOG.filter((row) => row.ref === ref);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        asset,
        source: 'generated',
        category: 'props',
        supportsDecoration: false,
      });
      expect(asset.thumbnail?.url).toContain(
        '/models/synty/thumbnails/world-assets/'
      );
      expect(asset.thumbnail?.url).toContain(`?v=${asset.thumbnail?.sha256}`);
      expect(entries[0].thumbnail).toBe(asset.thumbnail?.url);
      const bindings = GENERATED_WORLD_ATLAS_BINDINGS.filter(
        (row) => row.assetRef === ref
      );
      expect(bindings).toHaveLength(1);
      expect(bindings[0].glbSha256).toBe(asset.glbSha256);
      const surfaces = bindings[0].surfaces;
      expect(new Set(surfaces.map((s) => s.id)).size).toBe(2);
      expect(surfaces.map((s) => s.node).sort()).toEqual(
        [`SM_Prop_Statue_${subject}_01`, 'SM_Prop_Statue_Plinth_01'].sort()
      );
    }
  );
});

import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { GENERATED_WORLD_ATLAS_BINDINGS } from '@/generated/worldMaterialCatalog';
import { describe, expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

const pairs = [
  ...Array.from({ length: 15 }, (_, index) => [index + 1, 1] as const),
  [6, 2] as const,
  [6, 3] as const,
];

const selected = pairs.map(([painting, frame]) => ({
  painting: String(painting).padStart(2, '0'),
  frame: String(frame).padStart(2, '0'),
  ref: `dnd5e:props:keep-paintings:painting_${String(painting).padStart(2, '0')}_frame_${String(frame).padStart(2, '0')}`,
}));

describe('accepted keep painting compositions', () => {
  it.each(selected)(
    'keeps $ref selectable with independent artwork and frame targets',
    ({ ref, painting, frame }) => {
      const asset = GENERATED_WORLD_ASSETS[ref];
      expect(asset).toBeDefined();
      const entries = WORLD_BUILDING_CATALOG.filter(
        (entry) => entry.ref === ref
      );
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        source: 'generated',
        category: 'props',
        supportsDecoration: false,
        asset,
      });
      expect(asset.thumbnail?.url).toContain(
        '/models/synty/thumbnails/world-assets/'
      );
      expect(asset.thumbnail?.url).toContain(`?v=${asset.thumbnail?.sha256}`);
      expect(entries[0].thumbnail).toBe(asset.thumbnail?.url);
      const bindings = GENERATED_WORLD_ATLAS_BINDINGS.filter(
        (binding) => binding.assetRef === ref
      );
      expect(bindings).toHaveLength(1);
      expect(bindings[0].glbSha256).toBe(asset.glbSha256);
      const surfaces = bindings[0].surfaces;
      expect(surfaces).toHaveLength(2);
      expect(new Set(surfaces.map((surface) => surface.id)).size).toBe(2);
      expect(surfaces.map((surface) => surface.node).sort()).toEqual(
        [
          `SM_Prop_Painting_${painting}`,
          `SM_Prop_PaintingFrame_${frame}`,
        ].sort()
      );
    }
  );

  it('does not silently enroll the unshown frame cross-product', () => {
    expect(
      GENERATED_WORLD_ASSETS['dnd5e:props:keep-paintings:painting_01_frame_02']
    ).toBeUndefined();
    expect(
      GENERATED_WORLD_ASSETS['dnd5e:props:keep-paintings:painting_15_frame_03']
    ).toBeUndefined();
  });
});

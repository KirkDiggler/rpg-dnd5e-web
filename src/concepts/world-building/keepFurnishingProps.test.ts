import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import {
  GENERATED_WORLD_ATLAS_BINDINGS,
  GENERATED_WORLD_CHANNEL_BINDINGS,
} from '@/generated/worldMaterialCatalog';
import { describe, expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

const refs = [
  'dnd5e:props:fantasy-kingdom:bell_01',
  'dnd5e:props:fantasy-kingdom:bell_small_body_01',
  'dnd5e:props:fantasy-kingdom:bowl_01',
  'dnd5e:props:fantasy-kingdom:food_bowl_01',
  'dnd5e:props:fantasy-kingdom:food_bowl_02',
  'dnd5e:props:fantasy-kingdom:roast_turkey_01',
  'dnd5e:props:keep-details:chr_attach_flower_01',
  'dnd5e:props:keep-details:prop_bouquet_01',
  'dnd5e:props:keep-details:prop_key_01',
  'dnd5e:props:keep-details:prop_key_02',
  'dnd5e:props:keep-details:prop_plate_01',
  'dnd5e:props:keep-details:prop_tech_lever_01',
];

describe('reviewed keep furnishing props', () => {
  it.each(refs)(
    'keeps %s selectable with its pinned image and material target',
    (ref) => {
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
      expect(entries[0].thumbnail).toBe(asset.thumbnail?.url);
      expect(asset.thumbnail?.url).toContain(
        '/models/synty/thumbnails/world-assets/'
      );
      expect(asset.thumbnail?.url).toContain(`?v=${asset.thumbnail?.sha256}`);
      const bindings = GENERATED_WORLD_ATLAS_BINDINGS.filter(
        (binding) => binding.assetRef === ref
      );
      expect(bindings).toHaveLength(1);
      expect(bindings[0].glbSha256).toBe(asset.glbSha256);
      expect(bindings[0].surfaces.length).toBeGreaterThan(0);
    }
  );

  it('preserves fixed original maps without inventing adjustable channel capabilities', () => {
    for (const ref of refs.filter(
      (ref) =>
        ref.startsWith('dnd5e:props:keep-details:') &&
        !ref.endsWith('prop_tech_lever_01')
    )) {
      const binding = GENERATED_WORLD_CHANNEL_BINDINGS.find(
        (binding) => binding.assetRef === ref
      );
      expect(binding).toMatchObject({
        representation: 'model',
        glbSha256: GENERATED_WORLD_ASSETS[ref].glbSha256,
      });
      expect(binding?.targets).toHaveLength(1);
      expect(binding?.targets[0]).toMatchObject({
        id: 'surface',
        normal: { kind: 'fixed' },
        emissive: { kind: 'fixed' },
      });
      const color = GENERATED_WORLD_ATLAS_BINDINGS.find(
        (binding) => binding.assetRef === ref
      );
      expect(binding?.targets[0].selectors).toEqual(
        color?.surfaces.map(({ node, material }) => ({ node, material }))
      );
    }
  });
});

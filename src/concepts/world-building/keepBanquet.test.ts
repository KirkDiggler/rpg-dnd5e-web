import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { GENERATED_WORLD_ATLAS_BINDINGS } from '@/generated/worldMaterialCatalog';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

// Selected Lab exports, independent of generated catalog order.
const selected = [
  'dnd5e:props:fantasy-kingdom:candlestick_01',
  'dnd5e:props:fantasy-kingdom:candlestick_02',
  'dnd5e:props:fantasy-kingdom:candlestick_03',
  'dnd5e:props:fantasy-kingdom:candlestick_06',
  'dnd5e:props:fantasy-kingdom:chair_fancy_04',
  'dnd5e:props:fantasy-kingdom:chair_fancy_05',
  'dnd5e:props:fantasy-kingdom:curtain_large_04',
  'dnd5e:props:fantasy-kingdom:curtain_small_01',
  'dnd5e:props:fantasy-kingdom:curtain_small_02',
  'dnd5e:props:fantasy-kingdom:curtain_small_03',
  'dnd5e:props:fantasy-kingdom:footstool_02',
  'dnd5e:props:fantasy-kingdom:footstool_03',
  'dnd5e:props:fantasy-kingdom:footstool_04',
  'dnd5e:props:fantasy-kingdom:footstool_05',
  'dnd5e:props:fantasy-kingdom:jug_01',
  'dnd5e:props:fantasy-kingdom:jug_02',
  'dnd5e:props:fantasy-kingdom:pillow_01',
  'dnd5e:props:fantasy-kingdom:pillow_03',
  'dnd5e:props:fantasy-kingdom:rug_01_draped_01',
  'dnd5e:props:fantasy-kingdom:rug_02_round_01',
  'dnd5e:props:fantasy-kingdom:rug_05',
  'dnd5e:props:fantasy-kingdom:rug_06_draped_01',
  'dnd5e:props:fantasy-kingdom:rug_07',
  'dnd5e:props:fantasy-kingdom:rug_08',
  'dnd5e:props:fantasy-kingdom:side_table_03',
  'dnd5e:props:fantasy-kingdom:side_table_04',
  'dnd5e:props:fantasy-kingdom:side_table_05',
  'dnd5e:props:fantasy-kingdom:table_fancy_02',
  'dnd5e:props:fantasy-kingdom:table_fancy_04',
  'dnd5e:props:fantasy-kingdom:table_fancy_05',
  'dnd5e:props:fantasy-kingdom:table_fancy_06',
  'dnd5e:props:fantasy-kingdom:table_preset_01',
  'dnd5e:props:fantasy-kingdom:table_preset_04',
  'dnd5e:props:fantasy-kingdom:throne_03',
  'dnd5e:props:fantasy-kingdom:throne_plinth_01',
];
const formerItems = [
  'dnd5e:items:fantasy-kingdom:candlestick_01',
  'dnd5e:items:fantasy-kingdom:candlestick_02',
  'dnd5e:items:fantasy-kingdom:candlestick_03',
  'dnd5e:items:fantasy-kingdom:candlestick_06',
  'dnd5e:items:fantasy-kingdom:jug_01',
  'dnd5e:items:fantasy-kingdom:jug_02',
];

it('matches the approved banquet assets, thumbnails and placement metadata without item aliases', () => {
  // SHA-256 of newline-joined JSON tuples sorted by ref. Source:
  // the approved provider catalog, not the generated Web module.
  const tuples = [...selected].sort().map((ref) => {
    const asset = GENERATED_WORLD_ASSETS[ref];
    return JSON.stringify([
      ref,
      asset?.glbSha256,
      asset?.thumbnail?.sha256,
      asset?.sizeBytes,
      asset?.boundsMeters,
      asset?.displayName,
      asset?.category,
      asset?.heightFit?.mode,
    ]);
  });
  expect(createHash('sha256').update(tuples.join('\n')).digest('hex')).toBe(
    '328759d9fa5273b6c552f15faa1904b3d15c8ad6e47f23571638558305b934ff'
  );
  for (const ref of formerItems)
    expect(GENERATED_WORLD_ASSETS[ref]).toBeUndefined();
});

it.each(selected)('offers one textured card for %s', (ref) => {
  const asset = GENERATED_WORLD_ASSETS[ref];
  expect(asset).toBeDefined();
  expect(asset.thumbnail?.sha256).toMatch(/^[a-f0-9]{64}$/);
  expect(asset.thumbnail?.url).toContain(`?v=${asset.thumbnail?.sha256}`);
  const cards = WORLD_BUILDING_CATALOG.filter((entry) => entry.ref === ref);
  expect(cards).toHaveLength(1);
  expect(cards[0]).toMatchObject({
    source: 'generated',
    asset,
    thumbnail: asset.thumbnail?.url,
    supportsDecoration: false,
  });
  const bindings = GENERATED_WORLD_ATLAS_BINDINGS.filter(
    (b) => b.assetRef === ref
  );
  expect(bindings).toHaveLength(1);
  expect(bindings[0].glbSha256).toBe(asset.glbSha256);
  expect(bindings[0].surfaces).toHaveLength(1);
  expect(bindings[0].surfaces[0].compatibleFamilies).toContain(
    'kingdom-main-atlas'
  );
});

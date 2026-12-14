import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { GENERATED_WORLD_ATLAS_BINDINGS } from '@/generated/worldMaterialCatalog';
import { expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

// Keep the operator's Lab selection independent of generated catalog order.
const remappedItems = `
  bottle_03 bottle_05 bottle_06 bottle_07 bottle_09 bottle_10 bottle_15 bottle_16
  bucket_01 crate_01 jug_04 jug_05 pot_01 pot_02`;
const kingdom = `
  ${remappedItems} barrel_arrows_01 barrel_stack_01
  barrel_stack_02 barrel_stack_04 basket_01 basket_02 bed_05 bed_06 bench_seat_02
  bench_seat_04 bench_seat_05 cabinet_03 cabinet_04 cabinet_stackable_02
  cabinet_wine_02 candle_melted_01 candle_melted_02 candle_melted_04 sack_01
  sack_02 sack_03 sack_05 stool_03 table_barrel_01 table_stone_01 table_wood_02
  table_wood_05 table_wood_09`;
const dungeon = `
  barrel_02 barrel_03 barrel_large_01 candle_chandelier_01 candle_chandelier_02
  crate_metal_01 crate_metal_02 crate_ornate_01 crate_wood_03 crate_wood_04
  table_round_01`;
const selected = [
  ...kingdom
    .trim()
    .split(/\s+/)
    .map((id) => `dnd5e:props:fantasy-kingdom:${id}`),
  ...dungeon
    .trim()
    .split(/\s+/)
    .map((id) => `dnd5e:env:keep-details:prop_${id}`),
];

it('keeps the 53 approved furnishing identities distinct', () => {
  expect(selected).toHaveLength(53);
  expect(new Set(selected).size).toBe(53);
});

it('does not also publish the 14 remapped props under their Lab item refs', () => {
  const ids = remappedItems.trim().split(/\s+/);
  expect(ids).toHaveLength(14);
  for (const id of ids) {
    expect(
      GENERATED_WORLD_ASSETS[`dnd5e:items:fantasy-kingdom:${id}`]
    ).toBeUndefined();
  }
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
  expect(bindings[0].surfaces.length).toBeGreaterThan(0);
});

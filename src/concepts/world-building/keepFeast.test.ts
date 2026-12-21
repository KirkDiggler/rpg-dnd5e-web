import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { GENERATED_WORLD_ATLAS_BINDINGS } from '@/generated/worldMaterialCatalog';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

// Six approved banquet exports, project #1923.
const selected = [
  'dnd5e:env:keep-details:dungeon_candle_chandelier_02_broken',
  'dnd5e:env:keep-details:dungeon_rug_01',
  'dnd5e:env:keep-details:dungeon_rug_02',
  'dnd5e:env:keep-details:dungeon_stonechair_01',
  'dnd5e:env:keep-details:dungeon_stonetable_01',
  'dnd5e:env:keep-details:dungeon_vase_02',
  'dnd5e:env:keep-details:dungeon_vase_03',
  'dnd5e:env:keep-details:dungeon_vase_05',
  'dnd5e:env:keep-details:dungeon_vase_06',
  'dnd5e:env:keep-details:dungeon_vase_07',
  'dnd5e:env:keep-details:dungeon_vase_09',
  'dnd5e:env:keep-details:dungeon_vase_broken_02',
  'dnd5e:env:keep-details:dungeon_vase_broken_03',
  'dnd5e:env:keep-details:dungeon_wall_banner_01',
  'dnd5e:env:keep-details:dungeon_wall_banner_02',
  'dnd5e:env:keep-details:dungeon_wall_banner_04',
  'dnd5e:env:keep-details:elven_bedside_table_01',
  'dnd5e:env:keep-details:elven_candle_stand_01',
  'dnd5e:env:keep-details:elven_chair_01',
  'dnd5e:env:keep-details:elven_chair_02',
  'dnd5e:env:keep-details:elven_couch_01',
  'dnd5e:env:keep-details:elven_couch_02',
  'dnd5e:env:keep-details:elven_flag_01',
  'dnd5e:env:keep-details:elven_flag_02',
  'dnd5e:env:keep-details:elven_rug_01',
  'dnd5e:env:keep-details:elven_rug_02',
  'dnd5e:env:keep-details:elven_rug_03',
  'dnd5e:env:keep-details:elven_rug_04',
  'dnd5e:env:keep-details:elven_stool_01',
  'dnd5e:env:keep-details:elven_stool_02',
  'dnd5e:env:keep-details:elven_table_01',
  'dnd5e:env:keep-details:elven_table_02',
  'dnd5e:env:keep-details:elven_table_03',
  'dnd5e:env:keep-details:elven_vase_01',
  'dnd5e:env:keep-details:elven_vase_02',
  'dnd5e:env:keep-details:goblin_drum_01',
  'dnd5e:env:keep-details:goblin_drum_02',
  'dnd5e:env:keep-details:goblin_drum_04',
  'dnd5e:env:keep-details:goblin_food_01',
  'dnd5e:env:keep-details:goblin_food_hanging_02',
  'dnd5e:env:keep-details:goblin_food_hanging_05',
  'dnd5e:env:keep-details:goblin_gong_01',
  'dnd5e:env:keep-details:goblin_lantern_01',
  'dnd5e:env:keep-details:goblin_seat_03',
  'dnd5e:env:keep-details:pirate_candle_07',
  'dnd5e:env:keep-details:pirate_candle_08',
  'dnd5e:env:keep-details:pirate_chair_01',
  'dnd5e:env:keep-details:pirate_chair_02',
  'dnd5e:env:keep-details:pirate_chandelier_02',
  'dnd5e:env:keep-details:pirate_lantern_01',
  'dnd5e:env:keep-details:pirate_lantern_02',
  'dnd5e:env:keep-details:pirate_rug_01',
  'dnd5e:env:keep-details:pirate_rug_02',
  'dnd5e:env:keep-details:pirate_rug_03',
  'dnd5e:env:keep-details:pirate_stool_01',
  'dnd5e:env:keep-details:pirate_throne_01',
  'dnd5e:env:keep-details:pirate_throne_02',
  'dnd5e:env:keep-details:pirate_treasure_cup_01',
  'dnd5e:env:keep-details:pirate_treasure_plate_01',
  'dnd5e:env:keep-details:viking_bench_01',
  'dnd5e:env:keep-details:viking_brazier_01',
  'dnd5e:env:keep-details:viking_brazier_01_insert_01',
  'dnd5e:env:keep-details:viking_chair_01',
  'dnd5e:env:keep-details:viking_chandelier_01',
  'dnd5e:env:keep-details:viking_lantern_01',
  'dnd5e:env:keep-details:village_arm_chair_01',
  'dnd5e:env:keep-details:village_bouquet_01',
  'dnd5e:env:keep-details:village_chair_01_insert_01',
  'dnd5e:env:keep-details:village_chair_02',
  'dnd5e:env:keep-details:village_chandelier_01',
  'dnd5e:env:keep-details:village_curtain_01',
  'dnd5e:env:keep-details:village_curtain_02',
  'dnd5e:env:keep-details:village_footstool_01',
  'dnd5e:env:keep-details:village_picnic_table_01',
];

it('matches the approved six-pack furnishings, thumbnails and placement metadata', () => {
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
    '36b41c1bd901d1782c080c7fb12f8cd5209cd85c831aa74c0a4573fce01b5951'
  );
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
  expect(bindings[0].surfaces[0].compatibleFamilies).toContain('source-color');
});

import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { GENERATED_WORLD_ATLAS_BINDINGS } from '@/generated/worldMaterialCatalog';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

// Five approved library and office exports, project #1936.
const selected = [
  'dnd5e:env:keep-details:dungeon_bookcase_01',
  'dnd5e:env:keep-details:dungeon_bookcase_02',
  'dnd5e:env:keep-details:dungeon_bookcase_03',
  'dnd5e:env:keep-details:dungeon_item_book_01',
  'dnd5e:env:keep-details:dungeon_item_bookpile_01',
  'dnd5e:env:keep-details:dungeon_item_inkwell_01',
  'dnd5e:env:keep-details:dungeon_item_potion_01',
  'dnd5e:env:keep-details:dungeon_item_potion_02',
  'dnd5e:env:keep-details:dungeon_item_potion_03',
  'dnd5e:env:keep-details:dungeon_item_potion_04',
  'dnd5e:env:keep-details:dungeon_item_potion_05',
  'dnd5e:env:keep-details:dungeon_item_potion_06',
  'dnd5e:env:keep-details:dungeon_item_potion_07',
  'dnd5e:env:keep-details:dungeon_item_potion_08',
  'dnd5e:env:keep-details:dungeon_item_potion_09',
  'dnd5e:env:keep-details:dungeon_item_vial_01',
  'dnd5e:env:keep-details:dungeon_item_vial_02',
  'dnd5e:env:keep-details:dungeon_item_vial_03',
  'dnd5e:env:keep-details:dungeon_ladder_01',
  'dnd5e:env:keep-details:elven_bookholder_01',
  'dnd5e:env:keep-details:elven_cabinet_01',
  'dnd5e:env:keep-details:elven_cabinet_02',
  'dnd5e:env:keep-details:elven_cupboard_01',
  'dnd5e:env:keep-details:elven_desk_01',
  'dnd5e:env:keep-details:elven_desk_02',
  'dnd5e:env:keep-details:elven_desk_03',
  'dnd5e:env:keep-details:elven_drawer_01',
  'dnd5e:env:keep-details:elven_item_inkwell_01',
  'dnd5e:env:keep-details:elven_item_letter_01',
  'dnd5e:env:keep-details:elven_item_letter_02',
  'dnd5e:env:keep-details:elven_item_letter_opener_01',
  'dnd5e:env:keep-details:elven_item_letter_opener_02',
  'dnd5e:env:keep-details:elven_item_quill_01',
  'dnd5e:env:keep-details:elven_item_quill_02',
  'dnd5e:env:keep-details:kingdom_alchemy_stand_01',
  'dnd5e:env:keep-details:kingdom_alchemy_stand_02',
  'dnd5e:env:keep-details:kingdom_alchemy_stand_03',
  'dnd5e:env:keep-details:kingdom_ink_well_01',
  'dnd5e:env:keep-details:kingdom_item_compass_01',
  'dnd5e:env:keep-details:kingdom_item_feather_pen_01',
  'dnd5e:env:keep-details:kingdom_item_feather_pen_02',
  'dnd5e:env:keep-details:kingdom_item_ink_well_01',
  'dnd5e:env:keep-details:kingdom_item_magnifying_glass_01',
  'dnd5e:env:keep-details:kingdom_item_parchment_01',
  'dnd5e:env:keep-details:kingdom_item_parchment_02',
  'dnd5e:env:keep-details:kingdom_item_parchment_03',
  'dnd5e:env:keep-details:kingdom_item_parchment_04',
  'dnd5e:env:keep-details:kingdom_map_01',
  'dnd5e:env:keep-details:kingdom_parchment_bucket_01',
  'dnd5e:env:keep-details:kingdom_workbench_alchemy_01',
  'dnd5e:env:keep-details:pirate_book_01',
  'dnd5e:env:keep-details:pirate_book_02',
  'dnd5e:env:keep-details:pirate_book_03',
  'dnd5e:env:keep-details:pirate_book_04',
  'dnd5e:env:keep-details:pirate_book_05',
  'dnd5e:env:keep-details:pirate_book_06',
  'dnd5e:env:keep-details:pirate_book_pile_01',
  'dnd5e:env:keep-details:pirate_compass_01',
  'dnd5e:env:keep-details:pirate_compass_02',
  'dnd5e:env:keep-details:pirate_desk_01',
  'dnd5e:env:keep-details:pirate_desk_02',
  'dnd5e:env:keep-details:pirate_desk_03',
  'dnd5e:env:keep-details:pirate_globe_02',
  'dnd5e:env:keep-details:pirate_ink_pot_01',
  'dnd5e:env:keep-details:pirate_ladder_02',
  'dnd5e:env:keep-details:pirate_quill_01',
  'dnd5e:env:keep-details:pirate_scroll_01',
  'dnd5e:env:keep-details:pirate_scroll_02',
  'dnd5e:env:keep-details:pirate_scroll_pile_01',
  'dnd5e:env:keep-details:pirate_scroll_pile_02',
  'dnd5e:env:keep-details:pirate_spyglass_01',
  'dnd5e:env:keep-details:pirate_spyglass_02',
  'dnd5e:env:keep-details:pirate_wax_seal_01',
  'dnd5e:env:keep-details:pirate_wax_seal_02',
  'dnd5e:env:keep-details:pirate_wax_stamp_01',
  'dnd5e:env:keep-details:village_alarm_clock_01',
  'dnd5e:env:keep-details:village_book_01',
  'dnd5e:env:keep-details:village_book_02',
  'dnd5e:env:keep-details:village_book_03',
  'dnd5e:env:keep-details:village_book_open_01',
  'dnd5e:env:keep-details:village_bookshelf_01',
  'dnd5e:env:keep-details:village_bookshelf_01_insert_01',
  'dnd5e:env:keep-details:village_bookshelf_02',
  'dnd5e:env:keep-details:village_bookshelf_02_insert_01',
  'dnd5e:env:keep-details:village_bookshelf_03',
  'dnd5e:env:keep-details:village_bookshelf_03_insert_01',
  'dnd5e:env:keep-details:village_bookshelf_04',
  'dnd5e:env:keep-details:village_bookshelf_04_insert_01',
  'dnd5e:env:keep-details:village_cabinet_01',
  'dnd5e:env:keep-details:village_cabinet_02',
  'dnd5e:env:keep-details:village_cabinet_03',
  'dnd5e:env:keep-details:village_cabinet_04',
  'dnd5e:env:keep-details:village_cabinet_corner_01',
  'dnd5e:env:keep-details:village_clock_01',
  'dnd5e:env:keep-details:village_corner_desk_01',
  'dnd5e:env:keep-details:village_crystal_ball_01',
  'dnd5e:env:keep-details:village_desk_01',
  'dnd5e:env:keep-details:village_drawers_01',
  'dnd5e:env:keep-details:village_drawers_02',
  'dnd5e:env:keep-details:village_drawers_03',
  'dnd5e:env:keep-details:village_easel_01',
  'dnd5e:env:keep-details:village_ladder_01',
  'dnd5e:env:keep-details:village_ladder_03',
  'dnd5e:env:keep-details:village_magnifying_glass_01',
  'dnd5e:env:keep-details:village_paintbrush_01',
  'dnd5e:env:keep-details:village_podium_01',
  'dnd5e:env:keep-details:village_potion_01',
  'dnd5e:env:keep-details:village_potion_02',
  'dnd5e:env:keep-details:village_scroll_01',
  'dnd5e:env:keep-details:village_scroll_02',
  'dnd5e:env:keep-details:village_telescope_01',
];

it('matches the approved library and office furnishings, thumbnails and placement metadata', () => {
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
    'f0467b943945cf28038dfb0a74adf62787900b73f0941f26a0f56a82d46ca2fd'
  );
});

it('applies the Dungeon centimeter correction exactly once at placement scale', () => {
  const bookcase =
    GENERATED_WORLD_ASSETS['dnd5e:env:keep-details:dungeon_bookcase_01'];
  expect(bookcase.boundsMeters[1]).toBeCloseTo(1.1168, 4);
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

import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { GENERATED_WORLD_ATLAS_BINDINGS } from '@/generated/worldMaterialCatalog';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

// Selected Lab exports, independent of generated catalog order.
const selected = [
  'dnd5e:env:keep-details:farm_barrel_01',
  'dnd5e:env:keep-details:farm_barrel_02',
  'dnd5e:env:keep-details:farm_barrel_half_01',
  'dnd5e:env:keep-details:farm_chicken_coop_01',
  'dnd5e:env:keep-details:farm_chicken_coop_cage_01',
  'dnd5e:env:keep-details:farm_fence_fancy_01',
  'dnd5e:env:keep-details:farm_fence_fancy_02',
  'dnd5e:env:keep-details:farm_fence_fancy_03',
  'dnd5e:env:keep-details:farm_fence_fancy_gate_01',
  'dnd5e:env:keep-details:farm_fence_fancy_gate_02',
  'dnd5e:env:keep-details:farm_fence_fancy_pole_01',
  'dnd5e:env:keep-details:farm_fence_fancy_pole_02',
  'dnd5e:env:keep-details:farm_fence_fancy_pole_spike_01',
  'dnd5e:env:keep-details:farm_fence_fancy_pole_spike_02',
  'dnd5e:env:keep-details:farm_fence_wood_01',
  'dnd5e:env:keep-details:farm_fence_wood_02',
  'dnd5e:env:keep-details:farm_fence_wood_gate_01',
  'dnd5e:env:keep-details:farm_fence_wood_pole_01',
  'dnd5e:env:keep-details:farm_fence_wood_pole_02',
  'dnd5e:env:keep-details:farm_fence_wood_pole_inset_01',
  'dnd5e:env:keep-details:farm_fence_wood_round_02',
  'dnd5e:env:keep-details:farm_fence_wood_round_pole_01',
  'dnd5e:env:keep-details:farm_hay_bale_round_01',
  'dnd5e:env:keep-details:farm_hay_bale_round_02',
  'dnd5e:env:keep-details:farm_hay_bale_round_02_green',
  'dnd5e:env:keep-details:farm_hay_bale_square_01',
  'dnd5e:env:keep-details:farm_hay_bale_square_01_green',
  'dnd5e:env:keep-details:farm_hay_bale_square_02',
  'dnd5e:env:keep-details:farm_hay_bale_square_03',
  'dnd5e:env:keep-details:farm_hay_bale_square_03_green',
  'dnd5e:env:keep-details:farm_hay_pile_01',
  'dnd5e:env:keep-details:farm_hay_pile_01_green',
  'dnd5e:env:keep-details:farm_hay_pile_02',
  'dnd5e:env:keep-details:farm_horse_jump_01',
  'dnd5e:env:keep-details:farm_horse_jump_02',
  'dnd5e:env:keep-details:farm_trough_01',
  'dnd5e:env:keep-details:farm_wheelbarrow_01',
  'dnd5e:env:keep-details:farm_wheelbarrow_metal_01',
  'dnd5e:env:keep-details:farm_wood_stack_01',
  'dnd5e:env:keep-details:farm_wood_stack_02',
  'dnd5e:env:fantasy-kingdom:castle_pillar_wood_02',
  'dnd5e:env:fantasy-kingdom:castle_pillar_wood_fancy_01',
  'dnd5e:env:fantasy-kingdom:house_woodbeam_01',
  'dnd5e:env:fantasy-kingdom:house_woodbeam_02',
  'dnd5e:env:fantasy-kingdom:house_woodbeam_03',
  'dnd5e:env:fantasy-kingdom:house_woodbeam_04',
  'dnd5e:props:fantasy-kingdom:broom_01',
  'dnd5e:props:fantasy-kingdom:broom_02',
  'dnd5e:props:fantasy-kingdom:horseshoe_01',
  'dnd5e:props:fantasy-kingdom:pitchfork_01',
  'dnd5e:props:fantasy-kingdom:pitchfork_02',
  'dnd5e:props:fantasy-kingdom:shovel_01',
  'dnd5e:props:fantasy-kingdom:wash_bucket_01',
  'dnd5e:props:fantasy-kingdom:anvil_01',
  'dnd5e:props:fantasy-kingdom:anvil_02',
  'dnd5e:props:fantasy-kingdom:beam_02',
  'dnd5e:props:fantasy-kingdom:beam_03',
  'dnd5e:props:fantasy-kingdom:beam_04',
  'dnd5e:props:fantasy-kingdom:beam_05',
  'dnd5e:props:fantasy-kingdom:beam_cap_01',
  'dnd5e:props:fantasy-kingdom:fence_gate_01',
  'dnd5e:props:fantasy-kingdom:ground_logs_01',
  'dnd5e:props:fantasy-kingdom:ground_planks_01',
  'dnd5e:props:fantasy-kingdom:hay_pile_03',
  'dnd5e:props:fantasy-kingdom:horse_hitching_post_01',
  'dnd5e:props:fantasy-kingdom:ladder_01',
  'dnd5e:props:fantasy-kingdom:ladder_stackable_01',
  'dnd5e:props:fantasy-kingdom:ladder_tied_01',
  'dnd5e:props:fantasy-kingdom:log_01',
  'dnd5e:props:fantasy-kingdom:plank_wall_01',
  'dnd5e:props:fantasy-kingdom:tether_beam_01',
  'dnd5e:props:fantasy-kingdom:washingline_01',
  'dnd5e:props:fantasy-kingdom:washingline_01_preset_02',
  'dnd5e:props:fantasy-kingdom:washingline_02_preset_03',
  'dnd5e:props:fantasy-kingdom:well_plinth_01',
  'dnd5e:props:fantasy-kingdom:wood_pile_02',
  'dnd5e:props:fantasy-kingdom:workbench_01',
];
const formerItems = [
  'dnd5e:items:fantasy-kingdom:broom_01',
  'dnd5e:items:fantasy-kingdom:broom_02',
  'dnd5e:items:fantasy-kingdom:horseshoe_01',
  'dnd5e:items:fantasy-kingdom:pitchfork_01',
  'dnd5e:items:fantasy-kingdom:pitchfork_02',
  'dnd5e:items:fantasy-kingdom:shovel_01',
  'dnd5e:items:fantasy-kingdom:wash_bucket_01',
];

it('matches the approved 77 model and thumbnail pairs without item aliases', () => {
  // SHA-256 of sorted ref, runtime hash and thumbnail hash triples from
  // the approved selection summary and provider thumbnail receipt.
  const pairs = [...selected].sort().map((ref) => {
    const asset = GENERATED_WORLD_ASSETS[ref];
    return `${ref} ${asset?.glbSha256} ${asset?.thumbnail?.sha256}`;
  });
  expect(createHash('sha256').update(pairs.join('\n')).digest('hex')).toBe(
    'fec5d423b52bc3317c194fa0e176786066c02763119ef52791b61742327c42d5'
  );
  for (const ref of formerItems)
    expect(GENERATED_WORLD_ASSETS[ref]).toBeUndefined();
});

it('binds exactly the coop frame and wire selectors on the parent cage', () => {
  const binding = GENERATED_WORLD_ATLAS_BINDINGS.find(
    (b) => b.assetRef === 'dnd5e:env:keep-details:farm_chicken_coop_cage_01'
  );
  // The parent selectors also cover the door’s shared materials.
  expect(binding?.surfaces.map((s) => s.node)).toEqual([
    'SM_Prop_Chicken_Coop_Cage_01',
    'SM_Prop_Chicken_Coop_Cage_01',
  ]);
  expect(binding?.surfaces.map((s) => s.material).sort()).toEqual([
    'Coop_Frame',
    'Coop_Wire',
  ]);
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

import { GENERATED_WORLD_ASSETS } from '@/generated/worldAssetCatalog';
import { GENERATED_WORLD_ATLAS_BINDINGS } from '@/generated/worldMaterialCatalog';
import { expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

it('offers one searchable Ceremonial Brazier with separate stone and iron', () => {
  const ref = 'dnd5e:props:keep-watch:ceremonial_brazier_01';
  const asset = GENERATED_WORLD_ASSETS[ref];
  expect(asset).toBeDefined();
  expect(asset.displayName).toBe('Ceremonial Brazier');
  expect(asset.tags).toEqual(
    expect.arrayContaining(['forecourt', 'gatehouse', 'courtyard', 'brazier'])
  );
  [1.80973, 3.31, 1.80973].forEach((value, i) =>
    expect(asset.boundsMeters[i]).toBeCloseTo(value, 4)
  );
  expect(asset.thumbnail?.sha256).toMatch(/^[a-f0-9]{64}$/);
  expect(asset.thumbnail?.url).toContain(`?v=${asset.thumbnail?.sha256}`);
  const cards = WORLD_BUILDING_CATALOG.filter((row) => row.ref === ref);
  expect(cards).toHaveLength(1);
  expect(cards[0]).toMatchObject({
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
  const { surfaces } = bindings[0];
  expect(new Set(surfaces.map((s) => s.id)).size).toBe(2);
  expect(surfaces.map((s) => [s.node, s.material]).sort()).toEqual([
    ['SM_Prop_Brazier_01', 'Brazier_Iron'],
    ['SM_Prop_Statue_Plinth_01', 'Brazier_Stone'],
  ]);
});

import { resolvePropVariant } from '@/components/hex-grid/propManifest';
import { describe, expect, it } from 'vitest';
import { WORLD_BUILDING_CATALOG } from './catalog';

describe('published keep props in Studio', () => {
  it.each([
    ['book', 'SM_Prop_Book_01', 'decor', false, false],
    ['book-stand', 'SM_Prop_Book_Stand_01', 'decor', false, true],
    ['candle-skull', 'SM_Prop_Candle_Skull_01', 'decor', false, false],
    ['cauldron', 'SM_Prop_Cauldron_01', 'cover', true, false],
    ['chandelier', 'SM_Prop_Candle_Chandelier_01', 'decor', false, false],
    ['statue-angel', 'SM_Prop_Statue_Angel_01', 'obstacle', true, true],
  ])(
    'resolves %s exactly once through the existing prop renderer',
    (key, name, role, blocksMovement, blocksLoS) => {
      const ref = `dnd5e:props:${key}`;
      const entries = WORLD_BUILDING_CATALOG.filter(
        (entry) => entry.ref === ref
      );
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        source: 'legacy',
        role,
        supportsDecoration: false,
      });
      expect(resolvePropVariant(ref)).toMatchObject({
        file: `props/${name}.glb`,
        role,
        blocksMovement,
        blocksLoS,
      });
    }
  );

  it('does not enroll custom dice, invent chandelier flame companions or replace existing curated selections', () => {
    for (const die of [
      'd4',
      'd6',
      'd8',
      'd10',
      'd10-percentile',
      'd12',
      'd20',
    ]) {
      expect(resolvePropVariant(`dnd5e:props:${die}`)).toBeUndefined();
    }
    expect(
      resolvePropVariant('dnd5e:props:chandelier')?.companions
    ).toBeUndefined();
    const candles = resolvePropVariant('dnd5e:props:candles');
    expect(candles?.file).toBe('props/SM_Prop_Candles_01.glb');
    expect(candles?.companions?.[0].file).toBe(
      'props/SM_Prop_Candles_01_Particle.glb'
    );
    expect(resolvePropVariant('dnd5e:props:plushie:skeleton-dog')?.file).toBe(
      'props/plushie--skeleton-dog.glb'
    );
  });
});

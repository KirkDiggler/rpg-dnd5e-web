import {
  NPC_APPEARANCE_CATALOG,
  resolveNpcAppearance,
  VILLAGE,
} from '@/generated/npcAppearanceCatalog';
import { describe, expect, it } from 'vitest';
import {
  chooseNpcAppearance,
  npcAppearanceOptions,
} from './npcAppearanceChoices';
import { resolveNpcAppearanceModel } from './npcAppearanceModel';
const {
  looks: villageLooks,
  choice: villageChoice,
  variant: villageVariant,
} = VILLAGE;

describe('Village parts', () => {
  const family = 'dnd5e:npcs:village:male-01';
  it('resolves only declared recipes without replacing the old pilot or deriving URL paths from input', () => {
    expect(NPC_APPEARANCE_CATALOG).toHaveLength(295);
    expect(resolveNpcAppearance(family)?.standingUrl).toBe(
      '/models/synty/npcs/villageMale01.glb'
    );
    expect(villageLooks.size).toBe(4 * 6 * 9 * 2 * 6 - 12);
    for (const id of villageLooks.keys())
      expect(villageVariant(id, {}).assetRef).toBe(id);
    const ref = villageVariant(family, {
      hair: '',
      beard: 'Beard_01',
      color: 'Gray',
    }).assetRef;
    expect(villageChoice(ref)).toMatchObject({
      hair: '',
      beard: 'Beard_01',
      color: 'Gray',
    });
    expect(resolveNpcAppearance(ref + '-missing')).toBeUndefined();
    expect(() => villageVariant(family, { hair: 'Hair_99' })).toThrow();
    expect(
      resolveNpcAppearanceModel({ appearanceRef: ref, downed: true })
    ).toMatchObject({
      kind: 'resolved',
      url: '/models/synty/npcs/looks/village-v1/downed.glb',
    });
  });
  it('keeps a customized beard and hair when changing outfit and complexion', () => {
    const first = villageVariant(family, {
      hair: 'Hair_16',
      beard: 'Beard_01',
      color: 'Auburn',
    });
    const next = chooseNpcAppearance({
      currentRef: first.assetRef,
      control: 'style',
      value: '03',
    });
    const ref = chooseNpcAppearance({
      currentRef: next,
      control: 'skinPalette',
      value: 'C',
    });
    expect(villageChoice(ref)).toMatchObject({
      style: '03',
      skin: 'C',
      hair: 'Hair_16',
      beard: 'Beard_01',
      color: 'Auburn',
    });
    expect(npcAppearanceOptions(ref).family?.ref).toBe(family);
    expect(villageVariant(ref, { beard: '' }).assetRef).not.toBe(ref);
  });
});

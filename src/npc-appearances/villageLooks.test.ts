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
  it('keeps the body through hair, complexion, outfit, beard and reset on each new villager', () => {
    const heads = ['01', '03', '06', '15', '16', '04', '05'];
    const refs = [
      'male-02',
      'male-03',
      'male-04',
      'female-01',
      'female-02',
      'female-03',
      'female-04',
    ];
    for (const [index, slug] of refs.entries()) {
      const original = `dnd5e:npcs:village:${slug}`;
      const base = resolveNpcAppearance(original)!;
      expect(base?.look?.familyRef).toBe(original);
      expect(villageChoice(original)?.hair).toBe(`Hair_${heads[index]}`);
      const custom = villageVariant(original, {
        style: '04',
        skin: 'F',
        hair: '',
        beard: 'Beard_01',
        color: 'Auburn',
      });
      expect(custom.sourceName).toBe(base.sourceName);
      expect(custom.look?.familyRef).toBe(original);
      expect(npcAppearanceOptions(custom.assetRef).family?.ref).toBe(original);
      expect(
        villageVariant(custom.assetRef, {
          hair: `Hair_${heads[index]}`,
          skin: 'A',
          style: '01',
          color: 'Brown',
          beard: '',
        }).assetRef
      ).toBe(original);
    }
    expect(
      resolveNpcAppearance('dnd5e:npcs:village:butcher-01')
    ).toBeUndefined();
  });
  it('resolves only declared recipes without replacing the old pilot or deriving URL paths from input', () => {
    expect(NPC_APPEARANCE_CATALOG).toHaveLength(295);
    expect(resolveNpcAppearance(family)?.standingUrl).toBe(
      '/models/synty/npcs/villageMale01.glb'
    );
    expect(villageLooks.size).toBe(8 * 4 * 6 * 9 * 2 * 6 - 12);
    expect(villageChoice('dnd5e:npcs:village:male-01-v1-1307')).toMatchObject({
      style: '03',
      hair: '',
      beard: 'Beard_01',
      color: 'Gray',
    });
    expect(villageChoice('dnd5e:npcs:village:male-01-v1-1395')).toMatchObject({
      style: '03',
      hair: 'Hair_16',
      beard: '',
      color: 'Auburn',
    });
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

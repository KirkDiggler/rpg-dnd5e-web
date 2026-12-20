import {
  VILLAGE,
  resolveNpcAppearance,
} from '@/generated/npcAppearanceCatalog';
import { expect, it } from 'vitest';
import {
  NPC_APPEARANCE_FAMILIES,
  chooseNpcAppearance,
} from './npcAppearanceChoices';

it('ships only the three supported rosters and preserves Village identities', () => {
  expect(NPC_APPEARANCE_FAMILIES).toHaveLength(76);
  for (const [name, count] of Object.entries({
    viking: 10,
    elven: 11,
    pirate: 17,
  })) {
    const rows = NPC_APPEARANCE_FAMILIES.filter((f) =>
      f.ref.startsWith(`dnd5e:npcs:${name}:`)
    );
    expect(rows).toHaveLength(count);
    for (const { ref, defaultLook } of rows) {
      expect(resolveNpcAppearance(ref)).toBe(defaultLook);
      expect(defaultLook.animationClips).toEqual([
        'Idle_Relaxed',
        'Walk_Forward',
      ]);
      expect(defaultLook.downedUrl).toContain(name + '-downed.glb');
    }
  }
  expect(
    resolveNpcAppearance('dnd5e:npcs:pirate:male-large-01')
  ).toBeUndefined();
  expect(VILLAGE.choice('dnd5e:npcs:village:male-01-v1-1307')?.hair).toBe('');
});
it('keeps the exact head through palette changes and rejects unsupported slots', () => {
  const r = VILLAGE.realms;
  const elf = 'dnd5e:npcs:elven:queen-female-01';
  expect(r.choice(elf)).toMatchObject({
    hair: 'Hair_08',
    ear: 'Ear_Female_03',
    color: 'White',
  });
  const alt = r.variant(elf, {
    ear: 'Ear_Female_01',
    hair: '',
    color: 'Black',
  });
  const changed = chooseNpcAppearance({
    currentRef: alt.assetRef,
    control: 'style',
    value: '04',
  });
  expect(r.choice(changed)).toMatchObject({
    ear: 'Ear_Female_01',
    hair: '',
    color: 'Black',
    style: '04',
  });
  expect(() => r.variant(elf, { ear: 'Ear_Male_01' })).toThrow();
  expect(() =>
    r.variant('dnd5e:npcs:pirate:captain-02', { beard: 'Beard_01' })
  ).toThrow();
  expect(() =>
    r.variant('dnd5e:npcs:pirate:creature-male-02', { hair: 'Hair_F_01' })
  ).toThrow();
  expect(r.choice('dnd5e:npcs:viking:leader-male-01')).toMatchObject({
    beard: 'Beard_02',
    color: 'Blonde',
  });
  expect(resolveNpcAppearance(changed + '0')).toBeUndefined();
});

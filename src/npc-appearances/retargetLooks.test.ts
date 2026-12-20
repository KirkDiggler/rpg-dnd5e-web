import {
  VILLAGE,
  resolveNpcAppearance,
} from '@/generated/npcAppearanceCatalog';
import { npcActivityProfile } from '@/npc-activities/activityProfile';
import { expect, it } from 'vitest';
import { NPC_APPEARANCE_FAMILIES } from './npcAppearanceChoices';
const r = VILLAGE.realms;
it('covers 70 retargets without claiming shared rig compatibility', () => {
  const rows = NPC_APPEARANCE_FAMILIES.filter(
    (f) => f.defaultLook.releaseId === 'retarget-v1'
  );
  expect(rows).toHaveLength(70);
  for (const { ref, defaultLook } of rows) {
    expect(resolveNpcAppearance(ref)).toBe(defaultLook);
    expect(npcActivityProfile({ appearanceRef: ref })).toBeUndefined();
    expect(defaultLook.animationClips).toContain('Walk_Forward');
    expect(defaultLook.animationClips.some((name) => /idle/i.test(name))).toBe(
      true
    );
  }
});
it('keeps the old exact palette IDs and only selects the extended model when needed', () => {
  const ref = 'dnd5e:npcs:dark-fantasy:hunter-female-01-v1-00012';
  expect(r.choice(ref)).toMatchObject({ style: '04', skin: 'C', hair: '' });
  expect(r.get(ref)?.standingUrl).toContain('/fantasy-v1/');
  const custom = r.variant(ref, { hair: 'Hunter_Hair_Female_01' });
  expect(custom.standingUrl).toContain('/retarget-v1/');
  expect(
    npcActivityProfile({ appearanceRef: custom.assetRef })?.jointCount
  ).toBe(50);
  expect(r.variant(custom.assetRef, { hair: '' }).assetRef).toBe(ref);
  expect(() => r.variant(ref, { hair: 'Dwarf_Hair_Fancy_01' })).toThrow();
});
it('keeps the large bodies and dwarves on their own head groups', () => {
  const ref = 'dnd5e:npcs:retarget:dungeons-realms-dwarf-king-01';
  expect(r.family(ref)?.body.beards).toHaveLength(8);
  expect(r.choice(ref)?.beard).toBe('Dwarf_Beard_01');
  expect(r.choice('dnd5e:npcs:retarget:fantasy-village-barmaid-01')?.hair).toBe(
    'Hair_03'
  );
  expect(r.choice('dnd5e:npcs:retarget:pirate-realm-male-large-01')?.hair).toBe(
    'Hair_Large_01'
  );
});

import {
  resolveNpcAppearance,
  VILLAGE,
} from '@/generated/npcAppearanceCatalog';
import { NPC_APPEARANCE_FAMILIES } from '@/npc-appearances/npcAppearanceChoices';
import { expect, it } from 'vitest';
import { npcActivityProfile, unsupportedNpcDefault } from './activityProfile';

it('binds only the 121 verified bodies, across every offered palette and fitted head', () => {
  expect(NPC_APPEARANCE_FAMILIES).toHaveLength(209);
  const supported = NPC_APPEARANCE_FAMILIES.filter((f) =>
    npcActivityProfile({ appearanceRef: f.ref })
  );
  expect(supported).toHaveLength(121);
  for (const f of supported) {
    const profile = npcActivityProfile({ appearanceRef: f.ref })!;
    expect(Object.keys(profile.activities)).toHaveLength(18);
    expect(profile.library.clips).toHaveLength(48);
    for (const look of f.looks)
      expect(npcActivityProfile({ appearanceRef: look.assetRef })).toBe(
        profile
      );
    for (const key of [
      'wave',
      'drink',
      'eat',
      'large-wave',
      'kneel',
      'aggressive',
    ]) {
      const ref = `dnd5e:activities:${key}`;
      expect(unsupportedNpcDefault({ profile, defaultActivityRef: ref })).toBe(
        false
      );
      for (const phase of ['enter', 'sustain', 'exit'] as const)
        expect(profile.library.clips).toContain(
          profile.activities[ref]![phase]
        );
    }
  }
  const ref = VILLAGE.realms.variant('dnd5e:npcs:elven:commoner-male-01', {
    hair: 'Hair_04',
  }).assetRef;
  expect(npcActivityProfile({ appearanceRef: ref })?.jointCount).toBe(50);
  expect(
    npcActivityProfile({ appearanceRef: 'dnd5e:npcs:village:male-01-v1-1307' })
      ?.jointCount
  ).toBe(50);
  expect(
    npcActivityProfile({
      appearanceRef: 'dnd5e:npcs:kingdom-extra:headsman-01',
    })?.jointCount
  ).toBe(55);
  expect(npcActivityProfile({ appearanceRef: ref + '0' })).toBeUndefined();
});
it('retains native gait on the incompatible runtime bodies', () => {
  for (const ref of [
    'dnd5e:npcs:bartender:01',
    'dnd5e:npcs:pirate-pack:seaman-01',
    'dnd5e:npcs:dungeon:ghost-01',
    'dnd5e:npcs:fantasy-rivals:zombie-mutant',
  ]) {
    expect(resolveNpcAppearance(ref)?.downedUrl).toMatch(/-downed.glb$/);
    expect(npcActivityProfile({ appearanceRef: ref })).toBeUndefined();
  }
  expect(
    resolveNpcAppearance('dnd5e:npcs:fantasy-rivals:zombie-mutant')
      ?.animationClips
  ).toContain('Zombie_Idle_Stagger');
});

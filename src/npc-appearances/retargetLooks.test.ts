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
it.each(['king-02', 'troll-01'])(
  'uses fitted War Camp head parts for %s in both poses',
  (id) => {
    const ref = `dnd5e:npcs:retarget:goblin-war-camp-${id}`;
    const body = r.family(ref)!.body;
    expect(body.hair).toHaveLength(7);
    expect(body.beards).toHaveLength(2);
    for (const hair of ['', ...body.hair])
      for (const beard of ['', ...body.beards]) {
        const look = r.variant(ref, { hair, beard });
        expect(look.standingUrl).toContain('/warcamp-fit-v1/');
        expect(look.downedUrl).toContain('/warcamp-fit-v1/');
        expect(r.atlas(look.assetRef)).toContain('/retarget-v1/');
        expect(r.choice(look.assetRef)).toMatchObject({ hair, beard });
      }
  }
);
it.each([
  'bosszombies-zombieboss-slobber-01',
  'fantasy-village-barmaid-01',
  'fantasy-village-butcher-01',
])('fits %s hairstyles without changing the saved choice or outfit', (id) => {
  const ref = `dnd5e:npcs:retarget:${id}`;
  const body = r.family(ref)!.body;
  expect(body.hair).toHaveLength(id.startsWith('fantasy') ? 6 : 1);
  for (const hair of body.hair) {
    const look = r.variant(ref, { hair, color: 'Gray' });
    expect(look.standingUrl).toContain(`/large-head-fit-v1/${id}-standing.glb`);
    expect(look.downedUrl).toContain(`/large-head-fit-v1/${id}-downed.glb`);
    expect(r.atlas(look.assetRef)).toBe(r.atlas(ref));
    expect(r.choice(look.assetRef)).toMatchObject({ hair, color: 'Gray' });
  }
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

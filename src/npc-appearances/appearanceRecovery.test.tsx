import { HexEntity } from '@/components/hex-grid/HexEntity';
import { RoomActorMarkers } from '@/concepts/world-building/RoomActorMarkers';
import { VILLAGE } from '@/generated/npcAppearanceCatalog';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { expect, it, vi } from 'vitest';

vi.mock('@react-three/drei', () => ({
  Html: () => <group name="diagnostic" />,
}));
vi.mock('@/npc-activities/ActivityCharacterModel', () => ({
  ActivityCharacterModel: ({ appearanceRef }: { appearanceRef: string }) => {
    if (appearanceRef === bad.assetRef) throw Error('outfit unavailable');
    return <group name="visible-body" />;
  },
}));
const variant = (style: string) =>
  VILLAGE.realms.variant('dnd5e:npcs:retarget:fantasy-village-barmaid-01', {
    style,
  });
const good = variant('03');
const bad = variant('02');

it.each(['Studio', 'game'])(
  'recovers a working outfit on the same %s actor',
  async (surface) => {
    expect(good.standingUrl).toBe(bad.standingUrl);
    const draw = (appearanceRef: string) =>
      surface === 'Studio' ? (
        <RoomActorMarkers
          monsters={[
            {
              id: 'guard',
              ref: 'dnd5e:monsters:guard',
              appearanceRef,
              startingCell: { location: { q: 0, r: 0 } },
            },
          ]}
          partyStart={null}
          selectedActorId="guard"
          onSelectActor={vi.fn()}
        />
      ) : (
        <HexEntity
          type="monster"
          entityId="guard"
          name="Guard"
          hexSize={1}
          position={{ x: 0, y: 0, z: 0 }}
          appearanceRef={appearanceRef}
        />
      );
    const renderer = await ReactThreeTestRenderer.create(draw(good.assetRef));
    const bodies = () =>
      renderer.scene.findAllByProps({ name: 'visible-body' });
    try {
      expect(bodies()).toHaveLength(1);
      await renderer.update(draw(bad.assetRef));
      expect(bodies()).toHaveLength(0);
      expect(
        renderer.scene.findAllByProps({ name: 'diagnostic' }).length
      ).toBeGreaterThan(0);
      await renderer.update(draw(good.assetRef));
      expect(bodies()).toHaveLength(1);
    } finally {
      await renderer.unmount();
    }
  }
);

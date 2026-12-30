// @vitest-environment node
import { resolvePlayerCharacterModel } from '@/components/hex-grid/classCharacterModels';
import { CHARACTER_CUSTOMIZATION_CATALOG as catalog } from '@/generated/characterCustomizationCatalog';
import { create } from '@bufbuild/protobuf';
import { HairCustomizationSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/customization/v1alpha1/types_pb';
import { describe, expect, it } from 'vitest';
import { FEMALE_BODY_REF as bodyRef } from './bodyChoice';
import { resolveCharacterCustomizationModel } from './characterCustomization';
import { resolveHairPresentation } from './hairCustomization';
import { summarizeHair } from './hairSummary';
import { resolveOutfitPresentation } from './outfitCustomization';

describe('player body choice', () => {
  it('keeps the legacy default and uses the same selected body in preview, play and recovery', () => {
    for (const race of catalog.profileOrder)
      for (const [cls, base] of Object.entries(catalog.profiles[race].bodies)) {
        expect(resolvePlayerCharacterModel(race, cls, false, '')?.url).toBe(
          base.url
        );
        const selected = resolveCharacterCustomizationModel(race, cls, bodyRef);
        expect(selected?.url).toBe(
          `/models/synty/characters/body-variants/v1/${race}-${cls}.glb`
        );
        expect(selected?.fallbackUrl).toBeUndefined();
        expect(resolvePlayerCharacterModel(race, cls, true, bodyRef)).toEqual(
          selected
        );
      }
  });
  it('does not interpret an unknown saved body as an asset path or another body', () => {
    expect(
      resolvePlayerCharacterModel('elf', 'fighter', false, '../other.glb')
    ).toBeUndefined();
  });
  it('changes only the default beard, not an explicit beard or the shared hair color', () => {
    const args = { raceRefId: 'dwarf', classRefId: 'fighter' };
    const parts = (ref: string, hair?: ReturnType<typeof hairChoice>) =>
      resolveHairPresentation({
        ...args,
        customization: { bodyRef: ref, hair },
      }).accessories;
    function hairChoice() {
      return create(HairCustomizationSchema, {
        facialHair: {
          selection: {
            case: 'styleRef',
            value: 'modular-fantasy-hero:facial-hair:02',
          },
        },
        colorSrgb: 0x123456,
      });
    }
    expect(parts('').some((a) => a.slot === 'facial-hair')).toBe(true);
    expect(parts(bodyRef).some((a) => a.slot === 'facial-hair')).toBe(false);
    expect(summarizeHair(undefined, 'dwarf', bodyRef)?.facialHair).toBe(
      'Default (None)'
    );
    expect(parts(bodyRef, hairChoice())).toEqual(parts('', hairChoice()));
    expect(parts(bodyRef, hairChoice())).toHaveLength(2);
  });
  it('targets the matching outfit meshes for every class without tinting faces', () => {
    for (const [cls, original] of Object.entries(catalog.outfits)) {
      const result = resolveOutfitPresentation({
        classRefId: cls,
        customization: { bodyRef },
      });
      if ('presentation' in result) throw Error('no outfit');
      expect([...result.meshNames].sort()).toEqual(
        original.meshNames.map((n) => n.replace('_Male_', '_Female_')).sort()
      );
      expect(result.maskUrl).toBe(original.maskUrl);
    }
  });
});

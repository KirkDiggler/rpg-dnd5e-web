import { CHARACTER_CUSTOMIZATION_CATALOG as catalog } from '@/generated/characterCustomizationCatalog';
import type { HairCustomization } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/customization/v1alpha1/types_pb';

/** An opaque appearance choice, independent of styles and game rules. */
export const FEMALE_BODY_REF = 'modular-fantasy-hero:body:female';

export function bodyLabel(bodyRef?: string) {
  if (!bodyRef) return 'Male';
  return bodyRef === FEMALE_BODY_REF ? 'Female' : undefined;
}

/** A body default overrides the race default, never an explicit selection. */
export function defaultCleanShaven(
  race: string,
  bodyRef: string | undefined,
  selection: HairCustomization['facialHair']
) {
  return (
    !selection &&
    bodyRef === FEMALE_BODY_REF &&
    catalog.femaleBodies.find((row) => row.race === race)?.facialHairDefault
      .kind === 'none'
  );
}

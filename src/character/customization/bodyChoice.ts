import { CHARACTER_CUSTOMIZATION_CATALOG as catalog } from '@/generated/characterCustomizationCatalog';

/** An opaque appearance choice, independent of styles and game rules. */
export const FEMALE_BODY_REF = 'modular-fantasy-hero:body:female';

/** Body releases have one facial-hair default across every class of a race. */
export function defaultCleanShaven(race: string, bodyRef?: string) {
  return (
    bodyRef === FEMALE_BODY_REF &&
    catalog.femaleBodies.find((row) => row.race === race)?.facialHairDefault
      .kind === 'none'
  );
}

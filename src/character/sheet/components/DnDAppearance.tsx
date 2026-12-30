import { bodyLabel } from '@/character/customization/bodyChoice';
import { resolveCharacterCustomizationModel } from '@/character/customization/characterCustomization';
import { summarizeHair } from '@/character/customization/hairSummary';
import { outfitDefaultColors } from '@/character/customization/outfitCustomization';
import type { Character } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/character_pb';
import {
  Class,
  Race,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/enums_pb';
import { Card } from '../../../components/ui/Card';

interface DnDAppearanceProps {
  character: Character;
}

export function DnDAppearance({ character }: DnDAppearanceProps) {
  const savedBodyLabel = bodyLabel(character.appearance?.bodyRef);
  const hasIdentity =
    character.race !== Race.UNSPECIFIED &&
    character.class !== Class.UNSPECIFIED;
  const raceRefId = hasIdentity ? Race[character.race] : undefined;
  const customizationModel = hasIdentity
    ? resolveCharacterCustomizationModel(
        raceRefId,
        Class[character.class],
        character.appearance?.bodyRef
      )
    : undefined;
  const summary = customizationModel
    ? summarizeHair(
        character.appearance?.hair,
        raceRefId,
        character.appearance?.bodyRef
      )
    : undefined;
  const outfitDefaults = customizationModel
    ? outfitDefaultColors(Class[character.class])
    : undefined;
  const outfit = character.appearance?.outfit;
  const rgb24 = (value: number | undefined, fallback: string) =>
    value !== undefined &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 0xffffff
      ? `#${value.toString(16).padStart(6, '0').toUpperCase()}`
      : fallback;
  const primaryGear = outfitDefaults
    ? rgb24(outfit?.primaryColorSrgb, outfitDefaults.primaryColor)
    : undefined;
  const secondaryGear = outfitDefaults
    ? rgb24(outfit?.secondaryColorSrgb, outfitDefaults.secondaryColor)
    : undefined;

  if (!customizationModel || !summary) {
    return (
      <Card className="p-4">
        <h4
          className="mb-4 text-center text-lg font-bold"
          style={{
            fontFamily: 'Cinzel, serif',
            color: 'var(--text-primary)',
          }}
        >
          APPEARANCE
        </h4>
        <p
          className="text-center text-sm"
          style={{ color: 'var(--text-muted)' }}
        >
          {!savedBodyLabel
            ? 'Saved body unavailable in this version.'
            : hasIdentity
              ? 'Hair customization is not supported for this race and class.'
              : 'Hair customization unavailable: race and class are required.'}
        </p>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <h4
        className="mb-4 text-center text-lg font-bold"
        style={{
          fontFamily: 'Cinzel, serif',
          color: 'var(--text-primary)',
        }}
      >
        APPEARANCE
      </h4>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="sr-only">Body</dt>
          <dd>Body: {savedBodyLabel}</dd>
        </div>
        <div>
          <dt className="sr-only">Scalp hair</dt>
          <dd style={{ color: 'var(--text-primary)' }}>
            Scalp: {summary.scalp}
          </dd>
        </div>
        <div>
          <dt className="sr-only">Facial hair</dt>
          <dd style={{ color: 'var(--text-primary)' }}>
            Facial: {summary.facialHair}
          </dd>
        </div>
        <div>
          <dt className="sr-only">Hair color</dt>
          <dd
            className="flex items-center gap-2"
            style={{ color: 'var(--text-primary)' }}
          >
            <span
              aria-hidden="true"
              className="h-6 w-6 rounded border"
              style={{
                backgroundColor: summary.colorHex,
                borderColor: 'var(--border-primary)',
              }}
            />
            <span>
              {summary.colorIsDefault ? 'Default hair color' : 'Hair color'} ·{' '}
              {summary.colorHex}
            </span>
          </dd>
        </div>
        <div>
          <dt className="sr-only">Hair roughness</dt>
          <dd style={{ color: 'var(--text-primary)' }}>
            {summary.roughnessIsDefault ? 'Default roughness' : 'Roughness'} ·{' '}
            {summary.roughness.toFixed(2)}
          </dd>
        </div>
        {primaryGear && (
          <div>
            <dt className="sr-only">Gear primary color</dt>
            <dd
              className="flex items-center gap-2"
              style={{ color: 'var(--text-primary)' }}
            >
              <span
                aria-hidden="true"
                className="h-6 w-6 rounded border"
                style={{
                  backgroundColor: primaryGear,
                  borderColor: 'var(--border-primary)',
                }}
              />
              <span>
                {outfit?.primaryColorSrgb === undefined
                  ? 'Default gear primary'
                  : 'Gear primary'}{' '}
                · {primaryGear}
              </span>
            </dd>
          </div>
        )}
        {secondaryGear && (
          <div>
            <dt className="sr-only">Gear secondary color</dt>
            <dd
              className="flex items-center gap-2"
              style={{ color: 'var(--text-primary)' }}
            >
              <span
                aria-hidden="true"
                className="h-6 w-6 rounded border"
                style={{
                  backgroundColor: secondaryGear,
                  borderColor: 'var(--border-primary)',
                }}
              />
              <span>
                {outfit?.secondaryColorSrgb === undefined
                  ? 'Default gear secondary'
                  : 'Gear secondary'}{' '}
                · {secondaryGear}
              </span>
            </dd>
          </div>
        )}
      </dl>

      <p
        className="mt-3 text-center text-xs italic"
        style={{ color: 'var(--text-muted)' }}
      >
        Set during character creation
      </p>
    </Card>
  );
}

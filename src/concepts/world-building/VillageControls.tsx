import { VILLAGE } from '@/generated/npcAppearanceCatalog';
import { useState } from 'react';
import { NpcLookPicker } from '../encounter-studio/NpcLookPicker';

/** Use the exact look for each portrait so changing one slot preserves the others. */
export function VillageControls({
  appearanceRef,
  onChange,
}: {
  appearanceRef: string;
  onChange: (value: string) => void;
}) {
  const [head, setHead] = useState(false);
  const { recipe, realms } = VILLAGE;
  const row = realms.family(appearanceRef);
  const { choice, variant, palette } = row ? realms : VILLAGE;
  const current = choice(appearanceRef)!;
  const hairSlots = row?.body.hair ?? recipe.hair;
  const beardSlots = row?.body.beards ?? recipe.beard;
  const ears = row?.body.ears ?? [];
  const onlyHead = row?.group.maps.length === 1 && !row.group.palette;
  if (onlyHead && !hairSlots.length) return <small>Original appearance</small>;
  const headTitle = ears.length
    ? 'Hair & ears'
    : beardSlots.length
      ? 'Hair & beard'
      : 'Hair';
  const shared = { value: appearanceRef, onChange };
  return (
    <div className="al-village">
      <div className="al-row">
        {!onlyHead && (
          <button aria-pressed={!head} onClick={() => setHead(false)}>
            Outfit &amp; skin
          </button>
        )}
        {!!hairSlots.length && (
          <button aria-pressed={onlyHead || head} onClick={() => setHead(true)}>
            {headTitle}
          </button>
        )}
      </div>
      {(onlyHead || head) && hairSlots.length > 0 ? (
        <>
          <strong>
            {beardSlots.length ? 'Hair & beard color' : 'Hair color'}
          </strong>
          <div className="al-row">
            {Object.entries(recipe.colors).map(([color, hex]) => (
              <button
                key={color}
                aria-label={color}
                title={color}
                className="al-hair-color"
                style={{ backgroundColor: hex }}
                aria-pressed={current.color === color}
                onClick={() =>
                  onChange(variant(appearanceRef, { color }).assetRef)
                }
              />
            ))}
          </div>
          <strong>Hair</strong>
          <NpcLookPicker
            {...shared}
            exact
            label="Hair"
            entries={['', ...hairSlots].map((hair) =>
              variant(appearanceRef, { hair })
            )}
            headLabel={(ref) =>
              row?.dungeonGoblin
                ? choice(ref)!.hair
                  ? 'Ponytail'
                  : 'Original'
                : choice(ref)!
                    .hair.replace(/^Dwarf_/, '')
                    .replaceAll('_', ' ') || 'Bald'
            }
          />
          {!!ears.length && (
            <>
              <strong>Ears</strong>
              <NpcLookPicker
                {...shared}
                exact
                label="Ears"
                entries={['', ...ears].map((ear) =>
                  realms.variant(appearanceRef, { ear })
                )}
                headLabel={(ref) =>
                  (ears.length === 1
                    ? ['Natural', 'Pointed']
                    : ['Human', 'Short', 'High', 'Swept', 'Long'])[
                    ears.indexOf(realms.choice(ref)!.ear) + 1
                  ]!
                }
              />
            </>
          )}
          {!!beardSlots.length && (
            <>
              <strong>Facial hair</strong>
              <NpcLookPicker
                {...shared}
                exact
                label="Facial hair"
                entries={['', ...beardSlots].map((beard) =>
                  variant(appearanceRef, { beard })
                )}
                headLabel={(ref) =>
                  choice(ref)!.beard
                    ? row
                      ? choice(ref)!
                          .beard.replace(/^Dwarf_/, '')
                          .replaceAll('_', ' ')
                      : 'Full beard'
                    : 'Clean-shaven'
                }
              />
            </>
          )}
          <button
            onClick={() =>
              onChange(
                variant(
                  appearanceRef,
                  row
                    ? {
                        hair: row.defaults.hair,
                        beard: row.defaults.beard,
                        color: row.defaults.color,
                        ear: row.defaults.ear,
                      }
                    : {
                        hair: VILLAGE.bodyFor(appearanceRef)!.defaultHair,
                        beard: '',
                        color: 'Brown',
                      }
                ).assetRef
              )
            }
          >
            Reset {headTitle.toLowerCase()}
          </button>
        </>
      ) : (
        <NpcLookPicker
          {...shared}
          placement
          label="Appearance"
          variants={palette(appearanceRef)}
        />
      )}
    </div>
  );
}

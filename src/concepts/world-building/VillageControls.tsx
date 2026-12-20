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
  const { recipe, choice, variant } = VILLAGE;
  const current = choice(appearanceRef)!;
  const shared = { value: appearanceRef, onChange };
  return (
    <div className="al-village">
      <div className="al-row">
        <button aria-pressed={!head} onClick={() => setHead(false)}>
          Outfit &amp; skin
        </button>
        <button aria-pressed={head} onClick={() => setHead(true)}>
          Hair &amp; beard
        </button>
      </div>
      {head ? (
        <>
          <strong>Hair &amp; beard color</strong>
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
            entries={['', ...recipe.hair].map((hair) =>
              variant(appearanceRef, { hair })
            )}
            headLabel={(ref) => choice(ref)!.hair.replace('_', ' ') || 'Bald'}
          />
          <strong>Facial hair</strong>
          <NpcLookPicker
            {...shared}
            exact
            label="Facial hair"
            entries={['', ...recipe.beard].map((beard) =>
              variant(appearanceRef, { beard })
            )}
            headLabel={(ref) =>
              choice(ref)!.beard ? 'Full beard' : 'Clean-shaven'
            }
          />
          <button
            onClick={() =>
              onChange(
                variant(appearanceRef, {
                  hair: 'Hair_02',
                  beard: '',
                  color: 'Brown',
                }).assetRef
              )
            }
          >
            Reset hair &amp; beard
          </button>
        </>
      ) : (
        <NpcLookPicker
          {...shared}
          placement
          label="Appearance"
          variants={Object.keys(recipe.outfits).flatMap((style) =>
            Object.keys(recipe.skin).map((skin) =>
              variant(appearanceRef, { style, skin })
            )
          )}
        />
      )}
    </div>
  );
}

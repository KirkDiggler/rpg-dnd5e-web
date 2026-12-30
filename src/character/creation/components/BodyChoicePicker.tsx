import { FEMALE_BODY_REF } from '@/character/customization/bodyChoice';
import { create } from '@bufbuild/protobuf';
import {
  AppearanceSchema,
  type Appearance,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/character_pb';
import { BodyChoiceThumbnail } from './BodyChoiceThumbnail';

interface Props {
  raceRefId?: string;
  classRefId?: string;
  appearance: Appearance;
  onChange: (appearance: Appearance) => void;
}

export function BodyChoicePicker({
  raceRefId,
  classRefId,
  appearance,
  onChange,
}: Props) {
  return (
    <fieldset className="mb-4 rounded-lg border border-[var(--border-primary)] p-3">
      <legend className="px-1 text-sm font-semibold">Body</legend>
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: 'Male', ref: '' },
          { label: 'Female', ref: FEMALE_BODY_REF },
        ].map((choice) => {
          const selected = (appearance.bodyRef || '') === choice.ref;
          const preview = create(AppearanceSchema, {
            ...appearance,
            bodyRef: choice.ref,
          });
          return (
            <label
              key={choice.label}
              className={`cursor-pointer overflow-hidden rounded-lg border text-center text-sm font-semibold transition focus-within:ring-2 focus-within:ring-[var(--accent-primary)] ${selected ? 'border-[var(--accent-primary)] bg-white/10 ring-1 ring-[var(--accent-primary)]' : 'border-[var(--border-primary)] bg-black/10 hover:bg-white/5'}`}
            >
              <input
                type="radio"
                name="character-body"
                aria-label={`${choice.label} body`}
                checked={selected}
                onChange={() => onChange(preview)}
                className="sr-only"
              />
              <span
                className="pointer-events-none block h-32 bg-[var(--bg-secondary)]"
                aria-hidden="true"
              >
                <BodyChoiceThumbnail
                  raceRefId={raceRefId}
                  classRefId={classRefId}
                  appearance={preview}
                />
              </span>
              <span className="block py-2">{choice.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

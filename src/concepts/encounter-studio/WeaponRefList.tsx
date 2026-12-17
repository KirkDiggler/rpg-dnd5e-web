/**
 * One ordered weapon-ref list: Add weapon or Remove weapon (rpg-project#721).
 * The cast form stages it and the placement's Overrides commit it; both hand
 * this the list and take the next one back.
 *
 * THE ORDER IS AUTHORED. The session applies additions and removals in the
 * order written, so the rows move rather than sort. An invalid weapon ref
 * is named under the field and never enters the list.
 */
import { useState, type Ref } from 'react';
import {
  moveRef,
  weaponRefRefusal,
  type WeaponAugmentKey,
} from '../world-building/weaponAugments';
import { FieldHelp } from './FieldHelp';

const LABELS: Record<
  WeaponAugmentKey,
  { title: string; noun: string; help: string; empty: string }
> = {
  addWeapons: {
    title: 'Add weapon',
    noun: 'added weapon',
    help: 'Added after the weapons it already has, in this order.',
    empty: 'No weapons to add.',
  },
  removeWeapons: {
    title: 'Remove weapon',
    noun: 'removed weapon',
    help: 'Taken away from the weapons it already has. Removing one it does not carry is refused when the run launches.',
    empty: 'No weapons to remove.',
  },
};

/** The typed-but-not-added text is the caller's when it passes `draft`
 * (the cast form, whose Apply refuses while one is pending and whose Cancel
 * clears it); otherwise it is this list's own. */
export function WeaponRefList({
  kind,
  refs,
  onChange,
  draft: heldDraft,
  onDraftChange,
  inputRef,
  pending = false,
}: {
  kind: WeaponAugmentKey;
  refs: readonly string[];
  onChange(next: readonly string[]): void;
  draft?: string;
  onDraftChange?(next: string): void;
  inputRef?: Ref<HTMLInputElement>;
  /** Apply was refused because this field still holds text. */
  pending?: boolean;
}): React.JSX.Element {
  const [ownDraft, setOwnDraft] = useState('');
  const draft = heldDraft ?? ownDraft;
  const setDraft = onDraftChange ?? setOwnDraft;
  const label = LABELS[kind];
  const refusal = draft.trim() ? weaponRefRefusal(draft) : null;
  return (
    <fieldset data-testid={`weapon-refs-${kind}`}>
      <legend>
        {label.title}, in order{' '}
        <FieldHelp field={label.title}>
          {label.help} Weapons are typed references. A pick-list waits for the
          rulebook catalog.
        </FieldHelp>
      </legend>
      {refs.length === 0 ? (
        <p className="es-help">{label.empty}</p>
      ) : (
        <ol>
          {refs.map((ref, index) => (
            <li key={`${ref}-${index}`} className="es-buttons">
              <code>{ref}</code>
              <button
                type="button"
                aria-label={`Move ${label.noun} ${ref} earlier`}
                disabled={index === 0}
                onClick={() => onChange(moveRef(refs, index, index - 1))}
              >
                Move up
              </button>
              <button
                type="button"
                aria-label={`Move ${label.noun} ${ref} later`}
                disabled={index === refs.length - 1}
                onClick={() => onChange(moveRef(refs, index, index + 1))}
              >
                Move down
              </button>
              <button
                type="button"
                aria-label={`Remove ${label.noun} ${ref}`}
                onClick={() => onChange(refs.filter((_, at) => at !== index))}
              >
                Remove
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="es-buttons">
        <input
          aria-label={`New ${label.noun} reference`}
          ref={inputRef}
          aria-invalid={refusal !== null || pending}
          placeholder="dnd5e:weapons:javelin"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            if (!draft.trim() || refusal) return;
            onChange([...refs, draft.trim()]);
            setDraft('');
          }}
        />
        <button
          type="button"
          disabled={!draft.trim() || refusal !== null}
          onClick={() => {
            onChange([...refs, draft.trim()]);
            setDraft('');
          }}
        >
          {label.title}
        </button>
      </div>
      {refusal && (
        <p role="alert" className="es-warning">
          {refusal}
        </p>
      )}
    </fieldset>
  );
}

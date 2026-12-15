import { useState } from 'react';
import { readPreset, uniformPreset, writePreset } from './assetPresets';
import type { RoomPropDeclaration } from './roomDraft';
import type { KeyValueStorage } from './types';

export function PlacementPresetControls({
  assetRef,
  label,
  storage,
  declarations,
  active,
  previewing,
}: {
  assetRef: string;
  label: string;
  storage: KeyValueStorage;
  declarations: readonly (RoomPropDeclaration | undefined)[];
  active: () => boolean;
  previewing: boolean;
}) {
  const [stored, setStored] = useState(() => readPreset(storage, assetRef));
  const [failure, setFailure] = useState('');
  const candidate = uniformPreset(declarations);
  const matches =
    !!candidate && !!stored.value && !!uniformPreset([candidate, stored.value]);
  const save = (value: RoomPropDeclaration | null) => {
    if (!active()) return;
    const ok = writePreset(storage, assetRef, value);
    setStored(readPreset(storage, assetRef));
    setFailure(
      ok
        ? ''
        : `Could not ${value ? 'save' : 'reset'} the placement preset in this browser.`
    );
  };
  return (
    <section className="wb-light-editor" aria-label="Placement preset">
      <h4>Placement preset · {label}</h4>
      <p className="es-help">
        Use this footprint and blocking for new placements and Repeat across
        sites in this browser. Existing props stay unchanged.
      </p>
      <p className="es-help" aria-live="polite" aria-atomic="true">
        {failure ||
          (stored.status === 'unavailable'
            ? 'Browser storage unavailable.'
            : stored.status === 'invalid'
              ? 'Invalid saved preset ignored.'
              : matches
                ? 'Saved · matches this selection.'
                : stored.value
                  ? 'Saved preset differs from this selection.'
                  : 'No preset saved.')}
      </p>
      {!candidate && (
        <p className="es-help">
          {declarations.some((d) => !d)
            ? 'Add a footprint to each selected prop before saving.'
            : 'Match all dimensions, offsets and blocking flags before saving.'}
        </p>
      )}
      <div className="es-buttons">
        <button
          type="button"
          disabled={!candidate || previewing || matches}
          onClick={() => {
            if (candidate) save(candidate);
          }}
        >
          {stored.value ? 'Update placement preset' : 'Save placement preset'}
        </button>
        {(stored.value || stored.status === 'invalid') && (
          <button type="button" onClick={() => save(null)}>
            Reset placement preset
          </button>
        )}
      </div>
    </section>
  );
}

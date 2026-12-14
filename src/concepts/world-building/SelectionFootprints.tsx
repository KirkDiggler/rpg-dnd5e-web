import { useState } from 'react';
import {
  FOOTPRINT_MAXIMUM_EXTENT,
  FOOTPRINT_MAXIMUM_OFFSET,
  FOOTPRINT_MINIMUM_EXTENT,
  type RoomPropDeclaration,
} from './roomDraft';

import type { FootprintChange } from './declarationFootprint';

type BlockingFlag = 'blocksMovement' | 'blocksLineOfSight';

const labels = {
  width: 'Width',
  depth: 'Depth',
  offsetX: 'Offset X',
  offsetZ: 'Offset Z',
};

export function SelectionFootprints({
  declarations,
  missing,
  sameAsset,
  preview,
  onAdd,
  onFlag,
  onPreview,
  onCommit,
}: {
  declarations: readonly RoomPropDeclaration[];
  missing: number;
  sameAsset: boolean;
  preview: FootprintChange | null;
  onAdd(): void;
  onFlag(patch: Partial<Pick<RoomPropDeclaration, BlockingFlag>>): void;
  onPreview(change: FootprintChange | null): void;
  onCommit(change: FootprintChange): void;
}) {
  // Keep incomplete strings such as '-' and '0.' editable until blur.
  const [draft, setDraft] = useState<{
    field: FootprintChange['field'];
    text: string;
  } | null>(null);
  const flag = (field: BlockingFlag, label: string) => {
    const count = declarations.filter((d) => d[field]).length;
    const mixed = count > 0 && count < declarations.length;
    return (
      <label className="wb-light-toggle">
        <input
          type="checkbox"
          aria-label={label}
          checked={count === declarations.length}
          ref={(input) => {
            if (input) input.indeterminate = mixed;
          }}
          onChange={(event) => onFlag({ [field]: event.target.checked })}
        />
        <span>
          {label}
          {mixed && ' · Mixed'}
        </span>
      </label>
    );
  };
  return (
    <section className="wb-light-editor" aria-label="Selected prop footprints">
      <h4>Movement &amp; sight · {declarations.length + missing} props</h4>
      {missing ? (
        <>
          <p className="es-help">Existing footprints will stay as they are.</p>
          <button type="button" onClick={onAdd}>
            {missing === 1
              ? 'Add authored footprint'
              : `Add authored footprint to ${missing} props`}
          </button>
        </>
      ) : (
        <>
          {flag('blocksMovement', 'Blocks movement')}
          {flag('blocksLineOfSight', 'Blocks line of sight')}
          {!sameAsset ? (
            <p className="es-help">
              Select matching assets to edit footprint dimensions together.
            </p>
          ) : (
            <>
              <p className="es-help">
                Each change applies to all selected props in their own local
                coordinates.
              </p>
              {(['width', 'depth', 'offsetX', 'offsetZ'] as const).map(
                (field) => {
                  const edit = preview?.field === field ? preview : null;
                  const first = declarations[0].footprint[field];
                  const mixed = declarations.some(
                    (d) => d.footprint[field] !== first
                  );
                  const size = field === 'width' || field === 'depth';
                  const min = size
                    ? FOOTPRINT_MINIMUM_EXTENT
                    : -FOOTPRINT_MAXIMUM_OFFSET;
                  const max = size
                    ? FOOTPRINT_MAXIMUM_EXTENT
                    : FOOTPRINT_MAXIMUM_OFFSET;
                  const value = edit?.value ?? first;
                  const text = mixed && !edit ? 'Mixed' : String(value);
                  const finish = () => {
                    if (edit) onCommit(edit);
                  };
                  return (
                    <div key={field} className="es-footprint-row">
                      <span>{labels[field]}</span>
                      <input
                        type="range"
                        aria-label={`Footprint ${field}`}
                        aria-valuetext={text}
                        min={min}
                        max={max}
                        step={0.05}
                        value={value}
                        onChange={(event) =>
                          onPreview({
                            field,
                            value: event.target.valueAsNumber,
                          })
                        }
                        onPointerUp={finish}
                        onKeyUp={finish}
                        onPointerCancel={() => onPreview(null)}
                        onBlur={() => onPreview(null)}
                      />
                      <input
                        inputMode="decimal"
                        aria-label={`Exact ${labels[field].replace(/^./, (c) => c.toLowerCase())}`}
                        placeholder="Mixed"
                        aria-invalid={draft?.field === field && !edit}
                        title={`Enter ${min} to ${max}`}
                        value={
                          draft?.field === field
                            ? draft.text
                            : mixed && !edit
                              ? ''
                              : text
                        }
                        onChange={(event) => {
                          const raw = event.currentTarget.value;
                          setDraft({ field, text: raw });
                          const number = Number(raw);
                          onPreview(
                            raw.trim() && number >= min && number <= max
                              ? { field, value: number }
                              : null
                          );
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            event.currentTarget.blur();
                          }
                          if (event.key === 'Escape') {
                            event.stopPropagation();
                            setDraft(null);
                            onPreview(null);
                          }
                        }}
                        onBlur={() => {
                          setDraft(null);
                          finish();
                        }}
                      />
                    </div>
                  );
                }
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

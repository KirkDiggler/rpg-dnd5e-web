import { useState } from 'react';
import type { SelectionOperation } from './selectionArrangement';

export function SelectionArrangement({
  count,
  apply,
}: {
  count: number;
  apply: (op: SelectionOperation) => void;
}) {
  const [spacing, setSpacing] = useState('2');
  const [gap, setGap] = useState('0');
  const multiple = count > 1;
  return (
    <section
      className="wb-light-editor es-row-tools"
      aria-label="Arrange selected props"
    >
      <h4>Arrange · {count} selected</h4>
      {multiple && (
        <p className="es-help">
          Pick the anchor first. Select one row at a time.
        </p>
      )}
      <div className="es-buttons">
        {multiple && (
          <button type="button" onClick={() => apply({ kind: 'match' })}>
            Match rotation
          </button>
        )}
        <button type="button" onClick={() => apply({ kind: 'reset' })}>
          Reset rotation
        </button>
        <button type="button" onClick={() => apply({ kind: 'snap' })}>
          Snap to hex centers
        </button>
      </div>
      {multiple && (
        <>
          <div className="es-buttons">
            <label>
              Hexes apart{' '}
              <input
                type="number"
                min="1"
                step="1"
                value={spacing}
                onChange={(e) => setSpacing(e.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={
                !Number.isSafeInteger(Number(spacing)) || Number(spacing) < 1
              }
              onClick={() => apply({ kind: 'row', spacing: Number(spacing) })}
            >
              Arrange hex row
            </button>
          </div>
          <p className="es-help">
            Center to center, along the nearest hex direction. Keeps each
            facing.
          </p>
          <details>
            <summary>Align &amp; space on world axes</summary>
            <div className="es-buttons">
              {(['x', 'z'] as const).map((axis) => (
                <button
                  key={axis}
                  type="button"
                  onClick={() => apply({ kind: 'align', axis })}
                >
                  Align {axis.toUpperCase()}
                </button>
              ))}
            </div>
            {count > 2 && (
              <div className="es-buttons">
                {(['x', 'z'] as const).map((axis) => (
                  <button
                    key={axis}
                    type="button"
                    onClick={() => apply({ kind: 'distribute', axis })}
                  >
                    Distribute {axis.toUpperCase()}
                  </button>
                ))}
              </div>
            )}
            <div className="es-buttons">
              <label>
                Edge gap{' '}
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={gap}
                  onChange={(e) => setGap(e.target.value)}
                />
              </label>
              {(['x', 'z'] as const).map((axis) => (
                <button
                  key={axis}
                  type="button"
                  disabled={!gap || Number(gap) < 0}
                  onClick={() => apply({ kind: 'gap', gap: Number(gap), axis })}
                >
                  Gap {axis.toUpperCase()}
                </button>
              ))}
            </div>
            <p className="es-help">
              Distribute keeps the outer centers fixed. Gap uses mesh edges in
              scene units.
            </p>
          </details>
        </>
      )}
    </section>
  );
}

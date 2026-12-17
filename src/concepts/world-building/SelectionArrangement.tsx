import { useState } from 'react';
import type { RowDirection, SelectionOperation } from './selectionArrangement';
import { SpacingFields, type SpacingValues } from './SpacingFields';

export function SelectionArrangement({
  count,
  members,
  apply,
}: {
  count: number;
  members: number;
  apply: (op: SelectionOperation) => void;
}) {
  const [spacing, setSpacing] = useState<SpacingValues>({
    mode: 'hex',
    hexes: '2',
    distance: '2',
    gap: '0.5',
  });
  const [direction, setDirection] = useState<RowDirection>('current');
  const hex = spacing.mode === 'hex';
  const snap = hex && direction === 'hex';
  const distance =
    spacing.mode === 'touching'
      ? '0'
      : spacing.mode === 'gap'
        ? spacing.gap
        : hex
          ? spacing.hexes
          : spacing.distance;
  const valid =
    distance !== '' &&
    Number.isFinite(Number(distance)) &&
    (hex
      ? Number.isSafeInteger(Number(distance)) && Number(distance) > 0
      : spacing.mode === 'custom'
        ? Number(distance) > 0
        : Number(distance) >= 0);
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
      {(multiple || members > 1) && (
        <div className="wb-brush wb-repeat-options">
          {members > 1 && (
            <strong>
              Space {members} group members · first member anchors
            </strong>
          )}
          <label>
            Row direction
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as RowDirection)}
            >
              <option value="current">Keep direction</option>
              <option value="x">Along X</option>
              <option value="z">Along Z</option>
              <option value="hex">Nearest hex axis</option>
            </select>
          </label>
          <SpacingFields row values={spacing} change={setSpacing} />
          {hex && (
            <small>
              {snap
                ? 'Snap the row to hex centers.'
                : 'Hexes measure distance only. The anchor stays put.'}
            </small>
          )}
          <button
            type="button"
            disabled={!valid}
            onClick={() =>
              apply(
                hex
                  ? { kind: 'row', spacing: Number(distance), direction }
                  : {
                      kind: 'space',
                      direction,
                      mode: spacing.mode === 'custom' ? 'custom' : 'edge',
                      distance: Number(distance),
                    }
              )
            }
          >
            {snap ? 'Arrange hex row' : 'Apply row spacing'}
          </button>
        </div>
      )}
      {multiple && (
        <>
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

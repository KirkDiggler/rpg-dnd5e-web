export type SpacingMode = 'hex' | 'touching' | 'gap' | 'custom' | 'width';
export interface SpacingValues {
  mode: SpacingMode;
  hexes: string;
  distance: string;
  gap: string;
}

export function SpacingFields({
  values,
  change,
  hasWidth = false,
  row = false,
}: {
  values: SpacingValues;
  change: (values: SpacingValues) => void;
  hasWidth?: boolean;
  row?: boolean;
}) {
  const { mode } = values;
  const field = mode === 'hex' ? 'hexes' : mode === 'gap' ? 'gap' : 'distance';
  return (
    <>
      <label>
        {row ? 'Row spacing' : 'Spacing'}
        <select
          value={mode}
          onChange={(event) =>
            change({ ...values, mode: event.target.value as SpacingMode })
          }
        >
          {hasWidth && <option value="width">Asset width</option>}
          <option value="hex">Hexes</option>
          <option value="touching">Touching</option>
          <option value="gap">Gap</option>
          <option value="custom">Custom distance</option>
        </select>
      </label>
      {mode !== 'width' && mode !== 'touching' && (
        <label>
          {mode === 'hex'
            ? row
              ? 'Row hexes apart'
              : 'Hexes apart'
            : mode === 'gap'
              ? row
                ? 'Row edge gap'
                : 'Edge gap'
              : row
                ? 'Row center distance'
                : 'Scene units'}
          <input
            type="number"
            min={mode === 'hex' ? 1 : 0}
            step={mode === 'hex' ? 1 : 'any'}
            value={values[field]}
            onChange={(e) => change({ ...values, [field]: e.target.value })}
          />
        </label>
      )}
      {mode !== 'width' && (
        <small>
          {mode === 'touching'
            ? 'Mesh edges meet along the row.'
            : mode === 'gap'
              ? 'Edge to edge · scene units'
              : mode === 'hex'
                ? 'Center to center · hexes'
                : 'Center to center · scene units'}
        </small>
      )}
    </>
  );
}

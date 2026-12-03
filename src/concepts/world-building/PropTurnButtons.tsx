/** Same gestures for the placement brush and inspector; the caller owns the target. */
export function PropTurnButtons({
  label,
  onTurn,
  disabled = false,
}: {
  label: string;
  onTurn(degrees: number): void;
  disabled?: boolean;
}) {
  return (
    <div className="es-buttons" role="group" aria-label={label}>
      {([-90, 90, 180] as const).map((delta) => (
        <button
          key={delta}
          type="button"
          disabled={disabled}
          onClick={() => onTurn(delta)}
        >
          {delta === 180 ? 'Flip 180°' : delta === 90 ? '+90°' : '−90°'}
        </button>
      ))}
    </div>
  );
}

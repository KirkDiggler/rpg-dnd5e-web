import type { Roll } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { formatRollBreakdown } from '../combat-experience/describeAct';

/**
 * A table roll's working under its line: the formula line and the breakdown
 * folded behind a toggle, written by the same functions the story log's
 * forms use for a combat roll (`rollFormula`, `formatRollBreakdown`). Nothing
 * is drawn without a roll.
 */
export function TableRollWorking({
  roll,
  formula,
}: {
  roll?: Roll;
  formula?: string;
}) {
  if (!roll) return null;
  const breakdown = formatRollBreakdown(roll);
  return (
    <>
      {formula && <p data-testid="table-step-formula">{formula}</p>}
      {breakdown && (
        <details>
          <summary>Breakdown</summary>
          <small data-testid="table-step-breakdown">{breakdown}</small>
        </details>
      )}
    </>
  );
}

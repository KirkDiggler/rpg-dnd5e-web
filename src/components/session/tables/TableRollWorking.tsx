import type { Roll } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { formatRollBreakdown } from '../combat-experience/describeAct';
import { RollBreakdown } from '../combat-experience/forms/FormShell';

/**
 * A table roll's working under its line: the formula line and the breakdown,
 * written by the same functions the story log's forms use for a combat roll
 * (`rollFormula`, `formatRollBreakdown`) and drawn by the same component. The
 * breakdown is open: the player sees every die rolled and the one kept without
 * a click. Nothing is drawn without a roll.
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
      {breakdown && <RollBreakdown text={breakdown} open />}
    </>
  );
}

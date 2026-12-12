import type { Roll } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { formatRollBreakdown, termDiceText } from './describeAct';

/** Annotate supplied dice. A numerical comparison never supplies a verdict;
 * the fallback breakdown uses only the wire verdict. */
export function rollReadout(
  roll: Roll,
  targetLabel?: 'AC' | 'DC',
  kind?: 'save'
): string {
  if (roll.of > 0) return formatRollBreakdown(roll);
  const comparison =
    roll.against === undefined
      ? ''
      : ` ${roll.total > roll.against ? '>' : roll.total < roll.against ? '<' : '='} ${targetLabel ? `${targetLabel} ` : ''}${roll.against}`;
  const tokens = [...roll.expression.matchAll(/\b(\d+)d(\d+)\b/gi)];
  const breakdown = () =>
    `${formatRollBreakdown({ ...roll, against: undefined }, kind)}${comparison}`;
  if (!roll.expression) return breakdown();
  let faces: readonly string[] = [];
  if (roll.terms.length) {
    const aligned =
      tokens.length === roll.terms.length &&
      tokens.every(
        (token, index) =>
          Number(token[1]) === roll.terms[index]!.count &&
          Number(token[2]) === roll.terms[index]!.dieSize
      );
    if (!aligned) return breakdown();
    faces = roll.terms.map(termDiceText);
  } else if (
    tokens.length === 1 &&
    Number(tokens[0]![1]) === roll.dice.length
  ) {
    faces = [roll.dice.join(', ')];
  }
  let index = 0;
  const expression = roll.expression.replace(/\b(\d+)d(\d+)\b/gi, (token) => {
    const supplied = faces[index++];
    return supplied ? `${token} (${supplied})` : token;
  });
  return `${expression} = ${roll.total}${comparison}`;
}

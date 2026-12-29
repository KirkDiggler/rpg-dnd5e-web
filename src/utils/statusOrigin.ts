import { refLabel } from './refs';

/**
 * Where a held status came from, as the server copies it onto a roll part,
 * an influence, a damage part or a reaction (rpg-project#1859): `originKind`
 * is what kind of thing gave the status (today always "ref") and `originId`
 * is that thing ("dnd5e:spells:bane"). Both are empty for a part no status
 * brought (a weapon, an ability score) and for a status nothing gave.
 */
export interface StatusOrigin {
  readonly originKind: string;
  readonly originId: string;
}

/**
 * The thing that gave the status, read the one way a ref reads (`refLabel`):
 * "dnd5e:spells:divine-favor" reads "divine favor". "" when the part names
 * no origin, so a caller adds no "from" at all.
 */
export function originLabel(origin: StatusOrigin | undefined): string {
  if (!origin?.originKind || !origin.originId) return '';
  return refLabel(origin.originId);
}

/**
 * A source's name with what gave it: "Baned from bane". The name unchanged
 * when there is no origin; "from bane" alone when the part named itself
 * nothing. No punctuation of its own, so it sits inside a caller's
 * parentheses or comma list without breaking it.
 */
export function withOrigin(
  name: string,
  origin: StatusOrigin | undefined
): string {
  const from = originLabel(origin);
  if (!from) return name;
  return name ? `${name} from ${from}` : `from ${from}`;
}

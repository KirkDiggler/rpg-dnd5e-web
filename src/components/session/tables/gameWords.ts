import type { TableWordForms } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';

/** The things a game may name. A key outside this list is ignored. */
export type NamedThing = 'pot' | 'hand' | 'button' | 'turn';
/** The forms of a name: as it reads mid-line, in the plural, and after "a". */
export type WordForm = keyof Pick<TableWordForms, 'one' | 'many' | 'a'>;
/** `TableGame.words`: the game's own names, by thing. Absent from an older server. */
export type GameWords =
  | { readonly [thing: string]: TableWordForms }
  | undefined;

/**
 * THE ONE FUNCTION that puts a game's word where the screen's fixed word is.
 * It gives the form the author wrote, as written, and derives nothing: no
 * plural is made from `one`, no article from a noun. The single change it
 * makes to a name is a capital on its first character when the name starts a
 * line (`atLineStart`) and that character is a lower-case letter.
 *
 * An absent map, an absent key or an empty form keeps `fixed`, today's word in
 * the casing its line has today (so "Hand 3 is over" passes "Hand").
 */
export function wordFor(
  words: GameWords,
  thing: NamedThing,
  form: WordForm,
  fixed: string,
  atLineStart = false
): string {
  const named = words?.[thing]?.[form];
  if (!named) return fixed;
  if (!atLineStart) return named;
  const [first = ''] = Array.from(named);
  return /^\p{Ll}$/u.test(first)
    ? first.toLocaleUpperCase() + named.slice(first.length)
    : named;
}

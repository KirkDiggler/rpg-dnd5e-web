import type { TableGame } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';

/**
 * Whether the table's game lists dice: its own count, as sent. A zero count (or
 * no game) is drawn as nothing, never guessed from a name or from absent
 * offers. This is the one way the panel asks; every piece of dice furniture
 * (the roll heading, Roll and Keep, totals, kept dice, the scoring legend)
 * reads it.
 */
export function gameListsDice(game: TableGame | undefined): boolean {
  return (game?.dice ?? 0) > 0;
}

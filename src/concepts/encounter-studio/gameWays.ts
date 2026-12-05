/**
 * WHAT A WAY DOES, as the engine's read-back says it (rpg-project#1458).
 *
 * The read-back carries one `game.way` statement per way a game has: its
 * subject is the game (`{game, <id>}`), its path `games.<game>.ways.<way>`
 * and its sentence says what the way does. This module finds the sentence of
 * a way by its name and game; it writes no words of its own.
 *
 * WHICH GAME A CREATURE SITS AT is not on the wire yet: the `gameTables` that
 * seat a creature are still "not yet said" by the read-back, and a `game.way`
 * statement has no connections. `gameOfCreature` is that join in one place
 * (null today). With no game known, a way is looked up by its name alone and
 * only when exactly one game has a way of that name; a name more than one
 * game has says nothing.
 */
import type { RecordRow } from '@/components/session/recordFeed';
import type { ReadBack } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';

const WAY_PLACE = /^games\.([^.]+)\.ways\.(.+)$/;

/** The game a creature sits at: the read-back does not say yet. */
export function gameOfCreature(
  readBack: ReadBack | null,
  creature: string
): string | null {
  // The seats live in `gameTables`, which the read-back does not say yet; when
  // it does, this reads them. Until then no game is known.
  void readBack;
  void creature;
  return null;
}

/** The engine's sentence for the way `way` of `game` (any game when null,
 * if exactly one has it); null when there is none, or it cannot be told. */
export function wayStatementOf(
  readBack: ReadBack | null,
  way: string,
  game: string | null = null
): string | null {
  if (!readBack || !way) return null;
  const found: { game: string; sentence: string }[] = [];
  for (const section of readBack.sections)
    for (const group of section.groups)
      for (const st of group.statements) {
        if (st.kind !== 'game.way') continue;
        const place = WAY_PLACE.exec(st.path);
        if (!place || place[2] !== way) continue;
        if (game !== null && place[1] !== game) continue;
        found.push({ game: place[1]!, sentence: st.sentence });
      }
  if (found.length === 0) return null;
  if (new Set(found.map((f) => f.game)).size > 1) return null;
  return found[0]!.sentence;
}

/** The ways a creature's `table` rows name, from the record's own latest
 * `table` beat for it before `upTo` (`rows[].play`), in row order and
 * without repeats. Empty when the record has shown none. */
export function waysNamedBy(
  rows: readonly RecordRow[],
  upTo: number,
  creature: string
): string[] {
  for (let i = Math.min(upTo, rows.length) - 1; i >= 0; i--) {
    const f = rows[i]!.fields;
    if (rows[i]!.beat !== 'table' || !f || f.creature !== creature) continue;
    if (f.key !== 'table') continue;
    const list = Array.isArray(f.rows) ? f.rows : [];
    return [
      ...new Set(
        list.flatMap((r) => {
          const play = (r as { play?: unknown }).play;
          return typeof play === 'string' && play !== '' ? [play] : [];
        })
      ),
    ];
  }
  return [];
}

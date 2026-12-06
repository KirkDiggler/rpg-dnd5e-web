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
 * statement carries no seating. `gameOfCreature` is that join in one place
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

/**
 * The engine's sentence for the way `way` of `game` (any game when null, if
 * exactly one has it); null when there is none, or it cannot be told. A way
 * is found by the engine's connection on its statement, `{game-way, <name>, is}`
 * (authored) or `{game-way, <name>, is-built-in}` (built in, said for every game),
 * never by its path; a statement with no such connection (an older engine)
 * falls back to its path `games.<game>.ways.<way>`.
 */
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
        const named = st.connects.filter((c) => c.kind === 'game-way');
        const gameId =
          named.length > 0
            ? named.some(
                (c) =>
                  c.id === way && (c.role === 'is' || c.role === 'is-built-in')
              )
              ? (st.about?.id ?? '')
              : null
            : (() => {
                const place = WAY_PLACE.exec(st.path);
                return place && place[2] === way ? place[1]! : null;
              })();
        if (gameId === null) continue;
        if (game !== null && gameId !== game) continue;
        found.push({ game: gameId, sentence: st.sentence });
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

/** One way a game has, with the engine's sentence for it. */
export interface GameWay {
  way: string;
  /** What the way does, in the engine's words; null when more than one game
   * has a way of this name and the sentences differ. */
  sentence: string | null;
  /** The engine's built-in ways are said for every game. */
  builtIn: boolean;
}

/** The ways the read-back says, authored and built in, once each by name
 * (`game.way` statements, `{game-way, <name>, is | is-built-in}`), in the
 * engine's order. `game` limits them to one game's authored ways (and the
 * built-in ones) when known. */
export function gameWaysOf(
  readBack: ReadBack | null,
  game: string | null = null
): GameWay[] {
  if (!readBack) return [];
  const found = new Map<string, { sentences: Set<string>; builtIn: boolean }>();
  for (const section of readBack.sections)
    for (const group of section.groups)
      for (const st of group.statements) {
        if (st.kind !== 'game.way') continue;
        for (const c of st.connects) {
          if (c.kind !== 'game-way') continue;
          if (c.role !== 'is' && c.role !== 'is-built-in') continue;
          if (c.role === 'is' && game !== null && st.about?.id !== game)
            continue;
          const entry = found.get(c.id) ?? {
            sentences: new Set<string>(),
            builtIn: c.role === 'is-built-in',
          };
          entry.sentences.add(st.sentence);
          found.set(c.id, entry);
        }
      }
  return [...found].map(([way, { sentences, builtIn }]) => ({
    way,
    sentence: sentences.size === 1 ? [...sentences][0]! : null,
    builtIn,
  }));
}

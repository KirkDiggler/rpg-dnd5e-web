/**
 * A TABLE ASK, as the record says it (rpg-project#1458): a game table asks a
 * guard how it plays, and the guard's machine answers by one of its `table`
 * rows. The engine writes the answer as a record-only `answered` entry
 * (told to no one) carrying the way it chose (`play`), the numbers handed to
 * it (`numbers`, for example the pot and the stake) and which row it was
 * (`entry`, from 0).
 *
 * The words here are the studio's own (placeholders until Kirk looks): the
 * engine says the row, not this line.
 */

import type { RecordRow } from '@/components/session/recordFeed';
import type { ReadBack } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';
import { machineOf } from './machineView';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The row an ask took, as the Machine tab says it: its place in one
 * routine's own `table` rows, counted from 1. */
export interface AskRow {
  routine: string;
  row: number;
  /** The list the row is in, when a state named it (`wild`); absent for the
   * routine's own `table`. */
  list?: string;
  /** The state he was in, when it named that list. */
  state?: string;
}

/**
 * The row an ask took, from the beat's own words when it carries them
 * (rpg-toolkit#2827: `routine`, `state`, `list` and `from`, where `from` is
 * where the chosen routine's list starts among the joined rows, so the row
 * within its list is `entry − from`); the older binding-order count
 * (`askRowOf`) for a beat that does not.
 */
export function askRowOfBeat(
  readBack: ReadBack | null,
  fields: Readonly<Record<string, unknown>>
): AskRow | null {
  const entry = fields.entry;
  if (typeof entry !== 'number') return null;
  const routine = str(fields.routine);
  if (routine === '') return askRowOf(readBack, str(fields.creature), entry);
  const from = typeof fields.from === 'number' ? fields.from : 0;
  if (entry < from) return null;
  const list = str(fields.list);
  const named = list !== '' && list !== 'table';
  return {
    routine,
    row: entry - from + 1,
    ...(named ? { list, state: str(fields.state) } : {}),
  };
}

const BEHAVIOR_PLACE = /\.behaviors\[(\d+)\]$/;

/**
 * The conditions of the row an ask took, as the record's own `table` beat
 * says them (`rows[].when`, for example `["status drunk"]`): the latest
 * `table` beat of that creature before the ask, its row for the ask's
 * `entry`. An empty list is a row with no conditions; null says the record
 * holds no such beat (older than the window, or never written), so nothing
 * is claimed.
 */
export function askWhenOf(
  rows: readonly RecordRow[],
  index: number,
  fields: Readonly<Record<string, unknown>>
): string[] | null {
  const entry = fields.entry;
  if (typeof entry !== 'number') return null;
  for (let i = Math.min(index, rows.length) - 1; i >= 0; i--) {
    const f = rows[i]!.fields;
    if (
      rows[i]!.beat !== 'table' ||
      !f ||
      f.creature !== fields.creature ||
      str(f.key) !== str(fields.key) ||
      str(f.option) !== str(fields.option)
    )
      continue;
    const list = Array.isArray(f.rows) ? f.rows : [];
    const row = list.find((r) => (r as { entry?: unknown }).entry === entry) as
      | { when?: unknown }
      | undefined;
    if (!row) return null;
    return Array.isArray(row.when)
      ? row.when.filter((w): w is string => typeof w === 'string')
      : [];
  }
  return null;
}

/** The conditions short enough for a cell: `status drunk` is `drunk`,
 * `not status drunk` is `not drunk`; any other condition as the record says
 * it. Several are joined with " & ". */
export function whenShort(when: readonly string[]): string {
  return when
    .map((w) => w.replace(/^not status /, 'not ').replace(/^status /, ''))
    .join(' & ');
}

/**
 * The row's share of the draw, from the numbers the engine's draw ran on: each
 * candidate's `loaded` (its weight × its `percent`, mind/behavior `table.go`)
 * and the `of` they sum to (`answer.go`'s payload). With every percent at 100
 * the loaded numbers are the weights ×100, so it reads "weight 3 of 6"; when
 * any percent differs the draw was not by the weights alone and it says what
 * it ran on: "150 of 450 (weight 3 at 50%)". A beat with no `loaded` falls
 * back to the weights (the same thing at 100%); with no candidate set no odds
 * are claimed (null).
 */
function weightWords(fields: Readonly<Record<string, unknown>>): string | null {
  const candidates = Array.isArray(fields.candidates) ? fields.candidates : [];
  const rows = candidates.flatMap((c) => {
    const x = c as {
      entry?: unknown;
      weight?: unknown;
      loaded?: unknown;
      percent?: unknown;
    };
    return typeof x.entry === 'number' && typeof x.weight === 'number'
      ? [
          {
            entry: x.entry,
            weight: x.weight,
            loaded: typeof x.loaded === 'number' ? x.loaded : null,
            percent: typeof x.percent === 'number' ? x.percent : 100,
          },
        ]
      : [];
  });
  const mine = rows.find((r) => r.entry === fields.entry);
  if (!mine) return null;
  const loadedAll = rows.every((r) => r.loaded !== null);
  if (!loadedAll || rows.every((r) => r.percent === 100))
    return `weight ${mine.weight} of ${rows.reduce((sum, r) => sum + r.weight, 0)}`;
  const of =
    typeof fields.of === 'number'
      ? fields.of
      : rows.reduce((sum, r) => sum + r.loaded!, 0);
  return `${mine.loaded} of ${of} (weight ${mine.weight} at ${mine.percent}%)`;
}

/**
 * Which routine's row an ask's `entry` is. The beat counts the creature's
 * `table` rows joined across every routine it is bound to, in binding
 * order; the Machine tab numbers each routine's own rows from 1. The binding
 * order is the read-back's: each `creature.routine` statement says the
 * routine it uses (`{routine, <id>, uses}`) and its place in the file
 * (`...monsterBindings.<id>.behaviors[N]`). When any of that is missing, a
 * routine is bound twice, or the entry is past the rows, this says nothing
 * rather than guess (null).
 */
export function askRowOf(
  readBack: ReadBack | null,
  creature: string,
  entry: number
): AskRow | null {
  if (!readBack || !Number.isInteger(entry) || entry < 0) return null;
  const bound: { index: number; routine: string }[] = [];
  for (const section of readBack.sections)
    for (const group of section.groups)
      for (const st of group.statements) {
        if (st.kind !== 'creature.routine' || st.about?.id !== creature)
          continue;
        const routine = st.connects.find(
          (c) => c.kind === 'routine' && c.role === 'uses'
        )?.id;
        const place = BEHAVIOR_PLACE.exec(st.path);
        if (!routine || !place) return null;
        bound.push({ index: Number(place[1]), routine });
      }
  bound.sort((a, b) => a.index - b.index);
  if (new Set(bound.map((b) => b.routine)).size !== bound.length) return null;
  let before = 0;
  for (const { routine } of bound) {
    const view = machineOf(readBack, routine);
    if (!view) return null;
    const rows = view.tableRows.filter((r) => r.key === 'table').length;
    if (entry < before + rows) return { routine, row: entry - before + 1 };
    before += rows;
  }
  return null;
}

/** Whether an `answered` entry's fields are a table's ask: it names the way
 * it played. A `time` pick (a hold, a walk) names none. */
export function isTableAsk(fields: Readonly<Record<string, unknown>>): boolean {
  return str(fields.key) === 'table' && str(fields.play) !== '';
}

/** The numbers handed to the guard, in the order they were handed:
 * "pot 60, stake 20". */
function numbersWords(fields: Readonly<Record<string, unknown>>): string {
  const numbers = Array.isArray(fields.numbers) ? fields.numbers : [];
  return numbers
    .flatMap((n) => {
      const entry = n as { name?: unknown; value?: unknown };
      return typeof entry.name === 'string' && typeof entry.value === 'number'
        ? [`${entry.name} ${entry.value}`]
        : [];
    })
    .join(', ');
}

/** What happened, as two lines: the headline names the way, the detail the
 * numbers handed, which row it was, and that it is the record's alone. */
export function tableAskWords(
  fields: Readonly<Record<string, unknown>>,
  row: AskRow | null = null,
  when: readonly string[] | null = null,
  /** The engine's sentence for the way, when the read-back has one. */
  wayDoes: string | null = null
): {
  headline: string;
  detail: string;
} {
  const entry = fields.entry;
  const numbers = numbersWords(fields);
  // With the routine's own numbering the row reads as the Machine tab says
  // it; without it, no claim about that numbering is made.
  const place =
    typeof entry !== 'number'
      ? ''
      : row
        ? row.list
          ? `row ${row.row} of \`${row.list}\`${row.state ? ` (state \`${row.state}\`)` : ''} of \`${row.routine}\``
          : `row ${row.row} of \`${row.routine}\``
        : `answer ${entry + 1} of its table rows`;
  return {
    headline: `asked how it plays → ${str(fields.play)}`,
    detail: [
      numbers,
      place,
      when && when.length > 0 ? `when ${when.join(' and ')}` : '',
      weightWords(fields) ?? '',
      wayDoes ?? '',
      'record only',
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

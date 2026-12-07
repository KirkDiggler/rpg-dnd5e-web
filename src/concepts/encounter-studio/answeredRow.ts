/**
 * A SENDER'S ROW PICK AS THE RECORD SAYS IT (rpg-project#1583, slice S8).
 *
 * When a sender (the table, today) lands a moment on a creature and his machine
 * picks a row, the record writes an `answered` beat that names the `sender`,
 * the `moment`, the `list` and the `path` of the picked row, and carries the
 * picked row's own `words`, the `numbers` he read, and each row's `held` and
 * `loaded`. The beat alone says the pick; the list's `table` beat (the same
 * creature and `key`) says each row's `from` bundle and its `when` phrases, in
 * the engine's words. Nothing here is the web's: a piece the record does not
 * carry is left out, never guessed, and no branch is made on the sender.
 *
 * A landing that was not answered is the `behavior_decision` beat's own
 * `landing{moment, result}` and its step's `reason`, said as served.
 */
import { momentWordsOf, type MachineWords } from './machineWords';

type Fields = Readonly<Record<string, unknown>>;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Fields =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Fields) : {};

/** An `answered` beat that names its sender, moment, list and the path of the
 * row it picked: a sender's pick. An older beat, or the hold row of the
 * creature's own `time` list (which carries none of these), is not one. */
export function isSenderPick(f: Fields): boolean {
  return (
    str(f.sender) !== '' &&
    str(f.moment) !== '' &&
    str(f.list) !== '' &&
    Array.isArray(f.path) &&
    f.path.length > 0 &&
    f.path.every((n) => typeof n === 'number')
  );
}

/** The `table` beats of a record by creature and list key, the list's rows
 * as the engine wrote them when it first answered from it. */
export function tableBeatsOf(
  rows: readonly { beat: string; fields?: Fields }[]
): Map<string, Fields> {
  const by = new Map<string, Fields>();
  for (const r of rows) {
    if (r.beat !== 'table' || !r.fields) continue;
    const creature = str(r.fields.creature);
    const key = str(r.fields.key);
    if (creature && key) by.set(`${creature}|${key}`, r.fields);
  }
  return by;
}

export interface SenderPick {
  /** The list it picked from. */
  list: string;
  /** "row 2": its place, in its bundle when the pick was in one. */
  row: string;
  /** What it is a row of: the bundle's name, else the list's. */
  of: string;
  /** The sentence: what it picked and why (the first line of its landing). */
  headline: string;
  /** What he read, which rows were held and how the draw went (the quieter
   * second line of its landing), each as its own piece. */
  detail: string[];
  /** Both, joined, for a plain-text reading. */
  text: string;
}

/** What the cell says of a sender's pick, from its `answered` beat and the
 * list's `table` beat. */
export function senderPickOf(
  f: Fields,
  tables: ReadonlyMap<string, Fields>,
  words: MachineWords | null
): SenderPick {
  const listName = str(f.list);
  const path = (f.path as number[]).map(Number);
  const moment = momentWordsOf(words, str(f.moment));
  const said = `${moment.label}${moment.sender ? ` (the ${moment.sender})` : ''}`;
  const table = tables.get(`${str(f.creature)}|${str(f.key)}`);
  const entry = obj(list(table?.rows)[path[0]!]);
  const nested = path.length > 1;
  const bundle = nested ? str(entry.from) : '';
  const row = nested ? path[1]! : path[0]!;
  const of = nested
    ? bundle || `entry ${path[0]! + 1} of \`${listName}\``
    : listName;
  const rowOf = nested && !bundle ? of : `\`${nested ? bundle : listName}\``;
  const where = `row ${row + 1} of ${rowOf}`;
  // The held row's own conditions, as the table beat says them.
  const pickedRow = nested ? obj(list(entry.rows)[path[1]!]) : entry;
  const when = list(pickedRow.when).filter(
    (w): w is string => typeof w === 'string' && w !== ''
  );
  const words_ = str(f.words);
  const because = when.length > 0 ? `, because ${when.join(' and ')}` : '';
  const head = `${said}: picked ${where}${words_ ? `: ${words_}` : ''}${because}`;
  const parts: string[] = [];
  const numbers = list(f.numbers).flatMap((n) => {
    const x = obj(n);
    return str(x.name) !== '' && typeof x.value === 'number'
      ? [`${str(x.name)} ${x.value}`]
      : [];
  });
  if (numbers.length > 0) parts.push(`he read: ${numbers.join(', ')}`);
  // Each row of the list or bundle he drew from: held or not, and its share.
  const level = nested ? list(obj(list(f.rows)[path[0]!]).rows) : list(f.rows);
  const rowsSaid = level.flatMap((q) => {
    const x = obj(q);
    if (typeof x.entry !== 'number' || typeof x.held !== 'boolean') return [];
    const loaded = typeof x.loaded === 'number' ? `, loaded ${x.loaded}` : '';
    return [
      `row ${x.entry + 1}: ${x.held ? 'held' : 'not held'}${x.held ? loaded : ''}`,
    ];
  });
  if (rowsSaid.length > 0) parts.push(rowsSaid.join('; '));
  if (typeof f.roll === 'number' && typeof f.of === 'number')
    parts.push(`the die drew ${f.roll} of ${f.of}`);
  return {
    list: listName,
    row: `row ${row + 1}`,
    of: nested ? bundle || listName : listName,
    headline: head,
    detail: parts,
    text: [head, ...parts].join(' · '),
  };
}

/** The results of a landing the cell does not draw: it was answered (the
 * `answered` beat says that), moved his state (the state band says it), or
 * woke no step (his state does not listen for that moment, said in the
 * Trace). Every other result, known or not, is drawn as served. */
const NOT_A_NO_ANSWER = new Set(['answered', 'stepped', 'no_step']);

export interface NoAnswer {
  result: string;
  /** Its landing's line: the moment, the result word and the engine's reason. */
  text: string;
}

/** A landing that was not answered, from its `behavior_decision` beat alone:
 * its own `landing{moment, result}` and the step's `reason`. Null for a beat
 * with no landing, or a result the cell does not draw. */
export function noAnswerOf(
  f: Fields,
  words: MachineWords | null
): NoAnswer | null {
  const landing = obj(f.landing);
  const result = str(landing.result);
  const moment = str(landing.moment);
  if (result === '' || moment === '' || NOT_A_NO_ANSWER.has(result))
    return null;
  const said = momentWordsOf(words, moment);
  const reason = str(obj(obj(list(f.outcomes)[0]).step).reason);
  return {
    result,
    text: `${said.label}${said.sender ? ` (the ${said.sender})` : ''}: no answer (${result})${reason ? `: ${reason}` : ''}`,
  };
}

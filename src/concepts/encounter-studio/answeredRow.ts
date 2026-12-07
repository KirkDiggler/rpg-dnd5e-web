/**
 * A SENDER'S ROW PICK AS THE RECORD SAYS IT (rpg-project#1583, slice S8).
 *
 * When a sender (the table, today) lands a moment on a creature and its machine
 * picks a row, the record writes an `answered` beat that names the `sender`,
 * the `moment`, the `list` and the `path` of the picked row, and carries the
 * picked row's own `words`, the `numbers` read, and each row's `held` and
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

/** One row of the list a pick was drawn from, as served. */
export interface ListRow {
  /** "row 2": its place, from 1, in its list or its bundle. */
  place: string;
  /** What the row says: the engine's own sentence for it when the read-back
   * has one, else its conditions (the table beat's `when`), and for the row
   * picked its `words` too. */
  text: string;
  /** The served conditions (`when`), as phrases. */
  needs: string[];
  /** The bundle an entry places, when it places one. */
  bundle?: string;
  /** The engine's whole sentence for an entry that places a bundle: it says
   * every row of the bundle. */
  whole?: string;
  /** The draw's own `held` for this row, when the answered beat has one. */
  held?: boolean;
  /** The draw's own `loaded` share, when the answered beat has one. */
  loaded?: number;
  /** This is the row the pick landed on. */
  picked: boolean;
  /** This entry holds the row picked (it is a bundle, and the pick is in it). */
  holdsPick: boolean;
  /** The rows of the bundle an entry places, when the table beat has them. */
  rows?: ListRow[];
}

/** The whole list a pick was drawn from. */
export interface PickedList {
  name: string;
  /** The moment label and, when served, who sent it. */
  moment: string;
  sender: string;
  /** The list's `table` beat is on this record (the engine writes it once, the
   * first time the list answers). When it is not, `rows` are only what the
   * answered beat itself serves: the entries it judged and which one it picked. */
  rowsOnRecord: boolean;
  rows: ListRow[];
}

/** A plain row said only by its sentence (the Machine tab's lists): no draw,
 * so no mark. */
export function plainRow(place: string, text: string): ListRow {
  return { place, text, needs: [], picked: false, holdsPick: false };
}

/** A row of `rows` by its served `entry` number, never by its position. */
function byEntry(rows: unknown, entry: number): Fields {
  return (
    list(rows)
      .map(obj)
      .find((r) => r.entry === entry) ?? {}
  );
}
function judgedBy(rows: unknown, entry: number): Fields | undefined {
  const found = byEntry(rows, entry);
  return found.entry === entry ? found : undefined;
}

/** The whole list a pick was drawn from: every entry of the list's `table`
 * beat in order, each with the draw's own `held` and `loaded` (the answered
 * beat's `rows`, matched by `entry`), the row the pick landed on marked, and
 * the engine's sentence for an entry when the read-back's `sentences` say it
 * (keyed by the index the statement's own path serves). The web decides nothing here: a `held` that is not served
 * is left out, never worked out from the numbers. */
export function pickedListOf(
  f: Fields,
  tables: ReadonlyMap<string, Fields>,
  words: MachineWords | null,
  sentences: ReadonlyMap<number, string> = new Map()
): PickedList {
  const path = (f.path as number[]).map(Number);
  const table = tables.get(`${str(f.creature)}|${str(f.key)}`);
  const moment = momentWordsOf(words, str(f.moment));
  const said = str(f.words);
  const needsOf = (row: Fields): string[] =>
    list(row.when).filter(
      (w): w is string => typeof w === 'string' && w !== ''
    );
  const mark = (
    row: Fields,
    judged: Fields | undefined,
    index: number
  ): Pick<ListRow, 'place' | 'needs' | 'held' | 'loaded'> => ({
    place: `row ${index + 1}`,
    needs: needsOf(row),
    ...(typeof judged?.held === 'boolean' ? { held: judged.held } : {}),
    ...(typeof judged?.loaded === 'number' ? { loaded: judged.loaded } : {}),
  });
  const conditionsText = (needs: string[]): string =>
    needs.length > 0 ? `when: ${needs.join(' and ')}` : 'no conditions';
  // The list's own rows are on the record only when its `table` beat is; else
  // what the answered beat itself serves (its rows' entry, held, loaded) is drawn.
  const onRecord = Array.isArray(table?.rows);
  const entries = list(onRecord ? table?.rows : f.rows).map(obj);
  const rows: ListRow[] = entries.map((entry, i) => {
    const at = typeof entry.entry === 'number' ? entry.entry : i;
    const judged = judgedBy(f.rows, at);
    const bundle = onRecord ? str(entry.from) : '';
    const inner = list(entry.rows).map(obj);
    const holdsPick = path.length > 1 && path[0] === at;
    const pickedHere = path.length === 1 && path[0] === at;
    const base = mark(entry, judged, at);
    const sentence = sentences.get(at) ?? '';
    const innerRows: ListRow[] | undefined =
      (bundle || !onRecord) && inner.length > 0
        ? inner.map((row, j) => {
            const k = typeof row.entry === 'number' ? row.entry : j;
            const mine = holdsPick && path[1] === k;
            const own = mark(row, judgedBy(judged?.rows, k), k);
            return {
              ...own,
              text: onRecord
                ? `${conditionsText(own.needs)}${mine && said ? ` · ${said}` : ''}`
                : mine
                  ? said
                  : '',
              picked: mine,
              holdsPick: false,
            };
          })
        : undefined;
    return {
      ...base,
      text: bundle
        ? `places the bundle ${bundle}`
        : sentence ||
          (onRecord
            ? `${conditionsText(base.needs)}${pickedHere && said ? ` · ${said}` : ''}`
            : pickedHere
              ? said
              : ''),
      ...(bundle ? { bundle } : {}),
      ...(bundle && sentence ? { whole: sentence } : {}),
      picked: pickedHere,
      holdsPick,
      ...(innerRows ? { rows: innerRows } : {}),
    };
  });
  return {
    name: str(f.list),
    moment: moment.label,
    sender: moment.sender,
    rowsOnRecord: onRecord,
    rows,
  };
}

export interface SenderPick {
  /** The list it picked from. */
  list: string;
  /** "row 2": its place, in its bundle when the pick was in one. */
  row: string;
  /** What it is a row of: the bundle's name, else the list's. */
  of: string;
  /** The sentence: what it picked, and the picked row's served conditions (the first line of its landing). */
  headline: string;
  /** The numbers read, which rows were held and how the draw went (the quieter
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
  const entry = byEntry(table?.rows, path[0]!);
  const nested = path.length > 1;
  const bundle = nested ? str(entry.from) : '';
  const row = nested ? path[1]! : path[0]!;
  const of = nested
    ? bundle || `entry ${path[0]! + 1} of ${listName}`
    : listName;
  const rowOf = nested && !bundle ? of : nested ? bundle : listName;
  const where = `row ${row + 1} of ${rowOf}`;
  // The held row's own conditions, as the table beat says them.
  const pickedRow = nested ? byEntry(entry.rows, path[1]!) : entry;
  const when = list(pickedRow.when).filter(
    (w): w is string => typeof w === 'string' && w !== ''
  );
  const words_ = str(f.words);
  const asked = when.length > 0 ? `; when: ${when.join(' and ')}` : '';
  const head = `${said}: picked ${where}${words_ ? `: ${words_}` : ''}${asked}`;
  const parts: string[] = [];
  const numbers = list(f.numbers).flatMap((n) => {
    const x = obj(n);
    return str(x.name) !== '' && typeof x.value === 'number'
      ? [`${str(x.name)} ${x.value}`]
      : [];
  });
  if (numbers.length > 0) parts.push(`numbers read: ${numbers.join(', ')}`);
  // Each row of the list or bundle he drew from: held or not, and its share.
  const level = nested ? list(byEntry(f.rows, path[0]!).rows) : list(f.rows);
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

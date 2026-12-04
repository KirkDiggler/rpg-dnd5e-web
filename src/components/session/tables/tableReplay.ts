import type { RecordRow } from '@/components/session/recordFeed';
import type { TableStepAct } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';

/** One `table_step` record entry of a column, with what the record says of it. */
export interface ColumnTableStep {
  /** The record entry's id: where the cursor goes to show the table just after it. */
  id: string;
  /** Its index in the record's rows. */
  index: number;
  /** The typed step; absent on a row from a file or a server that predates it. */
  step?: TableStepAct;
  /** Who it was told to; absent when the source carries none. */
  audience?: readonly string[];
  /** The raw row, always kept, so nothing is ever blank. */
  row: RecordRow;
}

/** The table a record entry is about: its typed step's, else the raw row's. */
export function tableIdOfRow(row: RecordRow): string {
  if (row.tableStep?.tableId) return row.tableStep.tableId;
  const raw = row.fields?.table;
  return typeof raw === 'string' ? raw : '';
}

/**
 * The table steps of rows [from, to) for one table (every table when no id is
 * given), in record order. A `table_step` entry that is not typed is kept: the
 * studio says so and shows it raw.
 */
export function tableStepsIn(
  rows: readonly RecordRow[],
  from: number,
  to: number,
  tableId?: string
): ColumnTableStep[] {
  const out: ColumnTableStep[] = [];
  for (let i = from; i < Math.min(to, rows.length); i++) {
    const row = rows[i]!;
    if (row.beat !== 'table_step') continue;
    if (tableId !== undefined && tableIdOfRow(row) !== tableId) continue;
    out.push({
      id: row.id,
      index: i,
      step: row.tableStep,
      audience: row.audience,
      row,
    });
  }
  return out;
}

/** Whether the run's record holds any typed table step: a file saved before
 * the typed steps holds none, and only saving it again can help. */
export function runHasTypedSteps(rows: readonly RecordRow[]): boolean {
  return rows.some((row) => row.beat === 'table_step' && !!row.tableStep);
}

/**
 * What an untyped table step says for itself. The record-only compare is not
 * typed by every server yet, and saving the run again cannot help that; a
 * file that predates typed steps altogether can be saved again.
 */
export function untypedWords(row: RecordRow, typedRun: boolean): string {
  if (typedRun && row.fields?.step === 'compared')
    return 'The compare is in the record only, and this server has not typed it yet.';
  const word = typeof row.fields?.step === 'string' ? row.fields.step : '';
  return `A table step${word ? ` (${word})` : ''} saved before table replay: save the run again.`;
}

/** Names as a sentence's list: "A", "A and B", "A, B and C". */
export function listNames(names: readonly string[]): string {
  return names.length <= 1
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Who an entry was told to, in words. The record holds only who it was told
 * to directly: "everyone at the table" is exactly that step's own seats, and
 * a catch that may be shared says so without naming anyone who did not see it.
 */
export function toldToWords(
  audience: readonly string[] | undefined,
  seated: readonly string[],
  name: (memberId: string) => string,
  shareable = false
): string {
  if (audience === undefined) return 'who this was told to is not in this file';
  if (audience.length === 0) return 'in the record only, told to no one';
  const told = new Set(audience);
  const seats = new Set(seated);
  if (
    seats.size > 0 &&
    told.size === seats.size &&
    [...seats].every((member) => told.has(member))
  ) {
    return 'told to everyone at the table';
  }
  const names = [...new Set(audience)].map(name);
  const list = listNames(names);
  return shareable
    ? `told to ${list}, and whoever shares with ${names.length === 1 ? list : 'them'}`
    : `told to ${list}`;
}

/** The seats of a step's own table: who "everyone at the table" is for it. */
export function seatedOf(step: TableStepAct | undefined): string[] {
  return step?.table?.seats.map((s) => s.memberId) ?? [];
}

/** Every member a step's words and drawing can name: its seats, its audience,
 * and who it is about. */
export function stepMemberIds(
  entry: Pick<ColumnTableStep, 'step' | 'audience'>
): string[] {
  const step = entry.step;
  const ids = new Set<string>(entry.audience ?? []);
  if (step) {
    for (const seat of step.table?.seats ?? []) ids.add(seat.memberId);
    for (const seat of step.table?.hand?.seats ?? []) ids.add(seat.memberId);
    for (const id of [
      step.seatMemberId,
      step.by?.id ?? '',
      step.spotterMemberId,
      step.payee === 'pot' ? '' : step.payee,
      ...step.beatenMemberIds,
      ...step.scores.map((s) => s.memberId),
    ])
      if (id) ids.add(id);
  }
  return [...ids];
}

/**
 * The names to use for one step: a name that two of its members share gets the
 * member's id after it ("Off-duty gambler (off-duty-gambler-1)"), so a line
 * can say which of them was told; a name that is unique stays plain. The
 * studio only: the play panel keeps plain names.
 */
export function namesInContext(
  names: ReadonlyMap<string, string>,
  ids: readonly string[]
): ReadonlyMap<string, string> {
  const display = (id: string): string => names.get(id) ?? id;
  const counts = new Map<string, number>();
  for (const id of ids)
    counts.set(display(id), (counts.get(display(id)) ?? 0) + 1);
  const out = new Map(names);
  for (const id of ids) {
    if ((counts.get(display(id)) ?? 0) > 1)
      out.set(id, `${display(id)} (${id})`);
  }
  return out;
}

/**
 * Whether an entry was told to fewer than every seat of its own table: to one
 * seat, to some, or to no one. An audience the file does not hold is not
 * called private.
 */
export function toldIsPrivate(
  audience: readonly string[] | undefined,
  seated: readonly string[]
): boolean {
  if (audience === undefined) return false;
  if (audience.length === 0) return true;
  const told = new Set(audience);
  return seated.length > 0 && !seated.every((member) => told.has(member));
}

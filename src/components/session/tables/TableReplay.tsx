import type { RecordRow } from '@/components/session/recordFeed';
import { authorStepLine } from './tableAuthorLine';
import { TableDice } from './TableDice';
import {
  listNames,
  namesInContext,
  runHasTypedSteps,
  seatedOf,
  stepMemberIds,
  tableStepsIn,
  toldToWords,
  untypedWords,
  type ColumnTableStep,
} from './tableReplay';
import { TableView } from './TableView';

export interface TableReplayProps {
  rows: readonly RecordRow[];
  /** The shown step's first row, the cursor, and where the step ends. */
  from: number;
  upTo: number;
  through: number;
  tableId: string;
  memberNames: ReadonlyMap<string, string>;
  /** Move the cursor to just after this record entry. */
  onSeekRecord: (id: string) => void;
}

const noToggle = (): void => {};

/** Whose eyes a step's table is drawn through, in words. */
function seenAs(
  entry: ColumnTableStep,
  name: (id: string) => string
): { viewer: string; words: string } {
  const audience = entry.audience;
  if (audience === undefined)
    return { viewer: '', words: 'as the record holds it (no audience saved)' };
  if (audience.length === 0)
    return { viewer: '', words: 'as no one saw it (in the record only)' };
  const seated = seatedOf(entry.step);
  if (seated.length > 0 && audience.length === seated.length) {
    const told = new Set(audience);
    if (seated.every((m) => told.has(m)))
      return { viewer: '', words: 'as everyone at the table saw it' };
  }
  return {
    viewer: new Set(audience).size === 1 ? audience[0]! : '',
    words: `as ${listNames([...new Set(audience)].map(name))} saw it`,
  };
}

function Raw({ row }: { row: RecordRow }) {
  return (
    <details>
      <summary>The raw record row</summary>
      <pre data-testid="table-raw-row">
        {JSON.stringify(row.fields, null, 1)}
      </pre>
    </details>
  );
}

/**
 * A game table, replayed for the author: the table as it stood at the
 * cursor, drawn through the eyes of the step's own audience, and under it the
 * column's table steps, each with who it was told to. The studio shows
 * everything, including dice under a cup and the compare. It computes
 * nothing: every number is the record's. A step it cannot draw is said so
 * with its raw row, never left blank.
 */
export function TableReplay({
  rows,
  from,
  upTo,
  through,
  tableId,
  memberNames,
  onSeekRecord,
}: TableReplayProps) {
  const typedRun = runHasTypedSteps(rows);
  const column = tableStepsIn(rows, from, through, tableId);
  // The table as the cursor has it: the last table step at or before it.
  const upToCursor = tableStepsIn(rows, 0, upTo, tableId);
  const shown = upToCursor[upToCursor.length - 1];

  return (
    <div data-testid="table-replay">
      {!shown ? (
        <p className="es-help" data-testid="table-replay-none">
          No step of this table is in the record up to here.
        </p>
      ) : !shown.step ? (
        <div data-testid="table-replay-untyped">
          <p className="es-help">
            {typedRun && shown.row.fields?.step === 'compared'
              ? untypedWords(shown.row, typedRun)
              : 'This step was saved before table replay; save the run again to see the table.'}
          </p>
          <Raw row={shown.row} />
        </div>
      ) : (
        (() => {
          const shownNames = namesInContext(memberNames, stepMemberIds(shown));
          const name = (id: string): string => shownNames.get(id) ?? id;
          const as = seenAs(shown, name);
          const table = shown.step.table;
          return (
            <>
              <p className="es-help" data-testid="table-replay-as">
                {`The table ${as.words}`}
              </p>
              {table ? (
                <TableView
                  table={table}
                  viewerMember={as.viewer}
                  memberNames={shownNames}
                  line={authorStepLine(shown.step, name)}
                  testId="table-replay-view"
                  inline
                  plainNames
                >
                  <TableDice
                    table={table}
                    viewerMember=""
                    seenBy={as.viewer}
                    readOnly
                    memberNames={shownNames}
                    selected={[]}
                    onToggle={noToggle}
                  />
                </TableView>
              ) : (
                <>
                  <p className="es-help" data-testid="table-replay-notable">
                    This step carries no table to draw.
                  </p>
                  <p>{authorStepLine(shown.step, name).headline}</p>
                </>
              )}
            </>
          );
        })()
      )}
      {column.length > 0 && (
        <ol data-testid="table-replay-steps">
          {column.map((entry) => {
            const entryNames = namesInContext(
              memberNames,
              stepMemberIds(entry)
            );
            const name = (id: string): string => entryNames.get(id) ?? id;
            const said = entry.step ? authorStepLine(entry.step, name) : null;
            const told = toldToWords(
              entry.audience,
              seatedOf(entry.step),
              name,
              entry.step?.shareable
            );
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-current={entry.id === shown?.id ? 'step' : undefined}
                  onClick={() => onSeekRecord(entry.id)}
                >
                  {said
                    ? `${said.headline}${said.detail ? ` · ${said.detail}` : ''}`
                    : untypedWords(entry.row, typedRun)}
                  {' — '}
                  {told}
                </button>
                {!entry.step && <Raw row={entry.row} />}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

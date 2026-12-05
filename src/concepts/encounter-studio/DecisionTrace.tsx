import { BehaviorTrace } from '@/components/session/combat-experience/BehaviorTrace';
import { behaviorSymbolsOf } from '@/components/session/combat-experience/behaviorSymbols';
import { symbolsOf } from '@/components/session/combat-experience/recordSymbols';
import { recordContextRows } from '@/components/session/recordBuffer';
import { formatRecordJSON } from '@/components/session/recordCapture';
import type {
  RecordFeedSnapshot,
  RecordRow,
} from '@/components/session/recordFeed';
import type { ReadBack } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';
import { useMemo, useState, type ReactNode } from 'react';
import { stopsInStep, type FollowStop } from './followGuard';
import { gameOfCreature, wayStatementOf } from './gameWays';
import type { RunWatch } from './runWatch';
import { askRowOf, askWhenOf, isTableAsk, tableAskWords } from './tableAsk';

type Evidence = Pick<FollowStop, 'step' | 'label' | 'detail' | 'through'>;
export type TraceView =
  | { mode: 'history' | 'decisions' }
  | { mode: 'evidence'; rowId: string; cursorId: string; evidence: Evidence };
/** Use the game's existing behavior inspection, including its configuration
 * and linked records. Keep raw fields available, not the first thing seen. */
function EvidenceCard({
  row,
  feed,
  evidence,
}: {
  row: RecordRow;
  feed: RecordFeedSnapshot;
  evidence: Evidence;
}) {
  const context = useMemo(() => recordContextRows(feed), [feed]);
  const records = useMemo(
    () => new Map(context.map((r) => [r.id, r])),
    [context]
  );
  const symbols = useMemo(
    () => behaviorSymbolsOf(feed.symbols ?? context),
    [feed.symbols, context]
  );
  const tables = useMemo(() => symbolsOf(context), [context]);
  return (
    <article data-record-id={row.id} aria-label="Decision evidence">
      <h4>
        {evidence.label} · step {evidence.step}
      </h4>
      <p>{evidence.detail}</p>
      <BehaviorTrace
        row={row}
        records={records}
        symbols={symbols}
        tableSymbols={tables}
      />
      <details>
        <summary>Recorded fields</summary>
        <pre>{row.fieldsUnavailable ?? formatRecordJSON(row.fields ?? {})}</pre>
      </details>
    </article>
  );
}
export function DecisionTrace({
  run,
  member,
  name,
  view,
  onView,
  readBack = null,
  children,
}: {
  /** The engine's read-back, when there is one (a table ask's row number). */
  readBack?: ReadBack | null;
  run: RunWatch;
  member: string;
  name: string;
  view: TraceView;
  onView(view: TraceView): void;
  children: ReactNode;
}) {
  const [take, setTake] = useState(25);
  const { feed } = run;
  const { mode } = view;
  const evidence =
    mode === 'evidence' &&
    view.cursorId === feed.rows[run.upTo - 1]?.id &&
    view.rowId === feed.rows[view.evidence.through - 1]?.id
      ? view.evidence
      : undefined;
  const decisions = useMemo(() => {
    if (mode !== 'decisions') return [];
    const list: { row: RecordRow; evidence: Evidence }[] = [];
    let step = 0;
    for (const [index, row] of feed.rows.entries()) {
      while (
        step + 1 < run.view.steps.length &&
        index >= run.view.steps[step]!.through
      )
        step++;
      // A table's ask of this guard is a decision too: its machine answered
      // by a row. Told to no one; the record alone holds it.
      if (
        row.beat === 'answered' &&
        row.fields &&
        row.fields.creature === member &&
        isTableAsk(row.fields)
      ) {
        const said = tableAskWords(
          row.fields,
          askRowOf(
            readBack,
            member,
            typeof row.fields.entry === 'number' ? row.fields.entry : -1
          ),
          askWhenOf(feed.rows, index, row.fields),
          wayStatementOf(
            readBack,
            typeof row.fields.play === 'string' ? row.fields.play : '',
            gameOfCreature(readBack, member)
          )
        );
        list.push({
          row,
          evidence: {
            step,
            through: index + 1,
            label: 'Table ask',
            detail: `${said.headline} · ${said.detail}`,
          },
        });
        continue;
      }
      if (row.beat !== 'behavior_decision' || row.fields?.member !== member)
        continue;
      const change = stopsInStep(
        feed.rows,
        member,
        step,
        index,
        index + 1,
        true
      )[0];
      list.push({
        row,
        evidence: change ?? {
          step,
          through: index + 1,
          label: 'Behavior decision',
          detail: `Round ${row.at}`,
        },
      });
    }
    return list.reverse();
  }, [mode, feed.rows, member, run.view.steps, readBack]);
  const row = evidence && feed.rows[evidence.through - 1];
  return (
    <section aria-label={`Trace of ${name}`} data-testid="watch-trace">
      <h4>
        {name} ·{' '}
        {mode === 'decisions'
          ? 'Decisions across the run'
          : row
            ? 'Decision evidence'
            : 'Recorded history'}
      </h4>
      <div className="es-buttons">
        <button
          type="button"
          aria-pressed={!row && mode !== 'decisions'}
          onClick={() => onView({ mode: 'history' })}
        >
          History to cursor
        </button>
        <button
          type="button"
          aria-pressed={mode === 'decisions'}
          onClick={() => onView({ mode: 'decisions' })}
        >
          All decisions
        </button>
      </div>
      {row && evidence ? (
        <EvidenceCard row={row} feed={feed} evidence={evidence} />
      ) : mode === 'decisions' ? (
        <>
          <p className="es-help">
            {decisions.length} recorded decisions across the run, newest first.
            Choose a moment to move the cursor.
          </p>
          <ol className="es-trace-decisions">
            {decisions.slice(0, take).map(({ row, evidence: e }) => (
              <li key={row.id}>
                <strong>
                  Step {e.step} · {e.label}
                </strong>
                <p>{e.detail}</p>
                <button
                  type="button"
                  onClick={() => {
                    run.seekRecord(row.id);
                    onView({
                      mode: 'evidence',
                      rowId: row.id,
                      cursorId: row.id,
                      evidence: e,
                    });
                  }}
                >
                  Go to this moment
                </button>
              </li>
            ))}
          </ol>
          {decisions.length > take && (
            <button type="button" onClick={() => setTake(take + 25)}>
              More decisions
            </button>
          )}
        </>
      ) : (
        children
      )}
    </section>
  );
}

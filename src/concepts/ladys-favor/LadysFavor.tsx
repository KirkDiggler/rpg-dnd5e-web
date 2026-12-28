import type { TableMove } from '@/api/useTableMove';
import { DieFace } from '@/components/session/tables/DieFace';
import { TablePanel } from '@/components/session/tables/TablePanel';
import { TableThrow } from '@/components/session/tables/TableThrow';
import { Crown, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import styles from './LadysFavor.module.css';
import { guards, names, recording } from './recording';

const opening = { index: 0, showing: false, picked: [] as number[] };
export function LadysFavor() {
  const [hand, setHand] = useState(opening);
  const [watch, setWatch] = useState<{ seat: string; turn: number }>();
  const [compact, setCompact] = useState(false);
  const { reply, step, answer } = useMemo(
    () => recording(hand.index, hand.showing, undefined, hand.picked),
    [hand]
  );
  const observed = useMemo(
    () => (watch ? recording(hand.index, false, watch) : undefined),
    [hand.index, watch]
  );
  const guard = guards.find((g) => g.id === watch?.seat);
  function move(move: TableMove) {
    if (watch) return;
    if (move.case === 'roll') setHand({ ...hand, showing: true });
    if (move.case === 'keep') {
      const index = reply.next?.[move.value.picks.join(',')];
      if (index === undefined)
        throw new Error('Keep is absent from the fixture capture');
      setHand({
        index,
        showing: false,
        picked: move.value.picks.map((i) => step.faces[i]),
      });
    }
  }
  // Same captured responses, but exercise the live panel's real move path.
  if (
    new URLSearchParams(window.location.search).get('panel') === '1' &&
    step.table
  ) {
    return (
      <main className={styles.panelBench} aria-label="Recorded table hand">
        <button type="button" onClick={() => setHand(opening)}>
          Reset hand
        </button>
        {reply.paid && (
          <p role="status">
            Paid: {reply.paid.map((id) => names[id]).join(' & ')}
          </p>
        )}
        <TablePanel
          table={step.table}
          answer={answer}
          viewerMember="ana"
          memberNames={new Map(Object.entries(names))}
          playing={step}
          busy={false}
          onMove={move}
        />
      </main>
    );
  }
  return (
    <main className={styles.table} aria-label="Lady's Favor">
      <header>
        <div>
          <small>Mess hall · Recorded hand</small>
          <h1>Lady’s Favor</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setWatch(undefined);
            setHand(opening);
          }}
        >
          <RotateCcw size={15} /> Reset hand
        </button>
      </header>
      <div className={styles.layout}>
        <section className={styles.board}>
          <h2>
            {watch
              ? `${names[watch.seat]} · Throw ${watch.turn + 1}`
              : 'Your hand'}
          </h2>
          <div hidden={!!watch}>
            <TableThrow
              key={answer.seq}
              step={step}
              viewer="ana"
              answer={answer}
              onMove={move}
              compact={compact || !!watch}
              onCompact={setCompact}
            />
          </div>
          {watch && guard && observed ? (
            <>
              <TableThrow
                key={`${watch.seat}/${watch.turn}`}
                step={observed.step}
                viewer="ana"
                answer={observed.answer}
                onMove={() => {}}
                compact={compact}
                onCompact={setCompact}
              />
              <div className={styles.navigation}>
                <button
                  type="button"
                  disabled={!watch.turn}
                  onClick={() => setWatch({ ...watch, turn: watch.turn - 1 })}
                >
                  Previous
                </button>
                <button type="button" onClick={() => setWatch(undefined)}>
                  Back to my hand
                </button>
                <button
                  type="button"
                  disabled={watch.turn === guard.steps.length - 1}
                  onClick={() => setWatch({ ...watch, turn: watch.turn + 1 })}
                >
                  Next throw
                </button>
              </div>
            </>
          ) : (
            reply.paid && (
              <p role="status" className={styles.result}>
                <Crown size={21} />
                {reply.paid.map((id) => names[id]).join(' & ')}{' '}
                {reply.paid.length > 1 ? 'split' : 'takes'} the pot
              </p>
            )
          )}
        </section>
        <aside>
          <div className={styles.rules}>
            <small>House rules</small>
            <h2>Lowest score wins</h2>
            <p>
              Threes count as zero. Keep at least one die each throw. Roll again
              with the rest.
            </p>
            <p>Stake 2 sp · Pot 6 sp</p>
          </div>
          <div className={styles.seat}>
            <div>
              <b>You · Ana</b>
              <strong aria-label="Your score">
                {reply.kept.length ? reply.total : '—'}
              </strong>
            </div>
            <div>
              {reply.kept.length
                ? reply.kept.map((face, i) => (
                    <DieFace face={face} key={i} size="small" sides={6} />
                  ))
                : 'No dice kept'}
            </div>
          </div>
          {guards.map((g) => {
            const last = g.steps.at(-1)!;
            return (
              <div className={styles.seat} key={g.id}>
                <div>
                  <b>{names[g.id]} · Guard</b>
                  <strong>{last.total}</strong>
                </div>
                <div>
                  {last.kept.map((face, i) => (
                    <DieFace face={face} key={i} size="small" sides={6} />
                  ))}
                  <button
                    type="button"
                    onClick={() => setWatch({ seat: g.id, turn: 0 })}
                    aria-label={`Watch ${names[g.id]}`}
                  >
                    Watch
                  </button>
                </div>
              </div>
            );
          })}
        </aside>
      </div>
    </main>
  );
}

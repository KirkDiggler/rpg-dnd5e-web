import { ShowRing, TurnPicker } from '@/components/session/tables/CupControls';
import { CupRow } from '@/components/session/tables/CupRow';
import { DieFace } from '@/components/session/tables/DieFace';
import {
  TableLook,
  type SeatCount,
} from '@/components/session/tables/tableLook';
import { TableCup, TavernBoard } from '@/components/session/tables/TavernBoard';
import s from '@/components/session/tables/TavernTable.module.css';
import { cupLayout } from '@/components/ui/dice/playground/cupLayout';
import {
  TossTray,
  type Playback,
} from '@/components/ui/dice/playground/TossTray';
import { useTrayPlayback } from '@/components/ui/dice/playground/useTrayPlayback';
import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import { formatMoney } from '@/utils/money';
import { Crown, Dices, Eye, History, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BeatBench } from './BeatBench';
import { keep, opening, snapshot, turn, type Hand } from './tavernHand';

const people: Record<string, string> = {
  ana: 'Ana',
  'guard-a': 'Bo',
  'guard-b': 'Dov',
};
const colors: Record<string, string> = {
  ana: '#277d72',
  'guard-a': '#974938',
  'guard-b': '#4e5994',
};
function Faces({
  values,
  picks,
  toggle,
}: {
  values: number[];
  picks?: number[];
  toggle?: (i: number) => void;
}) {
  return (
    <span className={s.faces}>
      {values.map((v, i) => (
        <DieFace
          key={i}
          face={v}
          sides={6}
          size={toggle ? 'large' : 'small'}
          selected={picks?.includes(i)}
          onToggle={toggle ? () => toggle(i) : undefined}
        />
      ))}
    </span>
  );
}
// Under a cup, the dice are already at rest when seen. Lifting it must
// not produce a second throw. Open rolls use the shared physics clock.
function CenterDice({
  faces,
  id,
  open,
  picks,
  toggle,
}: {
  faces: number[];
  id: string;
  open: boolean;
  picks: number[];
  toggle?: (i: number) => void;
}) {
  const { play, playback, busy, error } = useTrayPlayback();
  const [values] = useState(() => [...faces]);
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(
      () => void play({ sides: 6, count: values.length, targets: values }),
      0
    );
    return () => clearTimeout(timer);
  }, [play, open, values]);
  const resting = useMemo<Playback>(
    () =>
      cupLayout(6, values, {
        owner: people[id],
        appearance: { body: colors[id], edge: '#dfc395', ink: '#fff5d8' },
      }),
    [values, id]
  );
  const result = open && !error ? playback : resting;
  return (
    <div className={s.throw} data-open={open}>
      <ErrorBoundary fallback={<Faces values={values} />}>
        <TossTray
          tabletop
          sides={6}
          playback={result}
          empty={!result}
          selection={
            toggle && !busy && result ? { picked: picks, toggle } : undefined
          }
        />
      </ErrorBoundary>
    </div>
  );
}
const names = new Map(Object.entries(people));

export function TavernTable() {
  const query = new URLSearchParams(location.search);
  const look = query.get('look');
  return (
    <TableLook.Provider
      value={look === 'wood' || look === 'stone' ? look : 'felt'}
    >
      {query.get('panel') === '1' ? (
        <BeatBench initial={query.get('beat') === '3' ? 3 : 2} />
      ) : (
        <TavernScene />
      )}
    </TableLook.Provider>
  );
}
function TavernScene() {
  const [count, setCount] = useState<SeatCount>(4);
  const [hand, setHand] = useState<Hand>(opening);
  const [viewer, setViewer] = useState('ana');
  const [compact, setCompact] = useState(false);
  const [cup, setCup] = useState(true);
  const [beat, setBeat] = useState(2000);
  const [turning, setTurning] = useState<number>();
  const [inspect, setInspect] = useState<number>();
  const state = snapshot(hand, viewer);
  const reset = () => {
    setTurning(undefined);
    setHand(opening);
    setInspect(undefined);
    setViewer('ana');
  };
  return (
    <main className={s.room}>
      <header className={s.header}>
        <div>
          <small>Mess hall · Recorded hand</small>
          <h1>{state.table.game?.name}</h1>
        </div>
        <div className={s.options}>
          {([4, 6, 8] as const).map((n) => (
            <button
              key={n}
              aria-pressed={count === n}
              onClick={() => setCount(n)}
            >
              {n} seats
            </button>
          ))}
          <button
            onClick={() => {
              reset();
              setCup(!cup);
            }}
          >
            {cup ? 'Cup on' : 'Cup off'}
          </button>
          {cup && (
            <label>
              Beat{' '}
              <select
                className={s.beat}
                value={beat}
                disabled={hand.phase === 'cupped'}
                onChange={(e) => setBeat(Number(e.target.value))}
              >
                {[1000, 1500, 2000, 3000, 4000].map((ms) => (
                  <option key={ms} value={ms}>
                    {ms / 1000}s
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            onClick={() => {
              setInspect(undefined);
              setTurning(undefined);
              setViewer(viewer === 'ana' ? 'guard-a' : 'ana');
            }}
          >
            <Eye size={15} />
            {viewer === 'ana' ? 'Watch as Bo' : 'Play as Ana'}
          </button>
          <button onClick={() => setCompact(!compact)}>
            {compact ? 'Table' : 'Compact'}
          </button>
          <button onClick={reset} aria-label="Reset hand">
            <RotateCcw size={15} />
          </button>
        </div>
      </header>
      <TableScene
        state={state}
        count={count}
        compact={compact}
        cup={cup}
        inspect={inspect}
        onInspect={(i) => {
          setInspect(i);
          setTurning(undefined);
        }}
        turning={turning}
        setTurning={setTurning}
        onTurn={(face) => {
          if (turning !== undefined) setHand(turn(hand, turning, face));
          setTurning(undefined);
        }}
        onToggle={(i) =>
          setHand({
            ...hand,
            picks: hand.picks.includes(i)
              ? hand.picks.filter((k) => k !== i)
              : [...hand.picks, i],
          })
        }
        onRoll={() =>
          setHand({
            ...hand,
            rolledAt: Date.now(),
            beat,
            phase: cup ? 'cupped' : 'shown',
          })
        }
        onShow={() => {
          setTurning(undefined);
          setHand({ ...hand, phase: 'shown' });
        }}
        onKeep={() => setHand(keep(hand))}
      />
    </main>
  );
}
function TableScene({
  state,
  count,
  compact,
  cup,
  inspect,
  onInspect,
  onToggle,
  onRoll,
  onShow,
  onKeep,
  turning,
  setTurning,
  onTurn,
}: {
  turning?: number;
  setTurning: (i?: number) => void;
  onTurn: (face: number) => void;
  state: ReturnType<typeof snapshot>;
  count: SeatCount;
  compact: boolean;
  cup: boolean;
  inspect?: number;
  onInspect: (i?: number) => void;
  onToggle: (i: number) => void;
  onRoll: () => void;
  onShow: () => void;
  onKeep: () => void;
}) {
  const {
    table,
    seat,
    history,
    viewer,
    picks,
    canPick,
    canShow,
    controls,
    paid,
  } = state;
  const owner = viewer === seat.memberId;
  const past = inspect === undefined ? undefined : history[inspect];
  const values = past?.faces ?? seat.rolled;
  const closed = seat.underCup && !owner && !past;
  const palm = canShow && !past ? controls.turn : null;
  const toggle =
    canPick && !past
      ? onToggle
      : palm
        ? (i: number) => {
            if (palm.pieces?.includes(i))
              setTurning(turning === i ? undefined : i);
          }
        : undefined;
  const status = past
    ? `${people[past.id]} · Earlier throw`
    : paid
      ? `Paid: ${paid.map((id) => people[id]).join(' & ')}`
      : closed
        ? 'Cup down'
        : canShow
          ? palm
            ? 'Private · Tap a die to turn'
            : 'Only you can see these dice'
          : owner
            ? values.length
              ? 'Choose dice to keep'
              : 'Your roll'
            : values.length
              ? 'Ana shows'
              : 'Waiting for Ana';
  return (
    <div className={s.layout}>
      <section className={s.stage} aria-label="Table">
        <TavernBoard
          table={table}
          viewer={viewer}
          edges={count}
          compact={compact}
          names={names}
        >
          {!!values.length && (
            <CenterDice
              key={`${past ? `past-${inspect}` : 'now'}-${values.join('-')}`}
              faces={values}
              id={past?.id ?? seat.memberId}
              open={!cup && !past}
              picks={past ? [] : picks}
              toggle={toggle}
            />
          )}
          {!past && !paid && cup && (
            <TableCup
              phase={canShow ? 'peek' : values.length ? 'lifted' : 'closed'}
            />
          )}
          {!values.length &&
            (paid ? <Crown size={66} /> : !cup && <Dices size={56} />)}
        </TavernBoard>
        <div className={s.actions}>
          <strong aria-live="polite">{status}</strong>
          {!!values.length && (
            <div className={s.pickArea}>
              <Faces
                values={values}
                picks={canPick && !past ? picks : undefined}
                toggle={toggle}
              />
              {turning !== undefined && palm?.faces && (
                <TurnPicker
                  sides={table.game!.sides}
                  faces={palm.faces}
                  current={values[turning]}
                  choose={onTurn}
                  close={() => setTurning(undefined)}
                />
              )}
            </div>
          )}
          {past ? (
            <>
              {past.total !== undefined && (
                <span>
                  Kept so far <Faces values={past.kept} /> · {past.total}
                </span>
              )}
              <button onClick={() => onInspect()}>Back to hand</button>
            </>
          ) : (
            <>
              {controls.roll && <button onClick={onRoll}>Roll</button>}
              {(canShow || closed) && (
                <ShowRing
                  key={state.readyAt}
                  readyAt={state.readyAt}
                  beat={state.beat}
                  witness={closed}
                  onShow={onShow}
                />
              )}
              {canPick && !canShow && (
                <button disabled={!controls.keep} onClick={onKeep}>
                  Keep
                </button>
              )}
            </>
          )}
        </div>
      </section>
      <aside className={s.side}>
        <section aria-label="Hand history">
          <h2>
            <History size={18} />
            Hand history
          </h2>
          <div className={s.legend}>
            Held <i /> <span>▢ Kept</span> Reroll
          </div>
          <div className={s.entries}>
            {history
              .map((item, i) => (
                <button
                  key={i}
                  aria-pressed={inspect === i}
                  onClick={() => onInspect(i === inspect ? undefined : i)}
                >
                  <strong>{people[item.id]}</strong>
                  <CupRow entry={item} sides={6} />
                  <b>{item.total ?? '…'}</b>
                </button>
              ))
              .reverse()}
          </div>
        </section>
        <div className={s.rules}>
          <small>House rules · Stake {formatMoney(table.stakeCopper)}</small>
          <p>
            Lowest score wins. Threes count as zero. Keep at least one die each
            throw.
          </p>
        </div>
      </aside>
    </div>
  );
}

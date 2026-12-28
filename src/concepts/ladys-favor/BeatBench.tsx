import { TablePanel } from '@/components/session/tables/TablePanel';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { TableStepKind } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { useMemo, useState } from 'react';
import styles from './LadysFavor.module.css';
import { guards, recording } from './recording';
import { keep, opening, snapshot, turn } from './tavernHand';

const names = new Map([
  ['ana', 'Ana'],
  ['guard-a', 'Bo'],
  ['guard-b', 'Dov'],
]);
// Deliver the guards' completed cups as the ordered catch-up a seat receives.
const guardHistory = guards.flatMap((g) => {
  const cups = opening.history.filter((h) => h.id === g.id);
  return g.steps.flatMap((item, i) => {
    const { step } = recording(0, false, { seat: g.id, turn: i });
    const faces = cups[i].selected.map((index) => item.faces[index]);
    return [
      step,
      {
        ...step,
        kind: TableStepKind.KEPT,
        faces,
        kept: item.kept,
        total: item.total,
      },
    ];
  });
});
// Compare identical captured responses through the real seat controls. Only
// the fixture sets the beat. Production receives both timestamps from the API.
export function BeatBench({ initial }: { initial: number }) {
  const [seconds, setSeconds] = useState(initial);
  const [hand, setHand] = useState(opening);
  const [viewer, setViewer] = useState('ana');
  const { table, step, offers, paid } = useMemo(
    () => snapshot(hand, viewer),
    [hand, viewer]
  );
  const felt = new URLSearchParams(location.search).get('felt') === '1';
  const at = hand.rolledAt ?? 0;
  const reset = (n: number) => {
    setSeconds(n);
    setHand(opening);
    setViewer('ana');
  };
  return (
    <main className={styles.panelBench}>
      <strong>Recorded hand · Live panel controls</strong>
      <div className={styles.navigation}>
        {[2, 3].map((n) => (
          <button className="verb-btn" key={n} onClick={() => reset(n)}>
            Reset · {n}s
          </button>
        ))}
        <button
          className="verb-btn"
          onClick={() => setViewer(viewer === 'ana' ? 'guard-a' : 'ana')}
        >
          {viewer === 'ana' ? 'Watch as Bo' : 'Play as Ana'}
        </button>
      </div>
      <span>
        {seconds}s minimum · {names.get(viewer)}’s view
      </span>
      {paid && <p>Paid: {paid.map((id) => names.get(id)).join(', ')}</p>}
      <TablePanel
        tavern={felt}
        caughtUp={felt ? guardHistory : undefined}
        key={`${seconds}:${viewer}`}
        table={{ ...table, game: { ...table.game!, rollBeatSeconds: seconds } }}
        viewerMember={viewer}
        memberNames={names}
        playing={step}
        busy={false}
        rollAck={at ? { at } : null}
        answer={{
          seq: hand.index + 1,
          arrivedAt: at,
          asOf: timestampFromMs(at),
          offers,
        }}
        onShow={async () => setHand({ ...hand, phase: 'shown' })}
        onTurn={async (index, face) => setHand(turn(hand, index, face))}
        onMove={(move) => {
          if (move.case === 'roll')
            setHand({
              ...hand,
              phase: 'cupped',
              beat: seconds * 1000,
              rolledAt: Date.now(),
            });
          if (move.case === 'keep')
            setHand(keep({ ...hand, picks: move.value.picks }));
        }}
      />
    </main>
  );
}

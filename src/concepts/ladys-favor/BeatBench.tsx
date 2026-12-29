import { TablePanel } from '@/components/session/tables/TablePanel';
import { create, fromJson } from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import {
  RollSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  TableCheatSchema,
  TableMoveSend,
  TableOffersSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useMemo, useState } from 'react';
import checks from './checks.json';
import styles from './LadysFavor.module.css';
import { guards, recording } from './recording';
import { keep, opening, snapshot, turn } from './tavernHand';

// Independent WATCHED and TURNED samples from the API table-cheat-site
// acceptance harness (889fb27b). Only the roller IDs are remapped for Ana.
const watchRoll = fromJson(RollSchema, checks.watch);
const palmRoll = fromJson(RollSchema, checks.palm);
const palm = create(TableCheatSchema, {
  name: 'Palm',
  kind: 'turn',
  skill: 'sleight-of-hand',
});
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
  const [watched, setWatched] = useState(false);
  const [check, setCheck] = useState<
    'watch' | { index: number; from: number; to: number }
  >();
  const { table, step, offers, paid } = useMemo(
    () => snapshot(hand, viewer),
    [hand, viewer]
  );
  const felt = new URLSearchParams(location.search).get('felt') === '1';
  const at = hand.rolledAt ?? 0;
  const playing = useMemo(() => {
    if (!felt || viewer !== 'ana' || !check) return step;
    if (check === 'watch')
      return {
        ...step,
        faces: [],
        kind: TableStepKind.WATCHED,
        roll: watchRoll,
        total: watchRoll.total,
      };
    return {
      ...step,
      faces: [],
      kind: TableStepKind.TURNED,
      table: { ...table, cheats: [palm] },
      // TURNED discloses the check, not the name sent in the command.
      roll: palmRoll,
      total: palmRoll.total,
      fromFace: check.from,
      toFace: check.to,
      die: check.index + 1,
    };
  }, [felt, viewer, check, step, table]);
  const canWatch =
    felt &&
    viewer === 'ana' &&
    !watched &&
    hand.index === 0 &&
    hand.phase === 'ready';
  const reset = (n: number) => {
    setCheck(undefined);
    setWatched(false);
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
          onClick={() => {
            setCheck(undefined);
            setViewer(viewer === 'ana' ? 'guard-a' : 'ana');
          }}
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
        playing={playing}
        busy={false}
        rollAck={at ? { at } : null}
        answer={{
          seq: hand.index + 1,
          arrivedAt: at,
          asOf: timestampFromMs(at),
          offers: canWatch
            ? create(TableOffersSchema, {
                moves: [...offers.moves, { sends: TableMoveSend.WATCH }],
              })
            : offers,
        }}
        onShow={async () => {
          setCheck(undefined);
          setHand({ ...hand, phase: 'shown' });
        }}
        onTurn={async (index, face) => {
          const next = turn(hand, index, face);
          if (next !== hand) {
            setCheck({ index, from: step.faces[index], to: face });
            setHand(next);
          }
        }}
        onMove={(move) => {
          if (move.case === 'watch') {
            setWatched(true);
            setCheck('watch');
            return;
          }
          setCheck(undefined);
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

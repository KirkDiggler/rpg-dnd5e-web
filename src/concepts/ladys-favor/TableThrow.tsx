import type { TableMove } from '@/api/useTableMove';
import { DieFace } from '@/components/session/tables/DieFace';
import {
  controlsFromOffers,
  isOffered,
  type ViewerAnswer,
} from '@/components/session/tables/tableOffers';
import styles from '@/components/session/tables/TableTray.module.css';
import { CompactRoll } from '@/components/ui/dice/playground/CompactRoll';
import {
  TossTray,
  type Playback,
} from '@/components/ui/dice/playground/TossTray';
import { useTrayPlayback } from '@/components/ui/dice/playground/useTrayPlayback';
import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import {
  TableStepKind,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { TableMoveSend } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useEffect, useMemo, useState } from 'react';

interface Props {
  compact?: boolean;
  onCompact?: (compact: boolean) => void;
  step: TableStepAct;
  viewer: string;
  answer: ViewerAnswer;
  onMove: (move: TableMove) => void;
}
// Mount once per delivered throw. Offer changes clear tentative picks, not
// the playback clock. Confirmed dice come only from the delivered hand.
export function TableThrow({
  step,
  viewer,
  answer,
  onMove,
  compact = false,
  onCompact,
}: Props) {
  const { play, playback, busy, error, replay } = useTrayPlayback();
  const [picks, setPicks] = useState<{ seq: number; indices: number[] }>();
  const table = step.table;
  const hand = table?.hand;
  const seat = hand?.seats.find((s) => s.memberId === step.seatMemberId);
  const mine = step.seatMemberId === viewer;
  const disclosed =
    step.kind === TableStepKind.SHOWN ||
    (mine && step.kind === TableStepKind.ROLLED);
  const visible =
    disclosed &&
    (mine || !seat?.underCup) &&
    step.faces.length > 0 &&
    table?.game?.sides === 6;
  const previous = useMemo<Playback[]>(
    () =>
      seat?.kept.length
        ? [
            {
              start: 0,
              duration: 0,
              rolls: seat.kept.map((value) => ({
                sides: 6,
                value,
                frames: [],
              })),
            },
          ]
        : [],
    [seat]
  );
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(
      () =>
        void play({ sides: 6, count: step.faces.length, targets: step.faces }),
      0
    );
    return () => window.clearTimeout(timer);
  }, [step, visible, play]);
  if (!table || !seat || table.game?.sides !== 6) return null;
  if (!mine && !visible) return <p>Waiting for the roll to be shown.</p>;
  const waiting = visible && ((!playback && !error) || busy);
  const selected = picks?.seq === answer.seq ? picks.indices : [];
  const controls =
    answer.offers &&
    controlsFromOffers(table, viewer, selected, false, answer.offers);
  const canPick =
    visible &&
    !waiting &&
    mine &&
    hand?.activeMemberId === viewer &&
    answer.offers &&
    isOffered(answer.offers, TableMoveSend.KEEP) &&
    seat.rolled.length === step.faces.length &&
    seat.rolled.every((face, i) => face === step.faces[i]);
  function toggle(i: number) {
    if (!canPick || i < 0 || i >= step.faces.length) return;
    setPicks({
      seq: answer.seq,
      indices: selected.includes(i)
        ? selected.filter((n) => n !== i)
        : [...selected, i],
    });
  }
  return (
    <div className={styles.throw}>
      <div className={styles.toolbar}>
        <span>
          {waiting
            ? 'Rolling…'
            : canPick
              ? 'Pick dice in the tray or below'
              : mine
                ? seat.done
                  ? 'Hand complete'
                  : controls?.roll
                    ? 'Ready to roll'
                    : 'Waiting for the table'
                : 'Watching a shown roll'}
        </span>
        {visible && playback && (
          <button type="button" disabled={waiting} onClick={replay}>
            Replay
          </button>
        )}
        {onCompact && (
          <button type="button" onClick={() => onCompact(!compact)}>
            {compact ? '3D tray' : 'Compact'}
          </button>
        )}
      </div>
      {!compact && (
        <div className={styles.surface}>
          <ErrorBoundary
            fallback={<span>3D unavailable — use the dice below.</span>}
          >
            <TossTray
              sides={6}
              previous={previous}
              playback={visible ? playback : undefined}
              empty={!playback || !visible}
              selection={canPick ? { picked: selected, toggle } : undefined}
            />
          </ErrorBoundary>
        </div>
      )}
      <div className={styles.picker} aria-label="Dice showing">
        {waiting &&
          (compact && playback ? (
            <CompactRoll key={playback.start} playback={playback} />
          ) : (
            <span role="status">Rolling…</span>
          ))}
        {visible &&
          !waiting &&
          step.faces.map((face, i) => (
            <DieFace
              key={i}
              size="large"
              sides={6}
              face={face}
              selected={!!canPick && selected.includes(i)}
              onToggle={canPick ? () => toggle(i) : undefined}
            />
          ))}
        {!visible &&
          seat.kept.map((face, i) => (
            <DieFace key={i} size="large" sides={6} face={face} />
          ))}
        {!visible && !seat.kept.length && controls?.roll && (
          <span>Roll to begin your hand</span>
        )}
      </div>
      {mine && controls?.roll && !waiting && (
        <button
          className={styles.primary}
          type="button"
          onClick={() => onMove({ case: 'roll', value: {} })}
        >
          Roll dice
        </button>
      )}
      {canPick && (
        <button
          className={styles.primary}
          type="button"
          disabled={!controls?.keep}
          onClick={() => {
            if (controls?.keep)
              onMove({
                case: 'keep',
                value: { picks: [...selected].sort((a, b) => a - b) },
              });
          }}
        >
          Keep{selected.length ? ` · ${selected.length}` : ''}
        </button>
      )}
    </div>
  );
}

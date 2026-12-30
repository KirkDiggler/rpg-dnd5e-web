import { formatMoney } from '@/utils/money';
import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useContext, type CSSProperties, type ReactNode } from 'react';
import { DieFace } from './DieFace';
import { wordFor } from './gameWords';
import { rectangularSeat, TableLook, type SeatCount } from './tableLook';
import s from './TavernTable.module.css';

function position(i: number, n: number, r: number) {
  const angle = (i * 2 * Math.PI) / n;
  return {
    left: `${50 + Math.sin(angle) * r}%`,
    top: `${50 + Math.cos(angle) * r}%`,
  };
}
function outline(n: number) {
  const points = Array.from({ length: n }, (_, i) =>
    position(i + 0.5, n, 50 / Math.cos(Math.PI / n))
  );
  return `polygon(${points.map((p) => `${p.left} ${p.top}`).join(',')})`;
}
const accents = [
  '#277d72',
  '#974938',
  '#4e5994',
  '#955b89',
  '#b28b41',
  '#678e46',
  '#813e53',
  '#4d8099',
];
export function TavernBoard({
  table,
  viewer,
  names,
  edges,
  compact = false,
  result,
  children,
}: {
  table: GameTable;
  viewer: string;
  names: ReadonlyMap<string, string>;
  edges?: SeatCount;
  compact?: boolean;
  result?: GameTable['lastHand'];
  children?: ReactNode;
}) {
  const look = useContext(TableLook);
  const shape = { felt: 'ring', wood: 'rect', stone: 'rect' }[look];
  const { hand, seats, game } = table;
  const count = edges ?? (seats.length <= 4 ? 4 : seats.length <= 6 ? 6 : 8);
  // Physical seats, not just participants in this hand. Rotate without changing order.
  const start = Math.max(
    0,
    seats.findIndex((p) => p.memberId === viewer)
  );
  const slots = seats.map((_, i) => Math.round((i * count) / seats.length));
  return (
    <section
      aria-label={
        compact
          ? 'Table summary'
          : { felt: 'Felt table', wood: 'Wooden table', stone: 'Stone table' }[
              look
            ]
      }
      data-look={compact ? undefined : look}
      data-shape={compact ? undefined : shape}
      className={compact ? s.summary : s.board}
      style={
        shape === 'ring'
          ? ({ '--shape': outline(count) } as CSSProperties)
          : undefined
      }
    >
      {!compact && look === 'felt' && (
        <>
          <div className={s.wood} />
          <div className={s.felt} />
        </>
      )}
      {hand && (hand.potCopper > 0 || table.stakeCopper > 0) && (
        <div className={s.pot}>
          <span className={s.coins} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {wordFor(game?.words, 'pot', 'one', 'Pot', true)} ·{' '}
          {formatMoney(hand.potCopper)}
        </div>
      )}
      {Array.from({ length: count }, (_, i) => {
        const slot = slots.indexOf(i);
        if (slot < 0)
          return compact ? null : (
            <span
              key={i}
              className={s.empty}
              aria-label="Open seat"
              style={
                shape === 'ring'
                  ? position(i, count, 41)
                  : rectangularSeat(i, count)
              }
            >
              ◇
            </span>
          );
        const index = (start + slot) % seats.length;
        const { memberId: id, sittingOut } = seats[index];
        const player = (hand ?? result)?.seats.find((p) => p.memberId === id);
        const won = result?.winnerMemberIds.includes(id);
        const name = names.get(id) ?? (id === viewer ? 'You' : id);
        return (
          <div
            role="group"
            key={id}
            aria-label={name}
            className={s.seat}
            data-active={won || (id === hand?.activeMemberId && !player?.done)}
            style={
              {
                ...(compact
                  ? {}
                  : shape === 'ring'
                    ? position(i, count, 37)
                    : rectangularSeat(i, count)),
                '--seat': accents[index],
              } as CSSProperties
            }
          >
            <strong>
              {won && <span aria-label="Winner">♛</span>}
              <span title={name}>{name}</span>
              {id === viewer && name !== 'You' ? ' · You' : ''}
              <b>
                {player?.kept.length ? player.total : sittingOut ? 'Out' : '—'}
              </b>
            </strong>
            {!!player?.kept.length && (
              <span className={s.faces}>
                {player.kept.map((face, j) => (
                  <DieFace
                    key={j}
                    face={face}
                    size="small"
                    sides={game?.sides ?? 0}
                  />
                ))}
              </span>
            )}
          </div>
        );
      })}
      {!compact && (
        <div className={s.middle}>
          {result?.paid.map((p, i) => (
            <strong key={i}>
              {names.get(p.memberId) ?? p.memberId} ·{' '}
              {formatMoney(p.amountCopper)}
            </strong>
          ))}
          {children}
        </div>
      )}
    </section>
  );
}
export function TableCup({ phase }: { phase: 'peek' | 'lifted' | 'closed' }) {
  return (
    <div
      className={s.cup}
      data-phase={phase}
      role="img"
      aria-hidden={phase === 'lifted'}
      aria-label={phase === 'peek' ? 'Private peek' : 'Closed cup'}
    >
      <span>✦</span>
    </div>
  );
}

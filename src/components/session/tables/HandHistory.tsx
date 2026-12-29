import { stepActId } from '@/api/useTables';
import {
  TableStepKind as K,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { History } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CupRow } from './CupRow';
import { handKey } from './ownSeat';
import s from './TavernTable.module.css';

interface Cup {
  id: string;
  prior: number[];
  shown: number[];
  chosen: number[];
  remaining: number[];
  total?: number;
}
function release(rows: Cup[], step: TableStepAct) {
  const id = step.seatMemberId;
  if (step.kind === K.SHOWN) {
    const seat = step.table?.hand?.seats.find((x) => x.memberId === id);
    if (!seat || seat.underCup || !step.faces.length) return rows;
    return [
      ...rows,
      {
        id,
        prior: seat.kept,
        shown: step.faces,
        chosen: [],
        remaining: step.faces,
      },
    ];
  }
  if (step.kind !== K.KEPT || !step.faces.length) return rows;
  // Other seats can be interleaved. Only this seat's latest cup can settle.
  let slot = rows.length - 1;
  while (slot >= 0 && rows[slot].id !== id) slot--;
  const last = rows[slot];
  if (!last || last.total !== undefined) return rows;
  // KEPT reports faces, not positions. Remove counts from the public cup
  // without claiming which matching mesh was picked. Skip incomplete pairs.
  const remaining = [...last.shown];
  for (const face of step.faces) {
    const index = remaining.indexOf(face);
    if (index < 0) return rows;
    remaining.splice(index, 1);
  }
  if (last.prior.length + step.faces.length !== step.kept.length) return rows;
  return [
    ...rows.slice(0, slot),
    { ...last, chosen: step.faces, remaining, total: step.total },
    ...rows.slice(slot + 1),
  ];
}
interface Props {
  hand: string | null;
  playing: TableStepAct | null;
  caughtUp?: readonly TableStepAct[];
  names: ReadonlyMap<string, string>;
  sides: number;
  label: string;
}
// Mounted per viewer and hand, including its settlement. Never read raw acts
// or private ROLLED/TURNED steps, even in the roller's own history.
export function HandHistory({
  hand,
  playing,
  caughtUp,
  names,
  sides,
  label,
}: Props) {
  const seen = useRef(new Set<string | TableStepAct>());
  const [rows, setRows] = useState<Cup[]>([]);
  const [inspect, setInspect] = useState<number>();
  useEffect(() => {
    const next: TableStepAct[] = [];
    for (const step of [...(caughtUp ?? []), playing]) {
      if (
        !step ||
        !hand ||
        !step.table ||
        handKey(step.table) !== hand ||
        step.tableId !== step.table.id ||
        !(step.kind === K.KEPT || step.kind === K.SHOWN)
      )
        continue;
      const key = stepActId(step) || step;
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      next.push(step);
    }
    if (next.length) setRows((old) => next.reduce(release, old));
  }, [hand, caughtUp, playing]);
  const current = inspect === undefined ? undefined : rows[inspect];
  return (
    <section aria-label={label} className={s.side}>
      <h2>
        <History size={18} />
        {label}
      </h2>
      {!rows.length ? (
        <p>No public throws yet.</p>
      ) : (
        <div className={s.legend}>
          Held <i />
          <span>▢ Kept</span> Reroll
        </div>
      )}
      {current && (
        <div className={s.inspect} role="status">
          Shown · {current.shown.join(' · ')}
          {current.chosen.length > 0 && (
            <div>Kept · {current.chosen.join(' · ')}</div>
          )}
        </div>
      )}
      <div className={s.entries}>
        {rows
          .map((row, i) => {
            const name = names.get(row.id) ?? row.id;
            return (
              <button
                type="button"
                key={i}
                aria-pressed={inspect === i}
                onClick={() => setInspect(i === inspect ? undefined : i)}
              >
                <strong title={name}>{name}</strong>
                <CupRow
                  sides={sides}
                  entry={{
                    prior: row.prior,
                    faces: [...row.chosen, ...row.remaining],
                    selected: row.chosen.map((_, j) => j),
                  }}
                />
                <b>{row.total ?? '…'}</b>
              </button>
            );
          })
          .reverse()}
      </div>
    </section>
  );
}

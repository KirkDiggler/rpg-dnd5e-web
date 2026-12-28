import { DieFace } from '@/components/session/tables/DieFace';
import type { Entry } from './tavernHand';
import s from './TavernTable.module.css';
export function CupRow({ entry }: { entry: Entry }) {
  // Group by original position, never by value: matching dice are independent.
  const cup = entry.faces.map((face, i) => ({
    face,
    i,
    picked: entry.selected.includes(i),
  }));
  cup.sort((a, b) => Number(b.picked) - Number(a.picked));
  return (
    <span className={s.cupRow}>
      {entry.prior.map((face, i) => (
        <span key={i} aria-label="Held before this cup" className={s.prior}>
          <DieFace face={face} size="small" sides={6} />
        </span>
      ))}
      {entry.prior.length > 0 && <i aria-hidden="true" />}
      {cup.map(({ face, i, picked }) => {
        return (
          <span
            key={i}
            aria-label={picked ? 'Kept this cup' : undefined}
            className={picked ? s.chosen : undefined}
          >
            <DieFace face={face} size="small" sides={6} />
          </span>
        );
      })}
    </span>
  );
}

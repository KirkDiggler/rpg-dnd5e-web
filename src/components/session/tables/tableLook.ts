import { createContext } from 'react';

export const TableLook = createContext<'wood' | 'stone' | 'felt'>('felt');

export type SeatCount = 4 | 6 | 8;

// Walk from the near edge toward the viewer's right, matching the felt ring.
export function rectangularSeat(index: number, count: SeatCount) {
  const across = count / 2 - 1;
  const offset = (index + Math.floor((across - 1) / 2)) % count;
  const column = offset % (across + 1);
  const near = offset < across + 1;
  if (column === across) return { left: near ? '87%' : '13%', top: '50%' };
  const x = 50 + (column - (across - 1) / 2) * (across === 2 ? 42 : 30);
  return { left: `${near ? x : 100 - x}%`, top: near ? '86%' : '14%' };
}

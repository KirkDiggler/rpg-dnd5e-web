import { createContext } from 'react';

export const TableLook = createContext<'wood' | 'stone' | 'felt'>('felt');

// Walk clockwise from the viewer. Six seats share the near edge in pairs.
export function rectangularSeat(index: number, count: number) {
  const across = count / 2 - 1;
  const offset = (index + Math.floor((across - 1) / 2)) % count;
  const column = offset % (across + 1);
  const near = offset < across + 1;
  if (column === across) return { left: near ? '87%' : '13%', top: '50%' };
  const x = 50 + (column - (across - 1) / 2) * (across === 2 ? 42 : 30);
  return { left: `${near ? x : 100 - x}%`, top: near ? '86%' : '14%' };
}

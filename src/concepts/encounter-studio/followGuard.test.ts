import type { RecordRow } from '@/components/session/recordFeed';
import { expect, it } from 'vitest';
import { followStops } from './followGuard';
import { stepsOf } from './runView';

it('only lights recorded moves by the selected listener after a sound pick, not another guard or later patrol', () => {
  const row = (
    id: string,
    beat: string,
    fields: Record<string, unknown>
  ): RecordRow => ({ id, beat, at: 1n, act: 'wait:1', fields });
  const rows = [
    row('p', 'stayed', { member: 'pc' }),
    row('a', 'answered', { creature: 'g', word: 'toward', selector: 'sound' }),
    row('b', 'moved', {
      member: 'other',
      position: { x: 8, y: 4 },
      cause: 'encounter:table:toward',
    }),
    row('c', 'moved', {
      member: 'g',
      position: { x: -4, y: 12 },
      cause: 'encounter:table:toward',
    }),
    row('d', 'answered', { creature: 'g', word: 'toward', selector: 'path' }),
    row('e', 'moved', {
      member: 'g',
      position: { x: 3, y: 9 },
      cause: 'encounter:table:toward',
    }),
  ];
  const stops = followStops(rows, stepsOf(rows, 'pc'), 'g');
  expect(stops.map((s) => [s.label, s.step, s.through, s.cells])).toEqual([
    ['Followed the sound', 1, 4, [{ q: -4, r: 12 }]],
  ]);
});

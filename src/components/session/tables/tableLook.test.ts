import { expect, it } from 'vitest';
import { rectangularSeat } from './tableLook';

it.each([4, 6, 8] as const)(
  'places %i distinct seats starting near the viewer and moving right',
  (count) => {
    const seats = Array.from({ length: count }, (_, i) =>
      rectangularSeat(i, count)
    );
    expect(seats[0].top).toBe('86%');
    expect(parseFloat(seats[1].left)).toBeGreaterThan(
      parseFloat(seats[0].left)
    );
    expect(new Set(seats.map(({ left, top }) => `${left},${top}`)).size).toBe(
      count
    );
  }
);

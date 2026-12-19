import { expect, it } from 'vitest';
import { allowWorkshop } from './discoveryBridge';

it('allows the local Studio to opt in by URL without enabling bench, published builds or other hosts', () => {
  const local = new URL('http://localhost:3001/?playerId=dev&discovery=1');
  expect(allowWorkshop('development', local, false)).toBe(true);
  expect(allowWorkshop('production', local, true)).toBe(false);
  expect(allowWorkshop('bench', local, true)).toBe(false);
  expect(
    allowWorkshop(
      'development',
      new URL('https://studio.example/?discovery=1'),
      true
    )
  ).toBe(false);
  const plain = new URL('http://127.0.0.1:3211/');
  expect(allowWorkshop('development', plain, false)).toBe(false);
  expect(allowWorkshop('development', plain, true)).toBe(true);
});

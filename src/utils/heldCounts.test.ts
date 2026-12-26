import { describe, expect, it } from 'vitest';
import { heldCounts, heldCountsText, heldUses } from './heldCounts';

describe('held counts', () => {
  it('reads uses as its bare number', () => {
    expect(heldCountsText({ uses: 1 })).toBe('1');
    expect(heldCountsText({ uses: 0 })).toBe('0');
    expect(heldUses({ uses: 0 })).toBe(0);
  });

  it('reads any other key with its number, uses first then by key', () => {
    expect(heldCountsText({ charges: 3, uses: 2, ammo: 5 })).toBe(
      '2 · ammo 5 · charges 3'
    );
    expect(heldCounts({ charges: 3 })).toEqual([
      { key: 'charges', value: 3, plain: false },
    ]);
  });

  it('reads nothing for a status that keeps no count', () => {
    expect(heldCountsText({})).toBe('');
    expect(heldCountsText(undefined)).toBe('');
    expect(heldUses({})).toBeUndefined();
  });
});

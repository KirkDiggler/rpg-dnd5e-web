import { describe, expect, it } from 'vitest';
import { coordToKey } from '../hex-grid/hexMath';
import { nearSide, roomCutaway } from './roomCutaway';

const cell = (x: number, z = 0) => ({ x, y: -x - z, z });
const row = [-2, -1, 0, 1, 2].map((x) => coordToKey(cell(x)));
const seen = new Map(row.map((k) => [k, 'seen' as const]));
const front = {
  id: 'front',
  start: { x: -10, z: 1.4 },
  end: { x: 10, z: 1.4 },
};
const divider = {
  id: 'door wall',
  start: { x: 0.87, z: 1.4 },
  end: { x: 0.87, z: -3 },
};
const input = {
  walls: [front, divider],
  size: 1,
  seat: cell(0),
  state: seen,
  floor: new Set(row),
};

describe('occupied structural space', () => {
  it('does not extend the cut through remembered neighbours on known floor', () => {
    const state = new Map<string, 'seen' | 'remembered'>(seen);
    state.set(coordToKey(cell(-2)), 'remembered');
    const cut = roomCutaway({ ...input, state });
    expect(cut.get('front')!.spans[0].from).toBeCloseTo(9 - Math.sqrt(3));
  });
  it('does not use contact on the far side after walking around a short wall', () => {
    const keys = [cell(0), cell(-1), cell(-1, 1), cell(0, 1), cell(1, 1)].map(
      coordToKey
    );
    const wall = {
      id: 'stub',
      start: { x: -0.2, z: 0.75 },
      end: { x: 4, z: 0.75 },
    };
    const cut = roomCutaway({
      ...input,
      walls: [wall],
      floor: new Set(keys),
      state: new Map(keys.map((k) => [k, 'seen'])),
    });
    expect(cut.get('stub')!.spans.at(-1)!.to).toBeCloseTo(1.2);
  });
  it('stops a step that would slip through a quarter-unit joint clearance', () => {
    const seam = { ...divider, end: { x: 0.87, z: 0.25 } };
    const cut = roomCutaway({ ...input, walls: [front, seam] });
    expect(cut.get('front')!.spans.at(-1)!.to).toBeCloseTo(10.87);
  });
  it('ignores contact projected beyond either wall end', () => {
    const keys = Array.from({ length: 13 }, (_, i) => coordToKey(cell(i - 6)));
    const cut = roomCutaway({
      ...input,
      walls: [front],
      floor: new Set(keys),
      state: new Map(keys.map((k) => [k, 'seen'])),
    });
    const [span] = cut.get('front')!.spans;
    expect(span.from).toBeCloseTo(9 - 5 * Math.sqrt(3));
    expect(span.to).toBeCloseTo(11 + 5 * Math.sqrt(3));
  });
  it('does not cut across a T join into adjacent frontage or across a short seam', () => {
    const join = {
      ...divider,
      start: { x: 0.24, z: -0.25 },
      end: { x: 0.24, z: 1.15 },
    };
    const cut = roomCutaway({ ...input, walls: [front, join] });
    expect(cut.get('front')!.spans.at(-1)!.to).toBeCloseTo(10.24);
  });
  it('keeps the full wall if pathological fog fragmentation exceeds the shader budget', () => {
    const stretches = Array.from({ length: 128 }, (_, i) => ({
      from: 0.48 + i * 0.0001,
      to: 0.48005 + i * 0.0001,
      state: 'seen' as const,
    }));
    expect(
      roomCutaway({ ...input, walls: [{ ...front, stretches }] }).size
    ).toBe(0);
  });
  it('cuts the bordering part of a long front, not the next room through an open doorway', () => {
    const left = roomCutaway(input),
      right = roomCutaway({ ...input, seat: cell(1) });
    expect(left.get('front')!.spans[0]!.to).toBeLessThanOrEqual(11);
    expect(right.get('front')!.spans[0]!.from).toBeGreaterThan(10.5);
    const lookingWest = { x: -1, z: 0 };
    expect(nearSide(left.get('door wall')!, lookingWest, false)).toBe(true);
    expect(nearSide(right.get('door wall')!, lookingWest, false)).toBe(false);
  });
  it('respects seen stretches including holes and ignores remembered floor and walls', () => {
    const spans = [
      { from: 0, to: 0.4, state: 'seen' as const },
      { from: 0.4, to: 0.49, state: 'absent' as const },
      { from: 0.49, to: 1, state: 'seen' as const },
    ];
    const cut = roomCutaway({
      ...input,
      walls: [{ ...front, stretches: spans }],
    });
    expect(cut.get('front')!.spans).toMatchObject([{ to: 8 }, { from: 9.8 }]);
    expect(
      roomCutaway({
        ...input,
        walls: [
          { ...front, stretches: [{ from: 0, to: 1, state: 'remembered' }] },
        ],
      }).size
    ).toBe(0);
    expect(
      roomCutaway({
        ...input,
        state: new Map([[coordToKey(cell(0)), 'remembered']]),
      }).size
    ).toBe(0);
    expect(roomCutaway({ ...input, floor: new Set() }).size).toBe(0);
  });
  it('cannot bridge a missing floor cell or reach a parallel wall behind a partition', () => {
    const floor = new Set(row);
    floor.delete(coordToKey(cell(-1)));
    const behind = {
      id: 'second',
      start: { x: 1.7, z: 2 },
      end: { x: 1.7, z: -3 },
    };
    const cut = roomCutaway({
      ...input,
      floor,
      walls: [...input.walls, behind],
    });
    expect(cut.get('front')!.spans[0]!.from).toBeGreaterThanOrEqual(9);
    expect(cut.has('second')).toBe(false);
  });
  it('uses the live bearing independent of authored direction with a dead band at grazing angles', () => {
    const cut = roomCutaway({
      ...input,
      walls: [{ ...front, start: front.end, end: front.start }],
    }).get('front')!;
    expect(nearSide(cut, { x: 0, z: -0.3 }, false)).toBe(true);
    expect(nearSide(cut, { x: 0, z: 1 }, true)).toBe(false);
    expect(nearSide(cut, { x: 1, z: -0.06 }, false)).toBe(false);
    expect(nearSide(cut, { x: 1, z: -0.06 }, true)).toBe(true);
    expect(nearSide(cut, { x: 0, z: 0 }, true)).toBe(false);
  });
});

import { create } from '@bufbuild/protobuf';
import { GetAtlasResponseSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import {
  ActSchema,
  Family,
  PartyKind,
  Sense,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useWalkDiscovery } from './useWalkDiscovery';
import { WalkDiscovery } from './walkDiscovery';

const member = { kind: PartyKind.MEMBER, id: 'alice' };
const step = (x: number, tag = 'move:one') =>
  create(ActSchema, {
    act: tag,
    family: Family.ACT,
    body: { case: 'walk', value: { mover: member, path: [{ cell: { x } }] } },
  });
const cells = (x: number, tag = 'move:one') =>
  create(ActSchema, {
    act: tag,
    family: Family.PERCEPTION,
    body: {
      case: 'perception',
      value: {
        observer: member,
        sense: Sense.CELLS,
        cells: { regions: [{ id: 'hall', cells: [{ x }] }] },
      },
    },
  });
const hex = (x: number) => ({ x, y: -x, z: 0 });

describe('walk discovery director', () => {
  it('keeps early batches on their own landing across intervening acts and ignores stale reports', () => {
    const d = new WalkDiscovery('alice');
    d.accept(step(1));
    d.accept(create(ActSchema, { act: 'time:other' }));
    d.accept(cells(10));
    d.accept(step(2));
    d.accept(cells(20));
    d.accept(cells(21));
    d.bind(7);
    expect(d.land(6, hex(1))).toEqual([]);
    expect(d.land(7, hex(1)).map((p) => p.regions[0].cells[0].x)).toEqual([10]);
    expect(d.land(7, hex(1))).toEqual([]);
    expect(d.land(7, hex(2)).map((p) => p.regions[0].cells[0].x)).toEqual([
      20, 21,
    ]);
  });
  it('remembers a landing before the stream arrives, never borrowing a friend’s map', () => {
    const d = new WalkDiscovery('alice');
    d.bind(3);
    d.land(3, hex(1));
    d.accept(step(1));
    const friend = cells(5);
    friend.perceived = create(ActSchema, {
      perceived: { via: [{ ...member, id: 'bob' }] },
    }).perceived;
    expect(d.accept(friend)).toEqual([]);
    expect(d.accept(cells(6))).toHaveLength(1);
    expect(d.accept(cells(7, 'move:wrong'))).toEqual([]);
  });
  it('ignores a refused destination and stale sequence when a walk continues', () => {
    const d = new WalkDiscovery('alice');
    d.bind(1);
    d.accept(step(1));
    d.land(1, hex(1));
    d.accept(step(2));
    d.accept(
      create(ActSchema, {
        act: 'move:one',
        family: Family.ACT,
        body: { case: 'barred', value: { mover: member, cell: { x: 3 } } },
      })
    );
    d.accept(cells(30));
    d.bind(2);
    expect(d.land(1, hex(2))).toEqual([]);
    expect(d.land(2, hex(3))).toEqual([]);
    expect(d.land(2, hex(2))).toHaveLength(1);
  });
});

describe('scene atlas during a local Move', () => {
  const before = create(GetAtlasResponseSchema, { cells: [{ x: 0 }] });
  const fresh = create(GetAtlasResponseSchema, {
    cells: [{ x: 0 }, { x: 10 }, { x: 20 }],
  });
  it('holds a complete early snapshot, folds a late patch and rejoins the cache only on current completion', () => {
    const { result, rerender } = renderHook(
      (atlas) => useWalkDiscovery('alice', atlas, [], []),
      { initialProps: before }
    );
    const { playback } = result.current;
    act(() => playback.begin());
    rerender(fresh);
    expect(result.current.sceneAtlas).toBe(before);
    act(() => {
      playback.bind(8);
      playback.land(8, hex(1));
      playback.accept(step(1));
      playback.accept(cells(10));
      playback.accept(step(2));
      playback.accept(cells(20));
      playback.bind(9);
      playback.finish(8);
    });
    expect(result.current.sceneAtlas?.cells.map((c) => c.x)).toEqual([0, 10]);
    act(() => playback.land(9, hex(2)));
    expect(result.current.sceneAtlas?.cells.map((c) => c.x)).toEqual([
      0, 10, 20,
    ]);
    act(() => playback.finish(9));
    expect(result.current.sceneAtlas).toBe(fresh);
  });
  it.each([undefined, 1])(
    'holds across a painted prefix or empty continuing answer (%s)',
    (seq) => {
      const { result, rerender } = renderHook(
        (atlas) => useWalkDiscovery('alice', atlas, [], []),
        { initialProps: before }
      );
      const { playback } = result.current;
      act(() => {
        playback.begin(hex(2));
        playback.bind(seq, true);
      });
      rerender(fresh);
      if (seq)
        act(() => {
          playback.accept(step(1));
          playback.accept(cells(10));
          playback.land(seq, hex(1));
          playback.finish(seq);
        });
      expect(result.current.sceneAtlas?.cells.map((c) => c.x)).toEqual(
        seq ? [0, 10] : [0]
      );
      act(() => {
        playback.bind(2);
        playback.accept(step(2));
        playback.accept(cells(20));
      });
      expect(result.current.sceneAtlas?.cells.some((c) => c.x === 20)).toBe(
        false
      );
      act(() => {
        playback.land(2, hex(2));
        playback.finish(2);
      });
      expect(result.current.sceneAtlas).toBe(fresh);
    }
  );
  it('bypasses a missing continuation only while idle, never during another route', () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() =>
        useWalkDiscovery('alice', before, [], [])
      );
      const { playback } = result.current;
      act(() => {
        playback.begin(hex(3));
        playback.bind(undefined, true);
      });
      expect(result.current.departure).toBeDefined();
      act(() => {
        playback.bind(2);
        vi.runAllTimers();
      });
      expect(result.current.departure).toBeDefined();
      act(() => {
        playback.finish(2);
        vi.runAllTimers();
      });
      expect(result.current.departure).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
  it.each([false, true])(
    'keeps floor on its landing when a structural update needs a newer baseline (mixed: %s)',
    (mixed) => {
      const { result, rerender } = renderHook(
        (atlas) => useWalkDiscovery('alice', atlas, [], []),
        { initialProps: before }
      );
      const { playback } = result.current;
      const update = create(ActSchema, {
        act: 'move:one',
        family: Family.PERCEPTION,
        body: {
          case: 'perception',
          value: {
            observer: member,
            sense: Sense.CELLS,
            cells: {
              regions: mixed ? [{ id: 'hall', cells: [{ x: 10 }] }] : [],
              structuralWallOpeningsReplacements: [{ wallId: 'missing' }],
            },
          },
        },
      });
      act(() => {
        playback.begin();
        playback.bind(1);
        playback.accept(step(1));
        playback.accept(update);
      });
      rerender(fresh);
      act(() => playback.land(1, hex(1)));
      const landed = mixed ? [0, 10] : [0];
      const floor = () => result.current.sceneAtlas?.cells.map((c) => c.x);
      expect(floor()).toEqual(landed);
      act(() => {
        playback.accept(step(2));
        playback.accept(cells(20));
      });
      expect(floor()).toEqual(landed);
      act(() => playback.land(1, hex(2)));
      expect(floor()).toEqual([...landed, 20]);
      act(() => playback.finish(1));
      expect(result.current.sceneAtlas).toBe(fresh);
    }
  );
  it('drops held geometry on cancellation, and a zero-step response cannot strand a hold', () => {
    const { result, rerender } = renderHook(
      (atlas) => useWalkDiscovery('alice', atlas, [], []),
      { initialProps: before }
    );
    const { playback } = result.current;
    act(() => {
      playback.begin();
      playback.bind(1);
      playback.accept(step(1));
      playback.accept(cells(10));
    });
    rerender(fresh);
    act(() => playback.reset());
    act(() => playback.land(1, hex(1)));
    expect(result.current.sceneAtlas).toBe(fresh);
    act(() => playback.begin());
    rerender(before);
    act(() => playback.bind(undefined));
    expect(result.current.sceneAtlas).toBe(before);
  });
});

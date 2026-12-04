import { useTables } from '@/api/useTables';
import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  TableStepActSchema,
  TableStepKind,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useCoalescedSessionRefreshes,
  type SessionRefreshCallbacks,
} from '../useCoalescedSessionRefreshes';
import {
  actsChangeTableSight,
  sightKey,
  useTableListRefresh,
} from './tableListRefresh';
import { seatedTableOf, sittableGuards } from './tableState';
import { ANA, ANA_ACTIVE, BETWEEN_HANDS } from './tables.test-fixtures';

const hoisted = vi.hoisted(() => ({ listTables: vi.fn() }));
vi.mock('@/api/client', () => ({
  sessionClient: { listTables: hoisted.listTables },
}));

const ME = 'pc-onlooker';
const walk = (mover: string): Act =>
  create(ActSchema, {
    body: { case: 'walk', value: { mover: { id: mover } } },
  });
const relocate = (mover: string): Act =>
  create(ActSchema, {
    body: { case: 'relocate', value: { mover: { id: mover } } },
  });
const door = (): Act =>
  create(ActSchema, { body: { case: 'door', value: {} } });
const step = (tableId: string): Act =>
  create(ActSchema, {
    body: {
      case: 'tableStep',
      value: create(TableStepActSchema, { tableId, kind: TableStepKind.SAT }),
    },
  });

beforeEach(() => {
  hoisted.listTables.mockReset();
  hoisted.listTables.mockResolvedValue({ tables: [BETWEEN_HANDS] });
});
afterEach(() => vi.useRealTimers());

describe('actsChangeTableSight', () => {
  it('my own walk, a door, and a step for a table I do not list ask for the list', () => {
    const listed = new Set([BETWEEN_HANDS.id]);
    // Positive first: a step for a listed table asks for nothing.
    expect(actsChangeTableSight([step(BETWEEN_HANDS.id)], ME, listed)).toBe(
      false
    );
    expect(actsChangeTableSight([step('another-table')], ME, listed)).toBe(
      true
    );
    expect(actsChangeTableSight([walk(ME)], ME, listed)).toBe(true);
    expect(actsChangeTableSight([door()], ME, listed)).toBe(true);
    expect(actsChangeTableSight([relocate(ME)], ME, listed)).toBe(true);
  });

  it('another creature’s relocation asks for nothing', () => {
    expect(actsChangeTableSight([relocate('guard-1')], ME, new Set())).toBe(
      false
    );
  });

  it('another creature’s walk and a refused act ask for nothing', () => {
    const listed = new Set<string>();
    expect(actsChangeTableSight([walk('guard-1')], ME, listed)).toBe(false);
    const refused = create(ActSchema, {
      refused: true,
      body: { case: 'door', value: {} },
    });
    expect(actsChangeTableSight([refused], ME, listed)).toBe(false);
  });

  it('who is in sight reads as one stable key', () => {
    expect(sightKey(new Set(['b', 'a']))).toBe(sightKey(new Set(['a', 'b'])));
    expect(sightKey(new Set(['a']))).not.toBe(sightKey(new Set(['a', 'b'])));
  });
});

function harness(initialSight = 'a') {
  const noop = () => Promise.resolve();
  return renderHook(
    ({ sightedAs }: { sightedAs: string }) => {
      const tables = useTables('s1', ME);
      const callbacks: SessionRefreshCallbacks = {
        characterData: noop,
        turn: noop,
        afford: noop,
        view: noop,
        where: noop,
        roster: noop,
        doors: noop,
        atlas: noop,
        tables: tables.refetch,
      };
      const scheduleRefresh = useCoalescedSessionRefreshes(
        `s1\u0000${ME}`,
        callbacks
      );
      const note = useTableListRefresh({
        scheduleRefresh,
        member: ME,
        listed: tables.tables,
        sightedAs,
      });
      return { tables, note, sit: sittableGuards(tables.tables, ME) };
    },
    { initialProps: { sightedAs: initialSight } }
  );
}
const settle = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
};
const mount = async (sight = 'a') => {
  vi.useFakeTimers();
  const hook = harness(sight);
  await settle();
  return hook;
};

describe('the table list after I move (the sight ruling)', () => {
  it('a table listed at open offers Sit', async () => {
    const { result } = await mount();
    expect(result.current.sit.size).toBeGreaterThan(0);
  });

  it('starting out of sight, walking into sight offers Sit with no reload and no table step', async () => {
    hoisted.listTables.mockResolvedValue({ tables: [] });
    const { result } = await mount();
    expect(result.current.sit.size).toBe(0);
    // I walk into the mess hall: the server's list now holds the table.
    hoisted.listTables.mockResolvedValue({ tables: [BETWEEN_HANDS] });
    act(() => result.current.note([walk(ME)]));
    await settle();
    expect(result.current.sit.size).toBeGreaterThan(0);
    expect(hoisted.listTables).toHaveBeenCalledTimes(2);
  });

  it('walking out of sight takes the offer away', async () => {
    const { result } = await mount();
    expect(result.current.sit.size).toBeGreaterThan(0); // positive first
    hoisted.listTables.mockResolvedValue({ tables: [] });
    act(() => result.current.note([walk(ME)]));
    await settle();
    expect(result.current.sit.size).toBe(0);
  });

  it('a burst of moves makes one read, not many', async () => {
    const { result } = await mount();
    hoisted.listTables.mockClear();
    act(() => {
      for (let i = 0; i < 30; i++) result.current.note([walk(ME)]);
    });
    await settle();
    expect(hoisted.listTables).toHaveBeenCalledTimes(1);
  });

  it('another creature’s walk makes no read', async () => {
    const { result } = await mount();
    hoisted.listTables.mockClear();
    act(() => result.current.note([walk('guard-1'), walk('guard-2')]));
    await settle();
    expect(hoisted.listTables).not.toHaveBeenCalled();
  });

  it('a step for a table I do not list makes one read', async () => {
    hoisted.listTables.mockResolvedValue({ tables: [] });
    const { result } = await mount();
    hoisted.listTables.mockClear();
    hoisted.listTables.mockResolvedValue({ tables: [BETWEEN_HANDS] });
    act(() => result.current.note([step(BETWEEN_HANDS.id)]));
    await settle();
    expect(hoisted.listTables).toHaveBeenCalledTimes(1);
    expect(result.current.sit.size).toBeGreaterThan(0);
  });

  it('someone coming into or leaving my sight makes one read; the first render makes none', async () => {
    const { result, rerender } = await mount('a');
    expect(hoisted.listTables).toHaveBeenCalledTimes(1); // only the open
    hoisted.listTables.mockClear();
    rerender({ sightedAs: 'a\u0000guard-1' });
    await settle();
    expect(hoisted.listTables).toHaveBeenCalledTimes(1);
    rerender({ sightedAs: 'a\u0000guard-1' }); // unchanged: no read
    await settle();
    expect(hoisted.listTables).toHaveBeenCalledTimes(1);
    expect(result.current.tables.tables.length).toBe(1);
  });

  it('a seated player is unaffected: the table stays theirs across reads', async () => {
    hoisted.listTables.mockResolvedValue({ tables: [ANA_ACTIVE] });
    vi.useFakeTimers();
    const noop = () => Promise.resolve();
    const { result } = renderHook(() => {
      const tables = useTables('s1', ANA);
      const schedule = useCoalescedSessionRefreshes(`s1\u0000${ANA}`, {
        characterData: noop,
        turn: noop,
        afford: noop,
        view: noop,
        where: noop,
        roster: noop,
        doors: noop,
        atlas: noop,
        tables: tables.refetch,
      });
      const note = useTableListRefresh({
        scheduleRefresh: schedule,
        member: ANA,
        listed: tables.tables,
        sightedAs: 'a',
      });
      return { tables, note };
    });
    await settle();
    act(() => result.current.note([walk(ANA)]));
    await settle();
    expect(seatedTableOf(result.current.tables.tables, ANA)?.id).toBe(
      ANA_ACTIVE.id
    );
  });
});

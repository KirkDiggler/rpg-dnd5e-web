import {
  ANA_ACTIVE,
  BETWEEN_HANDS,
} from '@/components/session/tables/tables.test-fixtures';
import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  TableStepActSchema,
  TableStepKind,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  GameTableSchema,
  type GameTable,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({
  listTables: vi.fn(),
}));

vi.mock('./client', () => ({
  sessionClient: { listTables: hoisted.listTables },
}));

import { stepActId, TABLE_STEP_PACE_MS, useTables } from './useTables';

function stepAct(table: GameTable, refused = false): Act {
  return create(ActSchema, {
    refused,
    body: {
      case: 'tableStep',
      value: create(TableStepActSchema, {
        tableId: table.id,
        kind: TableStepKind.ROLLED,
        table,
      }),
    },
  });
}

const OTHER_BODY = create(ActSchema, {
  body: { case: 'show', value: {} },
} as never);

beforeEach(() => {
  hoisted.listTables.mockReset();
  hoisted.listTables.mockResolvedValue({ tables: [BETWEEN_HANDS] });
});
afterEach(() => {
  vi.useRealTimers();
});

async function mounted(session = 's1', member = 'pc-ana') {
  const hook = renderHook(() => useTables(session, member));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

describe('useTables', () => {
  it('lists the tables on entering with the session and member', async () => {
    const { result } = await mounted();
    expect(hoisted.listTables).toHaveBeenCalledWith({
      session: 's1',
      member: 'pc-ana',
    });
    expect(result.current.tables).toEqual([BETWEEN_HANDS]);
  });

  it('does not list without a member', async () => {
    renderHook(() => useTables('s1', ''));
    expect(hoisted.listTables).not.toHaveBeenCalled();
  });

  it('refetch replaces every table', async () => {
    const { result } = await mounted();
    hoisted.listTables.mockResolvedValue({ tables: [ANA_ACTIVE] });
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.tables).toEqual([ANA_ACTIVE]);
  });

  it('a failed read keeps the last tables and sets error', async () => {
    const { result } = await mounted();
    hoisted.listTables.mockRejectedValue(new Error('down'));
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.tables).toEqual([BETWEEN_HANDS]);
    expect(result.current.error?.message).toBe('down');
  });

  it('a catch-up run applies every table step at once and plays none', async () => {
    const { result } = await mounted();
    const second = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 9 });
    act(() => {
      result.current.acceptActs(
        [stepAct(ANA_ACTIVE), stepAct(second)],
        'catchup'
      );
    });
    expect(result.current.tables[0]).toBe(second);
    expect(result.current.playing).toBeNull();
  });

  it('a live run shows the first step now and the next after TABLE_STEP_PACE_MS', async () => {
    const { result } = await mounted();
    vi.useFakeTimers();
    const second = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 9 });
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE), stepAct(second)], 'live');
    });
    expect(result.current.tables[0]).toBe(ANA_ACTIVE);
    expect(result.current.playing?.table).toBe(ANA_ACTIVE);
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS - 1);
    });
    expect(result.current.tables[0]).toBe(ANA_ACTIVE);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.tables[0]).toBe(second);
    expect(result.current.playing?.table).toBe(second);
  });

  it('a refetch drops queued steps older than the table it read, so none rolls it back', async () => {
    const { result } = await mounted();
    vi.useFakeTimers();
    const older = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 5 });
    const fresh = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 7 });
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE), stepAct(older)], 'live');
    });
    expect(result.current.behind).toBe(true);
    hoisted.listTables.mockResolvedValue({ tables: [fresh] });
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.tables[0]).toBe(fresh);
    expect(result.current.behind).toBe(false);
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS * 3);
    });
    expect(result.current.tables[0]).toBe(fresh);
  });

  it('a step that arrives while a refetch is in flight is newer and still plays', async () => {
    const { result } = await mounted();
    vi.useFakeTimers();
    const fresh = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 7 });
    const newer = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 8 });
    let release: (v: { tables: GameTable[] }) => void = () => {};
    hoisted.listTables.mockReturnValue(new Promise((r) => (release = r)));
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.refetch();
    });
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE), stepAct(newer)], 'live');
    });
    await act(async () => {
      release({ tables: [fresh] });
      await pending;
    });
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS);
    });
    expect(result.current.tables[0]).toBe(newer);
  });

  it('is behind while steps are queued and level once the last has played', async () => {
    const { result } = await mounted();
    vi.useFakeTimers();
    const second = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 9 });
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE), stepAct(second)], 'live');
    });
    expect(result.current.behind).toBe(true);
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS);
    });
    expect(result.current.behind).toBe(false);
  });

  it('a live step that arrives while one is showing waits for the pace', async () => {
    const { result } = await mounted();
    vi.useFakeTimers();
    const second = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 9 });
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE)], 'live');
    });
    act(() => {
      vi.advanceTimersByTime(100);
      result.current.acceptActs([stepAct(second)], 'live');
    });
    expect(result.current.tables[0]).toBe(ANA_ACTIVE);
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS - 100);
    });
    expect(result.current.tables[0]).toBe(second);
  });

  it('a catch-up run keeps its steps for the lines of mine they carry, and a live run does not', async () => {
    const { result } = await mounted();
    expect(result.current.caughtUp).toEqual([]); // positive first
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE)], 'catchup');
    });
    expect(result.current.caughtUp).toHaveLength(1);
    expect(result.current.caughtUp[0]!.table).toBe(ANA_ACTIVE);
    vi.useFakeTimers();
    act(() => {
      result.current.acceptActs([stepAct(BETWEEN_HANDS)], 'live');
    });
    expect(result.current.caughtUp).toHaveLength(1);
  });

  it('a step carries the id of the act that told it, live and by catch-up', async () => {
    const { result } = await mounted();
    const withId = (id: string, table = ANA_ACTIVE) => {
      const a = stepAct(table);
      a.id = id;
      return a;
    };
    act(() => {
      result.current.acceptActs([withId('act-1')], 'catchup');
    });
    expect(stepActId(result.current.caughtUp[0]!)).toBe('act-1');
    vi.useFakeTimers();
    act(() => {
      result.current.acceptActs([withId('act-2', BETWEEN_HANDS)], 'live');
    });
    expect(stepActId(result.current.playing!)).toBe('act-2');
  });

  it('refused acts and other bodies change nothing', async () => {
    const { result } = await mounted();
    act(() => {
      result.current.acceptActs(
        [stepAct(ANA_ACTIVE, true), OTHER_BODY],
        'live'
      );
    });
    expect(result.current.tables).toEqual([BETWEEN_HANDS]);
    expect(result.current.playing).toBeNull();
  });

  it('a step for an unknown table appends it', async () => {
    const { result } = await mounted();
    const other = create(GameTableSchema, { id: 'other', name: 'Other' });
    act(() => {
      result.current.acceptActs([stepAct(other)], 'catchup');
    });
    expect(result.current.tables).toHaveLength(2);
    expect(result.current.tables[1]).toBe(other);
  });
});

describe('useTables, a table that leaves my list (the sight ruling)', () => {
  it('a read that no longer lists the table drops it, and listing it again shows the read’s state', async () => {
    const { result } = await mounted();
    expect(result.current.tables).toHaveLength(1); // positive first
    hoisted.listTables.mockResolvedValue({ tables: [] });
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.tables).toEqual([]);
    hoisted.listTables.mockResolvedValue({ tables: [ANA_ACTIVE] });
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.tables[0]).toBe(ANA_ACTIVE); // the current state, not the first read's
  });

  it('steps queued for a table that has left the list do not bring it back', async () => {
    const { result } = await mounted();
    vi.useFakeTimers();
    act(() => {
      result.current.acceptActs(
        [stepAct(ANA_ACTIVE), stepAct(BETWEEN_HANDS)],
        'live'
      );
    });
    expect(result.current.tables.length).toBeGreaterThan(0); // positive first
    hoisted.listTables.mockResolvedValue({ tables: [] }); // out of sight
    await act(async () => {
      await result.current.refetch();
    });
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS * 5);
    });
    expect(result.current.tables).toEqual([]);
    expect(result.current.behind).toBe(false);
  });
});

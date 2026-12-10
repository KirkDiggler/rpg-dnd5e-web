import {
  ANA_ACTIVE,
  BETWEEN_HANDS,
  offer,
  offers,
} from '@/components/session/tables/tables.test-fixtures';
import { create } from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { Code, ConnectError } from '@connectrpc/connect';
import {
  ActSchema,
  TableStepActSchema,
  TableStepKind,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  GameTableSchema,
  TableMoveSend,
  type GameTable,
  type TableMoveOffer,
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
});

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
    // The follow-up read answers a table that is neither the step's nor the
    // first read's, so what is on screen says which one won. It is held, so
    // the step must play before the follow-up lands.
    const later = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 9 });
    let release: (v: { tables: GameTable[] }) => void = () => {};
    let releaseFollow: (v: { tables: GameTable[] }) => void = () => {};
    hoisted.listTables
      .mockReturnValueOnce(new Promise((r) => (release = r)))
      .mockReturnValueOnce(new Promise((r) => (releaseFollow = r)));
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.refetch();
    });
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE), stepAct(newer)], 'live');
    });
    await act(async () => {
      release({ tables: [fresh] });
      await Promise.resolve();
    });
    // The first read was sent before the step: it neither replaces the table
    // the step set nor drops the step still queued behind it.
    expect(result.current.tables[0]).not.toBe(fresh);
    expect(result.current.behind).toBe(true);
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS);
    });
    expect(result.current.behind).toBe(false);
    expect(result.current.tables[0]).toBe(newer);
    await act(async () => {
      releaseFollow({ tables: [later] });
      await pending;
    });
    expect(result.current.tables[0]).toBe(later);
  });

  it('the follow-up read never chains, even when a step arrives during it', async () => {
    const { result } = await mounted();
    vi.useFakeTimers();
    const fresh = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 7 });
    const first = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 8 });
    const second = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 9 });
    let releaseFirst: (v: { tables: GameTable[] }) => void = () => {};
    let releaseFollow: (v: { tables: GameTable[] }) => void = () => {};
    hoisted.listTables.mockClear();
    hoisted.listTables
      .mockReturnValueOnce(new Promise((r) => (releaseFirst = r)))
      .mockReturnValueOnce(new Promise((r) => (releaseFollow = r)))
      .mockResolvedValue({ tables: [second] });
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.refetch();
    });
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE), stepAct(first)], 'live');
    });
    // The read lands older than the step: one follow-up goes out.
    await act(async () => {
      releaseFirst({ tables: [fresh] });
      await Promise.resolve();
    });
    expect(hoisted.listTables).toHaveBeenCalledTimes(2);
    // A step arrives while the follow-up is out, so its answer is older too.
    act(() => {
      result.current.acceptActs([stepAct(second)], 'live');
    });
    // The steps play while the follow-up is out, past the point it was sent.
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS);
    });
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS);
    });
    expect(result.current.tables[0]).toBe(second);
    await act(async () => {
      releaseFollow({ tables: [fresh] });
      await pending;
    });
    // Positive: the follow-up did run and its older answer left the step
    // standing; and it asked for nothing more.
    expect(result.current.tables[0]).toBe(second);
    expect(hoisted.listTables).toHaveBeenCalledTimes(2);
  });

  it('a second read landing during a follow-up gets a follow-up of its own', async () => {
    const { result } = await mounted();
    vi.useFakeTimers();
    const fresh = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 7 });
    const one = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 8 });
    const two = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 9 });
    const releases: Array<(v: { tables: GameTable[] }) => void> = [];
    hoisted.listTables.mockClear();
    hoisted.listTables.mockImplementation(
      () =>
        new Promise<{ tables: GameTable[] }>((r) => {
          releases.push(r);
        })
    );
    let firstDone: Promise<void> = Promise.resolve();
    let secondDone: Promise<void> = Promise.resolve();
    act(() => {
      firstDone = result.current.refetch(); // read A, sent first
    });
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE), stepAct(one)], 'live');
    });
    act(() => {
      secondDone = result.current.refetch(); // read B, sent after step one
    });
    // A lands older than the steps and asks for its follow-up (read C).
    await act(async () => {
      releases[0]!({ tables: [fresh] });
      await Promise.resolve();
    });
    expect(hoisted.listTables).toHaveBeenCalledTimes(3);
    // While C is out, steps play past the point B was sent: B is older too.
    act(() => {
      result.current.acceptActs([stepAct(two)], 'live');
    });
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS);
    });
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS);
    });
    expect(result.current.tables[0]).toBe(two);
    // B lands while C is still out. It is its own read, so it asks for a
    // follow-up of its own (read D).
    await act(async () => {
      releases[1]!({ tables: [fresh] });
      await Promise.resolve();
    });
    expect(hoisted.listTables).toHaveBeenCalledTimes(4);
    await act(async () => {
      for (const release of releases) release({ tables: [two] });
      await Promise.all([firstDone, secondDone]);
    });
    // Nothing chained beyond that: A, B, C and D.
    expect(hoisted.listTables).toHaveBeenCalledTimes(4);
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

describe('useTables, a read that is older than a step (the sight ruling)', () => {
  const unseated = create(GameTableSchema, {
    ...BETWEEN_HANDS,
    seats: BETWEEN_HANDS.seats.filter((s) => s.memberId !== 'pc-ana'),
  });
  const seated = BETWEEN_HANDS; // pc-ana holds a seat
  const sit = (table: GameTable) => stepAct(table);
  const seatedAt = (tables: readonly GameTable[]) =>
    tables.some((t) =>
      t.seats.some((s) => !s.guard && s.memberId === 'pc-ana')
    );
  const deferred = () => {
    let resolve: (v: { tables: GameTable[] }) => void = () => {};
    const promise = new Promise<{ tables: GameTable[] }>((r) => (resolve = r));
    return { promise, resolve };
  };

  it('a step applied while a read is in flight is not undone by the older read, and one more read converges', async () => {
    hoisted.listTables.mockResolvedValue({ tables: [unseated] });
    const { result } = await mounted();
    expect(seatedAt(result.current.tables)).toBe(false); // positive first
    const slow = deferred();
    hoisted.listTables.mockReturnValueOnce(slow.promise);
    hoisted.listTables.mockResolvedValue({ tables: [seated] }); // the read after
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.refetch(); // sent: I am not seated
    });
    act(() => {
      result.current.acceptActs([sit(seated)], 'live'); // my SAT, applied at once
    });
    expect(seatedAt(result.current.tables)).toBe(true);
    await act(async () => {
      slow.resolve({ tables: [unseated] }); // the older read lands
      await pending;
    });
    expect(seatedAt(result.current.tables)).toBe(true); // not unseated
    expect(hoisted.listTables).toHaveBeenCalledTimes(3); // open, the read, one more
    expect(result.current.tables[0]).toBe(seated); // converged on the later read
  });

  it('a read sent after the step does win, so a stale stepped table is corrected', async () => {
    const { result } = await mounted();
    act(() => {
      result.current.acceptActs([sit(unseated)], 'live');
    });
    const corrected = create(GameTableSchema, {
      ...BETWEEN_HANDS,
      handsPlayed: 9,
    });
    hoisted.listTables.mockResolvedValue({ tables: [corrected] });
    await act(async () => {
      await result.current.refetch(); // sent after the step
    });
    expect(result.current.tables[0]).toBe(corrected);
    expect(hoisted.listTables).toHaveBeenCalledTimes(2); // no extra read
  });

  it('a table the read drops, with no step since the read was sent, is dropped', async () => {
    const { result } = await mounted();
    act(() => {
      result.current.acceptActs([sit(seated)], 'live'); // an old step
    });
    hoisted.listTables.mockResolvedValue({ tables: [] });
    await act(async () => {
      await result.current.refetch(); // sent after it
    });
    expect(result.current.tables).toEqual([]);
  });

  it('a table a step added after the read was sent survives a read that does not list it', async () => {
    hoisted.listTables.mockResolvedValue({ tables: [] });
    const { result } = await mounted();
    const slow = deferred();
    hoisted.listTables.mockReturnValueOnce(slow.promise);
    hoisted.listTables.mockResolvedValue({ tables: [seated] });
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.refetch();
    });
    act(() => {
      result.current.acceptActs([sit(seated)], 'live');
    });
    await act(async () => {
      slow.resolve({ tables: [] });
      await pending;
    });
    expect(result.current.tables.map((t) => t.id)).toEqual([seated.id]);
  });

  it('two reads in flight: the one sent after the step wins whichever lands last', async () => {
    hoisted.listTables.mockResolvedValue({ tables: [unseated] });
    const { result } = await mounted();
    const first = deferred();
    const second = deferred();
    hoisted.listTables.mockReturnValueOnce(first.promise);
    hoisted.listTables.mockReturnValueOnce(second.promise);
    const corrected = create(GameTableSchema, {
      ...BETWEEN_HANDS,
      handsPlayed: 5,
    });
    hoisted.listTables.mockResolvedValue({ tables: [corrected] }); // the server's latest
    let p1: Promise<void> = Promise.resolve();
    let p2: Promise<void> = Promise.resolve();
    act(() => {
      p1 = result.current.refetch(); // before the step
    });
    act(() => {
      result.current.acceptActs([sit(seated)], 'live');
    });
    act(() => {
      p2 = result.current.refetch(); // after the step
    });
    await act(async () => {
      second.resolve({ tables: [corrected] });
      await p2;
    });
    expect(result.current.tables[0]).toBe(corrected);
    await act(async () => {
      first.resolve({ tables: [unseated] }); // the older read lands last
      await p1;
    });
    expect(seatedAt(result.current.tables)).toBe(true);
    expect(result.current.tables[0]).toBe(corrected); // not overwritten
  });
});

const OLD_RUN =
  'This table was saved before the table changed; start a new run to play at it.';

/** The table as a per-viewer answer carries it: with offers and the server's time. */
function answered(
  table: GameTable,
  asOfMs: number,
  ...moves: TableMoveOffer[]
) {
  return create(GameTableSchema, {
    ...table,
    offers: offers(...moves),
    asOf: timestampFromMs(asOfMs),
  });
}

describe('useTables, the viewer offers (rpg-project#1621)', () => {
  it('the list read records each table offers, as_of and when the answer arrived; absent stays absent', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(50_000);
    const withOffers = answered(
      BETWEEN_HANDS,
      1_000_000,
      offer(TableMoveSend.DEAL) as never
    );
    hoisted.listTables.mockResolvedValue({
      tables: [withOffers, create(GameTableSchema, { id: 'other' })],
    });
    const hook = renderHook(() => useTables('s1', 'pc-ana'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const mine = hook.result.current.answers.get(BETWEEN_HANDS.id);
    expect(mine?.offers?.moves.map((m) => m.sends)).toEqual([
      TableMoveSend.DEAL,
    ]);
    expect(Number(mine?.asOf?.seconds)).toBe(1000);
    expect(mine?.arrivedAt).toBe(50_000);
    const other = hook.result.current.answers.get('other');
    expect(other).toBeDefined();
    expect(other?.offers).toBeUndefined();
  });

  it('a live step replaces the table but never the offers, and its lack of offers is not "the server does not say"', async () => {
    hoisted.listTables.mockResolvedValue({
      tables: [answered(BETWEEN_HANDS, 1000, offer(TableMoveSend.DEAL))],
    });
    const { result } = await mounted();
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE)], 'live');
    });
    expect(result.current.tables[0]).toBe(ANA_ACTIVE);
    expect(
      result.current.answers.get(BETWEEN_HANDS.id)?.offers?.moves
    ).toHaveLength(1);
  });

  it('refreshOffers reads the offers only: tables and queued steps are left alone', async () => {
    const { result } = await mounted();
    vi.useFakeTimers();
    const second = create(GameTableSchema, { ...ANA_ACTIVE, handsPlayed: 9 });
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE), stepAct(second)], 'live');
    });
    hoisted.listTables.mockResolvedValue({
      tables: [answered(BETWEEN_HANDS, 2000, offer(TableMoveSend.ROLL))],
    });
    await act(async () => {
      await result.current.refreshOffers();
    });
    expect(result.current.tables[0]).toBe(ANA_ACTIVE);
    expect(result.current.behind).toBe(true);
    expect(
      result.current.answers.get(BETWEEN_HANDS.id)?.offers?.moves[0].sends
    ).toBe(TableMoveSend.ROLL);
    act(() => {
      vi.advanceTimersByTime(TABLE_STEP_PACE_MS);
    });
    expect(result.current.tables[0]).toBe(second);
  });

  it('a move answer records its offers, and an answer sent earlier never overwrites a later one', async () => {
    const { result } = await mounted();
    const first = result.current.ticket();
    const second = result.current.ticket();
    act(() => {
      result.current.noteAnswer(
        answered(BETWEEN_HANDS, 2000, offer(TableMoveSend.ROLL)),
        second
      );
      result.current.noteAnswer(
        answered(BETWEEN_HANDS, 1000, offer(TableMoveSend.DEAL)),
        first
      );
    });
    expect(
      result.current.answers.get(BETWEEN_HANDS.id)?.offers?.moves[0].sends
    ).toBe(TableMoveSend.ROLL);
  });

  it('a list that fails with the server sentence (an old run) shows that sentence and keeps working', async () => {
    hoisted.listTables.mockRejectedValue(
      new ConnectError(OLD_RUN, Code.FailedPrecondition)
    );
    const { result } = await mounted();
    expect(result.current.listRefusal).toBe(OLD_RUN);
    // Another failure is not that sentence.
    hoisted.listTables.mockRejectedValue(
      new ConnectError('down', Code.Unavailable)
    );
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.listRefusal).toBeNull();
    hoisted.listTables.mockRejectedValue(
      new ConnectError(OLD_RUN, Code.FailedPrecondition)
    );
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.listRefusal).toBe(OLD_RUN);
    hoisted.listTables.mockResolvedValue({ tables: [BETWEEN_HANDS] });
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.listRefusal).toBeNull();
    expect(result.current.tables).toEqual([BETWEEN_HANDS]);
  });
});

describe('useTables, the mark to watch the next hand (rpg-project#1668)', () => {
  const marked = (watchingNext: boolean) =>
    create(GameTableSchema, {
      ...BETWEEN_HANDS,
      offers: offers(offer(TableMoveSend.WATCH)),
      watchingNext,
    });

  it("the viewer's own read records the mark; a read without it records none", async () => {
    hoisted.listTables.mockResolvedValue({ tables: [marked(true)] });
    const { result } = await mounted();
    expect(result.current.answers.get(BETWEEN_HANDS.id)?.watchingNext).toBe(
      true
    );
    act(() => {
      result.current.acceptActs([stepAct(ANA_ACTIVE)], 'live');
    });
    // A step never takes the mark away: the answer is only the viewer's read.
    expect(result.current.answers.get(BETWEEN_HANDS.id)?.watchingNext).toBe(
      true
    );
  });

  it("a step's table never sets the mark, whatever it carries", async () => {
    hoisted.listTables.mockResolvedValue({ tables: [marked(false)] });
    const { result } = await mounted();
    expect(result.current.answers.get(BETWEEN_HANDS.id)).toBeDefined(); // positive first
    act(() => {
      result.current.acceptActs([stepAct(marked(true))], 'live');
    });
    expect(result.current.answers.get(BETWEEN_HANDS.id)?.watchingNext).toBe(
      false
    );
  });
});

describe('useTables, tables the server could not read (rpg-project#1683)', () => {
  it('the list read keeps each refused table beside the readable ones; an older server has none', async () => {
    hoisted.listTables.mockResolvedValue({
      tables: [BETWEEN_HANDS],
      refused: [{ tableId: 'old', words: 'saved before the table changed' }],
    });
    const { result } = await mounted();
    expect(result.current.tables).toHaveLength(1); // positive first
    expect(result.current.refused).toEqual([
      expect.objectContaining({
        tableId: 'old',
        words: 'saved before the table changed',
      }),
    ]);
  });

  it('an older server (no refused) reads as none', async () => {
    hoisted.listTables.mockResolvedValue({ tables: [BETWEEN_HANDS] });
    const { result } = await mounted();
    expect(result.current.tables).toHaveLength(1);
    expect(result.current.refused).toEqual([]);
  });
});

import { useTables } from '@/api/useTables';
import { create } from '@bufbuild/protobuf';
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
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actsStepATable, useStepOffersRefresh } from './tableListRefresh';
import {
  ANA,
  ANA_ACTIVE,
  BETWEEN_HANDS,
  offer,
  offers,
} from './tables.test-fixtures';

const hoisted = vi.hoisted(() => ({ listTables: vi.fn() }));
vi.mock('@/api/client', () => ({
  sessionClient: { listTables: hoisted.listTables },
}));

const step = (table = ANA_ACTIVE): Act =>
  create(ActSchema, {
    body: {
      case: 'tableStep',
      value: create(TableStepActSchema, {
        tableId: table.id,
        kind: TableStepKind.ROLLED,
        table,
      }),
    },
  });
const walk = (): Act =>
  create(ActSchema, {
    body: { case: 'walk', value: { mover: { id: ANA } } },
  });
const withOffers = (...sends: TableMoveSend[]) =>
  create(GameTableSchema, {
    ...BETWEEN_HANDS,
    offers: offers(...sends.map((s) => offer(s))),
  });

beforeEach(() => {
  hoisted.listTables.mockReset();
  hoisted.listTables.mockResolvedValue({
    tables: [withOffers(TableMoveSend.DEAL)],
  });
});
afterEach(() => vi.useRealTimers());

const settle = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
};
async function mount() {
  vi.useFakeTimers();
  const hook = renderHook(() => {
    const tables = useTables('s1', ANA);
    const note = useStepOffersRefresh(tables.refreshOffers);
    return { tables, note };
  });
  await settle();
  hoisted.listTables.mockClear();
  return hook;
}

describe('actsStepATable', () => {
  it('a step of a table is told, a walk and a refused step are not', () => {
    expect(actsStepATable([step()])).toBe(true);
    expect(actsStepATable([walk()])).toBe(false);
    const refused = step();
    refused.refused = true;
    expect(actsStepATable([refused])).toBe(false);
  });
});

describe('after a step for a table arrives the viewer’s offers are read again', () => {
  it('a step carries none, so one read after it brings the offers; the stepped table stays', async () => {
    const { result } = await mount();
    expect(
      result.current.tables.answers.get(BETWEEN_HANDS.id)?.offers?.moves[0]
        .sends
    ).toBe(TableMoveSend.DEAL); // positive first: the list read gave them
    hoisted.listTables.mockResolvedValue({
      tables: [withOffers(TableMoveSend.ROLL)],
    });
    const run = [step()];
    act(() => {
      result.current.tables.acceptActs(run, 'live');
      result.current.note(run);
    });
    // The step's own table carries no offers, and the old ones are not dropped.
    expect(result.current.tables.tables[0]).toBe(ANA_ACTIVE);
    expect(
      result.current.tables.answers.get(BETWEEN_HANDS.id)?.offers?.moves[0]
        .sends
    ).toBe(TableMoveSend.DEAL);
    await settle();
    expect(hoisted.listTables).toHaveBeenCalledTimes(1);
    expect(
      result.current.tables.answers.get(BETWEEN_HANDS.id)?.offers?.moves[0]
        .sends
    ).toBe(TableMoveSend.ROLL);
    expect(result.current.tables.tables[0]).toBe(ANA_ACTIVE);
  });

  it('a burst of steps is one read', async () => {
    const { result } = await mount();
    act(() => {
      for (let i = 0; i < 12; i++) result.current.note([step()]);
    });
    await settle();
    expect(hoisted.listTables).toHaveBeenCalledTimes(1);
  });

  it('a step that lands while a read is out gets one more read, never a loop', async () => {
    const { result } = await mount();
    let release: () => void = () => {};
    hoisted.listTables.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ tables: [withOffers(TableMoveSend.ROLL)] });
        })
    );
    act(() => result.current.note([step()]));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(hoisted.listTables).toHaveBeenCalledTimes(1);
    act(() => {
      result.current.note([step()]);
      result.current.note([step()]);
    });
    await act(async () => {
      release();
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(hoisted.listTables).toHaveBeenCalledTimes(2);
    await settle();
    expect(hoisted.listTables).toHaveBeenCalledTimes(2);
  });

  it('a read in a state with no table step makes none (a walk reads nothing here)', async () => {
    const { result } = await mount();
    act(() => result.current.note([walk()]));
    await settle();
    expect(hoisted.listTables).not.toHaveBeenCalled();
  });
});

describe('a failed re-read after a step (review of rpg-project#1621)', () => {
  const failures = (onFailed = vi.fn()) =>
    renderHook(() => {
      const tables = useTables('s1', ANA);
      const note = useStepOffersRefresh(tables.refreshOffers, { onFailed });
      return { tables, note };
    });

  it('one failure then success refreshes, with no further step', async () => {
    vi.useFakeTimers();
    const onFailed = vi.fn();
    const { result } = failures(onFailed);
    await settle();
    hoisted.listTables.mockClear();
    hoisted.listTables
      .mockRejectedValueOnce(new ConnectError('down', Code.Unavailable))
      .mockResolvedValue({ tables: [withOffers(TableMoveSend.ROLL)] });
    act(() => result.current.note([step()]));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(hoisted.listTables).toHaveBeenCalledTimes(2);
    expect(
      result.current.tables.answers.get(BETWEEN_HANDS.id)?.offers?.moves[0]
        .sends
    ).toBe(TableMoveSend.ROLL);
    expect(onFailed).not.toHaveBeenCalledWith(true);
  });

  it('failures past the bound say so, are not the old-run sentence, and the retry control reads again', async () => {
    vi.useFakeTimers();
    const onFailed = vi.fn();
    const { result } = failures(onFailed);
    await settle();
    hoisted.listTables.mockClear();
    hoisted.listTables.mockRejectedValue(
      new ConnectError('down', Code.Unavailable)
    );
    act(() => result.current.note([step()]));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    const attempts = hoisted.listTables.mock.calls.length;
    expect(attempts).toBeGreaterThan(1);
    expect(attempts).toBeLessThan(8); // bounded
    expect(onFailed).toHaveBeenLastCalledWith(true);
    expect(result.current.tables.listRefusal).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(hoisted.listTables).toHaveBeenCalledTimes(attempts); // no loop
    hoisted.listTables.mockResolvedValue({
      tables: [withOffers(TableMoveSend.ROLL)],
    });
    await act(async () => {
      result.current.note.retry();
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(onFailed).toHaveBeenLastCalledWith(false);
    expect(
      result.current.tables.answers.get(BETWEEN_HANDS.id)?.offers?.moves[0]
        .sends
    ).toBe(TableMoveSend.ROLL);
  });
});

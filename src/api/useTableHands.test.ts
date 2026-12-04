import {
  ANA_ACTIVE,
  BETWEEN_HANDS,
  RESULT_ANA_WINS,
  RESULT_BO_WINS,
} from '@/components/session/tables/tables.test-fixtures';
import { create } from '@bufbuild/protobuf';
import { GameTableSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({ listTables: vi.fn() }));
vi.mock('./client', () => ({
  sessionClient: { listTables: hoisted.listTables },
}));

import { useTableHands } from './useTableHands';
import { useTables } from './useTables';

const withPast = create(GameTableSchema, {
  ...BETWEEN_HANDS,
  lastHand: RESULT_ANA_WINS,
  pastHands: [RESULT_ANA_WINS, RESULT_BO_WINS],
});

beforeEach(() => {
  hoisted.listTables.mockReset();
  hoisted.listTables.mockResolvedValue({ tables: [withPast] });
});

describe('useTableHands', () => {
  it("read keeps each table's past hands and nothing else", async () => {
    const { result } = renderHook(() => useTableHands('s1', 'pc-ana'));
    expect(result.current.hands(withPast.id)).toBeNull();
    await act(async () => {
      await result.current.read();
    });
    expect(hoisted.listTables).toHaveBeenCalledWith({
      session: 's1',
      member: 'pc-ana',
    });
    expect(result.current.hands(withPast.id)).toEqual([
      RESULT_ANA_WINS,
      RESULT_BO_WINS,
    ]);
    expect(result.current.hands('no-such-table')).toBeNull();
  });

  it('a step does not erase the hands read', async () => {
    hoisted.listTables.mockResolvedValue({ tables: [withPast] });
    const hands = renderHook(() => useTableHands('s1', 'pc-ana'));
    const tables = renderHook(() => useTables('s1', 'pc-ana'));
    await act(async () => {
      await hands.result.current.read();
    });
    act(() => {
      tables.result.current.acceptActs([], 'live');
    });
    expect(hands.result.current.hands(withPast.id)).toHaveLength(2);
  });

  it('past hands are read from a read, never from a step table', async () => {
    // A step's table carries no pastHands; had a step fed this hook it would
    // read an empty list. The hook only ever reads ListTables.
    hoisted.listTables.mockResolvedValue({
      tables: [create(GameTableSchema, { ...ANA_ACTIVE, pastHands: [] })],
    });
    const { result } = renderHook(() => useTableHands('s1', 'pc-ana'));
    await act(async () => {
      await result.current.read();
    });
    expect(result.current.hands(ANA_ACTIVE.id)).toEqual([]);
    expect(hoisted.listTables).toHaveBeenCalledTimes(1);
  });

  it('a failed read reports the error and drops the old list', async () => {
    const { result } = renderHook(() => useTableHands('s1', 'pc-ana'));
    await act(async () => {
      await result.current.read();
    });
    hoisted.listTables.mockRejectedValue(new Error('boom'));
    await act(async () => {
      await result.current.read();
    });
    expect(result.current.error?.message).toBe('boom');
    expect(result.current.hands(withPast.id)).toBeNull();
  });
});

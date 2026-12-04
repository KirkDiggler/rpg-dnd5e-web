import type { TableMoveResponse } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({
  tableMoveFn: vi.fn<() => Promise<TableMoveResponse>>(),
}));

vi.mock('./client', () => ({
  sessionClient: {
    tableMove: hoisted.tableMoveFn,
  },
}));

// Import AFTER vi.mock so the mock is applied
import { useTableMove } from './useTableMove';

const PARAMS = {
  session: 'enc-1',
  member: 'pc-ana',
  tableId: 'mess-hall-table',
  move: { case: 'keep' as const, value: { picks: [1, 3] } },
};

beforeEach(() => {
  hoisted.tableMoveFn.mockReset();
});

describe('useTableMove', () => {
  it('calls sessionClient.tableMove with the session, member, table and move', async () => {
    hoisted.tableMoveFn.mockResolvedValue({} as TableMoveResponse);
    const { result } = renderHook(() => useTableMove());
    await act(async () => {
      await result.current.tableMove(PARAMS);
    });
    expect(hoisted.tableMoveFn).toHaveBeenCalledOnce();
    expect(hoisted.tableMoveFn).toHaveBeenCalledWith(PARAMS, undefined);
  });

  it('passes a call timeout on to the transport', async () => {
    const { result } = renderHook(() => useTableMove());
    await act(async () => {
      await result.current.tableMove(PARAMS, { timeoutMs: 5000 });
    });
    expect(hoisted.tableMoveFn).toHaveBeenCalledWith(PARAMS, {
      timeoutMs: 5000,
    });
  });

  it('sets loading while in flight and clears it after', async () => {
    let resolveRpc!: (v: TableMoveResponse) => void;
    hoisted.tableMoveFn.mockReturnValue(
      new Promise<TableMoveResponse>((resolve) => (resolveRpc = resolve))
    );
    const { result } = renderHook(() => useTableMove());
    expect(result.current.loading).toBe(false);
    act(() => {
      void result.current.tableMove(PARAMS);
    });
    await waitFor(() => expect(result.current.loading).toBe(true));
    act(() => resolveRpc({} as TableMoveResponse));
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it('sets error and rethrows on failure, then clears it on the next call', async () => {
    const rpcError = new Error('not your turn');
    hoisted.tableMoveFn
      .mockRejectedValueOnce(rpcError)
      .mockResolvedValue({} as TableMoveResponse);
    const { result } = renderHook(() => useTableMove());
    await act(async () => {
      await expect(result.current.tableMove(PARAMS)).rejects.toThrow(
        'not your turn'
      );
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe(rpcError);
    await act(async () => {
      await result.current.tableMove(PARAMS);
    });
    expect(result.current.error).toBeNull();
  });

  it('returns the response whole, table and reports included', async () => {
    const response = {
      table: { id: 'mess-hall-table' },
      saved: { ok: true },
      delivery: { sent: 2 },
    } as unknown as TableMoveResponse;
    hoisted.tableMoveFn.mockResolvedValue(response);
    const { result } = renderHook(() => useTableMove());
    let got: TableMoveResponse | undefined;
    await act(async () => {
      got = await result.current.tableMove(PARAMS);
    });
    expect(got).toBe(response);
  });
});

import type { GetViewResponse } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({
  getViewFn: vi.fn<() => Promise<GetViewResponse>>(),
}));

vi.mock('./client', () => ({
  sessionClient: {
    getView: hoisted.getViewFn,
  },
}));

// Import AFTER vi.mock so the mock is applied
import { useSessionView } from './useSessionView';

beforeEach(() => {
  hoisted.getViewFn.mockReset();
});

describe('useSessionView', () => {
  it('does not call GetView on mount — the caller owns every fetch via refetch', () => {
    const { result } = renderHook(() => useSessionView('enc-1', 'char-1'));
    expect(hoisted.getViewFn).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
    expect(result.current.sightings).toEqual([]);
  });

  it('refetch is a no-op while session or member is empty', async () => {
    const { result: noSession } = renderHook(() =>
      useSessionView('', 'char-1')
    );
    const { result: noMember } = renderHook(() => useSessionView('enc-1', ''));
    await act(async () => {
      await noSession.current.refetch();
      await noMember.current.refetch();
    });
    expect(hoisted.getViewFn).not.toHaveBeenCalled();
    expect(noSession.current.loading).toBe(false);
    expect(noMember.current.loading).toBe(false);
    expect(noSession.current.sightings).toEqual([]);
  });

  it('refetch calls GetView for the given session/member and stores the sightings', async () => {
    hoisted.getViewFn.mockResolvedValue({
      sightings: [{ subject: 'skeleton-1' }],
    } as unknown as GetViewResponse);

    const { result } = renderHook(() => useSessionView('enc-1', 'char-1'));
    await act(async () => {
      await result.current.refetch();
    });

    expect(hoisted.getViewFn).toHaveBeenCalledTimes(1);
    expect(hoisted.getViewFn).toHaveBeenCalledWith({
      session: 'enc-1',
      member: 'char-1',
    });
    expect(result.current.sightings).toEqual([{ subject: 'skeleton-1' }]);
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('a response with no sightings resolves to an empty array, not an error', async () => {
    hoisted.getViewFn.mockResolvedValue({
      sightings: [],
    } as unknown as GetViewResponse);

    const { result } = renderHook(() => useSessionView('enc-1', 'char-1'));
    await act(async () => {
      await result.current.refetch();
    });

    expect(result.current.sightings).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('sets error on RPC failure, loading=false, sightings clears to empty', async () => {
    const rpcError = new Error('transport error');
    hoisted.getViewFn.mockRejectedValue(rpcError);

    const { result } = renderHook(() => useSessionView('enc-1', 'char-1'));
    await act(async () => {
      await result.current.refetch();
    });

    expect(result.current.error).toBe(rpcError);
    expect(result.current.sightings).toEqual([]);
    expect(result.current.loading).toBe(false);
  });

  it('clears a previous error and sightings when session/member becomes empty', async () => {
    hoisted.getViewFn.mockRejectedValue(new Error('transport error'));
    const { result, rerender } = renderHook(
      ({ session, member }) => useSessionView(session, member),
      { initialProps: { session: 'enc-1', member: 'char-1' } }
    );
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.error).not.toBeNull();

    rerender({ session: 'enc-1', member: '' });
    expect(result.current.error).toBeNull();
    expect(result.current.sightings).toEqual([]);
    expect(result.current.loading).toBe(false);
  });

  it('refetch re-calls GetView and can recover from a previous error', async () => {
    hoisted.getViewFn
      .mockRejectedValueOnce(new Error('transport error'))
      .mockResolvedValueOnce({
        sightings: [{ subject: 'skeleton-1' }],
      } as unknown as GetViewResponse);

    const { result } = renderHook(() => useSessionView('enc-1', 'char-1'));
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.error).not.toBeNull();

    await act(async () => {
      await result.current.refetch();
    });

    expect(hoisted.getViewFn).toHaveBeenCalledTimes(2);
    expect(result.current.error).toBeNull();
    expect(result.current.sightings).toEqual([{ subject: 'skeleton-1' }]);
  });
});

describe('useSessionView sight areas (rpg-project#1859)', () => {
  async function areasOf(areas: unknown[]) {
    hoisted.getViewFn.mockResolvedValue({
      sightings: [],
      areas,
    } as unknown as GetViewResponse);
    const { result } = renderHook(() => useSessionView('enc-1', 'char-1'));
    await act(async () => {
      await result.current.refetch();
    });
    return result.current.areas;
  }

  it('keeps an area sent with cells and no centre or radius', async () => {
    const cells = [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ];
    const areas = await areasOf([
      { id: 'fog-1', name: 'Fog Cloud', radiusFeet: 0, cells },
    ]);
    expect(areas).toHaveLength(1);
    expect(areas[0]!.cells).toEqual(cells);
  });

  it('keeps a radius-only area exactly as before', async () => {
    const areas = await areasOf([
      {
        id: 'smoke-1',
        name: 'Smoke',
        center: { x: 3, y: 3 },
        radiusFeet: 10,
        cells: [],
      },
    ]);
    expect(areas).toHaveLength(1);
    expect(areas[0]!.radiusFeet).toBe(10);
  });

  it('drops an area with neither cells nor a radius', async () => {
    expect(
      await areasOf([{ id: 'none', name: 'Nothing', radiusFeet: 0, cells: [] }])
    ).toHaveLength(0);
  });
});

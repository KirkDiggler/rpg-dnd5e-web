import type { TableMoveResponse } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import { useCallback, useState } from 'react';
import { sessionClient } from './client';

export type TableMove =
  | { case: 'sit'; value: Record<string, never> }
  | { case: 'leave'; value: Record<string, never> }
  | { case: 'sitOut'; value: { out: boolean } }
  | { case: 'deal'; value: Record<string, never> }
  | { case: 'roll'; value: Record<string, never> }
  | { case: 'show'; value: Record<string, never> }
  | { case: 'watch'; value: Record<string, never> }
  | { case: 'playOn'; value: Record<string, never> }
  | { case: 'play'; value: { move: string } }
  | { case: 'turn'; value: { index: number; face: number; move?: string } }
  | { case: 'keep'; value: { picks: number[] } };

export interface TableMoveParams {
  session: string;
  /** Who moves: the local player's own member id. The host binds it to the caller. */
  member: string;
  tableId: string;
  move: TableMove;
}

export interface UseTableMoveResult {
  tableMove: (
    params: TableMoveParams,
    options?: { timeoutMs?: number }
  ) => Promise<TableMoveResponse>;
  loading: boolean;
  error: Error | null;
}

/**
 * Thin wrapper around `SessionService.TableMove`, the shape of
 * `useSessionWait`. The response is returned whole and nothing is read off
 * it: the table reaches every seat, the mover included, as `TableStepAct`.
 */
export function useTableMove(): UseTableMoveResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const tableMove = useCallback(
    async (
      params: TableMoveParams,
      options?: { timeoutMs?: number }
    ): Promise<TableMoveResponse> => {
      setLoading(true);
      setError(null);
      try {
        return await sessionClient.tableMove(params, options);
      } catch (err) {
        const wrapped =
          err instanceof Error ? err : new Error('TableMove RPC failed');
        setError(wrapped);
        throw wrapped;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  return { tableMove, loading, error };
}

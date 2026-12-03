import type { TableHandResult } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useCallback, useEffect, useRef, useState } from 'react';
import { sessionClient } from './client';

export interface UseTableHandsResult {
  /** The hands of the sitting at one table, newest first; null until read. */
  hands: (tableId: string) => readonly TableHandResult[] | null;
  read: () => Promise<void>;
  loading: boolean;
  error: Error | null;
}

/**
 * The past hands of each table, read with its own `ListTables`. A step's
 * table never carries them, so they live here and not in `useTables` state:
 * a later step cannot erase what was read.
 */
export function useTableHands(
  session: string,
  member: string
): UseTableHandsResult {
  const [byTable, setByTable] = useState<ReadonlyMap<
    string,
    readonly TableHandResult[]
  > | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const key = `${session}\u0000${member}`;
  const keyRef = useRef(key);
  keyRef.current = key;

  useEffect(() => {
    setByTable(null);
    setError(null);
  }, [key]);

  const read = useCallback(async () => {
    if (!session || !member) return;
    const requested = `${session}\u0000${member}`;
    setLoading(true);
    try {
      const response = await sessionClient.listTables({ session, member });
      if (keyRef.current !== requested) return;
      setByTable(new Map(response.tables.map((t) => [t.id, t.pastHands])));
      setError(null);
    } catch (err) {
      if (keyRef.current !== requested) return;
      setByTable(null);
      setError(err instanceof Error ? err : new Error('ListTables RPC failed'));
    } finally {
      if (keyRef.current === requested) setLoading(false);
    }
  }, [session, member]);

  const hands = useCallback(
    (tableId: string) => byTable?.get(tableId) ?? null,
    [byTable]
  );

  return { hands, read, loading, error };
}

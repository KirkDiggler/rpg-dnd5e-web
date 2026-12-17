import type {
  GetLootResponse,
  LootResponse,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import { useCallback, useState } from 'react';
import { sessionClient } from './client';

export interface LootTargetParams {
  session: string;
  /** Who loots — the local player's own member id. */
  member: string;
  /**
   * The downed member id or lootable placement id. Every downed body in
   * reach gets an offer (rpg-project#368 P3), without giving away which
   * carries intel. The caller picks the target; this hook forwards it.
   */
  target: string;
  /** Cells; zero (omitted) means adjacent, as Interact's does. Reach is
   * the host's truth — the caller passes what it was told, never a
   * distance it computed. */
  range?: number;
}

export interface LootParams extends LootTargetParams {
  /** Ids of whole item stacks the player chose to leave behind. */
  leave?: string[];
}

/** Looks without looting. The contents are for this viewer's panel only. */
export function getSessionLoot(
  params: LootTargetParams
): Promise<GetLootResponse> {
  return sessionClient.getLoot(params);
}

export interface UseSessionLootResult {
  loot: (params: LootParams) => Promise<LootResponse>;
  loading: boolean;
  error: Error | null;
}

/**
 * Thin wrapper around `SessionService.Loot` — one file per verb, the shape
 * `useSessionSearch` established.
 *
 * THE RESPONSE SAYS NOTHING ABOUT WHAT MOVED, deliberately (`LootResponse`'s
 * own doc comment): an empty body and the captain answer with the same
 * fields. The caller reads consequences through observations, the sheet,
 * and acts on the stream, never by interpreting a successful Loot response.
 */
export function useSessionLoot(): UseSessionLootResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const loot = useCallback(
    async (params: LootParams): Promise<LootResponse> => {
      setLoading(true);
      setError(null);
      try {
        return await sessionClient.loot(params);
      } catch (err) {
        const wrapped =
          err instanceof Error ? err : new Error('Loot RPC failed');
        setError(wrapped);
        throw wrapped;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  return { loot, loading, error };
}

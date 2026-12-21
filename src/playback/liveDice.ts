import type { Roll } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { Playback } from './timeline';

/** A single released pool. No target, verdict, future rolls or game commands. */
export interface ThrowCue {
  /** Unique playback instance, not the provider's presentation token. */
  readonly id: string;
  readonly roller: { readonly id: string; readonly name: string };
  readonly kind: 'attack' | 'damage' | 'save' | 'contribution';
  readonly label: string;
  /** Ordered recorded components, including flat modifiers. Never roll new dice. */
  readonly rolls: readonly Roll[];
  /** Supplied result for this pool only. Do not reconstruct it from faces. */
  readonly total: number;
}

export type ThrowExit = 'settled' | 'unavailable' | 'skipped';

export interface LiveThrow extends ThrowCue {
  /** Original playback only. Replay and tray toggles have no reporting rights. */
  readonly finish: (exit: ThrowExit) => void;
}

export interface LiveDiceDrawerProps {
  /** At most one per roller. Removal cancels work. Key by id, not array position. */
  readonly active: readonly LiveThrow[];
}

/** Bind once when claiming ready work, never during render. */
export function releaseThrow(
  job: Playback<ThrowCue>,
  notify: (id: string, exit: ThrowExit) => void
): LiveThrow {
  let finished = false;
  return {
    ...job.payload,
    finish(exit) {
      if (finished) return;
      finished = true;
      job.complete();
      notify(job.payload.id, exit);
    },
  };
}

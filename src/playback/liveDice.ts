import type { Roll } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { Playback } from './timeline';

/** A single released pool. No target, verdict, future rolls or game commands. */
export interface ThrowCue {
  /** Opaque, seat-local history entry. A second swing starts a new entry. */
  readonly experienceId: string;
  /** Within this experience, contributions share the original roll's key.
   * Damage starts a new roll. Compare keys; never parse them or group by kind. */
  readonly rollId: string;
  /** Unique throw instance, not the provider's presentation token. */
  readonly id: string;
  readonly roller: { readonly id: string; readonly name: string };
  readonly kind: 'attack' | 'damage' | 'save' | 'contribution' | 'check';
  readonly label: string;
  /** Ordered recorded components, including flat modifiers. Never roll new dice. */
  readonly rolls: readonly Roll[];
  /** Supplied roll total to reveal after this throw. For a contribution this
   * is the updated total, not the sum of the new dice. Never add it again. */
  readonly total: number;
}

export type ThrowExit = 'settled' | 'unavailable' | 'skipped';

export interface LiveThrow extends ThrowCue {
  /** Original playback only. Replay and tray toggles have no reporting rights. */
  readonly finish: (exit: ThrowExit) => void;
}

export interface LiveDiceDrawerProps {
  /** Started experiences, not queued swings. Keep their rows even when no
   * throw is active (e.g. a choice). Removal allows history expiry; it is
   * not a verdict or a request to finish a cancelled throw. Compare membership,
   * not Set identity: producers may rebuild it on every render. */
  readonly openExperienceIds: ReadonlySet<string>;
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

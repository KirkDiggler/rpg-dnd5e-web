import {
  releaseThrow,
  type LiveThrow,
  type ThrowCue,
  type ThrowExit,
} from '@/playback/liveDice';
import { Timeline } from '@/playback/timeline';
import {
  AttackOutcome,
  type AttackAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';

type Verdict = 'Hit' | 'Critical hit' | 'Miss';
type Beat = ThrowCue | Verdict | 'resolved';

/** One reconciled swing. The pacing cursor grants start, not delivery. */
export class AttackPlayback {
  private readonly timeline = new Timeline<Beat>();
  private readonly notify: () => void;
  private started = false;
  private watchdog?: ReturnType<typeof setTimeout>;
  active?: LiveThrow;
  verdict?: Verdict;
  resolved = false;
  readonly trace: { id: string; exit: ThrowExit }[] = [];

  constructor(
    readonly experienceId: string,
    attack: AttackAct,
    name: string,
    notify: () => void
  ) {
    this.notify = notify;
    const roller = { id: attack.by?.id ?? '', name };
    const label = attack.attack?.name || 'Attack';
    const roll = attack.roll;
    const first =
      roll &&
      this.timeline.add({
        experienceId,
        rollId: 'attack',
        id: `${experienceId}/attack`,
        roller,
        kind: 'attack',
        label,
        rolls: [{ ...roll, against: undefined, beaten: undefined }],
        total: roll.total,
      });
    let after = first ? [first.completed] : [];
    if (attack.outcome === AttackOutcome.MISS) {
      after = [this.timeline.add('Miss', after).completed];
    } else if (attack.outcome === AttackOutcome.HIT) {
      const verdict = this.timeline.add(
        attack.critical ? 'Critical hit' : 'Hit',
        after
      );
      after = [verdict.completed];
      const rolls = attack.damageComponents.flatMap((c) =>
        c.roll ? [c.roll] : []
      );
      if (rolls.some((r) => r.terms.length || r.dice.length)) {
        const damage = this.timeline.add(
          {
            experienceId,
            rollId: 'damage',
            id: `${experienceId}/damage`,
            roller,
            kind: 'damage',
            label,
            rolls,
            total: attack.damage,
          },
          after
        );
        after = [damage.completed];
      }
    }
    this.timeline.add('resolved', after);
  }
  start() {
    if (this.started) return;
    this.started = true;
    this.advance();
  }
  cancel() {
    clearTimeout(this.watchdog);
    this.timeline.reset();
    this.active = undefined;
  }
  private advance() {
    for (const job of this.timeline.takeReady()) {
      const payload = job.payload;
      if (typeof payload === 'string') {
        if (payload === 'resolved') this.resolved = true;
        else this.verdict = payload;
        job.complete();
        this.advance();
      } else {
        this.active = releaseThrow({ ...job, payload }, (id, exit) => {
          if (!this.active) return;
          clearTimeout(this.watchdog);
          this.trace.push({ id, exit });
          this.active = undefined;
          this.advance();
          this.notify();
        });
        // Last resort for a lost renderer, not a timing source for choreography.
        // Capture this instance so an expired callback cannot skip its successor.
        const released = this.active;
        this.watchdog = setTimeout(() => released.finish('unavailable'), 30000);
      }
    }
  }
}

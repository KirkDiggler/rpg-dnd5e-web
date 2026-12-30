import {
  releaseThrow,
  type LiveThrow,
  type ThrowCue,
  type ThrowExit,
} from '@/playback/liveDice';
import { Timeline, type Marker } from '@/playback/timeline';
import { create, equals } from '@bufbuild/protobuf';
import {
  AttackOutcome,
  RollDiceTermSchema,
  RollSchema,
  type AttackAct,
  type Roll,
  type RollWindowOpened,
  type SaveResult,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';

type Verdict = 'Hit' | 'Critical hit' | 'Miss';
type Beat = ThrowCue | Verdict | 'resolved';

/** One released experience. The pacing cursor grants start, not delivery. */
class RollPlayback {
  protected readonly timeline = new Timeline<Beat>();
  protected started = false;
  private watchdog?: ReturnType<typeof setTimeout>;
  active?: LiveThrow;
  verdict?: Verdict;
  resolved = false;
  readonly trace: { id: string; exit: ThrowExit }[] = [];

  constructor(
    readonly experienceId: string,
    protected readonly notify: () => void
  ) {}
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
  protected advance() {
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

/** Only a standalone SaveResult, never the saves embedded in another act. */
export class SavePlayback extends RollPlayback {
  constructor(
    experienceId: string,
    save: SaveResult,
    name: string,
    notify: () => void
  ) {
    super(experienceId, notify);
    const { roll, saver, ability, source } = save;
    if (!roll || !saver?.id)
      throw new Error('A released save needs a saver and roll');
    const first = this.timeline.add({
      experienceId,
      rollId: 'save',
      id: `${experienceId}/save`,
      roller: { id: saver.id, name },
      kind: 'save',
      label: [`${ability} save`.trim(), source?.name]
        .filter(Boolean)
        .join(' · '),
      rolls: [{ ...roll, against: undefined, beaten: undefined }],
      total: roll.total,
    });
    // The released Story describes the outcome. There is no attack verdict
    // or decision here, and the drawer never needs the DC.
    this.timeline.add('resolved', [first.completed]);
  }
}

export class AttackPlayback extends RollPlayback {
  private readonly roller: ThrowCue['roller'];
  private readonly opening?: Roll;
  private readonly afterOpening: Marker[];
  private appended = false;

  constructor(
    experienceId: string,
    initial: AttackAct | RollWindowOpened,
    name: string,
    notify: () => void
  ) {
    super(experienceId, notify);
    const window = !('outcome' in initial);
    this.roller = {
      id: (window ? initial.audience : initial.by)?.id ?? '',
      name,
    };
    const label = (!window && initial.attack?.name) || 'Attack';
    const roll = initial.roll;
    if (window) this.opening = roll;
    const first =
      roll &&
      this.timeline.add({
        experienceId,
        rollId: 'attack',
        id: `${experienceId}/attack`,
        roller: this.roller,
        kind: 'attack',
        label,
        rolls: [{ ...roll, against: undefined, beaten: undefined }],
        total: roll.total,
      });
    this.afterOpening = first ? [first.completed] : [];
    if (!window) this.appendOutcome(initial);
  }

  get openingSettled() {
    return this.started && this.active?.kind !== 'attack';
  }

  /** The outcome may arrive before the first throw finishes or long after.
   * No job (and therefore no throw timer) is running during the decision. */
  appendOutcome(attack: AttackAct) {
    if (this.appended) return;
    this.appended = true;
    const { experienceId, roller, opening } = this;
    const label = attack.attack?.name || 'Attack';
    let after = this.afterOpening;
    const final = attack.roll;
    // Toolkit #3118: a matching opening is an unchanged prefix of TERMS,
    // not faces. Never replay the prefix or guess when it differs.
    if (
      opening &&
      final &&
      opening.terms.length &&
      final.terms.length > opening.terms.length &&
      opening.terms.every((term, i) =>
        equals(RollDiceTermSchema, term, final.terms[i])
      )
    ) {
      const terms = final.terms.slice(opening.terms.length);
      const contribution = this.timeline.add(
        {
          experienceId,
          rollId: 'attack',
          id: `${experienceId}/contribution`,
          roller,
          kind: 'contribution',
          label,
          rolls: [
            create(RollSchema, {
              terms,
              dice: terms.flatMap((term) => term.faces),
            }),
          ],
          total: final.total,
        },
        after
      );
      after = [contribution.completed];
    }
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
    if (this.started) {
      this.advance();
      this.notify();
    }
  }
}

/**
 * describeAct — one story line per act (rpg-project#630, event-stream R14,
 * R16, R17, Laws 6 and 7).
 *
 * MINIMAL RENDERING, ON PURPOSE. Each act becomes one describer line — who
 * did what, to whom, how it was decided, what changed — plus the `Roll` that
 * decided it, for the breakdown. The per-kind cards the v1 story built from
 * beats collapse to this line until the per-family forms (rpg-dnd5e-web#1301)
 * restore them. Every body has a describer; the switch is exhaustive, so a
 * body added to the contract is a compile error here until it is described.
 *
 * SILENT ACTS. A sighting, cells learned, a tick and the scene opening are
 * bookkeeping the canvas already draws, as they were on v1: they describe to
 * `null` and add no story row.
 *
 * The describer reads only the act. It decides no rule and adds nothing up:
 * every number comes from the act's own body and `Roll`.
 */
import { refId, refLabel } from '@/utils/refs';
import { withOrigin } from '@/utils/statusOrigin';
import {
  AttackOutcome,
  CastOutcome,
  ClockMark,
  DamageType,
  Family,
  InfluenceKind,
  PartyKind,
  Sense,
  ShowKind,
  StateKind,
  type Act,
  type Dimmed,
  type InteractAct,
  type Party,
  type Roll,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { soundPhrase } from '../heardBeat';
import { authoredWords, holdingPhrase } from '../holdingBeat';
import { endingResultLine } from '../runEnding';
import {
  cameThroughFriend,
  perceiverSays,
  taggedThrough,
  type PerceptionVerb,
} from '../sharedVia';
import { tableStepLine } from '../tables/tableStepLine';
import {
  isOwnRelocation,
  relocateEyebrow,
  relocateSentence,
} from './relocateLine';
import { speakSkillName } from './speakOptions';
import { hopsPhrase, speechWords } from './speechLine';

/**
 * The cause a creature's `dash` pick writes on every step of its run
 * (encounter v0.148.0): the walk act carries it as `cause`.
 */
export const DASH_CAUSE = 'encounter:table:dash';
/** A `stay` act with this cause is a player's Wait, not a creature held in place. */
export const WAIT_CAUSE = 'encounter:intent:wait';

export interface DescribeContext {
  readonly viewerMember: string;
  readonly memberNames?: Readonly<Record<string, string>>;
}

export type DescribedTone = 'neutral' | 'success' | 'danger' | 'turn';

export interface DescribedAct {
  readonly eyebrow: string;
  readonly headline: string;
  readonly detail: string;
  /**
   * The describer's one line — who, what, outcome — with no roll in it
   * (rpg-dnd5e-web#1301). The toast is this line; the log is this line with
   * the formula line and the folded breakdown under it.
   */
  readonly text: string;
  /** `text` past the headline: the outcome, with no roll in it. */
  readonly outcome: string;
  readonly tone: DescribedTone;
  /** The roll that decided the act, for the breakdown. */
  readonly roll?: Roll;
  /** Save wording follows the selected roll, not the outer act's kind. */
  readonly rollKind?: 'save';
}

/** A party as a reader names it. */
export function partyName(
  party: Party | undefined,
  context: DescribeContext
): string {
  if (!party?.id) return party?.kind === PartyKind.WORLD ? 'The world' : '';
  switch (party.kind) {
    case PartyKind.MEMBER:
      return context.memberNames?.[party.id] ?? party.id;
    case PartyKind.PROP:
      return `the ${authoredWords(party.id)}`;
    case PartyKind.WORLD:
      return 'The world';
    default:
      return authoredWords(party.id);
  }
}

function memberName(id: string, context: DescribeContext): string {
  return context.memberNames?.[id] ?? id;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function damageWord(type: DamageType | undefined): string {
  if (type === undefined || type === DamageType.UNSPECIFIED) return '';
  return (DamageType[type] ?? '').toLowerCase();
}

/**
 * A roll in one line: its expression and total, and what it was against.
 * `1d20+5 = 20 vs 13`; a table die reads `4 of 6`.
 */
export function formatRollShort(roll: Roll | undefined): string {
  if (!roll) return '';
  if (roll.of > 0) return `${roll.total} of ${roll.of}`;
  const head = roll.expression ? `${roll.expression} = ` : '';
  const against = roll.against !== undefined ? ` vs ${roll.against}` : '';
  return `${head}${roll.total}${against}`;
}

/**
 * ONE term's dice text, the part inside the brackets (rpg-project#1566): its
 * kept faces, and when the term rolled more dice than it kept, those faces
 * OF the pool as rolled, in the order rolled: `11 of 11, 4`. A term whose
 * pool is no larger than its faces (a plain die, a reroll that kept every
 * die, an older server's empty `rolled`) reads its faces alone.
 */
export function termDiceText(term: {
  readonly faces: readonly number[];
  readonly rolled: readonly number[];
}): string {
  const kept = term.faces.join(', ');
  return term.rolled.length > term.faces.length
    ? `${kept} of ${term.rolled.join(', ')}`
    : kept;
}

interface RollPart {
  readonly negative: boolean;
  readonly text: string;
  readonly source: string;
}

/**
 * A roll's parts, EACH SOURCE NAMED ONCE (rpg-dnd5e-web#1308): every dice
 * term with its kept faces and every flat modifier, grouped under the source
 * that brought them in order of first appearance, the source in parentheses
 * after its group. A swing's d20 and its +5 both from the Longsword read
 * `1d20 [3] + 5 (Longsword)`, never `1d20 [3] Longsword + 5 Longsword`;
 * Bane reads `- 1d4 [2] (Bane)`. A roll with no terms shows its bare kept
 * faces, which name no source.
 */
function rollParts(roll: Roll): string[] {
  const all: RollPart[] = [];
  if (roll.terms.length > 0) {
    for (const t of roll.terms) {
      all.push({
        negative: t.subtract,
        text: `${t.count}d${t.dieSize} [${termDiceText(t)}]`,
        source: withOrigin(t.sourceName, t),
      });
    }
  } else if (roll.dice.length > 0) {
    all.push({
      negative: false,
      text: `[${roll.dice.join(', ')}]`,
      source: '',
    });
  }
  for (const m of roll.modifiers) {
    all.push({
      negative: m.value < 0,
      text: `${Math.abs(m.value)}`,
      source: withOrigin(m.source, m),
    });
  }
  const groups = new Map<string, RollPart[]>();
  for (const part of all) {
    const group = groups.get(part.source);
    if (group) group.push(part);
    else groups.set(part.source, [part]);
  }
  const sign = (part: RollPart) => (part.negative ? '-' : '+');
  const parts: string[] = [];
  for (const [source, group] of groups) {
    const [first, ...rest] = group;
    const body = [
      first!.text,
      ...rest.map((part) => `${sign(part)} ${part.text}`),
    ].join(' ');
    const named = source ? `${body} (${source})` : body;
    parts.push(
      parts.length === 0 && !first!.negative
        ? named
        : `${sign(first!)} ${named}`
    );
  }
  return parts;
}

/**
 * A roll with its dice terms named: `1d20 [9] + 1d4 [3] Bless - 1d4 [2] Bane
 * = 99`. "" when the roll carries no terms, so a caller falls back to the
 * expression.
 */
export function formatRollNamed(roll: Roll | undefined): string {
  if (!roll || roll.terms.length === 0) return '';
  return `${rollParts(roll).join(' ')} = ${roll.total}`;
}

/**
 * A roll's breakdown: its parts (see `rollParts`), the total and what it was
 * against. `1d20 [15] Longsword + 3 Strength + 2 Proficiency = 20 vs 13`.
 * Reads the `Roll` only (R17).
 */
export function formatRollBreakdown(
  roll: Roll | undefined,
  kind?: 'save'
): string {
  if (!roll) return '';
  if (roll.of > 0)
    return `d${roll.of} [${roll.dice.join(', ')}] = ${roll.total}`;
  const parts = rollParts(roll);
  const against = roll.against !== undefined ? ` vs ${roll.against}` : '';
  const verdict = kind === 'save' ? saveVerdict(roll) : checkVerdict(roll);
  const head = parts.length > 0 ? `${parts.join(' ')} = ` : '';
  return `${head}${roll.total}${against}${verdict ? ` · ${verdict}` : ''}`;
}

/**
 * A fight forming, or a creature joining one, as one line per member who
 * rolled: the member's name and the roll's breakdown, in the fight's order.
 * Empty for any other act and for a fight or join that carried no rolls.
 */
export function initiativeLines(act: Act, context: DescribeContext): string[] {
  if (act.body.case !== 'clock') return [];
  const clock = act.body.value;
  if (clock.mark === ClockMark.FIGHT_JOINED) {
    const joined = clock.fightJoined;
    if (!joined?.roll?.roll) return [];
    return [
      `${partyName(joined.roll.member ?? joined.member, context)}: ${formatRollBreakdown(joined.roll.roll)}`,
    ];
  }
  if (clock.mark !== ClockMark.FIGHT_FORMED) return [];
  const lines: string[] = [];
  for (const entry of clock.fight?.rolls ?? []) {
    if (!entry.roll) continue;
    lines.push(
      `${partyName(entry.member, context)}: ${formatRollBreakdown(entry.roll)}`
    );
  }
  return lines;
}

/** When a joiner first acts, in the server's rounds; empty when unsent. */
function firstTurnPhrase(
  joined: { round: number; firstRound: number } | undefined
): string {
  if (!joined || joined.round === 0 || joined.firstRound === 0) return '';
  return joined.firstRound === joined.round
    ? 'acts this round'
    : `first turn in round ${joined.firstRound}`;
}

function withRoll(text: string, roll: Roll | undefined): string {
  const short = formatRollShort(roll);
  return short ? (text ? `${text}, ${short}` : short) : text;
}

const CAST_OUTCOME_WORD: Record<CastOutcome, string> = {
  [CastOutcome.UNSPECIFIED]: '',
  [CastOutcome.MISS]: 'missed',
  [CastOutcome.WARDED]: 'warded',
  [CastOutcome.SAVED]: 'saved',
  [CastOutcome.FAILED]: 'failed the save',
};

/** Read the wire verdict, never the numbers it compared. */
function saveOutcome(roll: Roll | undefined): CastOutcome {
  if (roll?.beaten === undefined) return CastOutcome.UNSPECIFIED;
  return roll.beaten ? CastOutcome.SAVED : CastOutcome.FAILED;
}

/**
 * One act as one line, or `null` for an act that is bookkeeping rather than
 * story. A refused act still describes: it took its place in the stream.
 * `sameAct` is the acts sharing its session and act tag (rpg-project#1325;
 * the pieces of one giving arrive as separate runs): the viewer's own
 * relocation adds no second sentence beside words the viewer was shown in
 * its act.
 */
export function describeAct(
  act: Act,
  context: DescribeContext,
  sameAct: readonly Act[] = []
): DescribedAct | null {
  const marked = withThroughMark(act, context);
  const described = marked(describeWith(act, context, WITH_ROLLS, sameAct));
  if (!described) return null;
  const plain = marked(describeWith(act, context, WITHOUT_ROLLS, sameAct));
  const outcome = (plain ?? described).detail;
  return { ...described, text: describedLine(plain ?? described), outcome };
}

/**
 * WHAT CAME THROUGH A FRIEND SAYS SO IN ITS TAG (rpg-project#935): the log
 * row's eyebrow reads "Speech · through Bea" — never the sentence, so
 * nothing is said twice, and always when a friend's senses contributed,
 * even when the sentence names that friend. The viewer's own entry keeps
 * the plain tag.
 */
function withThroughMark(act: Act, context: DescribeContext) {
  return <T extends { eyebrow: string }>(d: T | null): T | null =>
    d && {
      ...d,
      eyebrow: taggedThrough(
        d.eyebrow,
        act,
        context.viewerMember,
        context.memberNames
      ),
    };
}

/** The roll wording a describer pass uses: the log's detail, or none. */
interface RollWords {
  readonly withRoll: (text: string, roll: Roll | undefined) => string;
  readonly short: (roll: Roll | undefined) => string;
  readonly named: (roll: Roll | undefined) => string;
}
const WITH_ROLLS: RollWords = {
  withRoll,
  short: formatRollShort,
  named: formatRollNamed,
};
const WITHOUT_ROLLS: RollWords = {
  withRoll: (text) => text,
  short: () => '',
  named: () => '',
};

/** Headline and roll-free detail as one line: `who what — outcome`. */
function describedLine(d: Omit<DescribedAct, 'text' | 'outcome'>): string {
  return d.detail ? `${d.headline} — ${d.detail}` : d.headline;
}

/**
 * An activation that is a status given (rpg-project#1604): no ability named
 * (the server sends an empty ability message, not none) and at least one
 * result, every one a status given. Anything else (an ability, any
 * other kind of result, no results) is not a giving and reads as an
 * activation.
 */
export function isGivenStatus(a: {
  ability?: { name?: string; ref?: string };
  results: readonly { kind: string }[];
}): boolean {
  return (
    !a.ability?.name &&
    !a.ability?.ref &&
    a.results.length > 0 &&
    a.results.every((r) => r.kind === 'status-given')
  );
}

function describeWith(
  act: Act,
  context: DescribeContext,
  rw: RollWords,
  sameAct: readonly Act[]
): Omit<DescribedAct, 'text' | 'outcome'> | null {
  const name = (p: Party | undefined) => partyName(p, context);
  if (act.refused) {
    return {
      eyebrow: act.verb || 'Act',
      headline: 'Something happened that this client cannot read',
      detail: act.refusal,
      tone: 'neutral',
    };
  }
  const body = act.body;
  switch (body.case) {
    case 'walk': {
      const w = body.value;
      const last = w.path.at(-1)?.cell;
      const where = last ? ` to (${last.x}, ${last.y})` : '';
      if (w.cause === DASH_CAUSE) {
        // A run (rpg-dnd5e-web#1341): the walk a creature's `dash` pick
        // caused. It reads as a run, not a walk with a cause in brackets.
        return {
          eyebrow: 'Dash',
          headline: `${name(w.mover)} runs`,
          detail: `${plural(w.path.length, 'cell')}${where}`,
          tone: 'neutral',
        };
      }
      return {
        eyebrow: 'Move',
        headline: `${name(w.mover)} moves`,
        detail: `${plural(w.path.length, 'cell')}${where}${w.cause ? ` (${authoredWords(w.cause)})` : ''}`,
        tone: 'neutral',
      };
    }
    case 'attack': {
      const a = body.value;
      const weapon = a.attack?.name || a.attack?.ref || 'Attack';
      const eyebrow =
        act.family === Family.REACTION || a.reaction
          ? `Reaction · ${a.reaction ? withOrigin(a.reaction.name, a.reaction) || weapon : weapon}`
          : a.sequence?.name
            ? `${a.sequence.name} · ${weapon}`
            : `Attack · ${weapon}`;
      if (a.outcome === AttackOutcome.WARDED) {
        const ward = a.ward;
        return {
          eyebrow,
          headline: `${name(a.by)}'s attack on ${name(a.to)} is warded`,
          detail: rw.withRoll(
            `${ward?.ability ? `${ward.ability} save` : 'save'} against ${name(ward?.source)}'s ward`,
            ward?.roll
          ),
          tone: 'neutral',
          roll: ward?.roll,
          rollKind: 'save',
        };
      }
      const hit = a.outcome === AttackOutcome.HIT;
      const verdict = a.critical ? 'critical hit' : hit ? 'hit' : 'miss';
      const word = damageWord(a.attack?.damageType);
      const damage = hit ? `, ${a.damage} ${word ? `${word} ` : ''}damage` : '';
      return {
        eyebrow,
        headline: hit
          ? `${name(a.by)} strikes ${name(a.to)}`
          : `${name(a.to)} evades ${name(a.by)}`,
        detail: `${rw.withRoll(`${weapon}: ${verdict}`, a.roll)}${damage}`,
        tone:
          hit && a.to?.id === context.viewerMember
            ? 'danger'
            : hit
              ? 'success'
              : 'neutral',
        roll: a.roll,
      };
    }
    case 'cast': {
      const c = body.value;
      const results = c.results
        .map((r) =>
          rw.withRoll(
            `${name(r.target)} ${CAST_OUTCOME_WORD[r.outcome]}`.trim(),
            r.save
          )
        )
        .join('; ');
      const targets = c.targets.map(name).join(', ');
      return {
        eyebrow: `Cast · ${c.spell?.name || 'Spell'}`,
        headline: `${name(c.by)} casts ${c.spell?.name || 'a spell'}${targets ? ` at ${targets}` : ''}`,
        detail: results,
        tone: 'neutral',
        roll: c.results.find((r) => r.save)?.save,
        rollKind: 'save',
      };
    }
    case 'activate': {
      const a = body.value;
      // A STATUS THAT IS GIVEN (rpg-project#1604): an activation naming no
      // ability whose every result is an applied condition is not someone
      // using an ability; a line, a thing or a creature put the condition
      // on. It reads as the mirror of "<name> ends on <who>": one clause
      // per result, the result's own detail ("starts over") as written.
      if (isGivenStatus(a)) {
        const clauses = a.results.map((r) =>
          `${r.name || 'A condition'} is on ${name(r.target)}`.trim()
        );
        return {
          eyebrow: 'Condition',
          headline: clauses.join('; '),
          detail: a.results
            .map((r) => r.detail)
            .filter(Boolean)
            .join('; '),
          tone: 'neutral',
        };
      }
      const results = a.results.map((r) => {
        const what = r.name || authoredWords(r.kind);
        const on = r.target ? ` on ${name(r.target)}` : '';
        const amount = r.amount ? ` (${r.amount})` : '';
        return rw.withRoll(`${what}${on}${amount}`, r.roll);
      });
      const saves = a.saves.map((s) =>
        rw.withRoll(`${name(s.saver)} ${s.ability} save`, s.roll)
      );
      const resultRoll = a.results.find((r) => r.roll)?.roll;
      const saveRoll = a.saves[0]?.roll;
      return {
        eyebrow: `Activate · ${a.ability?.name || 'Ability'}`,
        headline: `${name(a.by)} uses ${a.ability?.name || 'an ability'}${a.target ? ` on ${name(a.target)}` : ''}`,
        detail: [...results, ...saves].join('; '),
        tone: 'neutral',
        roll: resultRoll ?? saveRoll,
        rollKind: !resultRoll && saveRoll ? 'save' : undefined,
      };
    }
    // RETIRED (rpg-project#934): the server no longer sends a `speak` body;
    // every spoken thing is a `speech`. Nothing of it is read. The same
    // holds for `arrest` (rpg-project#989): no longer sent, nothing drawn.
    case 'speak':
    case 'arrest':
      return null;
    case 'speech': {
      // ONE SPOKEN THING AS THIS VIEWER PERCEIVED IT (rpg-project#934). The
      // words are `speechLine`'s; the roll is the speaker's when a speaker is
      // named and someone's when not — never attributed from elsewhere.
      const sp = body.value;
      const words = speechWords(sp, name, context.viewerMember);
      const check = sp.skill ? `${sp.skill} check` : '';
      const rolled = rw.short(sp.roll)
        ? words.speakerSeen
          ? rw.withRoll(check, sp.roll)
          : `someone rolled ${sp.roll!.total}`
        : '';
      return {
        eyebrow: `Speech${sp.skill && sp.roll ? ` · ${sp.skill}` : ''}`,
        headline: words.headline,
        detail: [words.where, rolled].filter(Boolean).join(' · '),
        tone: 'neutral',
        roll: sp.roll,
      };
    }
    case 'save': {
      const s = body.value;
      const label = `${s.ability} save`.trim();
      return {
        eyebrow: s.source?.name ? `Save · ${s.source.name}` : 'Save',
        headline: `${name(s.saver)} makes a ${label}`,
        detail: rw.withRoll(CAST_OUTCOME_WORD[saveOutcome(s.roll)], s.roll),
        tone: s.roll?.beaten ? 'success' : 'neutral',
        roll: s.roll,
        rollKind: 'save',
      };
    }
    case 'deathSave': {
      const d = body.value;
      const tally = `${plural(d.successes, 'success', 'successes')}, ${plural(d.failures, 'failure')}`;
      const outcome = authoredWords(d.outcome);
      return {
        eyebrow: 'Death save',
        headline: `${name(d.by)} rolls a death save`,
        // No authored outcome is no prefix: the tally stands alone.
        detail: rw.withRoll(outcome ? `${outcome}: ${tally}` : tally, d.roll),
        tone: d.dead
          ? 'danger'
          : d.stabilized || d.recovered
            ? 'success'
            : 'neutral',
        roll: d.roll,
        rollKind: 'save',
      };
    }
    case 'loot':
      return {
        eyebrow: 'Loot',
        headline: `${name(body.value.by)} loots ${name(body.value.from)}`,
        detail: '',
        tone: 'neutral',
      };
    case 'hold': {
      const h = body.value;
      // A THING CHANGED HANDS (rpg-project#1503, #1517): `from` is who it
      // came from, absent for a pick-up. A gift and a loot write the same
      // act, and the page never guesses which, so the words are true of both
      // ("gets ... from"). The viewer is "you" as in the neighbours ("says
      // to you", "You hear"); anyone else is a named party.
      if (h.from?.id) {
        const me = context.viewerMember;
        const thing = name(h.prop);
        const headline =
          h.by?.id === me
            ? `You get ${thing} from ${name(h.from)}.`
            : h.from.id === me
              ? `${name(h.by)} gets ${thing} from you.`
              : `${name(h.by)} gets ${thing} from ${name(h.from)}.`;
        return {
          eyebrow: 'Changed hands',
          headline,
          detail: '',
          tone: 'neutral',
        };
      }
      return {
        eyebrow: 'Hold',
        headline: `${name(h.by)} holds ${name(h.prop)}`,
        detail: '',
        tone: 'neutral',
      };
    }
    case 'drop':
      return {
        eyebrow: 'Drop',
        headline: `${name(body.value.by)} drops ${name(body.value.prop)}`,
        detail: '',
        tone: 'neutral',
      };
    case 'door': {
      const d = body.value;
      const who = d.by ? name(d.by) : 'Someone';
      // A KEY OPENED IT (rpg-project#1448): no die was rolled, so there is
      // no roll to draw. The act carries only the key's id, so the others
      // are told a key was used, not which.
      if (d.key) {
        return {
          eyebrow: 'Door',
          headline: `${who} unlocks the ${doorWords(d.door)} with a key`,
          detail: '',
          tone: 'neutral',
        };
      }
      return {
        eyebrow: 'Door',
        headline: `${who}: the ${doorWords(d.door)} is ${d.state}`,
        detail: rw.withRoll('', d.roll),
        tone: 'neutral',
        roll: d.roll,
      };
    }
    case 'equip': {
      const e = body.value;
      return {
        eyebrow: 'Equip',
        headline: `${name(e.by)} ${e.change === 'stow' ? 'stows' : 'draws'} ${authoredWords(e.item)}`,
        detail: e.slot ? authoredWords(e.slot) : '',
        tone: 'neutral',
      };
    }
    case 'stay':
      if (body.value.cause === WAIT_CAUSE) {
        return {
          eyebrow: 'Wait',
          headline: `${name(body.value.member)} waits`,
          detail: '',
          tone: 'neutral',
        };
      }
      return {
        eyebrow: 'Stay',
        headline: `${name(body.value.member)} stays put`,
        detail: authoredWords(body.value.why),
        tone: 'neutral',
      };
    case 'sneak': {
      const s = body.value;
      const verdict =
        s.roll?.beaten === undefined
          ? ''
          : s.roll.beaten
            ? 'unseen'
            : 'spotted';
      return {
        eyebrow: 'Sneak',
        headline: `${name(s.by)} sneaks${s.watcher ? ` past ${name(s.watcher)}` : ''}`,
        detail: withDimmed(rw.withRoll(verdict, s.roll), s.dimmed),
        tone: 'neutral',
        roll: s.roll,
      };
    }
    case 'rest': {
      const r = body.value;
      return {
        eyebrow: 'Rest',
        headline: `${name(r.by)} takes a ${r.kind} rest`,
        detail: rw.withRoll(
          `+${r.hitPointsRestored} HP (${r.hitPoints}), ${plural(r.hitDiceSpent, 'hit die', 'hit dice')} spent`,
          r.roll
        ),
        tone: 'success',
        roll: r.roll,
      };
    }
    case 'barred': {
      // A bump (rpg-project#842, R2, R7): a step refused by a body, or a
      // door verb refused by a hold. The barrier's answer is its own table
      // answer under the same act tag, so it nests under this row; the walk's
      // stop and the door refusal keep their own notices.
      const b = body.value;
      const mover = name(b.mover);
      if (b.door) {
        const door = doorWords(b.door);
        return {
          eyebrow: 'Barred',
          headline: `${name(b.barrier)} bars the door`,
          detail: mover ? `${mover} at the ${door}` : `the ${door}`,
          tone: 'neutral',
        };
      }
      const cell = b.cell ? ` short of (${b.cell.x}, ${b.cell.y})` : '';
      return {
        eyebrow: 'Barred',
        headline: `${name(b.barrier)} bars the way`,
        detail: mover ? `${mover} stops${cell}` : '',
        tone: 'neutral',
      };
    }
    case 'tableAnswer': {
      const t = body.value;
      if (t.dealt) {
        return {
          eyebrow: 'Temper',
          headline: `${name(t.dealt.faction)} deals ${name(t.who)} ${t.dealt.temper}`,
          detail: rw.short(t.dealt.roll),
          tone: 'neutral',
          roll: t.dealt.roll,
        };
      }
      // A PROP'S ANSWER IS NARRATED (rpg-project#959): a prop has no voice,
      // so its words stand alone, as the author wrote them, with no speaker.
      if (t.narration)
        return {
          eyebrow: 'Narration',
          headline: t.narration,
          detail: rw.withRoll('', t.roll),
          tone: 'neutral',
          roll: t.roll,
        };
      return {
        eyebrow: 'Answer',
        // The pick only: whatever the creature said is its own Speech.
        headline: `${name(t.who)}: ${t.word || 'answers'}`,
        detail: rw.withRoll('', t.roll),
        tone: 'neutral',
        roll: t.roll,
      };
    }
    case 'state': {
      const s = body.value;
      switch (s.change) {
        case StateKind.DOWNED:
          return {
            eyebrow: 'Down',
            headline: `${name(s.party)} falls`,
            detail: '',
            tone: 'danger',
          };
        case StateKind.STANCE:
          return {
            eyebrow: 'Stance',
            headline:
              `${(s.stance?.between ?? []).map(name).join(' and ')} turn ${s.stance?.stance ?? ''}`.trim(),
            detail: s.stance?.cause ? authoredWords(s.stance.cause) : '',
            tone: 'neutral',
          };
        case StateKind.CONCENTRATION_ENDED:
          return {
            eyebrow: 'Concentration',
            headline: `${name(s.party)} stops concentrating on ${s.concentration?.spell?.name || 'a spell'}`,
            detail: authoredWords(s.concentration?.reason ?? ''),
            tone: 'neutral',
          };
        case StateKind.CONDITION_REMOVED:
          return {
            eyebrow: 'Condition',
            headline: `${s.condition?.name || 'A condition'} ends on ${name(s.party)}`,
            detail: authoredWords(s.condition?.reason ?? ''),
            tone: 'neutral',
          };
        // A creature's machine moved: "Gate guard: posted → alert (heard
        // something)". No reason, no parenthetical.
        case StateKind.MACHINE: {
          const from = authoredWords(s.machine?.from ?? '');
          const to = authoredWords(s.machine?.to ?? '');
          const reason = authoredWords(s.machine?.reason ?? '');
          return {
            eyebrow: 'State',
            headline: `${name(s.party)}: ${from} → ${to}${reason ? ` (${reason})` : ''}`,
            detail: '',
            tone: 'neutral',
          };
        }
        case StateKind.EXPERIENCE:
          return {
            eyebrow: 'Experience',
            headline: `Experience gained`,
            detail: s.experience
              .map(
                (g) =>
                  `${memberName(g.character, context)} +${g.amount} (${g.total})`
              )
              .join(', '),
            tone: 'success',
          };
        default:
          return null;
      }
    }
    case 'perception': {
      const p = body.value;
      // WHO PERCEIVED IT, SAID ONE WAY (rpg-project#935): "You hear" for the
      // viewer's own, "Bea hears" for anyone else's (`perceiverSays`).
      const says = (verb: PerceptionVerb) =>
        perceiverSays(act, context.viewerMember, context.memberNames, verb);
      switch (p.sense) {
        case Sense.HEARING:
          return {
            eyebrow: 'Heard',
            headline: `${says('hear')} ${p.heard?.kind ? soundPhrase(p.heard.kind) : 'something'}`,
            // A sound's hops are ROOMS it crossed, never cells (the same
            // words a Speech's voice uses, `speechLine.hopsPhrase`).
            detail: p.heard ? hopsPhrase(p.heard.hops) : '',
            tone: 'neutral',
          };
        case Sense.DISCOVERY: {
          // The server's verdict, copied: never total against `against`.
          const roll = p.discovery?.roll;
          const verdict =
            roll?.beaten === undefined ? '' : roll.beaten ? 'passed' : 'failed';
          const ability = p.discovery?.ability ?? '';
          const check = ability ? `${ability} check` : '';
          return {
            eyebrow: 'Search',
            headline: says('search'),
            detail: withDimmed(
              rw.withRoll(`${verdict} ${check}`.trim(), roll),
              p.discovery?.dimmed
            ),
            tone: roll?.beaten ? 'success' : 'neutral',
            roll,
          };
        }
        case Sense.REVEAL:
          return {
            eyebrow: 'Found',
            headline: `${says('find')} ${authoredWords(p.revealed?.concealment ?? 'something')}`,
            detail: '',
            tone: 'success',
          };
        case Sense.SIGHT: {
          // The viewer's own sightings are drawn on the canvas, not logged.
          // A friend's (rpg-project#935) cannot be drawn — shown, never
          // known — so it is a log row: who they saw come or go.
          if (!cameThroughFriend(act, context.viewerMember)) return null;
          const seen = (ids: readonly string[]) =>
            ids.map((id) => context.memberNames?.[id] ?? id).join(', ');
          const gained = p.sighted?.gained ?? [];
          const lost = p.sighted?.lost ?? [];
          if (gained.length === 0 && lost.length === 0) return null;
          return {
            eyebrow: 'Seen',
            headline: gained.length
              ? `${says('see')} ${seen(gained)}`
              : `${says('lose sight of')} ${seen(lost)}`,
            detail:
              gained.length && lost.length
                ? `loses sight of ${seen(lost)}`
                : '',
            tone: 'neutral',
          };
        }
        default:
          return null; // cells: the canvas draws them
      }
    }
    case 'clock': {
      const c = body.value;
      switch (c.mark) {
        case ClockMark.TURN_ENDED:
          return {
            eyebrow: 'Turn',
            headline: `${name(c.turn?.next)}'s turn`,
            detail: c.turn?.member
              ? `${name(c.turn.member)} ends their turn`
              : '',
            tone: 'turn',
          };
        case ClockMark.FIGHT_FORMED:
          return {
            eyebrow: 'Fight',
            headline: 'A fight begins',
            detail: (c.fight?.order ?? []).map(name).join(', '),
            tone: 'danger',
          };
        case ClockMark.FIGHT_JOINED:
          return {
            eyebrow: 'Fight',
            headline: `${name(c.fightJoined?.member)} joins the fight`,
            detail: firstTurnPhrase(c.fightJoined),
            tone: 'danger',
          };
        case ClockMark.FIGHT_DISSOLVED:
          return {
            eyebrow: 'Fight',
            headline: 'The fight ends',
            detail: authoredWords(c.dissolved?.cause ?? ''),
            tone: 'neutral',
          };
        case ClockMark.JOINED:
          return {
            eyebrow: 'Join',
            headline: `${name(c.member)} joins`,
            detail: '',
            tone: 'neutral',
          };
        case ClockMark.EXITED: {
          const d = c.departure;
          const carried = holdingPhrase(d?.holding ?? []);
          return {
            eyebrow: 'Leave',
            headline: `${name(d?.member)} leaves${d?.exit ? ` through the ${authoredWords(d.exit)}` : ''}`,
            detail: carried ? `with ${carried}` : '',
            tone: 'neutral',
          };
        }
        case ClockMark.ARRIVED:
          return {
            eyebrow: 'Arrive',
            headline: `${authoredWords(c.arrival?.id ?? '')} arrives`,
            detail: '',
            tone: 'neutral',
          };
        case ClockMark.ENDED:
          return {
            eyebrow: 'End',
            headline: 'The run ends',
            // "captain slain — success" when the ending declares a result
            // (rpg-project#733); the ending's words alone when it does not.
            detail:
              endingResultLine(c.ending, c.outcome) ?? authoredWords(c.ending),
            tone: 'turn',
          };
        case ClockMark.WINDOW_OPENED:
          return {
            eyebrow: 'Window',
            headline: `${(c.window?.windows ?? []).map((w) => name(w.audience)).join(', ')} may react to ${name(c.window?.member)}`,
            detail: (c.window?.windows ?? [])
              .map((w) =>
                w.reaction ? withOrigin(w.reaction.name, w.reaction) : ''
              )
              .filter(Boolean)
              .join(', '),
            tone: 'neutral',
          };
        case ClockMark.ROLL_WINDOW_OPENED:
          return {
            eyebrow: 'Window',
            headline: `${name(c.rollWindow?.audience)} may use ${(c.rollWindow?.offer && withOrigin(c.rollWindow.offer.name, c.rollWindow.offer)) || 'a reaction'}`,
            detail:
              rw.named(c.rollWindow?.roll) || rw.short(c.rollWindow?.roll),
            tone: 'neutral',
            roll: c.rollWindow?.roll,
          };
        // The raise matched more beats than its bound and cut the rest: a
        // quiet line, "the raise cut 3 of 20 beats".
        case ClockMark.WAKE_CUT:
          return {
            eyebrow: 'Clock',
            headline: `the raise cut ${c.wakeCut?.dropped ?? 0} of ${c.wakeCut?.matched ?? 0} beats`,
            detail: '',
            tone: 'neutral',
          };
        default:
          return null; // a tick and the scene opening: bookkeeping
      }
    }
    // A member set down without walking, as this viewer saw it
    // (rpg-project#925). LEFT never names a destination.
    case 'relocate': {
      // The words the viewer was shown in this act ARE the line.
      const shownWords = sameAct.some(
        (a) =>
          a.body.case === 'show' &&
          a.body.value.show === ShowKind.WORDS &&
          a.body.value.member?.id === context.viewerMember
      );
      if (
        shownWords &&
        isOwnRelocation(body.value, context.viewerMember) &&
        !body.value.words
      ) {
        return null;
      }
      return {
        eyebrow: relocateEyebrow(),
        headline: relocateSentence(body.value, context.viewerMember, name),
        detail: '',
        tone: 'neutral',
      };
    }
    // Words shown on the viewer's own screen (rpg-project#989): the author's
    // words, verbatim, as the own relocation's line is. A fade has nothing
    // to say: no line in the log.
    case 'show':
      return body.value.show === ShowKind.WORDS && body.value.words
        ? {
            eyebrow: 'Shown',
            headline: body.value.words,
            detail: '',
            tone: 'neutral',
          }
        : null;
    // A step at a game table (rpg-project#1458): the line is the step's own words.
    case 'tableStep': {
      const said = tableStepLine(body.value, (id) => memberName(id, context), {
        viewer: context.viewerMember,
      });
      return said && { ...said, roll: said.roll };
    }
    case 'interact':
      return describeInteract(
        body.value,
        context,
        name,
        rw,
        cameThroughFriend(act, context.viewerMember)
      );
    case undefined:
      return null;
    default: {
      const never: never = body;
      return never;
    }
  }
}

/** What a formula line's roll was against: an attack meets an AC, the rest a DC. */
type Against = 'AC' | 'DC' | '';

/**
 * What dimmed a noticing (rpg-project#1859), from its fields as given: the
 * status that dimmed it read the one way a ref reads, whether the roll was at
 * disadvantage, and the passive shift with its sign. `dimmed by thin smoke:
 * disadvantage, passive -5`. "" when nothing dimmed it.
 */
export function dimmedWords(dimmed: Dimmed | undefined): string {
  if (!dimmed) return '';
  const effects = [
    dimmed.disadvantage ? 'disadvantage' : '',
    dimmed.passiveShift
      ? `passive ${dimmed.passiveShift > 0 ? '+' : ''}${dimmed.passiveShift}`
      : '',
  ].filter(Boolean);
  const by = dimmed.source ? `dimmed by ${refLabel(dimmed.source)}` : 'dimmed';
  return effects.length ? `${by}: ${effects.join(', ')}` : by;
}

function withDimmed(detail: string, dimmed: Dimmed | undefined): string {
  return [detail, dimmedWords(dimmed)].filter(Boolean).join(' · ');
}

/** A roll's influences after its formula: `advantage: Bless`. */
export function influenceWords(roll: Roll): string {
  const named = (kind: InfluenceKind) =>
    roll.influences
      .filter((i) => i.kind === kind)
      .map((i) =>
        // The name the rulebook recorded, or the ref's id when it recorded
        // none, read as words: `protection_fighting_style` is not a label.
        withOrigin(
          authoredWords(i.name || (refId(i.sourceRef) ?? i.sourceRef)),
          i
        )
      )
      .filter(Boolean);
  const advantage = named(InfluenceKind.ADVANTAGE);
  const disadvantage = named(InfluenceKind.DISADVANTAGE);
  return [
    advantage.length ? `advantage: ${advantage.join(', ')}` : '',
    disadvantage.length ? `disadvantage: ${disadvantage.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * A door as a reader names it. The wire qualifies a door by its site
 * ("the-mad-king/gate-wall-door"); a reader wants its own name, for a bump, an
 * open, a close, a key and a roll alike. An id with no `/` reads as it is.
 */
function doorWords(door: string): string {
  return authoredWords(door.slice(door.lastIndexOf('/') + 1));
}

function checkVerdict(roll: Roll): string {
  return roll.beaten === undefined ? '' : roll.beaten ? 'beaten' : 'not beaten';
}

/**
 * One roll as a formula: its label, total, what it was against and the
 * verdict, then its influences. `Longsword 20 vs AC 13 — hit · advantage:
 * Bless`. A table roll reads `d100: 75`. The verdict is the caller's outcome
 * word when it has one (an attack's, a cast's), else the roll's own `beaten`.
 */
export function rollFormula(
  label: string,
  roll: Roll | undefined,
  against: Against,
  outcome = ''
): string {
  if (!roll) return '';
  if (roll.of > 0) return `d${roll.of}: ${roll.total}`;
  const vs =
    roll.against !== undefined
      ? ` vs ${against ? `${against} ` : ''}${roll.against}`
      : '';
  const verdict = outcome || checkVerdict(roll);
  const influences = influenceWords(roll);
  return [
    `${`${label} ${roll.total}`.trim()}${vs}${verdict ? ` — ${verdict}` : ''}`,
    influences,
  ]
    .filter(Boolean)
    .join(' · ');
}

const CAST_VERDICT: Record<CastOutcome, string> = {
  [CastOutcome.UNSPECIFIED]: '',
  [CastOutcome.MISS]: 'missed',
  [CastOutcome.WARDED]: 'warded',
  [CastOutcome.SAVED]: 'saved',
  [CastOutcome.FAILED]: 'failed',
};

function saveVerdict(roll: Roll | undefined): string {
  return CAST_VERDICT[saveOutcome(roll)];
}

/**
 * The formula line a form shows under its describer line (R17, R37):
 * "Stealth 12 vs DC 12 — beaten", "Longsword 20 vs AC 13 — hit",
 * "Dexterity save 9 vs DC 14 — failed", "d100: 75". The label comes from the
 * body — the skill on a speak or sneak, the ability on a save or a discovery,
 * the attack's weapon, the spell — and several rolls on one act join with
 * `; `, each named by who rolled it. "" when the act carries no roll.
 *
 * Reads the act only: every number is the act's, nothing is re-added.
 */
export function formatRollFormula(
  act: Act,
  context: DescribeContext = { viewerMember: '' }
): string {
  const name = (p: Party | undefined) => partyName(p, context);
  const body = act.body;
  switch (body.case) {
    case 'tableStep':
      return (
        tableStepLine(body.value, (id) => memberName(id, context), {
          viewer: context.viewerMember,
        })?.formula ?? ''
      );
    case 'attack': {
      const a = body.value;
      if (a.outcome === AttackOutcome.WARDED) {
        const ward = a.ward;
        return rollFormula(
          ward?.ability ? `${ward.ability} save` : 'Save',
          ward?.roll,
          'DC',
          'warded'
        );
      }
      const verdict =
        a.outcome === AttackOutcome.HIT
          ? a.critical
            ? 'critical hit'
            : 'hit'
          : a.outcome === AttackOutcome.MISS
            ? 'miss'
            : '';
      return rollFormula(
        a.attack?.name || a.attack?.ref || 'Attack',
        a.roll,
        'AC',
        verdict
      );
    }
    case 'cast': {
      const c = body.value;
      const rolled = c.results.filter((r) => r.save);
      return rolled
        .map((r) => {
          const label = r.ability
            ? `${r.ability} save`
            : c.spell?.name || 'Save';
          const line = rollFormula(
            label,
            r.save,
            'DC',
            CAST_VERDICT[r.outcome] || saveVerdict(r.save)
          );
          return rolled.length > 1 ? `${name(r.target)}: ${line}` : line;
        })
        .join('; ');
    }
    case 'activate': {
      const a = body.value;
      const lines = [
        ...a.results
          .filter((r) => r.roll)
          .map((r) =>
            rollFormula(r.name || authoredWords(r.kind), r.roll, 'DC')
          ),
        ...a.saves.map((s) => {
          const line = rollFormula(
            `${s.ability} save`.trim(),
            s.roll,
            'DC',
            saveVerdict(s.roll)
          );
          return a.saves.length > 1 ? `${name(s.saver)}: ${line}` : line;
        }),
      ];
      return lines.filter(Boolean).join('; ');
    }
    case 'speech':
      return rollFormula(body.value.skill || 'Check', body.value.roll, 'DC');
    case 'interact':
      return rollFormula(
        body.value.skill ? speakSkillName(body.value.skill) : 'Check',
        body.value.roll,
        'DC'
      );
    case 'sneak':
      return rollFormula('Stealth', body.value.roll, 'DC');
    case 'save':
      return rollFormula(
        `${body.value.ability} save`.trim(),
        body.value.roll,
        'DC',
        saveVerdict(body.value.roll)
      );
    case 'deathSave':
      return rollFormula(
        'Death save',
        body.value.roll,
        'DC',
        saveVerdict(body.value.roll)
      );
    case 'door':
      return rollFormula(doorWords(body.value.door), body.value.roll, 'DC');
    case 'rest':
      return rollFormula('Hit dice', body.value.roll, 'DC');
    case 'tableAnswer':
      return rollFormula(
        '',
        body.value.dealt ? body.value.dealt.roll : body.value.roll,
        'DC'
      );
    case 'perception':
      return body.value.discovery
        ? rollFormula(
            body.value.discovery.ability || 'Check',
            body.value.discovery.roll,
            'DC'
          )
        : '';
    case 'clock':
      return body.value.rollWindow
        ? rollFormula('Roll', body.value.rollWindow.roll, '')
        : '';
    default:
      return '';
  }
}

/**
 * A THING DONE TO A PROP, as this viewer saw it (rpg-project#959). Every word
 * is content's; the client words only the generic when none was authored.
 *
 * - The doer's version is the one whose `actor` is the viewer's own
 *   character (never keyed on `words`): their own `do` words, with the check
 *   when there was one.
 * - A witness shown the thing: the actor's name and the authored seen words,
 *   or "<name> uses <thing>" when none were written.
 * - A witness who saw the actor and not the thing (`place` set, no `prop`):
 *   "<name> does something over there". Nothing names the thing.
 */
function describeInteract(
  i: InteractAct,
  context: DescribeContext,
  name: (p: Party | undefined) => string,
  rw: RollWords,
  throughFriend: boolean
): Omit<DescribedAct, 'text' | 'outcome'> {
  const actor = name(i.actor) || 'Someone';
  const own = Boolean(
    context.viewerMember && i.actor?.id === context.viewerMember
  );
  if (own) {
    const skill = i.skill ? speakSkillName(i.skill) : '';
    return {
      eyebrow: `Done${skill && i.roll ? ` · ${skill}` : ''}`,
      headline: i.words || (i.prop ? `You use ${name(i.prop)}` : 'You do it'),
      detail: rw.withRoll(skill ? `${skill} check` : '', i.roll),
      tone: i.beaten === false ? 'danger' : 'neutral',
      roll: i.roll,
    };
  }
  if (!i.prop?.id)
    return {
      eyebrow: 'Done',
      headline: i.place
        ? `${actor} does something over there`
        : `${actor} does something`,
      detail: '',
      tone: 'neutral',
    };
  // THE DOER'S OWN VERSION, SHOWN THROUGH A FRIEND (shared view): its words
  // are the doer's second person ("You lift the grate…") and never this
  // viewer's line. Only the doer's version sets `option`; a version through
  // a friend may be theirs. Either way the generic third person stands in,
  // and the corner tag says whose eyes it came through.
  const doersWords = i.option !== '' || throughFriend;
  return {
    eyebrow: 'Done',
    headline:
      i.words && !doersWords
        ? `${actor}: ${i.words}`
        : `${actor} uses ${name(i.prop)}`,
    detail: '',
    tone: 'neutral',
  };
}

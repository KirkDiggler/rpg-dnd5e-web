/**
 * WATCH A RUN S4 (rpg-project#1011): a timeline of what each creature was
 * doing across the run, folded from the same RECORD the watch draws.
 *
 * TWO THINGS PER STEP, because in the castle most guards have one machine
 * state (`ready`) and "walking the patrol", "going toward a sound" and
 * "chasing" are which table row the guard acted on, not a state:
 *
 * - THE STATE in force when the step ends: `foldRun` at the step's last row,
 *   the exact reading the map and the creature section give that step.
 * - WHAT IT DID in the step, in the record's own words: each `answered`
 *   beat it wrote (the pick: its `word` — toward, hold, attack, … — its
 *   `selector` — path, at, attacker, … — and its table `key`), or the same
 *   body inline on a `behavior_decision` (`selection`, written when the
 *   story suppressed a repeated empty hold); each `speech` it spoke; each
 *   `behavior_work` result (completed, partial: goal_not_reached …); and,
 *   when it wrote no pick, a `moved`. A party member's own act is its verb.
 *   A step where it wrote none of these shows nothing: nothing is inferred.
 *
 * Nothing here evaluates a guard or guesses an intent (machine-inspection:
 * the reader never fills a missing trace).
 */
import type { RecordRow } from '@/components/session/recordFeed';
import {
  authorStepLine,
  tableStepMark,
  tableStepWord,
} from '@/components/session/tables/tableAuthorLine';
import {
  namesInContext,
  runHasTypedSteps,
  seatedOf,
  stepMemberIds,
  tableIdOfRow,
  tableStepsIn,
  toldIsPrivate,
  untypedWords,
} from '@/components/session/tables/tableReplay';
import type { ReadBack } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';
import {
  isSenderPick,
  noAnswerOf,
  pickedListOf,
  senderPickOf,
  tableBeatsOf,
  type PickedList,
} from './answeredRow';
import { machineOf } from './machineView';
import type { MachineWords } from './machineWords';
import {
  foldRun,
  speechOf,
  stepSightOf,
  stepStartOf,
  type RunStart,
  type RunStep,
  type StepSight,
} from './runView';
import { offeredStatusOf } from './spokenTo';

/** What a member did in one step, as the record says it. */
export interface TimelineDid {
  /** What a boundary compares: each distinct `word selector` of the step,
   * in order (`toward path`, `say`, `moved`). */
  kind: string;
  /** The short mark drawn in the cell. */
  mark: string;
  /** Every recorded thing, in full, for the title and the aria label. */
  text: string;
  /** A game table's cell, said at cell width: who did what in this step, and
   * how much more sits behind it. */
  table?: TableCellWords;
  /** A line was said to this creature in the step: who said it, which
   * option and its words, and the status the read-back says it gives, if the
   * read-back names the line. Claims no status was held. */
  spokenTo?: { by: string; option: string; line: string; offered?: string };
  /** How many picks a sender asked of this creature in the step (`answered`
   * beats naming their sender, moment, list and path). Each is a line of
   * `landings`. */
  pick?: { count: number };
  /** A landing the creature did not answer (a `behavior_decision` beat's own
   * result): how many, and the engine's result word of the last, as served. */
  noAnswer?: { count: number; result: string };
  /** Every landing of this creature in the step, in record order: a sender's
   * pick (its sentence, and what he read as a quieter second line) or a
   * landing no one answered (its result word and the engine's reason). */
  landings?: Landing[];
}

/** One landing in a step, as a line of the step's list. */
export interface Landing {
  kind: 'pick' | 'no-answer';
  /** The line: the sentence, the same for the hover's first line. */
  headline: string;
  /** The quieter second line, in pieces; empty for a landing no one answered. */
  detail: string[];
  /** A landing no one answered: the engine's result word. */
  result?: string;
  /** A sender's pick: the whole list it picked from, every row as served. */
  list?: PickedList;
}

/** What a table's cell shows: its headline step as an actor and an act. */
export interface TableCellWords {
  /** The actor, shortened to fit; the full name is `actorFull`. */
  actor: string;
  /** The actor's member id, to tell two actors apart across the row. */
  actorId: string;
  actorFull: string;
  /** The headline act in one or two short words ("rolls", "turns a die"). */
  act: string;
  /** Table steps in the column beyond the headline. */
  more: number;
  /** Some step in the column was told to fewer than every seat, or to no one. */
  private: boolean;
}

export interface TimelineCell {
  /** Index into the timeline's steps. */
  step: number;
  /** The state in force when the step ended; absent when nothing says. */
  state?: string;
  did?: TimelineDid;
  /** The state differs from the previous step's. */
  stateChanged: boolean;
  /** What it did differs in kind from the last step it did something. */
  didChanged: boolean;
  /** A `state` beat moved this creature in the step: from, to and why, as
   * the record's own beat says it. */
  change?: { from: string; to: string; reason: string; about?: string };
  /** Each other role's state in force when the step ended, by role id
   * (`role_state`, rpg-project#1016); absent when it has none. */
  roles?: Readonly<Record<string, string>>;
  /** The roles a `role_state` beat moved in this step. */
  rolesChanged?: readonly string[];
  /** Its sight came or went this step: the `sighted` beats naming it as
   * observer with `gained` or `lost`. */
  sight?: StepSight;
}

export interface TimelineRow {
  id: string;
  /** Set on a game table's row (`table:<id>`): it is no creature, and the
   * label reads "Table: <name>". */
  table?: { id: string; name: string };
  party: boolean;
  cells: readonly TimelineCell[];
  /** Its other roles (`role_state`), in the order the record first names
   * them: one extra band each. Empty for a creature with none. */
  roles: readonly string[];
  /** Its state, a role's state, its sight, or what it did changed kind at
   * least once in the run. */
  changed: boolean;
}

export interface RunTimeline {
  steps: readonly RunStep[];
  rows: readonly TimelineRow[];
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** A behavior-qualified table key (`behavior/4:duty/item/0/move`, the
 * toolkit's `appendPickBeat`) as `duty/item/0/move`; any other key as is. */
export function tableKeyOf(key: string): string {
  const match = /^behavior\/(\d+):(.*)$/.exec(key);
  if (!match) return key;
  return match[2]!;
}

/** The behavior instance a qualified key names (`duty` in
 * `behavior/4:duty/item/0/move`, its length written before the colon), or
 * '' for an unqualified key. */
export function instanceOfKey(key: string): string {
  const match = /^behavior\/(\d+):(.*)$/.exec(key);
  if (!match) return '';
  return match[2]!.slice(0, Number(match[1]));
}

interface Pick {
  word: string;
  selector: string;
  key: string;
  target: string;
  path: string;
}

function pickOf(fields: Readonly<Record<string, unknown>>): Pick {
  return {
    word: str(fields.word),
    selector: str(fields.selector),
    key: str(fields.key),
    target: str(fields.target),
    path: Array.isArray(fields.path) ? `[${fields.path.join(', ')}]` : '',
  };
}

/** One pick's kind: its word and selector as the beat writes them. A pick
 * with no word is a row that only speaks (`answerWord`). */
function pickKind(pick: Pick): string {
  const word = pick.word || 'say';
  const kind = pick.selector ? `${word} ${pick.selector}` : word;
  // Two roles' rows can share a word and selector (a patrol leg and an
  // investigation's look are both `toward at`): the role tells them apart.
  const instance = instanceOfKey(pick.key);
  return instance ? `${kind} (${instance})` : kind;
}

function pickText(pick: Pick): string {
  const parts = [pickKind(pick)];
  if (pick.target) parts.push(`at ${pick.target}`);
  if (pick.key) parts.push(`row ${tableKeyOf(pick.key)}`);
  if (pick.path) parts.push(`entry ${pick.path}`);
  return parts.join(' · ');
}

/** `word selector (instance)` → its parts; the instance is '' when absent. */
function kindParts(kind: string): { base: string; instance: string }[] {
  return kind.split(' + ').map((part) => {
    const match = / \(([^()]*)\)$/.exec(part);
    return match
      ? { base: part.slice(0, match.index), instance: match[1]! }
      : { base: part, instance: '' };
  });
}

/**
 * Whether two steps' kinds are the same kind of doing: the same `word
 * selector` parts, and the same role where BOTH carry one. An engine
 * before rpg-project#1001 item 11 wrote the inline
 * `behavior_decision.selection` from the pick before it was qualified, so a
 * suppressed repeat hold reads `hold` beside the `answered` `hold (duty)`
 * the step before; that is the same hold, not a change. A newer engine
 * qualifies both, and they compare as equal strings do. The one-sided
 * match STAYS for the runs saved before (rpg-project#1017): without it an
 * old saved run would show a change at every repeated hold.
 */
export function sameKind(a: string, b: string): boolean {
  const left = kindParts(a);
  const right = kindParts(b);
  if (left.length !== right.length) return false;
  return left.every((part, i) => {
    const other = right[i]!;
    if (part.base !== other.base) return false;
    return (
      !part.instance || !other.instance || part.instance === other.instance
    );
  });
}

interface Gathered {
  kinds: string[];
  texts: string[];
  moved: boolean;
  spokenTo?: { by: string; option: string; line: string; offered?: string };
  /** Every landing of the step, in record order. */
  landings: Landing[];
}

/** What each member did in rows [from, to). */
function didIn(
  rows: readonly RecordRow[],
  from: number,
  to: number,
  step: RunStep,
  readBack: ReadBack | null = null,
  nameOf: (id: string) => string = (id) => id,
  words: MachineWords | null = null,
  tables: ReadonlyMap<string, Readonly<Record<string, unknown>>> = new Map()
): Map<string, TimelineDid> {
  const by = new Map<string, Gathered>();
  const of = (id: string): Gathered => {
    let g = by.get(id);
    if (!g) {
      g = { kinds: [], texts: [], moved: false, landings: [] };
      by.set(id, g);
    }
    return g;
  };
  // The engine's sentence for each row of a list, from the read-back.
  const machines = new Map<string, ReturnType<typeof machineOf>>();
  const sentencesOf = (
    routine: string,
    listName: string
  ): Map<number, string> => {
    const by = new Map<number, string>();
    if (!readBack || !routine) return by;
    if (!machines.has(routine))
      machines.set(routine, machineOf(readBack, routine));
    for (const r of machines.get(routine)?.tableRows ?? [])
      if (r.key === listName && r.index !== null) by.set(r.index, r.sentence);
    return by;
  };
  const kind = (g: Gathered, k: string): void => {
    if (!g.kinds.includes(k)) g.kinds.push(k);
  };
  if (step.actor) {
    const g = of(step.actor);
    kind(g, step.verb);
    g.texts.push(`${step.verb} (${step.act})`);
  }
  for (let i = from; i < to; i++) {
    const row = rows[i]!;
    const f = row.fields;
    if (!f) continue;
    switch (row.beat) {
      case 'answered': {
        const id = str(f.creature);
        if (!id) break;
        // A sender's pick says itself from this beat alone (and the list's
        // `table` beat); a beat without those fields is drawn as before.
        if (isSenderPick(f)) {
          const said = senderPickOf(f, tables, words);
          const g = of(id);
          g.landings.push({
            kind: 'pick',
            headline: said.headline,
            detail: said.detail,
            list: pickedListOf(
              f,
              tables,
              words,
              sentencesOf(str(f.routine), str(f.list))
            ),
          });
          break;
        }
        const pick = pickOf(f);
        const g = of(id);
        kind(g, pickKind(pick));
        g.texts.push(pickText(pick));
        break;
      }
      case 'behavior_decision': {
        // The pick rides inline only when no `answered` beat was written
        // for it (`pick_record` empty): never counted twice.
        const id = str(f.member);
        // A landing no one answered is its own `landing` and the step's reason.
        const none = id ? noAnswerOf(f, words) : null;
        if (none) {
          of(id).landings.push({
            kind: 'no-answer',
            headline: none.text,
            detail: [],
            result: none.result,
          });
        }
        const sel = f.selection;
        if (!id || str(f.pick_record) || typeof sel !== 'object' || !sel) break;
        const pick = pickOf(sel as Record<string, unknown>);
        const g = of(id);
        kind(g, pickKind(pick));
        g.texts.push(pickText(pick));
        break;
      }
      case 'behavior_work': {
        const id = str(f.member);
        const status = str(f.status);
        // `selected` repeats the pick; the result is what is new.
        if (!id || !status || status === 'selected') break;
        const reason = str(f.reason);
        of(id).texts.push(`work ${status}${reason ? `: ${reason}` : ''}`);
        break;
      }
      case 'spoke': {
        // A line said to this creature: it is spoken to, and nothing more is
        // claimed (the record writes no status the line may then give).
        const id = str(f.target);
        if (!id) break;
        const g = of(id);
        const option = str(f.option);
        const line = str(f.line);
        const by = nameOf(str(f.actor));
        const offered =
          offeredStatusOf(readBack, {
            option,
            target: id,
            beaten: typeof f.beaten === 'boolean' ? f.beaten : undefined,
          }) ?? undefined;
        g.spokenTo = { by, option, line, ...(offered ? { offered } : {}) };
        g.texts.push(
          `spoken to by ${by}${option ? ` (option ${option})` : ''}${line ? `: “${line}”` : ''}${offered ? `; was offered \`${offered}\` by the line` : ''}`
        );
        break;
      }
      case 'moved': {
        const id = str(f.member);
        if (id) of(id).moved = true;
        break;
      }
      case 'stayed': {
        const id = str(f.member);
        const why = str(f.why);
        if (id && why) of(id).texts.push(`stayed: ${why}`);
        break;
      }
      default:
        break;
    }
  }
  for (const line of speechOf(rows, to, from)) {
    if (!line.speaker) continue;
    const g = of(line.speaker);
    // A party member's own line is its act (`speak`): the words go in the
    // text, not a second kind beside the verb.
    if (line.speaker !== step.actor) kind(g, 'say');
    g.texts.push(
      line.words !== undefined ? `said “${line.words}”` : 'said something'
    );
  }
  const out = new Map<string, TimelineDid>();
  for (const [id, g] of by) {
    // The step's landings: the cell counts the picks; the hover says how many
    // and the first; the Timeline's list says each, in record order.
    const picks = g.landings.filter((l) => l.kind === 'pick');
    const nones = g.landings.filter((l) => l.kind === 'no-answer');
    if (picks.length > 0) g.kinds.push(`picked ×${picks.length}`);
    else if (nones.length > 0) g.kinds.push('no answer');
    if (g.landings.length > 0)
      g.texts.push(
        `${g.landings.length} landing${g.landings.length === 1 ? '' : 's'}, the first: ${g.landings[0]!.headline}`
      );
    if (g.kinds.length === 0 && g.moved) {
      g.kinds.push('moved');
      g.texts.push('moved');
    }
    if (g.kinds.length === 0) {
      // Only a work result or a stay: said in full, no kind of its own.
      if (g.texts.length > 0)
        out.set(id, {
          kind: '',
          mark: '',
          text: g.texts.join('; '),
          ...(g.spokenTo ? { spokenTo: g.spokenTo } : {}),
        });
      continue;
    }
    out.set(id, {
      kind: g.kinds.join(' + '),
      mark: [...new Set(g.kinds.map((k) => k.replace(/ \(.*\)$/, '')))].join(
        '+'
      ),
      text: g.texts.join('; '),
      ...(g.spokenTo ? { spokenTo: g.spokenTo } : {}),
      ...(g.landings.length > 0 ? { landings: g.landings } : {}),
      ...(picks.length > 0 ? { pick: { count: picks.length } } : {}),
      ...(picks.length === 0 && nones.length > 0
        ? {
            noAnswer: {
              count: nones.length,
              result: nones[nones.length - 1]!.result ?? '',
            },
          }
        : {}),
    });
  }
  return out;
}

/** The whole run's timeline: one row per member the record or the draft
 * names, one cell per step, oldest first; party rows first. */
export function timelineOf(
  start: RunStart,
  rows: readonly RecordRow[],
  names?: ReadonlyMap<string, string>,
  /** The engine's read-back, when there is one: it names the status a line
   * said to a creature offers. */
  readBack: ReadBack | null = null,
  /** The engine's machine words, when served: a moment's label and sender. */
  words: MachineWords | null = null
): RunTimeline {
  const steps = foldRun(start, rows, 0).steps;
  const tables = tableBeatsOf(rows);
  const order: string[] = [];
  const party = new Set<string>();
  const cells = new Map<string, TimelineCell[]>();
  const states: Map<string, string | undefined>[] = [];
  const dids: Map<string, TimelineDid>[] = [];
  /** Members a `state` beat moved in each step: a recorded transition is a
   * change even when no earlier state was known. */
  const transitions: Set<string>[] = [];
  /** What each member's `state` beat said in each step. */
  const changes: Map<
    string,
    { from: string; to: string; reason: string; about?: string }
  >[] = [];
  /** Each step's other roles' states, and the roles moved in it. */
  const roleStates: Map<string, Record<string, string>>[] = [];
  const roleMoves: Map<string, string[]>[] = [];
  const roleOrder = new Map<string, string[]>();
  const sights: Map<string, StepSight>[] = [];
  steps.forEach((step, index) => {
    const view = foldRun(start, rows, step.through);
    const stepStates = new Map<string, string | undefined>();
    const stepRoles = new Map<string, Record<string, string>>();
    for (const member of Object.values(view.members)) {
      if (!cells.has(member.id)) {
        cells.set(member.id, []);
        order.push(member.id);
      }
      if (member.party) party.add(member.id);
      stepStates.set(member.id, member.state);
      if (member.roleStates) {
        const known = roleOrder.get(member.id) ?? [];
        const now: Record<string, string> = {};
        for (const [role, rs] of Object.entries(member.roleStates)) {
          now[role] = rs.state;
          if (!known.includes(role)) known.push(role);
        }
        roleOrder.set(member.id, known);
        stepRoles.set(member.id, now);
      }
    }
    states.push(stepStates);
    roleStates.push(stepRoles);
    const stepSight = new Map<string, StepSight>();
    for (const s of stepSightOf(rows, step.through, stepStartOf(steps, index)))
      if (s.gained.length > 0 || s.lost.length > 0)
        stepSight.set(s.observer, s);
    sights.push(stepSight);
    const did = didIn(
      rows,
      stepStartOf(steps, index),
      step.through,
      step,
      readBack,
      (id) => names?.get(id) ?? id,
      words,
      tables
    );
    for (const id of did.keys())
      if (!cells.has(id)) {
        cells.set(id, []);
        order.push(id);
      }
    dids.push(did);
    const moved = new Set<string>();
    const changeOf = new Map<
      string,
      { from: string; to: string; reason: string; about?: string }
    >();
    const roleMoved = new Map<string, string[]>();
    /** Who a sender's moment that moved a creature's state was about, as the
     * landing says it (`landing.about` on a `stepped` decision), by creature
     * and the state it moved him to. */
    const steppedAbout = new Map<string, string>();
    for (let i = stepStartOf(steps, index); i < step.through; i++) {
      const r = rows[i]!;
      const id = str(r.fields?.member);
      if (r.beat === 'behavior_decision' && id) {
        const landing = r.fields?.landing as
          | { result?: unknown; about?: unknown }
          | undefined;
        const about = str(landing?.about);
        if (landing && str(landing.result) === 'stepped' && about)
          for (const o of Array.isArray(r.fields?.outcomes)
            ? (r.fields.outcomes as { after?: unknown }[])
            : [])
            if (str(o.after)) steppedAbout.set(`${id}|${str(o.after)}`, about);
      }
      if (r.beat === 'state' && id && str(r.fields?.to)) {
        moved.add(id);
        const before = changeOf.get(id);
        changeOf.set(id, {
          from: before?.from ?? str(r.fields?.from),
          to: str(r.fields?.to),
          reason: str(r.fields?.reason),
        });
      }
      const role = str(r.fields?.role);
      if (r.beat === 'role_state' && id && role && str(r.fields?.to)) {
        const list = roleMoved.get(id) ?? [];
        if (!list.includes(role)) list.push(role);
        roleMoved.set(id, list);
      }
    }
    for (const [id, change] of changeOf) {
      const about = steppedAbout.get(`${id}|${change.to}`);
      if (about) change.about = about;
    }
    transitions.push(moved);
    changes.push(changeOf);
    roleMoves.push(roleMoved);
  });
  const timelineRows: TimelineRow[] = order.map((id) => {
    let lastKind = '';
    let changed = false;
    const row: TimelineCell[] = steps.map((_, index) => {
      const state = states[index]!.get(id);
      const prior = index > 0 ? states[index - 1]!.get(id) : undefined;
      const transitioned = transitions[index]!.has(id);
      const stateChanged =
        transitioned || (index > 0 && state !== undefined && prior !== state);
      const did = dids[index]!.get(id);
      const didChanged =
        !!did?.kind && lastKind !== '' && !sameKind(did.kind, lastKind);
      if (did?.kind) lastKind = did.kind;
      if (didChanged || transitioned || (stateChanged && prior !== undefined))
        changed = true;
      const cell: TimelineCell = {
        step: index,
        state,
        did,
        stateChanged,
        didChanged,
      };
      const change = changes[index]!.get(id);
      if (change) cell.change = change;
      const roles = roleStates[index]!.get(id);
      if (roles) cell.roles = roles;
      const rolesChanged = roleMoves[index]!.get(id);
      if (rolesChanged) {
        cell.rolesChanged = rolesChanged;
        changed = true;
      }
      // FIRST LIGHT is not a change: the engine opens every run with each
      // observer gaining whoever is already in view (encounter.go
      // NewEncounter), the sight counterpart of a first-known state, which
      // the state rule above does not count either. Step 0 gets no mark.
      const sight = index > 0 ? sights[index]!.get(id) : undefined;
      if (sight) {
        cell.sight = sight;
        changed = true;
      }
      return cell;
    });
    return {
      id,
      party: party.has(id),
      cells: row,
      roles: roleOrder.get(id) ?? [],
      changed,
    };
  });
  timelineRows.sort((a, b) => Number(b.party) - Number(a.party));
  return {
    steps,
    rows: [...timelineRows, ...tableRowsOf(rows, steps, names)],
  };
}

/** `Fighter` for `Fighter Smith`, `Off-duty` for `Off-duty gambler`: the first
 * word (split on whitespace only), kept to what fits a 72 px cell. */
function shortName(full: string): string {
  const first = full.split(/\s+/)[0] ?? full;
  return first.length > 9 ? `${first.slice(0, 8)}…` : first;
}

/** A member with no name shows a short readable tail of its id, not its prefix. */
function idTail(id: string): string {
  const alnum = id.replace(/[^a-z0-9]/gi, '');
  return `…${alnum.slice(-5)}`;
}

/**
 * Two actors of one table row that shorten to the same word are told apart in
 * the cell by their order of first appearance along the row ("Off-duty 1",
 * "Off-duty 2"), the same on every cell of the row.
 */
function tellActorsApart(cells: readonly TimelineCell[]): void {
  const byShort = new Map<string, string[]>();
  for (const cell of cells) {
    const words = cell.did?.table;
    if (!words) continue;
    const ids = byShort.get(words.actor) ?? [];
    if (!ids.includes(words.actorId)) ids.push(words.actorId);
    byShort.set(words.actor, ids);
  }
  for (const cell of cells) {
    const words = cell.did?.table;
    if (!words) continue;
    const ids = byShort.get(words.actor)!;
    if (ids.length > 1) {
      words.actor = `${words.actor} ${ids.indexOf(words.actorId) + 1}`;
      // The hover agrees with the cell: it carries the id whenever the cell is
      // numbered. An unnamed member's hover already is the id: said once.
      if (
        words.actorFull !== words.actorId &&
        !words.actorFull.includes(`(${words.actorId})`)
      )
        words.actorFull = `${words.actorFull} (${words.actorId})`;
    }
  }
}

/**
 * A table cell at cell width: the column's headline step (the one the party
 * actor made when the column holds it, else the first) as an actor and an act,
 * with the number of steps behind it and whether any was told to fewer than
 * every seat. Nothing here is worked out: the actor is the step's own seat.
 */
function cellWordsOf(
  column: ReturnType<typeof tableStepsIn>,
  partyActor: string,
  names: ReadonlyMap<string, string> | undefined,
  typedRun: boolean
): TableCellWords {
  const owner = (entry: (typeof column)[number]): string =>
    entry.step?.seatMemberId ||
    entry.step?.by?.id ||
    (typeof entry.row.fields?.actor === 'string' ? entry.row.fields.actor : '');
  const headline =
    column.find((entry) => !!partyActor && owner(entry) === partyActor) ??
    column[0]!;
  const actorId = owner(headline);
  const named = !!actorId && names?.has(actorId);
  const base = named ? names!.get(actorId)! : actorId || 'Table';
  // The hover names the actor as the step's own seats read, twins by id.
  const context = namesInContext(names ?? new Map(), stepMemberIds(headline));
  const full = actorId ? (context.get(actorId) ?? actorId) : 'Table';
  const act = headline.step
    ? tableStepWord(headline.step.kind, headline.step.table?.game?.words)
    : typedRun && headline.row.fields?.step === 'compared'
      ? 'compared (untyped)'
      : 'save again';
  return {
    actor: named || !actorId ? shortName(base) : idTail(actorId),
    actorId,
    actorFull: full,
    act,
    more: column.length - 1,
    private: column.some((entry) =>
      toldIsPrivate(entry.audience, seatedOf(entry.step))
    ),
  };
}

/** The row id a selection of a game table carries. */
export const TABLE_ROW_PREFIX = 'table:';

/** The table a row id names, or null when it is a creature's. */
export function tableOfRowId(id: string | null): string | null {
  return id !== null && id.startsWith(TABLE_ROW_PREFIX)
    ? id.slice(TABLE_ROW_PREFIX.length)
    : null;
}

/**
 * One row per game table the record names, below the creatures. A table's
 * cell in a step is that step's table steps in words, from the typed steps
 * the server hands the studio; a step the record holds untyped (a file saved
 * before the typed step) says so in the cell and is never left blank.
 */
function tableRowsOf(
  rows: readonly RecordRow[],
  steps: readonly RunStep[],
  names?: ReadonlyMap<string, string>
): TimelineRow[] {
  const typedRun = runHasTypedSteps(rows);
  const order: string[] = [];
  const labels = new Map<string, string>();
  for (const row of rows) {
    if (row.beat !== 'table_step') continue;
    const id = tableIdOfRow(row);
    if (!order.includes(id)) order.push(id);
    const named = row.tableStep?.table?.name;
    if (named && !labels.has(id)) labels.set(id, named);
  }
  return order.map((id) => {
    const cells: TimelineCell[] = steps.map((_, index) => {
      const from = stepStartOf(steps, index);
      const column = tableStepsIn(rows, from, steps[index]!.through, id);
      const marks: string[] = [];
      const sentences = column.map((entry) => {
        if (!entry.step) {
          if (!marks.includes('·')) marks.push('·');
          return untypedWords(entry.row, typedRun);
        }
        const mark = tableStepMark(entry.step.kind);
        if (!marks.includes(mark)) marks.push(mark);
        const entryNames = namesInContext(
          names ?? new Map(),
          stepMemberIds(entry)
        );
        const said = authorStepLine(
          entry.step,
          (id) => entryNames.get(id) ?? id
        );
        return said.detail
          ? `${said.headline} (${said.detail})`
          : said.headline;
      });
      const did: TimelineDid | undefined =
        column.length > 0
          ? {
              kind: 'table',
              mark: marks.join(''),
              text: sentences.join('; '),
              table: cellWordsOf(column, steps[index]!.actor, names, typedRun),
            }
          : undefined;
      return {
        step: index,
        did,
        stateChanged: false,
        didChanged: false,
      };
    });
    tellActorsApart(cells);
    return {
      id: `${TABLE_ROW_PREFIX}${id}`,
      table: { id, name: labels.get(id) ?? (id || 'unnamed table') },
      party: false,
      cells,
      roles: [],
      changed: true,
    };
  });
}

/** The rows shown: every party row, and the others (only those that changed
 * when `onlyChanged`). */
export function shownTimelineRows(
  timeline: RunTimeline,
  onlyChanged: boolean,
  selected: string | null = null
): TimelineRow[] {
  return timeline.rows.filter(
    (row) => row.party || !onlyChanged || row.changed || row.id === selected
  );
}

/** More creatures than this and "Only creatures that changed" starts on. */
export const TIMELINE_HANDFUL = 5;

/** A contiguous run of one state along a row, for the band. */
export interface StateSegment {
  state: string | undefined;
  from: number;
  length: number;
  /** The `state` beat that began this run, when one did: "sober → drunk". */
  change?: { from: string; to: string; reason: string; about?: string };
}

export function stateSegments(cells: readonly TimelineCell[]): StateSegment[] {
  const segments = segmentsBy(cells, (cell) => cell.state);
  // A band that begins at a `state` beat says the change it began with.
  for (const seg of segments) {
    const change = cells[seg.from]?.change;
    if (change && change.to === seg.state) seg.change = change;
  }
  return segments;
}

/** One other role's band along a row (rpg-project#1016): a new segment
 * where its state differs, or where a `role_state` beat moved it (a solid
 * edge, even back into the same state). */
export function roleSegments(
  cells: readonly TimelineCell[],
  role: string
): (StateSegment & { edge: boolean })[] {
  const out: (StateSegment & { edge: boolean })[] = [];
  for (const cell of cells) {
    const state = cell.roles?.[role];
    const moved = cell.rolesChanged?.includes(role) ?? false;
    const last = out[out.length - 1];
    if (last && last.state === state && !moved) last.length++;
    else out.push({ state, from: cell.step, length: 1, edge: moved });
  }
  return out;
}

function segmentsBy(
  cells: readonly TimelineCell[],
  of: (cell: TimelineCell) => string | undefined
): StateSegment[] {
  const out: StateSegment[] = [];
  for (const cell of cells) {
    const state = of(cell);
    const last = out[out.length - 1];
    if (last && last.state === state) last.length++;
    else out.push({ state, from: cell.step, length: 1 });
  }
  return out;
}

/** A stable band colour for a state name: the same name, the same colour. */
export const STATE_COLOURS = [
  '#2f6f8f',
  '#8a5a2b',
  '#4f7a3a',
  '#7a3f73',
  '#8f3b3b',
  '#3c6e6a',
  '#6b6b2a',
  '#4a4f8f',
] as const;

export function stateColour(state: string): string {
  let h = 0;
  for (let i = 0; i < state.length; i++)
    h = (h * 31 + state.charCodeAt(i)) >>> 0;
  return STATE_COLOURS[h % STATE_COLOURS.length]!;
}

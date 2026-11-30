import { useSessionActivate } from '@/api/useSessionActivate';
import { useSessionAttack } from '@/api/useSessionAttack';
import { useSessionCast } from '@/api/useSessionCast';
import { useSessionDeathSave } from '@/api/useSessionDeathSave';
import { useSessionEndTurn } from '@/api/useSessionEndTurn';
import { useSessionInteract } from '@/api/useSessionInteract';
import { useSessionReact } from '@/api/useSessionReact';
import { useSessionSpeak, type SpeakTarget } from '@/api/useSessionSpeak';
import type { SessionRefreshKey } from '@/components/session/useCoalescedSessionRefreshes';
import type {
  DicePresentationEvent,
  DicePresentationReleasedEvent,
} from '@/components/ui/dice/dicePresentationEvent';
import { useDialValues } from '@/feel/dialStore';
import type { ActivityCueRequest } from '@/npc-activities/activityTypes';
import type { ActivityCueSettlement } from '@/npc-activities/sayActivityPresentation';
import type { DeathSaveResponse } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import {
  ClockKind,
  DeathSaveContinuation,
  ReactChoice,
  TargetKind,
  Verb,
  type Declaration,
  type Footprint,
  type Participant,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  ClockMark,
  Sense,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type SetStateAction,
} from 'react';
import type { CubeCoord } from '../../hex-grid/hexMath';
import type { ActDeliveryMetadata } from '../actFeed';
import { attackReachFor } from '../clickToAct';
import { positionToCube } from '../positionBridge';
import type { MoveOutcome } from '../useSessionWalk';
import type { TurnBeat } from '../useTurnOrderFollow';
import type { PresentWalk } from '../walkPresentation';
import { wardedCastNotice } from '../wardBeat';
import { actStoryId } from './actStory';
import { caughtNotice } from './caughtNotice';
import { isDeathSaveExecutableShape } from './deathSaveDeclaration';
import { formatRollNamed, formatRollShort } from './describeAct';
import {
  isMultiMemberDeclaration,
  toggleMemberTarget,
} from './memberTargeting';
import { reactionWindowDeclaration } from './reactionWindow';
import { useRelocateCut, type RelocateCut } from './relocateCut';
import {
  isKeptRollAct,
  isMovedOnRefusal,
  isSentenceRefusal,
  isStaleDeclarationRefusal,
  MOVED_ON_MESSAGE,
  refusalNotice,
  ROLL_KEPT_MESSAGE,
  selectCombatExperience,
  SPEAK_MOVED_ON_MESSAGE,
  staleDeclarationMessage,
} from './selection';
import { speakAddressOf, type HailFocus } from './speakAddress';
import {
  interactThing,
  offersAnything,
  sameSpeakTarget,
  speakLine,
  speakLinesFor,
} from './speakOptions';
import type {
  CombatExperienceAttackOutcome,
  CombatExperienceLogMode,
  CombatExperiencePhase,
  CombatExperiencePresentationState,
  CombatExperienceRollWindow,
  CombatExperienceStoryExchange,
} from './types';
import {
  attackResponseFact,
  deathSaveResponseFact,
  useCombatPresentation,
} from './useCombatPresentation';
import { useCombatStoryPacing } from './useCombatStoryPacing';
import { promptsForMember } from './verbRegistry';

/**
 * Whether this member may act on the clock as it stands.
 *
 * THE RULE IS THE CLOCK'S, NOT THE VERB'S (rpg-project#785). The turn clock
 * hands the floor to one member at a time, so only the active member acts.
 * The world clock has no active member: every row Afford returned on it is
 * this member's to take, priced in rounds of the world rather than slots of a
 * turn (R1). Which verbs those are is Afford's answer and never this
 * client's; a per-verb list here once let Speak through and refused the
 * Attack, Cast and Activate rows the server had sent.
 */
function actsOnThisClock(
  clock: ClockKind,
  active: string | null | undefined,
  member: string
): boolean {
  return (
    clock === ClockKind.WORLD || (clock === ClockKind.TURN && active === member)
  );
}

const EMPTY_INTERACTION: CombatExperiencePresentationState = Object.freeze({
  armedDeclarationId: null,
  selectedCandidateMember: null,
  movementSelected: false,
  selectedCandidateMembers: Object.freeze([]),
  optionDeclarationId: null,
  selectedOption: null,
  speakTarget: null,
  changedOptionNotice: null,
});

export const TURN_NOTICE_MS = 1800;

interface StaleRecovery {
  readonly declarationId: string;
  readonly verb: Verb;
  readonly target?: string;
}

interface ReceivedRollWindow {
  rollArithmetic?: string;
  readonly presentationId?: string;
  readonly storyId: string;
  readonly offerRef: string;
  readonly roll: number;
  readonly total: number;
  readonly session: string;
  readonly seq: bigint;
  readonly source: ActDeliveryMetadata['source'];
  readonly receivedDuringLocalAttack: boolean;
  readonly bypassDiceSettlement?: boolean;
}

export interface UseSessionCombatExperienceArgs {
  /** Presentation interaction only; legacy callers keep append-only selection. */
  memberTargetingMode?: 'legacy' | 'map-first';
  session: string;
  member: string;
  clock: ClockKind;
  active: string;
  authorityFresh: boolean;
  memberNames?: ReadonlyMap<string, string>;
  memberRoles?: ReadonlyMap<string, 'player' | 'monster'>;
  participants: readonly Participant[];
  declarations: readonly Declaration[];
  invalidateAuthoritySnapshots: () => void;
  scheduleRefresh: (keys: readonly SessionRefreshKey[]) => void;
  /** The viewer's own cell, from their `where` read — the listener's cell a
   * `heard` beat's bearing is measured from (rpg-project#569). Presentation
   * only: it never reaches a command. Null or absent while unknown. */
  viewerCell?: { readonly x: number; readonly y: number } | null;
  /** The turn order follows the paced story's driven turns (rpg-project#685). */
  onTurnBeat?: (beat: TurnBeat) => void;
  onPresentWalk?: PresentWalk;
  presentableMembers?: ReadonlySet<string>;
  presentableActivityMembers?: ReadonlySet<string>;
  /**
   * Walk toward a Speak target that is beyond interaction reach
   * (rpg-project#753 R4): the caller composes the Move path from the map it
   * holds and sends it. Returns true when a Move was dispatched, and then
   * calls exactly one of `outcome`'s two for THAT Move. Absent, a far
   * target's click means nothing, as before.
   */
  approach?: (target: SpeakTarget, outcome: MoveOutcome) => boolean;
  /**
   * Walk to the server's `approach` cell for an Attack candidate
   * (rpg-project#872): the caller plans the ordinary route on the map it
   * holds and sends it. Returns true when a Move was dispatched, and then
   * calls exactly one of `outcome`'s two for THAT Move. Absent, a hostile out
   * of reach is never walked to.
   */
  walkToApproach?: (cell: CubeCoord, outcome: MoveOutcome) => boolean;
}

export interface UseSessionCombatExperienceResult {
  presentationState: CombatExperiencePresentationState;
  phase: CombatExperiencePhase;
  showTurnNotice: boolean;
  logMode: CombatExperienceLogMode;
  story: readonly CombatExperienceStoryExchange[];
  result?: CombatExperienceAttackOutcome;
  /** The roll an open post-roll window is asking about, and the offer it was
   * recorded against. Null when no such beat is outstanding. */
  rollWindow: CombatExperienceRollWindow | null;
  /** Accepted provider result retained for the release/continuation layer. */
  pendingDeathSaveResponse?: DeathSaveResponse;
  /** Explicit presentation authority for current-state Death Save concealment. */
  concealsDeathSaveTruth: boolean;
  concealedDeathSavePresentationKey?: string;
  /** Targets whose attack roll has not been revealed on screen yet. The map
   * holds their downed reveal until it has — see `downedReveal.ts`. */
  unresolvedAttackTargets: ReadonlySet<string>;
  diceEvents: readonly DicePresentationEvent[];
  diceSemanticFallback: boolean;
  diceWitnessRole: 'roller' | 'spectator';
  diceRollerName: string;
  pacingNotice: string | null;
  monsterTurnIds: ReadonlySet<string>;
  onNotificationInteractionChange: (interacting: boolean) => void;
  heldMovementMembers: ReadonlySet<string>;
  activityCues: ReadonlyMap<string, ActivityCueRequest>;
  settleActivityCue: (input: ActivityCueSettlement) => void;
  endTurnBlocked: boolean;
  /** `choice` is supplied only for a VERB_REACT declaration: the answer to
   * an open reaction window. */
  onSelectDeclaration: (declaration: Declaration, choice?: ReactChoice) => void;
  /** Answer the open option menu with one of the ids the declaration listed;
   * the cast then arms or fires exactly as an option-less one would. */
  onSelectCastOption: (optionId: string) => void;
  /** Explicitly replace an armed cast's option; unlike icon re-selection, clears picks. */
  onChangeCastOption: (declaration: Declaration) => void;
  /** Close the option menu without casting. Nothing has been sent yet. */
  onCancelCastOption: () => void;
  onTargetClick: (target: string) => void;
  /** Speak's first step: pick (or with null, un-pick) who to talk to. */
  onChooseSpeakTarget: (target: SpeakTarget | null) => void;
  /** Speak's second step: say the chosen target's line with this option id. */
  onSpeakOption: (optionId: string) => void;
  /** Do the chosen prop's thing with this option id (rpg-project#959). */
  onInteractOption: (optionId: string) => void;
  /** A click on a prop's cell with nothing armed (rpg-project#959): true
   * when its menu opened; false leaves the click to the floor. */
  onPropClick: (prop: string) => boolean;
  /** The floor walk a prop's click becomes when its menu did not open: on
   * arrival the menu opens if the fresh offer lists anything for it. */
  propMenuOnArrival: (prop: string) => MoveOutcome;
  /** A plain walk elsewhere drops a prop's carried click. */
  cancelPropArrival: () => void;
  /**
   * A click on a creature or prop while Speak is armed, from the map. One the
   * offer already lists is chosen exactly as `onChooseSpeakTarget` would;
   * one it does not (beyond reach) is walked toward, and Speak re-arms on the
   * first fresh offer after the walk — with that target's lines open when the
   * offer now has them (rpg-project#753 R4).
   */
  onApproachTarget: (target: SpeakTarget) => void;
  /** Click a hostile to attack (rpg-project#872 D1): swing at once when the
   * Attack row has him in reach, walk to its `approach` cell and swing on
   * arrival when it has one, otherwise nothing. */
  onStrike: (target: string) => void;
  /** Speak to a creature from its menu (rpg-project#872 D3). */
  onSpeakTo: (subject: string) => void;
  /**
   * The guard whose hail last opened the reply panel (rpg-project#923), for
   * the camera to centre on once per opening. Null when no address stands.
   */
  hailFocus: HailFocus | null;
  /**
   * The viewer's own character being set down elsewhere, as a cut
   * (rpg-project#925): the veil's phase and words, and where the camera goes.
   * Null when no cut plays.
   */
  relocateCut: RelocateCut | null;
  onConfirmTargets: () => void;
  /** The cell an armed caster-edge cast is aimed toward, in the wire's own
   * axial coordinates. A reference the engine reads, never a computed shape:
   * which cells the spell covers is derived server-side. */
  onCellClick: (cell: { x: number; y: number }) => void;
  /** Whether a floor click belongs to an armed cast rather than to walking.
   * The one fact the map's single ground-click seam routes on. */
  cellCastArmed: boolean;
  /** Provider-authored presentation data from that exact armed CELL cast. */
  cellCastFootprint?: Footprint;
  cellCastDeclarationId?: string;
  /** Combat movement preview/intent is available only after explicit Move. */
  movementEnabled: boolean;
  /** Clear a selected action locally; also bound to Escape. */
  onCancelSelection: () => void;
  onEndTurn: (declaration: Declaration) => void;
  onLogModeChange: (mode: CombatExperienceLogMode) => void;
  onDiceReleaseRequest: (event: DicePresentationReleasedEvent) => void;
  onDiceSemanticReleaseRequest: () => void;
  onWitnessDiceSettlement: (presentationId: string) => void;
  /** Synchronous event-sequence authority revocation. */
  invalidateAuthority: () => void;
  /** Unified FAILED_PRECONDITION selector recovery used by Move too. */
  recoverStaleDeclaration: (
    declarationId: string,
    verb: Verb,
    target?: string
  ) => void;
  /** One same-id run of acts, whole and in order (rpg-project#630). */
  acceptStreamActs: (
    run: readonly Act[],
    metadata: ActDeliveryMetadata
  ) => void;
}

/**
 * What an authority refresh leaves of the current interaction when nothing
 * else carries it: an open Speak panel is carried (rpg-project#924), every
 * other armed offer is dropped. Asked of the last-good declarations, because
 * the armed id was minted by them.
 */
function conversationOf(
  current: CombatExperiencePresentationState,
  declarations: readonly Declaration[]
): CombatExperiencePresentationState {
  if (current.conversationSelected) return current;
  if (current.armedDeclarationId === null) return EMPTY_INTERACTION;
  const armed = declarations.filter(
    (declaration) => declaration.id === current.armedDeclarationId
  );
  return armed.length === 1 && armed[0]!.verb === Verb.SPEAK
    ? { ...current, conversationSelected: true }
    : EMPTY_INTERACTION;
}

function uniqueCurrentDeclaration(
  declarations: readonly Declaration[],
  candidate: Declaration,
  verb: Verb,
  // ONE OR MORE KINDS, because a verb can have more than one shape that means
  // "resolve now". A cast fires immediately whether it names nobody (True
  // Strike, on the caster) or names a shape and lets the server work out who
  // is standing in it (Thunderclap). A rest parameter widens this without
  // touching the single-kind callers.
  ...targetKinds: readonly TargetKind[]
): Declaration | undefined {
  const matches = declarations.filter(
    (declaration) => declaration.id === candidate.id
  );
  if (matches.length !== 1 || matches[0] !== candidate) return undefined;
  const current = matches[0];
  if (
    !current ||
    current.id.length === 0 ||
    current.verb !== verb ||
    !targetKinds.includes(current.targetKind) ||
    !current.available
  ) {
    return undefined;
  }
  return current;
}

/**
 * Whether the option in hand is still one this declaration asks for.
 *
 * BOTH DIRECTIONS REFUSE, because both are INVALID_ARGUMENT on the wire. A
 * declaration that lists options and carries no answer is a cast missing an
 * input the player was asked for; one that lists none and carries an answer is
 * a cast with a spare. Sending either would mean learning by refusal what the
 * declaration had already said, and the second would do it after the menu had
 * gone stale under a fresh Afford — the precise moment the word the player
 * picked stops meaning anything.
 *
 * THE IDS ARE COMPARED, NEVER PARSED. Which ids exist is the server's list and
 * an open one; this asks only whether the one in hand is still on it.
 */
function castOptionIsCurrent(
  declaration: Declaration,
  option: string | null | undefined
): boolean {
  if (declaration.options.length === 0) return !option;
  if (!option) return false;
  return (
    declaration.options.filter((offered) => offered.id === option).length === 1
  );
}

function refreshedWhy(
  declarations: readonly Declaration[],
  recovery: StaleRecovery
) {
  const matches = declarations.filter(
    (declaration) =>
      declaration.id === recovery.declarationId &&
      declaration.verb === recovery.verb
  );
  if (matches.length !== 1) return undefined;
  const declaration = matches[0]!;
  if (declaration.why?.text) return declaration.why;
  if (recovery.target) {
    const candidates = declaration.candidates.filter(
      (candidate) => candidate.member === recovery.target
    );
    if (candidates.length === 1 && candidates[0]?.why?.text) {
      return candidates[0].why;
    }
  }
  return undefined;
}

/** Wrap a verb sender so sending it marks `sent` (rpg-project#1370). */
function useOwnVerb<A extends unknown[], R>(
  sent: { current: boolean },
  send: (...args: A) => R
): (...args: A) => R {
  return useCallback(
    (...args: A): R => {
      sent.current = true;
      return send(...args);
    },
    [sent, send]
  );
}

/** Production interaction/controller seam around the shared renderer. */
export function useSessionCombatExperience({
  session,
  member,
  clock,
  active,
  authorityFresh,
  memberNames,
  memberRoles,
  participants,
  declarations,
  invalidateAuthoritySnapshots,
  scheduleRefresh,
  memberTargetingMode = 'legacy',
  viewerCell = null,
  onTurnBeat,
  onPresentWalk,
  presentableMembers,
  presentableActivityMembers,
  approach,
  walkToApproach,
}: UseSessionCombatExperienceArgs): UseSessionCombatExperienceResult {
  const [notificationInteraction, setNotificationInteraction] = useState(false);
  const pauseWhileReading = useDialValues().notificationPausePlayback === 'on';
  const viewerCellRef = useRef(viewerCell);
  viewerCellRef.current = viewerCell;
  const [interaction, setInteractionState] =
    useState<CombatExperiencePresentationState>(EMPTY_INTERACTION);
  const interactionRef = useRef(interaction);
  const selectionEpochRef = useRef(0);
  // Event/effect writes are synchronous at this boundary. Batched target clicks
  // read the last intent, not the render before the batch; RPCs stay outside
  // React updater functions. A cancelled/replaced selection gets a new epoch.
  const setInteraction = useCallback(
    (update: SetStateAction<CombatExperiencePresentationState>): void => {
      const previous = interactionRef.current;
      const next = typeof update === 'function' ? update(previous) : update;
      if (
        next === EMPTY_INTERACTION ||
        next.armedDeclarationId !== previous.armedDeclarationId ||
        next.optionDeclarationId !== previous.optionDeclarationId ||
        next.selectedOption !== previous.selectedOption
      ) {
        selectionEpochRef.current += 1;
      }
      interactionRef.current = next;
      setInteractionState(next);
    },
    []
  );
  const interactionScope = useMemo(
    () => ({ session, member, memberTargetingMode }),
    [session, member, memberTargetingMode]
  );
  const activeInteractionScope = useRef(interactionScope);
  useLayoutEffect(() => {
    if (activeInteractionScope.current === interactionScope) return;
    activeInteractionScope.current = interactionScope;
    setInteraction(EMPTY_INTERACTION);
    setTargeting(false);
  }, [interactionScope, setInteraction]);
  const [targeting, setTargeting] = useState(false);
  const [logMode, setLogMode] = useState<CombatExperienceLogMode>('story');
  /**
   * The d20 the open post-roll window is asking about (rpg-project#398).
   *
   * KEPT HERE AND NOT READ OFF AFFORD, because Afford does not carry it: the
   * declaration says what may be spent, and only `RollWindowOpened` says what
   * was rolled — the struck beat that would otherwise carry the numbers is not
   * written until after the answer.
   *
   * IT IS NOT CLEARED WHEN THE DECLARATION VANISHES, on purpose. The beat
   * arrives BEFORE the Afford refetch it schedules, so a rule that dropped the
   * numbers whenever no window was currently posed would wipe them in the gap
   * between the two. It is cleared when the answer is sent, which is the exact
   * moment the window closes, and it is matched to the offer it was recorded
   * for so a second window's panel can never borrow the first's numbers.
   */
  const [receivedRollWindow, setReceivedRollWindow] =
    useState<ReceivedRollWindow | null>(null);
  const [showTurnNotice, setShowTurnNotice] = useState(false);
  const [pendingDeathSaveResponse, setPendingDeathSaveResponse] =
    useState<DeathSaveResponse>();
  const attackInFlightRef = useRef(false);
  const deathSaveInFlightRef = useRef(false);
  const attemptedDeathSaveDeclarationIdRef = useRef<string | null>(null);
  const endTurnInFlightRef = useRef(false);
  const automaticEndTurnRef = useRef(false);
  const manualEndTurnBlockedRef = useRef(false);
  const activateInFlightRef = useRef(false);
  const castInFlightRef = useRef(false);
  const speakInFlightRef = useRef(false);
  /**
   * THE APPROACH INTENT (rpg-project#753 R4). A far Speak target's click
   * becomes a Move; the accepted Move revokes every armed offer, Speak
   * included, so the intent is what carries the click across the walk.
   * `walked` turns true only when THIS approach's Move is accepted — never
   * on another verb's revocation — and a refusal drops the intent; the next
   * fresh offer after acceptance is the one read at the new cell, and it
   * settles the intent.
   */
  /** A Speak approach carried across its walk (rpg-project#753 R4). With
   * `menuOnly` it is a prop's click carried across a plain walk
   * (rpg-project#959): on arrival the prop's menu opens when the fresh offer
   * lists anything for it, and nothing opens when it does not. */
  const approachRef = useRef<{
    target: SpeakTarget;
    walked: boolean;
    menuOnly?: boolean;
  } | null>(null);
  /** THE STRIKE INTENT (rpg-project#872): a hostile's click carried across
   * the walk to the server's approach cell; see `onStrike`. */
  const strikeRef = useRef<{
    target: string;
    walked: boolean;
    arrived: boolean;
  } | null>(null);
  /**
   * THE HAIL (rpg-project#923). `hailDismissedRef` is the address the player
   * closed (Escape or any cancel), kept only while that address stands
   * without a break, so the panel does not spring back at him; in memory
   * only, so a reload while addressed opens it again. `hailOpenRef` is the
   * panel the hail itself opened, so the address ending closes it and only
   * it. `standingAddressKeyRef` lets a cancel name the address it closes.
   */
  const hailDismissedRef = useRef<string | null>(null);
  const hailOpenRef = useRef<{
    key: string;
    declarationId: string;
    guard: string;
    /** What opened it: a standing address, or a line said to this member. */
    source: 'address' | 'line';
  } | null>(null);
  /**
   * A LINE SAID TO THIS MEMBER (rpg-project#989, slice 8g): the latest live
   * line with words, said to them by someone else, waiting for a fresh read.
   * `since` is the offer current when it arrived; only a different array is
   * the fresh read that judges it. `linesSeenRef` is every such line already
   * remembered, so a line is judged once however often it is delivered.
   */
  const lineToMeRef = useRef<{
    speaker: string;
    utterance: string;
    since: readonly Declaration[];
  } | null>(null);
  const linesSeenRef = useRef<Set<string>>(new Set());
  const standingAddressKeyRef = useRef<string | null>(null);
  const hailSequenceRef = useRef(0);
  const relocate = useRelocateCut();
  const [hailFocus, setHailFocus] = useState<HailFocus | null>(null);
  const approachArgRef = useRef(approach);
  approachArgRef.current = approach;
  const reactInFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const declarationsRef = useRef(declarations);
  const staleRecoveryRef = useRef<StaleRecovery | null>(null);
  const authorityRef = useRef({ clock, active, fresh: authorityFresh });
  // WORLD movement is already the active interaction. Remember that concrete
  // clock across the transient UNSPECIFIED synchronization bubble so entering
  // combat can carry the intent exactly once instead of looking like a fresh
  // turn default.
  const previousConcreteClockRef = useRef(clock);
  const carryWorldMovementRef = useRef(clock === ClockKind.WORLD);
  declarationsRef.current = declarations;
  authorityRef.current = { clock, active, fresh: authorityFresh };

  useEffect(() => {
    // StrictMode performs a setup → cleanup → setup probe on one mount.
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const onCancelSelection = useCallback(() => {
    // A deliberate cancellation also consumes any not-yet-materialized WORLD
    // carry. A later routine TURN refresh must not silently bring Move back.
    carryWorldMovementRef.current = false;
    approachRef.current = null;
    strikeRef.current = null;
    // A cancel while a guard addresses this member closes his hail for as
    // long as that address stands (rpg-project#923).
    if (standingAddressKeyRef.current !== null) {
      hailDismissedRef.current = standingAddressKeyRef.current;
    }
    hailOpenRef.current = null;
    setInteraction(EMPTY_INTERACTION);
    setTargeting(false);
  }, [setInteraction]);

  const selectionIsCancellable =
    interaction.movementSelected === true ||
    targeting ||
    interaction.optionDeclarationId != null;
  useEffect(() => {
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && selectionIsCancellable) {
        onCancelSelection();
      }
    };
    window.addEventListener('keydown', cancelOnEscape);
    return () => window.removeEventListener('keydown', cancelOnEscape);
  }, [onCancelSelection, selectionIsCancellable]);

  const presentationMemberNames = useMemo(
    () => Object.fromEntries(memberNames ?? []),
    [memberNames]
  );
  const presentationMemberRoles = useMemo(
    () => Object.fromEntries(memberRoles ?? []),
    [memberRoles]
  );
  const presentation = useCombatPresentation({
    session,
    viewerMember: member,
    memberNames: presentationMemberNames,
    memberRoles: presentationMemberRoles,
  });
  // A ROLL WINDOW CLOSED FOR THE VIEWER WITHOUT AN ANSWER (rpg-project#924):
  // the holder walked out of reach, or the conversation released the hold,
  // and nothing was spent. The numbers go with it once a FRESH Afford — read
  // after the beat that revoked authority, so never the gap the comment on
  // `receivedRollWindow` warns about — poses no window at all; otherwise the
  // stale d20 would keep the client looking busy and block the hail.
  useEffect(() => {
    if (!authorityFresh || receivedRollWindow === null) return;
    if (reactionWindowDeclaration(declarations)) return;
    setReceivedRollWindow(null);
  }, [authorityFresh, declarations, receivedRollWindow]);

  const rollWindow = useMemo<CombatExperienceRollWindow | null>(() => {
    const received = receivedRollWindow;
    if (!received || received.session !== session) return null;
    const matchingPresentation = presentation.state.presentations.find(
      (record) =>
        !record.conflicted &&
        (record.responseAccepted ||
          (record.act?.body.case === 'clock' &&
            record.act.body.value.mark === ClockMark.ROLL_WINDOW_OPENED)) &&
        record.localPlayerOwned &&
        record.authority.kind === 'attack' &&
        record.session === received.session &&
        (received.presentationId
          ? record.presentationId === received.presentationId
          : record.seq === received.seq) &&
        record.authority.roller === member &&
        record.authority.roll === received.roll &&
        record.authority.total === received.total
    );
    const awaitsDiceSettlement =
      !received.bypassDiceSettlement &&
      received.source === 'live' &&
      (received.receivedDuringLocalAttack ||
        (matchingPresentation !== undefined &&
          matchingPresentation.settlement !== 'auto'));
    return {
      storyId: received.storyId,
      offerRef: received.offerRef,
      rollArithmetic: received.rollArithmetic,
      roll: received.roll,
      total: received.total,
      presentationId:
        received.presentationId ?? matchingPresentation?.presentationId,
      awaitsDiceSettlement,
    };
  }, [member, presentation.state.presentations, receivedRollWindow, session]);
  manualEndTurnBlockedRef.current = presentation.blocksManualEndTurn;
  const pacing = useCombatStoryPacing({
    paused: pauseWhileReading && notificationInteraction,
    session,
    member,
    participants,
    memberNames,
    story: presentation.story,
    result: presentation.result,
    onTurnBeat,
    onPresentWalk,
    presentableMembers,
    presentableActivityMembers,
  });
  // THIS HOOK'S OWN VERBS (rpg-project#1370). Set when the hook SENDS Attack,
  // DeathSave, Activate, Cast, Speak, Interact, EndTurn or React; cleared at
  // the next fresh read. The player's own walk is sent by the route, not
  // here, so a walk is deliberately NOT marked: it may raise the notice below.
  const ownVerbSentRef = useRef(false);
  const attack = useOwnVerb(ownVerbSentRef, useSessionAttack().attack);
  const deathSave = useOwnVerb(ownVerbSentRef, useSessionDeathSave().deathSave);
  const activate = useOwnVerb(ownVerbSentRef, useSessionActivate().activate);
  const cast = useOwnVerb(ownVerbSentRef, useSessionCast().cast);
  const speak = useOwnVerb(ownVerbSentRef, useSessionSpeak().speak);
  const interact = useOwnVerb(ownVerbSentRef, useSessionInteract().interact);
  const endTurn = useOwnVerb(ownVerbSentRef, useSessionEndTurn().endTurn);
  const react = useOwnVerb(ownVerbSentRef, useSessionReact().react);

  const invalidateAuthority = useCallback(() => {
    authorityRef.current = { ...authorityRef.current, fresh: false };
    invalidateAuthoritySnapshots();
    setInteraction((current) =>
      staleRecoveryRef.current
        ? {
            ...EMPTY_INTERACTION,
            changedOptionNotice:
              current.changedOptionNotice ?? staleDeclarationMessage(),
          }
        : current.movementSelected
          ? current
          : // A Speak approach owns its own re-arm (`approachRef`); the
            // conversation is carried only when no walk is settling it.
            approachRef.current
            ? EMPTY_INTERACTION
            : conversationOf(current, declarationsRef.current)
    );
    setTargeting(interactionRef.current.conversationSelected === true);
  }, [invalidateAuthoritySnapshots, setInteraction]);

  /**
   * Re-open the conversation on `target` from the next fresh offer, with a
   * quiet notice (rpg-project#924). Used when Speak is refused because the
   * conversation moved on: the panel stays on screen showing the last-good
   * lines, and re-reads them the moment Turn/Afford are current again.
   */
  const reopenConversation = useCallback(
    (declarationId: string, target: SpeakTarget, notice: string): void => {
      if (!mountedRef.current) return;
      authorityRef.current = { ...authorityRef.current, fresh: false };
      invalidateAuthoritySnapshots();
      setInteraction({
        ...EMPTY_INTERACTION,
        armedDeclarationId: declarationId,
        speakTarget: target,
        conversationSelected: true,
        changedOptionNotice: notice,
      });
      setTargeting(true);
      scheduleRefresh(['turn', 'afford']);
    },
    [invalidateAuthoritySnapshots, scheduleRefresh, setInteraction]
  );

  const recoverStaleDeclaration = useCallback(
    (declarationId: string, verb: Verb, target?: string) => {
      if (!mountedRef.current) return;
      staleRecoveryRef.current = { declarationId, verb, target };
      authorityRef.current = { ...authorityRef.current, fresh: false };
      invalidateAuthoritySnapshots();
      setInteraction({
        ...EMPTY_INTERACTION,
        changedOptionNotice: staleDeclarationMessage(),
      });
      setTargeting(false);
      scheduleRefresh(['turn', 'afford']);
    },
    [invalidateAuthoritySnapshots, scheduleRefresh, setInteraction]
  );

  // Only a coherent, successful refreshed pair may add provider-authored
  // why.text to the generic stale-declaration copy.
  useEffect(() => {
    const recovery = staleRecoveryRef.current;
    if (!authorityFresh || !recovery) return;
    staleRecoveryRef.current = null;
    setInteraction({
      ...EMPTY_INTERACTION,
      changedOptionNotice: staleDeclarationMessage(
        refreshedWhy(declarations, recovery)
      ),
    });
  }, [authorityFresh, declarations, setInteraction]);

  useEffect(() => {
    if (clock === ClockKind.WORLD) {
      if (previousConcreteClockRef.current !== ClockKind.WORLD) {
        carryWorldMovementRef.current = true;
      }
      previousConcreteClockRef.current = ClockKind.WORLD;
      return;
    }
    // Keep WORLD as the last concrete state while Turn/Afford disagree during
    // the fight-start bubble. UNSPECIFIED is synchronization, not a new mode.
    if (clock !== ClockKind.TURN) return;

    previousConcreteClockRef.current = ClockKind.TURN;
    if (!authorityFresh || !carryWorldMovementRef.current) return;
    carryWorldMovementRef.current = false;
    // Never overwrite an action the player managed to choose while snapshots
    // settled. That choice supersedes free-roam movement.
    if (
      interaction.armedDeclarationId !== null ||
      interaction.optionDeclarationId != null
    ) {
      return;
    }
    const moves = declarations.filter(
      (declaration) =>
        declaration.verb === Verb.MOVE &&
        declaration.targetKind === TargetKind.PATH &&
        declaration.id.length > 0
    );
    if (moves.length !== 1) return;
    setInteraction({
      ...EMPTY_INTERACTION,
      armedDeclarationId: moves[0]!.id,
      movementSelected: true,
    });
    setTargeting(false);
  }, [authorityFresh, clock, declarations, interaction, setInteraction]);

  // A selector is only fenced for the authoritative generation in which it
  // was attempted. Stale/loading snapshots retain the fence because their
  // last-good declarations cannot prove that generation advanced. A fresh
  // snapshot that no longer carries the executable offer provides that proof,
  // allowing a later generation to reuse even the same opaque selector.
  useEffect(() => {
    const attemptedId = attemptedDeathSaveDeclarationIdRef.current;
    if (
      !authorityFresh ||
      attemptedId === null ||
      declarations.some(
        (declaration) =>
          declaration.id === attemptedId &&
          isDeathSaveExecutableShape(declaration, 'execute')
      )
    ) {
      return;
    }
    attemptedDeathSaveDeclarationIdRef.current = null;
  }, [authorityFresh, declarations]);

  const { armedIsCurrent, presentationState } = useMemo(() => {
    if (interaction.conversationSelected) {
      // THE OPEN CONVERSATION IS CARRIED, like Move (rpg-project#924). While
      // authority is being re-read the panel keeps the last-good lines on
      // screen (display only: `armedSpeak` sends nothing until it is fresh).
      // Once fresh it binds to the one current Speak offer and keeps the same
      // target when that target still has lines, else steps back to the
      // target list; with no Speak offer the panel closes. The notice, if
      // any, rides along.
      if (!authorityFresh) {
        return { armedIsCurrent: true, presentationState: interaction };
      }
      const speaks = declarations.filter(
        (declaration) =>
          declaration.verb === Verb.SPEAK &&
          declaration.targetKind === TargetKind.MEMBER &&
          declaration.available &&
          declaration.id.length > 0
      );
      const speak =
        speaks.length === 1 && actsOnThisClock(clock, active, member)
          ? speaks[0]!
          : undefined;
      return {
        armedIsCurrent: speak !== undefined,
        presentationState: speak
          ? {
              ...EMPTY_INTERACTION,
              armedDeclarationId: speak.id,
              speakTarget:
                interaction.speakTarget &&
                offersAnything(speak, interaction.speakTarget)
                  ? interaction.speakTarget
                  : null,
              // Kept: the next revocation (the act after this one) carries
              // the panel again. A render can still see the old `fresh`
              // between the revocation and the re-read.
              conversationSelected: true,
              changedOptionNotice: interaction.changedOptionNotice,
            }
          : {
              ...EMPTY_INTERACTION,
              changedOptionNotice: interaction.changedOptionNotice,
            },
      };
    }
    if (interaction.movementSelected) {
      // Movement is a chosen interaction mode, not ownership of one snapshot's
      // selector. Keep it selected while routine Turn/Afford refreshes are in
      // flight, then bind it to the refreshed Move declaration. This preserves
      // the player's choice after a walk without making stale authority
      // executable or automatically selecting Move on a later turn.
      if (!authorityFresh) {
        return { armedIsCurrent: true, presentationState: interaction };
      }
      const moveDeclarations = declarations.filter(
        (declaration) =>
          declaration.verb === Verb.MOVE &&
          declaration.targetKind === TargetKind.PATH &&
          declaration.id.length > 0
      );
      const availableMoves = moveDeclarations.filter(
        (declaration) => declaration.available
      );
      const currentMove =
        availableMoves.length === 1
          ? availableMoves[0]
          : availableMoves.length === 0 && moveDeclarations.length === 1
            ? moveDeclarations[0]
            : undefined;
      const current = clock === ClockKind.TURN && currentMove !== undefined;
      return {
        armedIsCurrent: current,
        presentationState: current
          ? {
              ...interaction,
              armedDeclarationId: currentMove.id,
            }
          : EMPTY_INTERACTION,
      };
    }

    const armedMatches =
      interaction.armedDeclarationId === null
        ? []
        : declarations.filter(
            (declaration) => declaration.id === interaction.armedDeclarationId
          );
    // EVERY VERB THAT PROMPTS FOR A MEMBER, not Attack alone. Arming is the
    // same for all of them — hold an offer, wait for a candidate the server
    // ruled — and `onTargetClick` already accepts both (`targetTakingVerb`).
    // Pinned to ATTACK here, arming Bardic Inspiration or Help was judged
    // incoherent one render later and torn down as "that option changed",
    // with no RPC sent and nothing for the player to review: the offer was
    // unchanged, and two reads of Afford return it byte for byte.
    const armedVerb = armedMatches[0]?.verb;
    const armedKind = armedMatches[0]?.targetKind;
    // ASKED OF THE ONE REGISTRY (rpg-dnd5e-web#1104). This was the fourth of
    // six hand-written verb lists, and it is the one whose omission produced
    // the ugliest symptom: a verb that arms and is not listed here is judged
    // incoherent ONE RENDER LATER and torn down as "that option changed",
    // with no RPC sent and nothing for the player to review — the offer was
    // never withdrawn, and two reads of Afford return it byte for byte.
    // Bardic Inspiration shipped that bug; so did Thunderwave.
    const promptsForMemberNow =
      promptsForMember(armedVerb) && armedKind === TargetKind.MEMBER;
    // A CELL CAST ARMS FOR THE SAME REASON AND IS JUDGED THE SAME WAY. What
    // it waits for is a place rather than a creature, which changes what the
    // next click means and nothing about whether holding the offer is
    // coherent. Left out of this check, Thunderwave armed and was torn down
    // one render later as "that option changed" — the exact failure the
    // comment above records for Bardic Inspiration.
    const promptsForCell =
      armedVerb === Verb.CAST && armedKind === TargetKind.CELL;
    // AN ARMED OFFER ON THE WORLD CLOCK IS COHERENT (rpg-project#785): there
    // is no turn to be out of, and the server sent the row. Judged by the
    // turn rule, it armed and was torn down one render later as "that option
    // changed", the exact symptom rpg-dnd5e-web#1104 catalogues, arriving
    // from the clock rather than from a missing verb.
    const current =
      authorityFresh &&
      actsOnThisClock(clock, active, member) &&
      armedMatches.length === 1 &&
      (promptsForMemberNow || promptsForCell) &&
      armedMatches[0]?.available &&
      // A CHOSEN SPEAK TARGET MUST STILL HAVE SOMETHING TO HEAR. A fresh
      // Afford that gated its last line (or lost sight of it) leaves the line
      // step with nothing to draw, so the offer is judged changed rather than
      // left open on an empty list (rpg-project#569).
      (armedVerb !== Verb.SPEAK ||
        !interaction.speakTarget ||
        offersAnything(armedMatches[0], interaction.speakTarget));
    return {
      armedIsCurrent: current,
      presentationState: current
        ? interaction
        : interaction.armedDeclarationId === null
          ? interaction
          : {
              ...EMPTY_INTERACTION,
              changedOptionNotice: staleDeclarationMessage(
                armedMatches.length === 1 ? armedMatches[0]?.why : undefined
              ),
            },
    };
  }, [active, authorityFresh, clock, declarations, interaction, member]);

  // Bind a carried conversation to the fresh offer the coherence check read
  // (or close it when there is none), only when that changes what is armed
  // or who is spoken to. Declared before the hail so, on one commit, the hail
  // sees the rebound panel rather than the carry.
  useEffect(() => {
    if (!interaction.conversationSelected || !authorityFresh) return;
    if (
      presentationState.armedDeclarationId === interaction.armedDeclarationId &&
      (presentationState.speakTarget ?? null) ===
        (interaction.speakTarget ?? null)
    ) {
      return;
    }
    const opened = hailOpenRef.current;
    if (
      opened &&
      opened.declarationId === interaction.armedDeclarationId &&
      presentationState.armedDeclarationId !== null
    ) {
      hailOpenRef.current = {
        ...opened,
        declarationId: presentationState.armedDeclarationId,
      };
    }
    setInteraction(presentationState);
    setTargeting(presentationState.armedDeclarationId !== null);
  }, [
    authorityFresh,
    interaction.armedDeclarationId,
    interaction.conversationSelected,
    presentationState,
    setInteraction,
  ]);

  // THE OPEN LINES SAY WHEN THEY CHANGED UNDER YOU (rpg-project#989, #1370).
  // The revisions the open panel last showed for its target are the baseline.
  // A fresh read that gives a line of that same target another revision, with
  // none of this hook's own verbs sent since, shows SPEAK_MOVED_ON_MESSAGE.
  // After an own verb the first fresh read (the verb's refresh, or the echo of
  // its acts on the stream) takes its revisions as the new baseline silently;
  // the other one then shows the same revisions. A walk is sent by the route,
  // so a walk that changed a line DOES show it, as an act on the stream does.
  const linesBaselineRef = useRef<{
    key: string;
    revisions: Map<string, bigint>;
  } | null>(null);
  const linesSeenDeclarationsRef = useRef<readonly Declaration[] | null>(null);
  useEffect(() => {
    if (!authorityFresh) return;
    const read = linesSeenDeclarationsRef.current !== declarations;
    linesSeenDeclarationsRef.current = declarations;
    const target = presentationState.speakTarget;
    const armed = declarations.find(
      (candidate) => candidate.id === presentationState.armedDeclarationId
    );
    const revisions = new Map<string, bigint>();
    if (presentationState.conversationSelected && target && armed) {
      for (const line of speakLinesFor(armed, target)) {
        revisions.set(line.optionId, line.revision);
      }
    }
    const key = target ? `${target.case}:${target.value}` : '';
    const open = revisions.size > 0 && key !== '';
    const before = linesBaselineRef.current;
    const ownRead = ownVerbSentRef.current;
    if (read) ownVerbSentRef.current = false;
    linesBaselineRef.current = open ? { key, revisions } : null;
    if (!read || !open || ownRead || !before || before.key !== key) return;
    for (const [optionId, revision] of revisions) {
      const was = before.revisions.get(optionId);
      if (was !== undefined && was !== revision) {
        setInteraction((current) =>
          current.conversationSelected && current.changedOptionNotice === null
            ? { ...current, changedOptionNotice: SPEAK_MOVED_ON_MESSAGE }
            : current
        );
        return;
      }
    }
  }, [authorityFresh, declarations, presentationState, setInteraction]);

  useEffect(() => {
    const remappedMovement =
      interaction.movementSelected &&
      interaction.armedDeclarationId !== presentationState.armedDeclarationId;
    if (
      interaction.armedDeclarationId !== null &&
      (!armedIsCurrent || remappedMovement)
    ) {
      setInteraction(presentationState);
      setTargeting(false);
    }
  }, [
    armedIsCurrent,
    interaction.armedDeclarationId,
    interaction.movementSelected,
    presentationState,
    setInteraction,
  ]);

  const selectionEpoch = selectionEpochRef.current;
  const selectionIsCurrent = useCallback(
    (): boolean =>
      mountedRef.current &&
      activeInteractionScope.current === interactionScope &&
      selectionEpochRef.current === selectionEpoch,
    [interactionScope, selectionEpoch]
  );

  const previousActiveRef = useRef<string | null>(null);
  useEffect(() => {
    const current = clock === ClockKind.TURN ? active : null;
    if (current === member && previousActiveRef.current !== member) {
      setShowTurnNotice(true);
      const timeout = setTimeout(
        () => setShowTurnNotice(false),
        TURN_NOTICE_MS
      );
      previousActiveRef.current = current;
      return () => {
        clearTimeout(timeout);
        if (previousActiveRef.current === current) {
          previousActiveRef.current = null;
        }
      };
    }
    previousActiveRef.current = current;
  }, [active, clock, member]);

  const openCastOptionTray = useCallback(
    (candidate: Declaration): void => {
      if (
        !mountedRef.current ||
        activeInteractionScope.current !== interactionScope ||
        !authorityRef.current.fresh ||
        !actsOnThisClock(
          authorityRef.current.clock,
          authorityRef.current.active,
          member
        ) ||
        castInFlightRef.current
      )
        return;
      const current = uniqueCurrentDeclaration(
        declarationsRef.current,
        candidate,
        Verb.CAST,
        TargetKind.NONE,
        TargetKind.AREA,
        TargetKind.CELL,
        TargetKind.MEMBER
      );
      if (!current?.options.length) return;
      setInteraction({ ...EMPTY_INTERACTION, optionDeclarationId: current.id });
      setTargeting(false);
    },
    [interactionScope, member, setInteraction]
  );

  /**
   * Arm or fire a cast, once every input the declaration named is in hand.
   *
   * ONE BODY FOR BOTH DOORS. A cast reaches this from the row click when it
   * offers no choice, and from the option menu when it does; what happens next
   * is identical either way, because the chosen word is an input the cast
   * carries rather than a different spell. Two copies of the target-kind
   * branch below would be two places for it to drift, and the CELL/MEMBER/
   * fire-now split is exactly the part a second copy would get wrong.
   *
   * THE WORD RIDES ALONG TO WHEREVER THE CAST IS SENT FROM. A cast that fires
   * on the click takes it as an argument, because this clears the interaction
   * before firing; one that arms parks it in the interaction, where the target
   * click and the ground click read it back.
   */
  const beginCast = useCallback(
    (candidate: Declaration, option: string | null) => {
      // A CELL CAST ARMS AND WAITS FOR THE GROUND. It carries no candidates,
      // like an area cast, and that resemblance is the trap: Thunderclap
      // fires on the row click because nobody and nothing is chosen, while
      // Thunderwave still needs the direction its cube points. Firing here
      // would send a cast the server refuses for a missing cell.
      if (candidate.targetKind === TargetKind.CELL) {
        const current = uniqueCurrentDeclaration(
          declarationsRef.current,
          candidate,
          Verb.CAST,
          TargetKind.CELL
        );
        if (!current) return;
        setInteraction({
          armedDeclarationId: current.id,
          selectedCandidateMember: null,
          selectedCandidateMembers: [],
          optionDeclarationId: null,
          selectedOption: option,
          changedOptionNotice: null,
        });
        setTargeting(true);
        return;
      }
      if (candidate.targetKind === TargetKind.MEMBER) {
        const current = uniqueCurrentDeclaration(
          declarationsRef.current,
          candidate,
          Verb.CAST,
          TargetKind.MEMBER
        );
        if (!current) return;
        setInteraction({
          armedDeclarationId: current.id,
          selectedCandidateMember: null,
          selectedCandidateMembers: [],
          optionDeclarationId: null,
          selectedOption: option,
          changedOptionNotice: null,
        });
        setTargeting(true);
        return;
      }
      // A DECLARATION THAT FIRES ON THE CLICK STILL CLEARS WHATEVER WAS ARMED.
      // Targeted actions replace the interaction with their own arm, while
      // immediate actions have to empty it before sending. Otherwise a spell
      // could go out on the wire while the panel still showed the previous
      // Attack or Move selection.
      setInteraction(EMPTY_INTERACTION);
      setTargeting(false);
      runCastRef.current(candidate, option);
    },
    [setInteraction]
  );

  const onSelectDeclaration = useCallback(
    (candidate: Declaration, choice?: ReactChoice, option?: string) => {
      // THE ONE VERB THAT IS NOT DECLARED ON ITS OWNER'S TURN. Every other
      // offer here is gated on the initiative standing with this member,
      // which is exactly the state a reaction window is NOT in: the mover
      // holds the turn and the fight is frozen on this viewer's answer. The
      // freshness gate stays — an answer echoed from a stale Afford is still
      // a stale selector, and the server refuses it. A window is posed on
      // either clock now: in free roam a player's own waiting roll (a spoken
      // check) is a REACT row beside a live panel (rpg-project#924), so the
      // answer is not gated on the turn clock.
      const answeringWindow = candidate.verb === Verb.REACT;
      // EVERY ROW AFFORD SENDS ON THE WORLD CLOCK IS OFFERED TO THIS MEMBER
      // (rpg-project#785). The world clock has no turn to be out of; the
      // server prices each action as a round of the world. Gated on the turn
      // here, the row Afford sent would arm and be refused by this client
      // before the request was ever made: the longsword was drawn and the
      // click did nothing.
      const clockNow = authorityRef.current.clock;
      if (
        !mountedRef.current ||
        !authorityRef.current.fresh ||
        (answeringWindow
          ? clockNow !== ClockKind.TURN && clockNow !== ClockKind.WORLD
          : !actsOnThisClock(clockNow, authorityRef.current.active, member))
      ) {
        return;
      }
      if (
        isMultiMemberDeclaration(candidate) &&
        uniqueCurrentDeclaration(
          declarationsRef.current,
          candidate,
          candidate.verb,
          TargetKind.MEMBER
        )
      ) {
        if (candidate.verb !== Verb.CAST) {
          setInteraction({
            ...EMPTY_INTERACTION,
            changedOptionNotice:
              'This action does not support multiple targets in this client.',
          });
          setTargeting(false);
          return;
        }
        if (
          memberTargetingMode === 'map-first' &&
          interactionRef.current.armedDeclarationId === candidate.id
        )
          return;
      }
      // Any explicit declaration supersedes a pending free-roam carry. This
      // stays false across ordinary refreshed declarations.
      carryWorldMovementRef.current = false;

      if (answeringWindow) {
        // UNSPECIFIED IS NOT A DEFAULT. The dock sends one of the two
        // answers or nothing at all; guessing here would swing a reaction
        // the player never chose.
        if (choice === undefined || choice === ReactChoice.UNSPECIFIED) return;
        // THE WINDOW'S OWN TARGET KIND, not a constant. A movement window is
        // posed with the mover as its single member candidate; a post-roll
        // window is about the viewer's own d20 and names nobody, so Afford
        // poses it with TARGET_KIND_NONE. Pinning MEMBER here would silently
        // drop every answer to the second kind.
        const current = uniqueCurrentDeclaration(
          declarationsRef.current,
          candidate,
          Verb.REACT,
          candidate.targetKind
        );
        if (!current || reactInFlightRef.current) return;
        if (
          choice === ReactChoice.STRIKE &&
          current.options.length > 0 &&
          !current.options.some((entry) => entry.id === option)
        )
          return;
        reactInFlightRef.current = true;
        // IN FREE ROAM THE PANEL BESIDE THE WINDOW IS LIVE (rpg-project#924):
        // answering one's own waiting roll does not close an open
        // conversation; the refresh after the answer carries it.
        if (clockNow !== ClockKind.WORLD) {
          setInteraction(EMPTY_INTERACTION);
          setTargeting(false);
        }
        void (async () => {
          try {
            const answered = await react({
              session,
              member,
              declarationId: current.id,
              choice,
              option: choice === ReactChoice.STRIKE ? option : undefined,
            });
            if (!mountedRef.current) return;
            // The window is answered and its numbers are spent with it. The
            // next one brings its own beat; a leftover roll shown under a
            // later question would be a number from a die already resolved.
            setReceivedRollWindow(null);
            invalidateAuthority();
            // A ROLL IS KEPT (rpg-project#938): the speaker had walked away
            // before this answer, so the server settled it declined — the
            // die kept, whatever was chosen. Said, not an error.
            if (answered.rollKept) {
              setInteraction((now) => ({
                ...now,
                changedOptionNotice: ROLL_KEPT_MESSAGE,
              }));
            }
            scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
          } catch (error) {
            if (!mountedRef.current) return;
            if (isMovedOnRefusal(error)) {
              // THE HOLD IS GONE (rpg-project#924): the roll this answered
              // was released before the answer landed. Nothing was spent;
              // not an error — re-read the offer with a quiet notice.
              // An open conversation beside it is carried, not closed.
              setReceivedRollWindow(null);
              invalidateAuthority();
              setInteraction((now) => ({
                ...now,
                changedOptionNotice: MOVED_ON_MESSAGE,
              }));
              scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
            } else if (isStaleDeclarationRefusal(error)) {
              recoverStaleDeclaration(current.id, Verb.REACT);
            } else {
              // Ambiguous either way: the answer may have committed and
              // resumed the turn before the response was lost. Fail closed,
              // keep the message, reconcile, and never retry — a replayed
              // answer would be a second swing.
              const notice = refusalNotice('Reaction', error);
              invalidateAuthority();
              setInteraction({
                ...EMPTY_INTERACTION,
                changedOptionNotice: notice,
              });
              scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
            }
          } finally {
            reactInFlightRef.current = false;
          }
        })();
        return;
      }

      if (candidate.verb === Verb.ATTACK) {
        const current = uniqueCurrentDeclaration(
          declarationsRef.current,
          candidate,
          Verb.ATTACK,
          TargetKind.MEMBER
        );
        if (!current) return;
        setInteraction({
          armedDeclarationId: current.id,
          selectedCandidateMember: null,
          changedOptionNotice: null,
        });
        setTargeting(true);
        return;
      }

      // A THREAT ARMS EXACTLY LIKE A SWING (rpg-project#454): same candidate
      // rows, same server-ruled availability, same two-step interaction. The
      // only thing that differs downstream is which RPC runs — and that the
      // threat sends no selector back, because its request has no field for
      // one.
      //
      // ITS CANDIDATES POINT THE OTHER WAY, which nothing here needs to know.
      // Afford lists the members who can see the ACTOR rather than the ones
      // the actor can see, because that is the direction a threat travels.
      // This client reads the list and never the direction.
      // SPEAK, WHICH REPLACED BOTH SOCIAL VERBS (rpg-project#569), arms the
      // same way. What differs is after the arm: the target click opens that
      // target's lines rather than sending, and the line click sends.
      if (candidate.verb === Verb.SPEAK) {
        const current = uniqueCurrentDeclaration(
          declarationsRef.current,
          candidate,
          candidate.verb,
          TargetKind.MEMBER
        );
        if (!current) return;
        setInteraction({
          armedDeclarationId: current.id,
          selectedCandidateMember: null,
          changedOptionNotice: null,
        });
        setTargeting(true);
        return;
      }

      if (candidate.verb === Verb.DEATH_SAVE) {
        if (!isDeathSaveExecutableShape(candidate, 'execute')) return;
        const current = uniqueCurrentDeclaration(
          declarationsRef.current,
          candidate,
          Verb.DEATH_SAVE,
          TargetKind.NONE
        );
        if (
          !current ||
          !isDeathSaveExecutableShape(current, 'execute') ||
          deathSaveInFlightRef.current ||
          attemptedDeathSaveDeclarationIdRef.current === current.id
        )
          return;
        setInteraction(EMPTY_INTERACTION);
        setTargeting(false);
        deathSaveInFlightRef.current = true;
        void (async () => {
          try {
            const response = await deathSave({
              session,
              member,
              declarationId: current.id,
            });
            if (!mountedRef.current) return;
            attemptedDeathSaveDeclarationIdRef.current = current.id;
            setPendingDeathSaveResponse(response);
            presentation.acceptDeathSaveResponse(
              deathSaveResponseFact({ session, member, response })
            );
            invalidateAuthority();
            scheduleRefresh(['characterData', 'turn', 'afford']);
          } catch (error) {
            if (!mountedRef.current) return;
            if (isStaleDeclarationRefusal(error)) {
              recoverStaleDeclaration(current.id, Verb.DEATH_SAVE);
            } else {
              attemptedDeathSaveDeclarationIdRef.current = current.id;
              const notice = refusalNotice('Death Save', error);
              invalidateAuthority();
              setInteraction({
                ...EMPTY_INTERACTION,
                changedOptionNotice: notice,
              });
              scheduleRefresh(['characterData', 'turn', 'afford']);
            }
          } finally {
            deathSaveInFlightRef.current = false;
          }
        })();
        return;
      }

      if (candidate.verb === Verb.MOVE) {
        const current = uniqueCurrentDeclaration(
          declarationsRef.current,
          candidate,
          Verb.MOVE,
          TargetKind.PATH
        );
        if (!current) return;
        setInteraction({
          ...EMPTY_INTERACTION,
          armedDeclarationId: current.id,
          movementSelected: true,
        });
        setTargeting(false);
        return;
      }

      // AN ACTIVATION THAT PROMPTS FOR NOBODY FIRES ON THE CLICK. Five of the
      // six do: there is nothing to wait for, and a two-step interaction would
      // be ceremony.
      //
      // Help is the exception and arms exactly like Attack — same candidate
      // rows, same server-ruled availability, same selector echoed back. The
      // only thing that differs downstream is which RPC runs.
      if (candidate.verb === Verb.ACTIVATE) {
        if (candidate.targetKind === TargetKind.MEMBER) {
          const current = uniqueCurrentDeclaration(
            declarationsRef.current,
            candidate,
            Verb.ACTIVATE,
            TargetKind.MEMBER
          );
          if (!current) return;
          setInteraction({
            armedDeclarationId: current.id,
            selectedCandidateMember: null,
            changedOptionNotice: null,
          });
          setTargeting(true);
          return;
        }
        // A DECLARATION THAT FIRES ON THE CLICK STILL CLEARS WHAT WAS ARMED.
        // Targeted actions replace the interaction with their own arm, while
        // immediate actions have to empty it before sending. Otherwise an
        // ability could resolve while Move or a target-taking action remained
        // visibly selected.
        setInteraction(EMPTY_INTERACTION);
        setTargeting(false);
        runActivateRef.current(candidate);
        return;
      }

      // A CAST ARMS OR FIRES BY ITS TARGET KIND, exactly as an activation
      // does. Vicious Mockery names a creature, so it arms and waits for a
      // candidate the server ruled; True Strike is cast on the caster, so
      // there is nothing to wait for and it fires on the click.
      //
      // AREA fires on the click too, for a different reason worth keeping
      // straight: not that the spell lands on the caster, but that nobody is
      // chosen at all. The server derives who is caught from the shape the
      // spell declares, so the declaration carries no candidates and there is
      // nothing here to prompt for.
      if (candidate.verb === Verb.CAST) {
        // A CAST THAT LISTS WORDS ASKS FOR ONE BEFORE ANYTHING ELSE.
        //
        // ONE ROW, NOT ONE PER WORD. Command speaks Approach, Flee or Grovel,
        // and three rows for it would make the dock's row count a function of
        // every spell's vocabulary — and a spell with two choices a grid. The
        // declaration carries the menu and the request carries the answer, the
        // way the aimed cell already works: the offer says an input is needed
        // and the send brings one (design ideas/spells/command/design.md §3).
        //
        // FIRST, BECAUSE IT IS THE CHEAPEST THING TO CHANGE YOUR MIND ABOUT.
        // Asked after the target ring, a player who picked the wrong word
        // would have to re-pick the creature too; asked here, cancelling costs
        // nothing and nothing has been sent.
        //
        // WHAT THE WORDS MEAN IS NOT ASKED HERE. The ids are echoed and the
        // labels are drawn; a client that branched on either would be
        // authoring 5e, which is the whole thing declarations prevent.
        if (candidate.options.length > 0) {
          openCastOptionTray(candidate);
          return;
        }
        beginCast(candidate, null);
      }
    },
    [
      beginCast,
      openCastOptionTray,
      memberTargetingMode,
      setInteraction,
      deathSave,
      invalidateAuthority,
      member,
      presentation,
      react,
      recoverStaleDeclaration,
      scheduleRefresh,
      session,
    ]
  );

  const onChangeCastOption = useCallback(
    (candidate: Declaration): void => {
      if (
        !selectionIsCurrent() ||
        interactionRef.current.armedDeclarationId !== candidate.id
      )
        return;
      openCastOptionTray(candidate);
    },
    [openCastOptionTray, selectionIsCurrent]
  );

  /**
   * The player answers the open menu, and the cast goes on from there.
   *
   * RE-READ FROM THE CURRENT DECLARATIONS, never taken on trust from the
   * render that drew the menu. Afford may have re-minted the offer between the
   * row click and this one; the same availability fact that gates every other
   * verb gates the word, and an id the refreshed declaration no longer lists
   * is refused here rather than discovered by the server's INVALID_ARGUMENT.
   */
  const onSelectCastOption = useCallback(
    (optionId: string) => {
      if (!mountedRef.current || !optionId) return;
      const pending = presentationState.optionDeclarationId;
      if (!pending) return;
      const matches = declarationsRef.current.filter(
        (declaration) => declaration.id === pending
      );
      if (matches.length !== 1) return;
      const current = matches[0]!;
      if (
        current.verb !== Verb.CAST ||
        !current.available ||
        !castOptionIsCurrent(current, optionId)
      ) {
        return;
      }
      beginCast(current, optionId);
    },
    [beginCast, presentationState.optionDeclarationId]
  );

  /**
   * Close the menu having chosen nothing.
   *
   * NOTHING HAS BEEN SENT, which is the point of asking before arming: the
   * whole cast is still undone, so the way out is the same empty state a fresh
   * turn starts in rather than an undo of anything.
   */
  const onCancelCastOption = useCallback(() => {
    onCancelSelection();
  }, [onCancelSelection]);

  /**
   * The armed Speak offer, read from the CURRENT declarations, or undefined
   * when nothing coherent is armed or this clock gives the actor no say.
   * Shared by both Speak steps so the target pick and the line pick ask the
   * same question the same way.
   */
  const armedSpeak = useCallback((): Declaration | undefined => {
    if (
      !selectionIsCurrent() ||
      speakInFlightRef.current ||
      !authorityRef.current.fresh
    ) {
      return undefined;
    }
    const armedId = interactionRef.current.armedDeclarationId;
    if (!armedId) return undefined;
    const armed = declarationsRef.current.filter(
      (declaration) => declaration.id === armedId
    );
    const declaration = armed.length === 1 ? armed[0] : undefined;
    if (declaration?.verb !== Verb.SPEAK || !declaration.available) {
      return undefined;
    }
    // Any time on the world clock; on the turn clock, only on the actor's
    // turn: the same clock rule the target click applies.
    if (
      !actsOnThisClock(
        authorityRef.current.clock,
        authorityRef.current.active,
        member
      )
    ) {
      return undefined;
    }
    return declaration;
  }, [member, selectionIsCurrent]);

  /**
   * Speak's first step (rpg-project#569): who to talk to. A creature arrives
   * here from the map or the list; a prop only from the list, because a prop
   * is never a member candidate. Null steps back to the target list.
   *
   * A TARGET WITH NO AVAILABLE LINE IS NOT CHOSEN. The offer lists every
   * (target, option) pair with its own `available`; a target whose lines are
   * all gated has nothing to say to, so the click means nothing.
   */
  const chooseSpeakTarget = useCallback(
    (target: SpeakTarget | null): void => {
      const declaration = armedSpeak();
      if (!declaration) return;
      if (target && !offersAnything(declaration, target)) return;
      setInteraction({
        ...interactionRef.current,
        speakTarget: target,
        changedOptionNotice: null,
      });
      setTargeting(true);
    },
    [armedSpeak, setInteraction]
  );

  const onApproachTarget = useCallback(
    (target: SpeakTarget): void => {
      const declaration = armedSpeak();
      if (!declaration) return;
      if (offersAnything(declaration, target)) {
        approachRef.current = null;
        chooseSpeakTarget(target);
        return;
      }
      // THE WEB DOES NOT COMPUTE REACH. Not offered is the server's answer;
      // the walk toward it is the only thing a far click can mean.
      const intent = { target, walked: false };
      approachRef.current = intent;
      const dispatched = approachArgRef.current?.(target, {
        accepted: () => {
          if (approachRef.current === intent) intent.walked = true;
        },
        refused: () => {
          if (approachRef.current === intent) approachRef.current = null;
        },
      });
      if (!dispatched && approachRef.current === intent) {
        approachRef.current = null;
      }
    },
    [armedSpeak, chooseSpeakTarget]
  );

  // Settle the approach on the first fresh offer after the walk: re-arm the
  // one Speak offer, opening the target's lines when it now has some, or the
  // target list when it does not (the walk fell short; the next click goes
  // on). Nothing is decided here that the offer did not already say.
  useEffect(() => {
    const intent = approachRef.current;
    if (!intent?.walked || !authorityFresh) return;
    // A PROP'S CLICK WAITS FOR ITS ARRIVAL (rpg-project#959). On the world
    // clock a walk goes on from the stream after its answer, so the first
    // fresh offer can be read mid-walk, before the prop is in reach. The
    // carried click stays until an offer lists the prop (its menu opens), the
    // player arms something else, or the next walk or click replaces it.
    if (!intent.menuOnly) approachRef.current = null;
    if (interactionRef.current.armedDeclarationId !== null) {
      approachRef.current = null;
      return;
    }
    const speaks = declarations.filter(
      (declaration) =>
        declaration.verb === Verb.SPEAK &&
        declaration.targetKind === TargetKind.MEMBER &&
        declaration.available &&
        declaration.id.length > 0
    );
    const declaration = speaks.length === 1 ? speaks[0]! : undefined;
    if (!declaration) return;
    if (!actsOnThisClock(clock, active, member)) return;
    const offered = offersAnything(declaration, intent.target);
    // A prop's click (rpg-project#959) opens its menu or nothing: the walk
    // was the click, and an empty offer is not a reason to open Speak.
    if (intent.menuOnly && !offered) return;
    approachRef.current = null;
    setInteraction({
      ...EMPTY_INTERACTION,
      armedDeclarationId: declaration.id,
      speakTarget: offered ? intent.target : null,
    });
    setTargeting(true);
  }, [active, authorityFresh, clock, declarations, member, setInteraction]);

  /**
   * Speak's second step: say one line. Sends the target and the option id
   * echoed verbatim from the offer row, and nothing else.
   */
  const onSpeakOption = useCallback(
    (optionId: string): void => {
      const declaration = armedSpeak();
      if (!declaration) return;
      const target = interactionRef.current.speakTarget;
      if (!target) return;
      const line = speakLine(declaration, target, optionId);
      // A PENDING LINE IS NEVER SENT (rpg-project#924). The panel draws it
      // disabled; this is the same rule asked of the current offer, so a
      // click from a render the hold has since reached sends nothing.
      if (!line || line.pending) return;
      setInteraction(EMPTY_INTERACTION);
      setTargeting(false);
      speakInFlightRef.current = true;
      void (async () => {
        try {
          await speak({
            session,
            member,
            target,
            optionId,
            revision: line.revision,
          });
          if (!mountedRef.current) return;
          // NOTHING IS READ OFF THE RESPONSE. The roll reaches every witness,
          // the actor included, on the `spoke` beat; what the creature does
          // about it arrives as `answered`. Both are the world's account.
          invalidateAuthority();
          scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
        } catch (error) {
          if (!mountedRef.current) return;
          // THE CONVERSATION MOVED ON (rpg-project#924), not an error.
          // ABORTED: the line was offered at a revision the interaction has
          // advanced past. Nothing was spent; the panel re-opens on the same
          // target from the next fresh offer.
          if (isMovedOnRefusal(error) || isStaleDeclarationRefusal(error)) {
            reopenConversation(declaration.id, target, SPEAK_MOVED_ON_MESSAGE);
            return;
          }
          // FAILED_PRECONDITION: a refusal with the server's sentence (a line
          // another speaker's waiting roll holds, say). The panel re-opens the
          // same way, and says what the server said (rpg-project#925).
          if (isSentenceRefusal(error)) {
            reopenConversation(
              declaration.id,
              target,
              refusalNotice('Speak', error)
            );
            return;
          }
          // A refusal at the door — the target cannot perceive the actor, or
          // the option was withdrawn (`ErrNoOption`) — is shown as one. The
          // request names no selector, so there is no stale id to recover.
          const notice = refusalNotice('Speak', error);
          invalidateAuthority();
          setInteraction({
            ...EMPTY_INTERACTION,
            changedOptionNotice: notice,
          });
          scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
        } finally {
          speakInFlightRef.current = false;
        }
      })();
    },
    [
      armedSpeak,
      invalidateAuthority,
      member,
      reopenConversation,
      scheduleRefresh,
      session,
      setInteraction,
      speak,
    ]
  );

  /**
   * DO A THING TO A PROP (rpg-project#959): the live Interact with the prop,
   * the option id and the revision, each echoed verbatim from its row, and
   * nothing else. It is read back as a spoken line is: nothing off the
   * response but that it landed; the deed, the roll and any narration arrive
   * as acts, the roll window as the clock's. A stale thing (ABORTED) re-opens
   * the menu as a moved-on line does; a refusal with a sentence re-opens it
   * with the sentence as written.
   */
  const onInteractOption = useCallback(
    (optionId: string): void => {
      const declaration = armedSpeak();
      if (!declaration) return;
      const target = interactionRef.current.speakTarget;
      if (target?.case !== 'propId') return;
      const thing = interactThing(declaration, target, optionId);
      if (!thing || thing.pending) return;
      setInteraction(EMPTY_INTERACTION);
      setTargeting(false);
      speakInFlightRef.current = true;
      void (async () => {
        try {
          await interact({
            session,
            actor: member,
            prop: thing.propId,
            optionId: thing.optionId,
            revision: thing.revision,
          });
          if (!mountedRef.current) return;
          invalidateAuthority();
          scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
        } catch (error) {
          if (!mountedRef.current) return;
          if (isMovedOnRefusal(error) || isStaleDeclarationRefusal(error)) {
            reopenConversation(declaration.id, target, MOVED_ON_MESSAGE);
            return;
          }
          if (isSentenceRefusal(error)) {
            reopenConversation(
              declaration.id,
              target,
              refusalNotice('Interact', error)
            );
            return;
          }
          invalidateAuthority();
          setInteraction({
            ...EMPTY_INTERACTION,
            changedOptionNotice: refusalNotice('Interact', error),
          });
          scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
        } finally {
          speakInFlightRef.current = false;
        }
      })();
    },
    [
      armedSpeak,
      interact,
      invalidateAuthority,
      member,
      reopenConversation,
      scheduleRefresh,
      session,
      setInteraction,
    ]
  );

  /** The one available Speak row on this clock, armed or not: the row a
   * prop's menu is read from. */
  const idleSpeak = useCallback((): Declaration | undefined => {
    if (!authorityRef.current.fresh) return undefined;
    const speaks = declarationsRef.current.filter(
      (declaration) =>
        declaration.verb === Verb.SPEAK &&
        declaration.targetKind === TargetKind.MEMBER &&
        declaration.available &&
        declaration.id.length > 0
    );
    const declaration = speaks.length === 1 ? speaks[0]! : undefined;
    if (!declaration) return undefined;
    if (
      !actsOnThisClock(
        authorityRef.current.clock,
        authorityRef.current.active,
        member
      )
    )
      return undefined;
    return declaration;
  }, [member]);

  /**
   * CLICK A THING (rpg-project#959). A click on a prop's cell, with nothing
   * armed, opens that prop's menu when the Speak row lists anything for it:
   * things to do first, its lines under "Say…". True when it opened; false
   * leaves the click to the floor (a prop with nothing to offer walks, as
   * before).
   */
  const onPropClick = useCallback(
    (prop: string): boolean => {
      if (!prop || strikeBlocked()) return false;
      if (interactionRef.current.armedDeclarationId !== null) return false;
      const declaration = idleSpeak();
      const target: SpeakTarget = { case: 'propId', value: prop };
      if (!declaration || !offersAnything(declaration, target)) return false;
      carryWorldMovementRef.current = false;
      approachRef.current = null;
      strikeRef.current = null;
      setInteraction({
        ...EMPTY_INTERACTION,
        armedDeclarationId: declaration.id,
        speakTarget: target,
      });
      setTargeting(true);
      return true;
    },
    // strikeBlocked reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idleSpeak, setInteraction]
  );

  /**
   * A prop the offer does not list (beyond reach, or offering nothing): the
   * floor walk the click already is carries it, and on arrival its menu opens
   * if the fresh offer lists anything for it. THE WEB COMPUTES NO REACH: the
   * walk is the click's own, never redirected.
   */
  /** Drop a prop's carried click: a plain walk elsewhere replaces it. */
  const cancelPropArrival = useCallback((): void => {
    if (approachRef.current?.menuOnly) approachRef.current = null;
  }, []);

  const propMenuOnArrival = useCallback((prop: string): MoveOutcome => {
    const intent = {
      target: { case: 'propId', value: prop } as SpeakTarget,
      walked: false,
      menuOnly: true,
    };
    approachRef.current = intent;
    return {
      accepted: () => {
        if (approachRef.current === intent) intent.walked = true;
      },
      refused: () => {
        if (approachRef.current === intent) approachRef.current = null;
      },
    };
  }, []);

  /**
   * THE ORDINARY ATTACK PATH: one Attack request echoing the server's
   * selector, the response handed to the presentation, then a refresh. A
   * map-armed click and a click-to-attack swing (rpg-project#872) both end
   * here, so the swing that lands in the log is the same either way.
   */
  const fireAttack = useCallback(
    (declaration: Declaration, target: string): void => {
      attackInFlightRef.current = true;
      void (async () => {
        try {
          const response = await attack({
            session,
            attacker: member,
            target: target,
            declarationId: declaration.id,
          });
          if (!mountedRef.current) return;
          presentation.acceptAttackResponse(
            attackResponseFact({
              session,
              attacker: member,
              target: target,
              response,
            })
          );
          invalidateAuthority();
          scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
        } catch (error) {
          if (!mountedRef.current) return;
          if (isStaleDeclarationRefusal(error)) {
            recoverStaleDeclaration(declaration.id, Verb.ATTACK, target);
          } else {
            // A transport/unknown failure is ambiguous: the provider may have
            // committed the command even though its response did not arrive.
            // Keep the honest error, but never leave pre-command authority
            // armed or executable and never replay the mutation.
            const notice = refusalNotice('Attack', error);
            // A legacy window cannot identify its die without the response;
            // keep that already-open choice answerable after response loss.
            // A current window carries its own provider ID and can still roll.
            setReceivedRollWindow((current) =>
              current?.session === session &&
              current.receivedDuringLocalAttack &&
              !current.presentationId
                ? { ...current, bypassDiceSettlement: true }
                : current
            );
            invalidateAuthority();
            setInteraction({
              ...EMPTY_INTERACTION,
              changedOptionNotice: notice,
            });
            scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
          }
        } finally {
          attackInFlightRef.current = false;
        }
      })();
    },
    [
      attack,
      invalidateAuthority,
      member,
      presentation,
      recoverStaleDeclaration,
      scheduleRefresh,
      session,
      setInteraction,
    ]
  );

  const onTargetClick = useCallback(
    (target: string) => {
      if (
        !target ||
        !selectionIsCurrent() ||
        attackInFlightRef.current ||
        activateInFlightRef.current ||
        castInFlightRef.current ||
        speakInFlightRef.current ||
        !authorityRef.current.fresh
      ) {
        return;
      }
      // Read current intent after the callback's selection/scope fence. This
      // also handles multiple target clicks batched before the next render.
      const presentationState = interactionRef.current;
      if (!presentationState.armedDeclarationId) return;
      // THE CLOCK RULE, NOT A VERB LIST (rpg-project#785). On the turn clock
      // only the actor's own turn; on the world clock any row Afford sent,
      // because the world clock has no turns and the server prices the deed
      // as a round of the world.
      if (
        !actsOnThisClock(
          authorityRef.current.clock,
          authorityRef.current.active,
          member
        )
      ) {
        return;
      }
      const armed = declarationsRef.current.filter(
        (declaration) => declaration.id === presentationState.armedDeclarationId
      );
      const castDeclaration = armed.length === 1 ? armed[0] : undefined;
      // A SPEAK TARGET CLICK SENDS NOTHING (rpg-project#569). It opens the
      // creature's lines; the line click is what sends. A creature with no
      // available line is not a target at all, so the click means nothing.
      if (castDeclaration?.verb === Verb.SPEAK) {
        chooseSpeakTarget({ case: 'memberId', value: target });
        return;
      }
      // A CREATURE IS NOT A CELL. Entity clicks take priority over the ground
      // in the canvas, so a player who clicks a skeleton while Thunderwave is
      // armed arrives here holding an offer that names no candidates at all.
      // Reading that as a member target would send a cast the server refuses;
      // falling through to the selection path below would tear the arm down
      // and tell them their option changed, which it did not. The click means
      // nothing, and nothing is what it does.
      if (
        castDeclaration?.verb === Verb.CAST &&
        castDeclaration.targetKind === TargetKind.CELL
      ) {
        return;
      }
      if (
        castDeclaration?.verb !== Verb.CAST &&
        isMultiMemberDeclaration(castDeclaration)
      ) {
        setInteraction({
          ...EMPTY_INTERACTION,
          changedOptionNotice:
            'This action does not support multiple targets in this client.',
        });
        setTargeting(false);
        return;
      }
      if (
        castDeclaration?.verb === Verb.CAST &&
        castDeclaration.targetKind === TargetKind.MEMBER
      ) {
        const matches = castDeclaration.candidates.filter(
          (candidate) => candidate.member === target
        );
        const selectedTarget = matches.length === 1 ? matches[0] : undefined;
        const currentTargets = presentationState.selectedCandidateMembers ?? [];
        if (
          memberTargetingMode === 'map-first' &&
          castDeclaration.maxTargets > 1
        ) {
          const next = toggleMemberTarget(
            {
              declaration: castDeclaration,
              selectedMembers: currentTargets,
              authorityFresh: authorityRef.current.fresh,
              turnAllowed: true,
              optionId: presentationState.selectedOption,
            },
            target
          );
          if (!next.changed) return;
          setInteraction({
            ...presentationState,
            selectedCandidateMembers: next.members,
            selectedCandidateMember: next.members.at(-1) ?? null,
            changedOptionNotice: null,
          });
          setTargeting(true);
          return;
        }
        if (
          !selectedTarget?.available ||
          currentTargets.includes(target) ||
          castDeclaration.maxTargets <= 0 ||
          currentTargets.length >= castDeclaration.maxTargets
        ) {
          return;
        }
        const targets = [...currentTargets, target];
        if (castDeclaration.maxTargets === 1) {
          runCastTargetsRef.current(
            castDeclaration,
            targets,
            presentationState.selectedOption
          );
          return;
        }
        setInteraction({
          armedDeclarationId: castDeclaration.id,
          selectedCandidateMember: null,
          selectedCandidateMembers: targets,
          // THE WORD SURVIVES EVERY TARGET CLICK. Bane collects up to three
          // members one click at a time, and each one rewrites this state; a
          // branch that dropped the chosen option here would lose it silently
          // on the second target and send a cast the server refuses.
          optionDeclarationId: null,
          selectedOption: presentationState.selectedOption ?? null,
          changedOptionNotice: null,
        });
        setTargeting(true);
        return;
      }

      const currentState = {
        ...presentationState,
        selectedCandidateMember: target,
        changedOptionNotice: null,
      };
      const selected = selectCombatExperience(
        declarationsRef.current,
        currentState
      );
      // Two verbs prompt for a member now — Attack, and Help. Everything up
      // to the click is identical: arm an offer, pick a candidate the SERVER
      // ruled, echo the selector back. Only the RPC differs.
      // ASKED OF THE ONE REGISTRY (rpg-dnd5e-web#1104). This was the third of
      // six hand-written verb lists, and a verb left out of it was a button
      // that clicked and sent no RPC at all.
      //
      // CAST IS DELIBERATELY NOT HERE AND NEVER WAS: it is dispatched further
      // down with its chosen option, which is a different call shape rather
      // than a different RPC on the same one.
      const targetTakingVerb =
        selected?.declaration?.verb !== undefined &&
        selected.declaration.verb !== Verb.CAST &&
        promptsForMember(selected.declaration.verb);
      if (
        !selected?.declaration ||
        !targetTakingVerb ||
        selected.declaration.targetKind !== TargetKind.MEMBER ||
        !selected.candidate ||
        !selected.candidate.member
      ) {
        setInteraction({
          ...currentState,
          changedOptionNotice:
            selected?.whyText ?? staleDeclarationMessage(undefined),
        });
        return;
      }

      const declaration = selected.declaration;
      const exactTarget = selected.candidate.member;
      setInteraction(currentState);
      setTargeting(false);

      if (declaration.verb === Verb.ACTIVATE) {
        activateInFlightRef.current = true;
        void (async () => {
          try {
            await activate({
              session,
              member,
              declarationId: declaration.id,
              target: exactTarget,
            });
            if (!mountedRef.current) return;
            invalidateAuthority();
            scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
          } catch (error) {
            if (!mountedRef.current) return;
            if (isStaleDeclarationRefusal(error)) {
              recoverStaleDeclaration(
                declaration.id,
                Verb.ACTIVATE,
                exactTarget
              );
            } else {
              const notice = refusalNotice('Activate', error);
              invalidateAuthority();
              setInteraction({
                ...EMPTY_INTERACTION,
                changedOptionNotice: notice,
              });
              scheduleRefresh(['characterData', 'turn', 'afford']);
            }
          } finally {
            activateInFlightRef.current = false;
          }
        })();
        return;
      }

      fireAttack(declaration, exactTarget);
    },
    [
      activate,
      fireAttack,
      chooseSpeakTarget,
      invalidateAuthority,
      member,
      memberTargetingMode,
      selectionIsCurrent,
      setInteraction,
      recoverStaleDeclaration,
      scheduleRefresh,
      session,
    ]
  );

  /**
   * CLICK A HOSTILE TO ATTACK (rpg-project#872 D1). Read off the CURRENT
   * Attack row at the moment of the click: in reach, the ordinary swing at
   * once; out of reach with the server's `approach` cell, a walk to that
   * cell, and the swing only after it. Nothing else swings.
   *
   * THE WALK NEVER SWINGS ON ITS OWN. The intent survives the walk the way
   * the Speak approach's does: `walked` turns true only when THIS Move is
   * accepted, `arrived` only when its steps end on the cell asked for. On the
   * first fresh offer after it, the swing fires only if the walk arrived AND
   * the refreshed Attack row has him in reach from there. A walk cut short
   * (an opportunity attack, a body in the way, a fight forming, a refusal)
   * or a target no longer offered drops the intent and sends nothing.
   */
  const walkToApproachRef = useRef(walkToApproach);
  walkToApproachRef.current = walkToApproach;
  const strikeBlocked = (): boolean =>
    !mountedRef.current ||
    attackInFlightRef.current ||
    activateInFlightRef.current ||
    castInFlightRef.current ||
    speakInFlightRef.current ||
    !authorityRef.current.fresh ||
    !actsOnThisClock(
      authorityRef.current.clock,
      authorityRef.current.active,
      member
    );
  const onStrike = useCallback(
    (target: string): void => {
      if (!target || strikeBlocked()) return;
      const reach = attackReachFor(declarationsRef.current, target);
      if (!reach || reach.kind === 'out-of-reach') return;
      // Any explicit action supersedes whatever was armed or carried.
      carryWorldMovementRef.current = false;
      approachRef.current = null;
      setInteraction(EMPTY_INTERACTION);
      setTargeting(false);
      if (reach.kind === 'in-reach') {
        strikeRef.current = null;
        fireAttack(reach.declaration, target);
        return;
      }
      const cell = positionToCube(reach.cell);
      const intent = { target, walked: false, arrived: false };
      strikeRef.current = intent;
      const dispatched = walkToApproachRef.current?.(cell, {
        accepted: (end) => {
          if (strikeRef.current !== intent) return;
          intent.walked = true;
          intent.arrived =
            end !== null &&
            end.x === cell.x &&
            end.y === cell.y &&
            end.z === cell.z;
        },
        refused: () => {
          if (strikeRef.current === intent) strikeRef.current = null;
        },
      });
      if (!dispatched && strikeRef.current === intent) {
        strikeRef.current = null;
      }
    },
    // strikeBlocked reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fireAttack, member, setInteraction]
  );

  useEffect(() => {
    const intent = strikeRef.current;
    if (!intent?.walked || !authorityFresh) return;
    strikeRef.current = null;
    if (!intent.arrived) return;
    if (interactionRef.current.armedDeclarationId !== null) return;
    if (!actsOnThisClock(clock, active, member)) return;
    if (
      attackInFlightRef.current ||
      activateInFlightRef.current ||
      castInFlightRef.current ||
      speakInFlightRef.current
    )
      return;
    const reach = attackReachFor(declarations, intent.target);
    if (reach?.kind !== 'in-reach') return;
    fireAttack(reach.declaration, intent.target);
  }, [active, authorityFresh, clock, declarations, fireAttack, member]);

  /**
   * SPEAK FROM THE CREATURE'S MENU (rpg-project#872 D3). The one Speak offer,
   * with his lines open when it lists him; otherwise the existing approach
   * walk toward him, which re-arms Speak on arrival (rpg-project#753 R4).
   */
  const onSpeakTo = useCallback(
    (subject: string): void => {
      if (!subject || strikeBlocked()) return;
      const speaks = declarationsRef.current.filter(
        (declaration) =>
          declaration.verb === Verb.SPEAK &&
          declaration.targetKind === TargetKind.MEMBER &&
          declaration.available &&
          declaration.id.length > 0
      );
      const declaration = speaks.length === 1 ? speaks[0]! : undefined;
      if (!declaration) return;
      const target: SpeakTarget = { case: 'memberId', value: subject };
      carryWorldMovementRef.current = false;
      strikeRef.current = null;
      if (speakLinesFor(declaration, target).length > 0) {
        approachRef.current = null;
        setInteraction({
          ...EMPTY_INTERACTION,
          armedDeclarationId: declaration.id,
          speakTarget: target,
        });
        setTargeting(true);
        return;
      }
      setInteraction(EMPTY_INTERACTION);
      setTargeting(false);
      const intent = { target, walked: false };
      approachRef.current = intent;
      const dispatched = approachArgRef.current?.(target, {
        accepted: () => {
          if (approachRef.current === intent) intent.walked = true;
        },
        refused: () => {
          if (approachRef.current === intent) approachRef.current = null;
        },
      });
      if (!dispatched && approachRef.current === intent) {
        approachRef.current = null;
      }
    },
    // strikeBlocked reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [member, setInteraction]
  );

  /**
   * THE HAIL OPENS THE PANEL (rpg-project#923). A fresh offer whose Speak row
   * carries `address` arms that row on the addressing guard, exactly the state
   * a Speak click and a click on him would leave, so the panel is the one the
   * player already knows and a manual Speak is untouched.
   *
   * IT OPENS ONLY WHEN THE CLIENT IS IDLE ON THE WORLD CLOCK: the world clock,
   * fresh authority, nothing armed (a free-roam walk arms nothing; Move is
   * selected only on a turn), no cast option tray, no command in flight, no post-roll
   * window, and no Speak approach or strike walk still waiting to settle. A
   * choice the player is in the middle of is never yanked; the hail waits
   * and opens once he is idle, while the address still stands.
   *
   * IT OPENS ONCE PER ADDRESS. A cancel while addressed (Escape, the close
   * button) keeps it closed while that guard and interaction keep addressing
   * him; a fresh offer without the address forgets that, so leaving and
   * coming back is hailed again. Saying a line is not a cancel: when the next
   * offer still carries the address, the panel opens on the guard's
   * remaining lines.
   *
   * IT CLOSES WHEN THE ADDRESS ENDS, but only the panel the hail opened and
   * only while it still shows that guard: a player who stepped back to the
   * target list or chose something else keeps what he chose.
   *
   * Declared after the coherence check and the approach and strike settles,
   * so on one commit it reads the state they leave and its write is the last.
   */
  const standingAddress = useMemo(
    () => speakAddressOf(declarations),
    [declarations]
  );
  useEffect(() => {
    if (!authorityFresh) return;
    const opened = hailOpenRef.current;
    // Read at this render, before any teardown this commit queued: the panel
    // the player was looking at when the offer changed.
    const showingHail =
      opened !== null &&
      interaction.armedDeclarationId === opened.declarationId &&
      sameSpeakTarget(interaction.speakTarget, {
        case: 'memberId',
        value: opened.guard,
      });
    // The hail's panel rendered and the player has since moved on (a line
    // said, the target list, another verb): what shows now is his choice.
    if (opened && !showingHail) hailOpenRef.current = null;

    // Idle on the world clock: nothing armed, nothing pending or in flight.
    const isIdle = () => {
      const current = interactionRef.current;
      return (
        clock === ClockKind.WORLD &&
        current.armedDeclarationId === null &&
        current.optionDeclarationId == null &&
        !attackInFlightRef.current &&
        !activateInFlightRef.current &&
        !castInFlightRef.current &&
        !speakInFlightRef.current &&
        !reactInFlightRef.current &&
        !deathSaveInFlightRef.current &&
        !endTurnInFlightRef.current &&
        rollWindow === null &&
        approachRef.current === null &&
        strikeRef.current === null
      );
    };

    // A LINE SAID TO THIS MEMBER opens the speaker's lines (rpg-project#989).
    // Judged once, at the first fresh read after it was said, and only when
    // idle: a line that offers nothing then, or that was said in a fight, is
    // forgotten; one that finds the player busy waits for them.
    const openFromLine = () => {
      const line = lineToMeRef.current;
      if (line === null) return;
      if (clock !== ClockKind.WORLD) {
        lineToMeRef.current = null;
        return;
      }
      if (declarations === line.since) return;
      const speaker: SpeakTarget = { case: 'memberId', value: line.speaker };
      const current = interactionRef.current;
      if (
        current.armedDeclarationId !== null &&
        sameSpeakTarget(current.speakTarget, speaker)
      ) {
        lineToMeRef.current = null;
        return;
      }
      if (!isIdle()) return;
      lineToMeRef.current = null;
      const row = declarations.find(
        (declaration) =>
          declaration.verb === Verb.SPEAK &&
          declaration.targetKind === TargetKind.MEMBER &&
          declaration.id.length > 0 &&
          declaration.available &&
          speakLinesFor(declaration, speaker).length > 0
      );
      if (row === undefined) return;
      carryWorldMovementRef.current = false;
      hailOpenRef.current = {
        key: `line\u0000${line.speaker}\u0000${line.utterance}`,
        declarationId: row.id,
        guard: line.speaker,
        source: 'line',
      };
      setInteraction({
        ...EMPTY_INTERACTION,
        armedDeclarationId: row.id,
        speakTarget: speaker,
      });
      setTargeting(true);
      hailSequenceRef.current += 1;
      setHailFocus({
        key: `hail\u0000${line.speaker}\u0000${line.utterance}\u0000${hailSequenceRef.current}`,
        guard: line.speaker,
      });
    };

    if (!standingAddress) {
      standingAddressKeyRef.current = null;
      hailDismissedRef.current = null;
      // The address ending closes the panel the ADDRESS opened. A panel a
      // line opened is its own: only that speaker offering nothing closes it.
      if (opened?.source === 'line') {
        const guardTarget: SpeakTarget = {
          case: 'memberId',
          value: opened.guard,
        };
        const offers = declarations.some(
          (declaration) =>
            declaration.verb === Verb.SPEAK &&
            declaration.available &&
            speakLinesFor(declaration, guardTarget).length > 0
        );
        if (showingHail && !offers) {
          hailOpenRef.current = null;
          setHailFocus(null);
          setInteraction(EMPTY_INTERACTION);
          setTargeting(false);
        }
      } else {
        hailOpenRef.current = null;
        setHailFocus(null);
        if (showingHail) {
          setInteraction(EMPTY_INTERACTION);
          setTargeting(false);
        }
      }
      openFromLine();
      return;
    }
    // An address stands and owns the opening: a line from the same guard is
    // spent, never a second opening.
    lineToMeRef.current = null;

    standingAddressKeyRef.current = standingAddress.key;
    if (
      hailDismissedRef.current !== null &&
      hailDismissedRef.current !== standingAddress.key
    ) {
      hailDismissedRef.current = null;
    }
    if (hailDismissedRef.current === standingAddress.key) return;

    const current = interactionRef.current;
    const guard: SpeakTarget = {
      case: 'memberId',
      value: standingAddress.guard,
    };
    if (
      current.armedDeclarationId === standingAddress.declaration.id &&
      sameSpeakTarget(current.speakTarget, guard)
    ) {
      return;
    }
    const idle = isIdle();
    if (!idle) return;
    if (
      !standingAddress.declaration.available ||
      speakLinesFor(standingAddress.declaration, guard).length === 0
    ) {
      return;
    }
    carryWorldMovementRef.current = false;
    hailOpenRef.current = {
      key: standingAddress.key,
      declarationId: standingAddress.declaration.id,
      guard: standingAddress.guard,
      source: 'address',
    };
    setInteraction({
      ...EMPTY_INTERACTION,
      armedDeclarationId: standingAddress.declaration.id,
      speakTarget: guard,
    });
    setTargeting(true);
    hailSequenceRef.current += 1;
    setHailFocus({
      key: `hail\u0000${standingAddress.key}\u0000${hailSequenceRef.current}`,
      guard: standingAddress.guard,
    });
  }, [
    authorityFresh,
    clock,
    declarations,
    interaction,
    rollWindow,
    setInteraction,
    standingAddress,
  ]);

  // runActivate is held in a ref so onSelectDeclaration can call it without
  // taking it as a dependency: the two are mutually recursive through the
  // dock's single onSelect handler, and threading the callback through would
  // rebuild both on every render for no gain.
  const runActivateRef = useRef<(candidate: Declaration) => void>(() => {});

  const onActivate = useCallback(
    (candidate: Declaration) => {
      if (
        !mountedRef.current ||
        activateInFlightRef.current ||
        !authorityRef.current.fresh ||
        !actsOnThisClock(
          authorityRef.current.clock,
          authorityRef.current.active,
          member
        )
      ) {
        return;
      }
      // BY ID, NEVER BY VERB. Activate is the first verb that compiles more
      // than one offer, so "the current declaration for this verb" stopped
      // being a question with an answer — uniqueCurrentDeclaration matches on
      // the selector, which was always the unique thing.
      const current = uniqueCurrentDeclaration(
        declarationsRef.current,
        candidate,
        Verb.ACTIVATE,
        TargetKind.NONE
      );
      if (!current) return;

      activateInFlightRef.current = true;
      void (async () => {
        try {
          await activate({
            session,
            member,
            declarationId: current.id,
          });
          if (!mountedRef.current) return;
          invalidateAuthority();
          scheduleRefresh(['characterData', 'turn', 'afford']);
        } catch (error) {
          if (!mountedRef.current) return;
          if (isStaleDeclarationRefusal(error)) {
            recoverStaleDeclaration(current.id, Verb.ACTIVATE);
          } else {
            // Every other failure is ambiguous about whether the activation
            // committed — the ack is thin by design, so a transport error
            // cannot be told from a refusal after the fact. Fail closed,
            // preserve the message, reconcile, and never retry.
            const notice = refusalNotice('Activate', error);
            invalidateAuthority();
            setInteraction({
              ...EMPTY_INTERACTION,
              changedOptionNotice: notice,
            });
            scheduleRefresh(['characterData', 'turn', 'afford']);
          }
        } finally {
          activateInFlightRef.current = false;
        }
      })();
    },
    [
      activate,
      setInteraction,
      invalidateAuthority,
      member,
      recoverStaleDeclaration,
      scheduleRefresh,
      session,
    ]
  );

  runActivateRef.current = onActivate;

  const runCastTargetsRef = useRef<
    (
      candidate: Declaration,
      targets: readonly string[],
      option?: string | null
    ) => void
  >(() => {});

  const onCastTargets = useCallback(
    (
      candidate: Declaration,
      targets: readonly string[],
      // PASSED IN, NOT READ BACK OUT OF STATE. The word was chosen before the
      // targets were, and both callers already hold the interaction that
      // recorded it — re-deriving it here would be a second copy of the same
      // answer, free to disagree with the one the player saw.
      option?: string | null
    ) => {
      if (
        !mountedRef.current ||
        castInFlightRef.current ||
        !authorityRef.current.fresh ||
        !actsOnThisClock(
          authorityRef.current.clock,
          authorityRef.current.active,
          member
        )
      ) {
        return;
      }
      const current = uniqueCurrentDeclaration(
        declarationsRef.current,
        candidate,
        Verb.CAST,
        TargetKind.MEMBER
      );
      if (
        !current ||
        !castOptionIsCurrent(current, option) ||
        current.minTargets < 0 ||
        current.maxTargets < current.minTargets ||
        targets.length < current.minTargets ||
        targets.length > current.maxTargets ||
        new Set(targets).size !== targets.length
      ) {
        return;
      }
      const candidatesAreCurrent = targets.every((target) => {
        const matches = current.candidates.filter(
          (candidateTarget) => candidateTarget.member === target
        );
        return matches.length === 1 && matches[0]?.available;
      });
      if (!candidatesAreCurrent) return;

      castInFlightRef.current = true;
      setTargeting(false);
      void (async () => {
        try {
          const response = await cast({
            session,
            member,
            declarationId: current.id,
            targets,
            option: option ?? undefined,
          });
          if (!mountedRef.current) return;
          invalidateAuthority();
          const wardNotice = wardedCastNotice(
            response.wardedTargets ?? [],
            (id) => memberNames?.get(id) ?? id
          );
          if (wardNotice)
            setInteraction({
              ...EMPTY_INTERACTION,
              changedOptionNotice: wardNotice,
            });
          scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
        } catch (error) {
          if (!mountedRef.current) return;
          if (isStaleDeclarationRefusal(error)) {
            recoverStaleDeclaration(current.id, Verb.CAST, targets[0]);
          } else {
            const notice = refusalNotice('Cast', error);
            invalidateAuthority();
            setInteraction({
              ...EMPTY_INTERACTION,
              changedOptionNotice: notice,
            });
            scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
          }
        } finally {
          castInFlightRef.current = false;
        }
      })();
    },
    [
      cast,
      setInteraction,
      invalidateAuthority,
      member,
      memberNames,
      recoverStaleDeclaration,
      scheduleRefresh,
      session,
    ]
  );

  runCastTargetsRef.current = onCastTargets;

  const onConfirmTargets = useCallback(() => {
    if (!selectionIsCurrent()) return;
    const current = interactionRef.current;
    const matches = declarationsRef.current.filter(
      (declaration) => declaration.id === current.armedDeclarationId
    );
    if (matches.length !== 1 || !matches[0]) return;
    runCastTargetsRef.current(
      matches[0],
      current.selectedCandidateMembers ?? [],
      current.selectedOption
    );
  }, [selectionIsCurrent]);

  /**
   * A CAST THE CASTER AIMS, answered by a click on the floor.
   *
   * Thunderwave's cube starts at the caster's own edge and points somewhere,
   * so the one thing left to say after arming is a direction — named as the
   * cell the shape is aimed toward, never as the cells it covers. Deriving
   * coverage is the engine's work and putting any of it here would be this
   * client calculating a rule.
   *
   * NO TARGETS GO WITH IT. A cell cast chooses nobody for the same reason an
   * area cast does: the server works out who is standing in the shape. The
   * empty list is sent, not omitted, exactly as the area path sends it.
   *
   * ARMED BY ID, and re-read from the CURRENT declarations at click time. The
   * offer may have gone stale between arming and the click; the same
   * availability fact that gates every other verb gates this one.
   */
  const onCellClick = useCallback(
    (cell: { x: number; y: number }) => {
      if (
        !mountedRef.current ||
        castInFlightRef.current ||
        !authorityRef.current.fresh ||
        !actsOnThisClock(
          authorityRef.current.clock,
          authorityRef.current.active,
          member
        )
      ) {
        return;
      }
      const armed = declarationsRef.current.filter(
        (declaration) => declaration.id === presentationState.armedDeclarationId
      );
      const current = armed.length === 1 ? armed[0] : undefined;
      const option = presentationState.selectedOption;
      if (
        !current ||
        current.verb !== Verb.CAST ||
        current.targetKind !== TargetKind.CELL ||
        !current.available ||
        !castOptionIsCurrent(current, option)
      ) {
        return;
      }

      castInFlightRef.current = true;
      setInteraction(EMPTY_INTERACTION);
      setTargeting(false);
      void (async () => {
        try {
          const response = await cast({
            session,
            member,
            declarationId: current.id,
            targets: [],
            cell,
            option: option ?? undefined,
          });
          if (!mountedRef.current) return;
          invalidateAuthority();
          // A cell cast derives its recipients the way an area cast does, so
          // it reaches the same creatures with no sheet behind them and owes
          // the caster the same sentence about them.
          const caught = caughtNotice(response.caught);
          if (caught) {
            setInteraction({
              ...EMPTY_INTERACTION,
              changedOptionNotice: caught,
            });
          }
          scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
        } catch (error) {
          if (!mountedRef.current) return;
          if (isStaleDeclarationRefusal(error)) {
            recoverStaleDeclaration(current.id, Verb.CAST);
          } else {
            const notice = refusalNotice('Cast', error);
            invalidateAuthority();
            setInteraction({
              ...EMPTY_INTERACTION,
              changedOptionNotice: notice,
            });
            scheduleRefresh(['characterData', 'turn', 'afford', 'view']);
          }
        } finally {
          castInFlightRef.current = false;
        }
      })();
    },
    [
      cast,
      setInteraction,
      invalidateAuthority,
      member,
      presentationState.armedDeclarationId,
      presentationState.selectedOption,
      recoverStaleDeclaration,
      scheduleRefresh,
      session,
    ]
  );

  /**
   * Whether the ground click belongs to a cast rather than to walking.
   *
   * THE CALLER OWNS ONE SEAM, NOT TWO. `SessionEncounterView` has exactly one
   * floor-click handler, and this is the fact it routes on — asked here,
   * where the armed offer and the declarations already live, rather than
   * reconstructed by a caller that would have to learn what a target kind is.
   */
  const armedCellCast = useMemo(() => {
    if (presentationState.armedDeclarationId === null) return undefined;
    const armed = declarations.filter(
      (declaration) => declaration.id === presentationState.armedDeclarationId
    );
    return armed.length === 1 &&
      armed[0]!.verb === Verb.CAST &&
      armed[0]!.targetKind === TargetKind.CELL
      ? armed[0]
      : undefined;
  }, [declarations, presentationState.armedDeclarationId]);
  const cellCastArmed = armedCellCast !== undefined;
  const cellCastFootprint = armedCellCast?.footprint;

  const movementEnabled = useMemo(() => {
    if (
      !presentationState.movementSelected ||
      presentationState.armedDeclarationId === null ||
      !authorityFresh ||
      clock !== ClockKind.TURN ||
      active !== member
    ) {
      return false;
    }
    const armed = declarations.filter(
      (declaration) =>
        declaration.id === presentationState.armedDeclarationId &&
        declaration.verb === Verb.MOVE &&
        declaration.targetKind === TargetKind.PATH &&
        declaration.available
    );
    return armed.length === 1;
  }, [
    active,
    authorityFresh,
    clock,
    declarations,
    member,
    presentationState.armedDeclarationId,
    presentationState.movementSelected,
  ]);

  // runCast is held in a ref for the same reason runActivate is: it and
  // onSelectDeclaration are mutually recursive through the dock's single
  // onSelect handler.
  const runCastRef = useRef<
    (candidate: Declaration, option?: string | null) => void
  >(() => {});

  /**
   * A cast that names nobody — True Strike on the caster's own next swing.
   *
   * BY ID, NEVER BY VERB, the law Activate established the moment one verb
   * compiled more than one offer. A bard reads one Cast row per castable
   * cantrip, so "the current declaration for CAST" has no answer;
   * `uniqueCurrentDeclaration` matches the selector, which is the unique
   * thing.
   *
   * NO TARGET IS SENT. `CastRequest.target` on a TARGET_KIND_NONE declaration
   * is INVALID_ARGUMENT rather than a value quietly ignored, so a self cast
   * must leave it unset.
   */
  const onCast = useCallback(
    // THE OPTION ARRIVES AS AN ARGUMENT because this path clears the
    // interaction before it fires — there is nothing to arm and so nothing to
    // read the word back out of.
    (candidate: Declaration, option?: string | null) => {
      if (
        !mountedRef.current ||
        castInFlightRef.current ||
        !authorityRef.current.fresh ||
        !actsOnThisClock(
          authorityRef.current.clock,
          authorityRef.current.active,
          member
        )
      ) {
        return;
      }
      const current = uniqueCurrentDeclaration(
        declarationsRef.current,
        candidate,
        Verb.CAST,
        TargetKind.NONE,
        TargetKind.AREA
      );
      if (!current || !castOptionIsCurrent(current, option)) return;

      castInFlightRef.current = true;
      void (async () => {
        try {
          const response = await cast({
            session,
            member,
            declarationId: current.id,
            targets: [],
            option: option ?? undefined,
          });
          if (!mountedRef.current) return;
          invalidateAuthority();
          // WHO THE SPELL REACHED AND COULD NOT TOUCH.
          //
          // An area cast derives its own recipients, and some of what it
          // catches has no sheet behind it — the shopkeeper standing in a
          // thunderclap. Saying nothing would make that identical to casting
          // into an empty room, which is the one thing this field exists to
          // prevent: a missing capability must not read as a spell that
          // missed.
          //
          // Shown to the CASTER only, because it arrives on the RPC response.
          // The multiplayer-correct home is the event stream — everyone in the
          // room watched the blast wash over the merchant — and that needs the
          // composition to record an unresolved member as a beat, which it
          // cannot yet.
          const caught = caughtNotice(response.caught);
          if (caught) {
            setInteraction({
              ...EMPTY_INTERACTION,
              changedOptionNotice: caught,
            });
          }
          scheduleRefresh(['characterData', 'turn', 'afford']);
        } catch (error) {
          if (!mountedRef.current) return;
          if (isStaleDeclarationRefusal(error)) {
            recoverStaleDeclaration(current.id, Verb.CAST);
          } else {
            // Ambiguous about whether the cast committed — the ack is thin by
            // design. Fail closed, preserve the message, reconcile, never
            // retry.
            const notice = refusalNotice('Cast', error);
            invalidateAuthority();
            setInteraction({
              ...EMPTY_INTERACTION,
              changedOptionNotice: notice,
            });
            scheduleRefresh(['characterData', 'turn', 'afford']);
          }
        } finally {
          castInFlightRef.current = false;
        }
      })();
    },
    [
      cast,
      setInteraction,
      invalidateAuthority,
      member,
      recoverStaleDeclaration,
      scheduleRefresh,
      session,
    ]
  );

  runCastRef.current = onCast;

  const onEndTurn = useCallback(
    (candidate: Declaration) => {
      if (
        !mountedRef.current ||
        endTurnInFlightRef.current ||
        (manualEndTurnBlockedRef.current && !automaticEndTurnRef.current) ||
        !authorityRef.current.fresh ||
        authorityRef.current.clock !== ClockKind.TURN ||
        authorityRef.current.active !== member
      ) {
        return;
      }
      const endTurns = declarationsRef.current.filter(
        (declaration) => declaration.verb === Verb.END_TURN
      );
      const current = uniqueCurrentDeclaration(
        declarationsRef.current,
        candidate,
        Verb.END_TURN,
        TargetKind.NONE
      );
      if (!current || endTurns.length !== 1) return;

      // End Turn is another explicit action choice. Clear Move (or any target
      // arm) before sending so completion or cancellation cannot reveal an old
      // movement mode underneath it.
      onCancelSelection();
      endTurnInFlightRef.current = true;
      void (async () => {
        try {
          await endTurn({
            session,
            member,
            declarationId: current.id,
          });
          if (!mountedRef.current) return;
          invalidateAuthority();
          scheduleRefresh(['characterData', 'turn', 'afford']);
        } catch (error) {
          if (!mountedRef.current) return;
          if (isStaleDeclarationRefusal(error)) {
            recoverStaleDeclaration(current.id, Verb.END_TURN);
          } else {
            // Non-selector failures are ambiguous and may describe a committed
            // EndTurn. Fail closed, preserve the transport error, and reconcile
            // snapshots without ever retrying the command.
            const notice = refusalNotice('End turn', error);
            invalidateAuthority();
            setInteraction({
              ...EMPTY_INTERACTION,
              changedOptionNotice: notice,
            });
            scheduleRefresh(['characterData', 'turn', 'afford']);
          }
        } finally {
          endTurnInFlightRef.current = false;
        }
      })();
    },
    [
      endTurn,
      setInteraction,
      invalidateAuthority,
      member,
      onCancelSelection,
      recoverStaleDeclaration,
      scheduleRefresh,
      session,
    ]
  );

  const continuedDeathSavesRef = useRef(new Set<string>());
  useEffect(() => {
    const settled = presentation.settledDeathSave;
    if (
      !settled ||
      continuedDeathSavesRef.current.has(settled.presentationId)
    ) {
      return;
    }

    if (settled.continuation === DeathSaveContinuation.END_TURN) {
      if (!authorityFresh) return;
      const candidates = declarations.filter(
        (declaration) => declaration.verb === Verb.END_TURN
      );
      const endTurnDeclaration =
        candidates.length === 1 ? candidates[0] : undefined;
      if (
        !endTurnDeclaration ||
        !endTurnDeclaration.available ||
        endTurnDeclaration.targetKind !== TargetKind.NONE
      ) {
        return;
      }
      continuedDeathSavesRef.current.add(settled.presentationId);
      automaticEndTurnRef.current = true;
      onEndTurn(endTurnDeclaration);
      automaticEndTurnRef.current = false;
      return;
    }

    continuedDeathSavesRef.current.add(settled.presentationId);
    if (settled.continuation === DeathSaveContinuation.KEEP_TURN) {
      scheduleRefresh(['characterData', 'turn', 'afford']);
      return;
    }
    if (settled.continuation === DeathSaveContinuation.ALREADY_ADVANCED) {
      scheduleRefresh(['characterData', 'turn', 'afford']);
    }
  }, [
    authorityFresh,
    declarations,
    onEndTurn,
    presentation.settledDeathSave,
    scheduleRefresh,
  ]);

  const acceptStreamActs = useCallback(
    (run: readonly Act[], metadata: ActDeliveryMetadata) => {
      if (!mountedRef.current) return;
      const heard = run.some(
        (act) =>
          act.body.case === 'perception' &&
          act.body.value.sense === Sense.HEARING
      );
      presentation.acceptStreamActs(
        run,
        metadata,
        heard ? viewerCellRef.current : undefined
      );
      pacing.acceptActs(run, metadata);
      // A LINE SAID TO THIS MEMBER (rpg-project#989, slice 8g): remembered
      // only from a live run, on the world clock, once per utterance.
      if (
        metadata.source === 'live' &&
        authorityRef.current.clock === ClockKind.WORLD
      ) {
        for (const act of run) {
          if (act.refused || act.body.case !== 'speech') continue;
          const speech = act.body.value;
          const speaker = speech.speaker?.id;
          if (
            speech.words === undefined ||
            speech.spokenTo?.id !== member ||
            !speaker ||
            speaker === member ||
            linesSeenRef.current.has(speech.utterance)
          ) {
            continue;
          }
          linesSeenRef.current.add(speech.utterance);
          lineToMeRef.current = {
            speaker,
            utterance: speech.utterance,
            since: declarationsRef.current,
          };
        }
      }
      // THE CUT (rpg-project#925, #989, #1325): assembled across the live
      // runs of one act (a fade out, the words, the viewer's own relocation
      // and a fade in each arrive in a run of their own); a catch-up page
      // replays history already lived and plays nothing.
      relocate.accept(run, member, metadata.source);
      // A ROLL IS KEPT (rpg-project#938): the viewer's own waiting line,
      // judged as rolled by the walk that took them away from it. Its window
      // is gone with it, and the player is told why — live only: a catch-up
      // page replays history the player already lived through.
      if (
        metadata.source === 'live' &&
        run.some((act) => isKeptRollAct(act, member))
      ) {
        setReceivedRollWindow(null);
        setInteraction((now) => ({
          ...now,
          changedOptionNotice: ROLL_KEPT_MESSAGE,
        }));
      }
      // THE ONLY PLACE THE ROLL IS TOLD. Recorded for this viewer alone: the
      // window's audience is exactly one member, and a window naming
      // somebody else is a fact about their decision, not this dock's panel.
      run.forEach((act, index) => {
        if (
          act.body.case !== 'clock' ||
          act.body.value.mark !== ClockMark.ROLL_WINDOW_OPENED
        ) {
          return;
        }
        const opened = act.body.value.rollWindow;
        if (!opened || opened.audience?.id !== member) return;
        setReceivedRollWindow({
          presentationId: opened.presentationId || undefined,
          storyId: actStoryId(act, index),
          offerRef: opened.offer?.ref ?? '',
          // The act's own dice, each named by its source (Bless, Bane), and
          // total; else its expression; with neither the dock draws the
          // bare d20 and total itself.
          rollArithmetic:
            formatRollNamed(opened.roll) ||
            (opened.roll?.expression
              ? formatRollShort(opened.roll)
              : undefined),
          roll: opened.roll?.dice[0] ?? opened.roll?.total ?? 0,
          total: opened.roll?.total ?? 0,
          session: act.session,
          // A window with no provider token joins no throw; acts carry no
          // seq a record could be matched by instead.
          seq: -1n,
          source: metadata.source,
          receivedDuringLocalAttack: attackInFlightRef.current,
        });
      });
    },
    [member, pacing, presentation, relocate]
  );

  const phase = targeting ? 'targeting' : presentation.phase;

  return useMemo(
    () => ({
      presentationState,
      phase,
      showTurnNotice,
      logMode,
      story: pacing.story,
      result: pacing.result,
      rollWindow,
      pendingDeathSaveResponse,
      concealsDeathSaveTruth: presentation.concealsDeathSaveTruth,
      concealedDeathSavePresentationKey:
        presentation.concealedDeathSavePresentationKey,
      unresolvedAttackTargets: presentation.unresolvedAttackTargets,
      diceEvents: presentation.diceEvents,
      diceSemanticFallback: presentation.semanticFallback,
      diceWitnessRole: presentation.diceWitnessRole,
      diceRollerName: presentation.diceRollerName,
      pacingNotice: pacing.notice,
      monsterTurnIds: pacing.monsterTurnIds,
      onNotificationInteractionChange: setNotificationInteraction,
      heldMovementMembers: pacing.heldMovementMembers,
      activityCues: pacing.activityCues,
      settleActivityCue: pacing.settleActivityCue,
      endTurnBlocked: presentation.blocksManualEndTurn,
      onSelectDeclaration,
      onSelectCastOption,
      onChangeCastOption,
      onCancelCastOption,
      onTargetClick,
      onChooseSpeakTarget: chooseSpeakTarget,
      onSpeakOption,
      onInteractOption,
      onPropClick,
      propMenuOnArrival,
      cancelPropArrival,
      onApproachTarget,
      onStrike,
      onSpeakTo,
      hailFocus,
      relocateCut: relocate.cut,
      onConfirmTargets,
      onCellClick,
      cellCastArmed,
      cellCastFootprint,
      cellCastDeclarationId: armedCellCast?.id,
      movementEnabled,
      onCancelSelection,
      onEndTurn,
      onLogModeChange: setLogMode,
      onDiceReleaseRequest: presentation.onDiceReleaseRequest,
      onDiceSemanticReleaseRequest: presentation.onSemanticReleaseRequest,
      onWitnessDiceSettlement: presentation.onWitnessDiceSettlement,
      invalidateAuthority,
      recoverStaleDeclaration,
      acceptStreamActs,
    }),
    [
      acceptStreamActs,
      cellCastArmed,
      cellCastFootprint,
      armedCellCast?.id,
      invalidateAuthority,
      movementEnabled,
      onCancelSelection,
      logMode,
      onCancelCastOption,
      onChangeCastOption,
      onCellClick,
      onEndTurn,
      onSelectCastOption,
      onSelectDeclaration,
      onTargetClick,
      chooseSpeakTarget,
      onSpeakOption,
      onInteractOption,
      onPropClick,
      propMenuOnArrival,
      cancelPropArrival,
      onApproachTarget,
      onStrike,
      onSpeakTo,
      hailFocus,
      relocate.cut,
      onConfirmTargets,
      pacing.notice,
      pacing.monsterTurnIds,
      pacing.heldMovementMembers,
      pacing.activityCues,
      pacing.settleActivityCue,
      pacing.result,
      pacing.story,
      pendingDeathSaveResponse,
      phase,
      presentation.blocksManualEndTurn,
      presentation.concealedDeathSavePresentationKey,
      presentation.concealsDeathSaveTruth,
      presentation.diceEvents,
      presentation.diceRollerName,
      presentation.diceWitnessRole,
      presentation.onDiceReleaseRequest,
      presentation.onSemanticReleaseRequest,
      presentation.onWitnessDiceSettlement,
      presentation.semanticFallback,
      presentation.unresolvedAttackTargets,
      presentationState,
      recoverStaleDeclaration,
      rollWindow,
      showTurnNotice,
    ]
  );
}

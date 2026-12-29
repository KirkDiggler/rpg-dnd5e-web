import type { SpeakTarget } from '@/api/useSessionSpeak';
import type {
  DicePresentationEvent,
  DicePresentationReleasedEvent,
} from '@/components/ui/dice/dicePresentationEvent';
import type { PartySharing } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import type {
  AttackRef,
  ClockKind,
  Declaration,
  Participant,
  PublicMemberInfo,
  ReactChoice,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import type { Act } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { CharacterData } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha2/encounter/types_pb';
import type { ReactNode } from 'react';
import type { PartySide } from '../partySide';
import type { RecordFeedSnapshot } from '../recordFeed';
import type { DescribeContext } from './describeAct';
import type { OrganizedActionPresentation } from './organizedActionPresentation';
import type { RelocateCut } from './relocateCut';
import type { VoiceAtPlace } from './speechAtSpeakers';
import type { ToastRule } from './toastPolicy';

/** Local interaction state. Provider facts remain in generated messages. */
export interface CombatExperiencePresentationState {
  armedDeclarationId: string | null;
  selectedCandidateMember: string | null;
  /**
   * The player explicitly selected Move. Kept separately from its opaque
   * declaration id so routine Afford refreshes can mint a replacement selector
   * without changing the player's chosen interaction mode.
   */
  movementSelected?: boolean;
  /**
   * An open Speak panel carried across an authority refresh (rpg-project#924).
   *
   * Set only while Turn/Afford are being re-read: the panel keeps showing the
   * last-good offer (display only — nothing can be sent until authority is
   * fresh), then binds to the one current Speak offer on the same target, so
   * another speaker's roll starting or settling re-reads the open panel
   * instead of closing it. Kept while the panel stays open, so the next
   * revocation carries it again; cleared with the panel.
   */
  conversationSelected?: boolean;
  /** Ordered cast targets; absent on legacy fixtures and unrelated verbs. */
  selectedCandidateMembers?: readonly string[];
  /**
   * The cast whose option menu is open — the selector of a declaration that
   * listed `options`, held while the player answers which of them they mean.
   *
   * A THIRD WAITING STATE, BESIDE ARMING AND TARGETING. Arming holds an offer
   * waiting for a creature or a cell; this holds one waiting for a word, and
   * the two are separate because a Command that names a creature needs both,
   * in that order. Null whenever no menu is open, which is every cast that
   * offers no choice.
   */
  optionDeclarationId?: string | null;
  /**
   * The option id the player picked, echoed verbatim on the cast request.
   *
   * OPAQUE, AND NEVER READ FOR A RULE. It is one of the ids the declaration
   * listed; what the word does is the engine's answer, and a client that
   * branched on it would be authoring 5e.
   */
  selectedOption?: string | null;
  /**
   * Who an armed Speak is aimed at, once the player has picked (rpg-project#569).
   *
   * THE SECOND STEP'S KEY. Speak arms like a swing, but a target click does
   * not send: it opens that target's lines, drawn from the declaration's own
   * `speak_options` filtered to this target. A creature or a placed prop —
   * the wire's own oneof — because a prop can be spoken to and is never a
   * member candidate. Null whenever no Speak target is chosen.
   */
  speakTarget?: SpeakTarget | null;
  changedOptionNotice: string | null;
}

export type CombatExperiencePhase =
  | 'fresh'
  | 'targeting'
  | 'awaiting-roll'
  | 'released-waiting-event'
  | 'settled';

export type CombatExperienceLogMode = 'story' | 'debug';

export type CombatExperienceLayout = 'review-frame' | 'fill-parent';

/** Explicit opt-in presentation only; production defaults to the existing dock. */
export interface CombatExperienceActionPresentation extends OrganizedActionPresentation {
  mode: 'organized-hud';
}

export type CombatExperienceStreamState =
  | 'live'
  | 'caught-up'
  | 'reconnecting'
  | 'resyncing';

export interface CombatExperienceStoryExchange {
  id: string;
  /** Missing provenance is history-only, never a fresh announcement. */
  deliverySource?: 'live' | 'catchup';
  round?: number;
  eyebrow: string;
  headline: string;
  detail: string;
  tone: 'neutral' | 'success' | 'danger' | 'turn';
  /** Exact typed provider identity retained beside presentation prose. */
  attack?: Readonly<Pick<AttackRef, 'ref' | 'name' | 'damageType'>>;
  /** The act id (`<verb>:<id>`) this row belongs to (rpg-project#630). */
  group?: string;
  /** This row belongs to the act of the row above it, and sits under it. */
  nested?: boolean;
  /** The roll that decided the act, as a breakdown line. */
  rollBreakdown?: string;
  /** The act this row describes; the forms render from it (#1301). */
  act?: Act;
  /** The member and names the row was described for. */
  describeContext?: DescribeContext;
  /**
   * The named toast-policy case a live arrival of this row toasts under
   * (`toastPolicy.ts`); absent rows stay in the log only.
   */
  toastRule?: ToastRule;
  /** The describer's one line: what a toast shows and is timed by. */
  toastText?: string;
  /**
   * The notice's headline when it stands for more than its own act: one
   * exchange heard as voices through a wall is one notice, "You hear voices"
   * (rpg-project#934). Absent, the notice reads the act's own headline.
   */
  noticeHeadline?: string;
  /** The viewer's own deed: its arrival releases held combat toasts. */
  byViewer?: boolean;
  /** A fight was formed once this row's act had landed. */
  inFight?: boolean;
  /** This row formed or dissolved the fight. */
  fightEdge?: 'formed' | 'dissolved';
}

/** Presentation projection of an already-authoritative typed attack event. */
export interface CombatExperienceAttackModifierSource {
  /** Whether this source granted advantage or imposed disadvantage. */
  kind: 'advantage' | 'disadvantage';
  /** Exact canonical source ref from the resolved strike. */
  sourceRef: string;
  /** Presentation label resolved from the canonical ref. */
  label: string;
  /** Exact member id attributed by the rules owner, when present. */
  sourceMemberId?: string;
  /** Public-roster name for sourceMemberId, never inferred from the ref. */
  sourceMemberName?: string;
  /** The resolved attack's authoritative attacker and target. */
  attackerId: string;
  targetId: string;
  attackerName: string;
  targetName: string;
  sourceIsViewer: boolean;
}

export interface CombatExperienceAttackOutcome {
  attackId: string;
  session?: string;
  seq?: bigint;
  actor: string;
  target: string;
  action: string;
  attackRef?: string;
  /**
   * Display name of the reaction this strike was taken as, verbatim from the
   * wire's `ReactionRef.name`. Absent on an ordinary declared swing.
   */
  reaction?: string;
  /** Provider calculation formatted with named dice sources. */
  rollArithmetic?: string;
  d20: number;
  total: number;
  against: number;
  hit: boolean;
  critical: boolean;
  damage?: number;
  damageType?: string;
  /** Typed Struck attribution. Missed cannot supply this on the current wire. */
  modifierSources?: readonly CombatExperienceAttackModifierSource[];
  /** Whether the viewer is the one being hit. Resolved from the raw member
   * id at projection time, never by matching display names — two members may
   * share a name, and "was that me?" must not depend on that. */
  targetIsViewer: boolean;
}

/**
 * What `RollWindowOpened` said, kept beside the offer it was said about
 * (rpg-project#398).
 *
 * THE TARGET'S AC IS ABSENT AND STAYS ABSENT. The wire withholds it so the
 * player decides on the roll rather than on whether the roll already landed;
 * a field for it here would invite somebody to fill it in.
 */
export interface CombatExperienceRollWindow {
  /** `ReactionRef.ref` from the beat — matched against the open declaration's
   * own offer so one window's numbers can never be drawn under another's. */
  offerRef: string;
  /** Provider calculation formatted with named dice sources. */
  rollArithmetic?: string;
  /** The face of the d20, which no answer moves. */
  roll: number;
  /** The face plus the attacker's bonuses, and nothing the answer would add. */
  total: number;
  /** Exact Story entry to conceal alongside the pending choice. */
  storyId?: string;
  /** Existing window token, or paired legacy response token; never built from seq. */
  presentationId?: string;
  /** True only while this live locally initiated attack has a die to settle. */
  awaitsDiceSettlement?: boolean;
}

export interface CombatExperienceMapRenderProps {
  attackableTargets: readonly string[];
  /** Presence opts into member-target markers; IDs are local selection, not authorization. */
  selectedTargets?: readonly string[];
  onTargetClick: (targetId: string) => void;
  /**
   * Present only while an armed Speak is choosing who to talk to: a click on
   * a creature or prop the offer does not list (beyond interaction reach)
   * comes here, and the click walks toward it (rpg-project#753 R4). Absent,
   * such a click means nothing, as before.
   */
  onApproachClick?: (target: SpeakTarget) => void;
  /**
   * Who is saying which line right now, by member id: a creature's answer
   * that speaks to the viewer, for as long as its notice shows
   * (`speechAtSpeakers`, rpg-project#842). The map draws it above them.
   */
  speech?: ReadonlyMap<string, string>;
  /** Voices from speakers the viewer did not see, at their places
   * (`voicesAtPlaces`, rpg-project#934). The map marks each, naming nobody. */
  voices?: readonly VoiceAtPlace[];
}

interface CombatExperienceBaseProps {
  /** Review defaults to a fixed visual-gate frame; the production portal fills its definite-height parent. */
  layout?: CombatExperienceLayout;
  /** The run's sharing dial as the server reports it (rpg-project#935);
   * absent or UNSPECIFIED shows nothing. */
  partySharing?: PartySharing;
  /** The viewer's own relocation cut while it plays (rpg-project#925). */
  relocateCut?: RelocateCut | null;
  /** Existing observer-disclosed roster; one shared portrait cache for this HUD. */
  portraits?: {
    scopeKey: string;
    members: readonly PublicMemberInfo[];
  };
  viewerMember: string;
  /** Public-roster identity. Never derive this from Turn or CharacterData. */
  viewerName: string;
  /** Public-roster body/class ref id; absent renders an honest neutral label. */
  viewerClassRefId?: string;
  /** Public-roster names used by semantic targets and outcome labels. */
  memberNames: ReadonlyMap<string, string>;
  clock: ClockKind;
  round: number;
  participants: readonly Participant[];
  /** Display-only; never used for the dock or command availability. */
  initiative?: {
    clock: ClockKind;
    round: number;
    participants: readonly Participant[];
  };
  /** Which side of the table each participant stands on for this viewer,
   *  read off the sightings' believed stance (rpg-project#733). A member
   *  absent here is drawn exactly as before. */
  participantSides?: ReadonlyMap<string, PartySide>;
  declarations: readonly Declaration[];
  /** Last confirmed owner-private status; absent never blocks public play. */
  characterData?: CharacterData;
  privateStatus: 'ready' | 'loading' | 'unavailable' | 'stale';
  privateStatusMessage?: string;
  onRetryPrivateStatus?: () => void;
  /** Turn + Afford both succeeded for their newest current generation. */
  authorityFresh: boolean;
  /** Opt-in organizer configuration. Omitted preserves the legacy dock. */
  actionPresentation?: CombatExperienceActionPresentation;
  /** Accepted local Death Save is awaiting an in-bounds settlement. */
  endTurnBlocked?: boolean;
  presentationState: CombatExperiencePresentationState;
  phase: CombatExperiencePhase;
  showTurnNotice: boolean;
  logMode: CombatExperienceLogMode;
  streamState: CombatExperienceStreamState;
  story: readonly CombatExperienceStoryExchange[];
  /** Desktop opt-in: temporary released narration and optional history, scoped by caller. */
  storyFeedback?: { scopeKey: string };
  /** The session record for the debug panel (rpg-project#628). */
  record?: RecordFeedSnapshot;
  /** Told whether the record panel is showing (Debug, expanded). */
  onRecordShownChange?: (shown: boolean) => void;
  result?: CombatExperienceAttackOutcome;
  /** The roll an open post-roll reaction window is asking about. Null when no
   * such beat is outstanding; the panel still poses the question without it. */
  rollWindow?: CombatExperienceRollWindow | null;
  diceEvents: readonly DicePresentationEvent[];
  diceSemanticFallback?: boolean;
  diceRollerName?: string;
  /** Production actor-only checkpoint control. `null` suppresses the default tile. */
  localWorldDieControl?: ReactNode;
  /** The actor-only world die has already reached its visible terminal. */
  localWorldDieSettled?: boolean;
  /** Provider token for that terminal; prevents stale release of a new window. */
  localWorldDieSettledPresentationId?: string;
  location: { name: string; area: string };
  /** Caller-owned navigation, laid out beside the location rather than over it. */
  navigationControls?: ReactNode;
  /** Read-only header content, e.g. the roster's faction legend. */
  navigationSupplement?: ReactNode;
  /** Caller-owned settings/actions; their own controls retain availability semantics. */
  explorationControls?: ReactNode;
  /** Direct-access mode controls beneath actions; their caller owns state and availability. */
  actionUtilityControls?: ReactNode;
  /** Optional companion above the organized HUD's Wait / End turn control. */
  turnAccessory?: ReactNode;
  /** Released attack Story ID → exact drawer experience in this seat. */
  storyExperiences?: ReadonlyMap<string, string>;
  /** Readable operation feedback; distinct from action/roll pacing authority. */
  sceneNotice?: ReactNode;
  /** Presentation-only readable pacing notice; authority is already ingested. */
  pacingNotice?: string | null;
  monsterTurnIds?: ReadonlySet<string>;
  onNotificationInteractionChange?: (interacting: boolean) => void;
  renderMap: (props: CombatExperienceMapRenderProps) => ReactNode;
  /**
   * The member under the pointer on the canvas (`SessionCanvas.onHoverEntity`),
   * or null. Presentation only: it picks whose effect rows the target panel
   * shows while aiming, and never what a click does.
   */
  hoveredTarget?: string | null;
  /** `choice` rides only a VERB_REACT declaration — the answer to an open
   * reaction window, which the verb implies rather than the server offering
   * it as a candidate. */
  onSelectDeclaration: (declaration: Declaration, choice?: ReactChoice) => void;
  /**
   * Answer the open option menu with one of the ids the declaration listed.
   *
   * THE MENU IS DRAWN, NEVER ASSEMBLED. `Declaration.options` carries both the
   * ids and the labels; this hands one id back and the cast goes on from
   * wherever it would have gone had there been no menu at all.
   */
  onSelectCastOption?: (optionId: string) => void;
  /** Explicit option replacement, separate from re-clicking an armed command. */
  onChangeCastOption?: (declaration: Declaration) => void;
  /** Close the option menu without casting. Nothing has been sent yet. */
  onCancelCastOption?: () => void;
  /** Clear the currently selected action without sending a command. */
  onCancelSelection?: () => void;
  onTargetClick: (targetId: string) => void;
  /** Pick (or, with null, un-pick) who an armed Speak is aimed at. A member
   * target may equally arrive through `onTargetClick` from the map. */
  onChooseSpeakTarget?: (target: SpeakTarget | null) => void;
  /** Say one of the chosen target's lines: the option id, echoed verbatim. */
  onSpeakOption?: (optionId: string) => void;
  /** Do one of the chosen prop's things (rpg-project#959): the option id,
   * echoed verbatim. */
  onInteractOption?: (optionId: string) => void;
  /** A map click on a Speak target the offer does not list: walk toward it. */
  onApproachTarget?: (target: SpeakTarget) => void;
  onConfirmTargets?: () => void;
  onEndTurn: (declaration: Declaration) => void;
  onLogModeChange: (mode: CombatExperienceLogMode) => void;
  onOpenEquipment?: () => void;
  /** Local camera command; independent of turn and declaration authority. */
  onCenterView?: () => void;
  equipmentOpen?: boolean;
  /**
   * Search the region the viewer stands in (rpg-project#350/#886).
   * Universally attemptable — no prerequisites, no turn requirement,
   * independent of `clock`/`authorityFresh` — so `undefined` means only
   * "the viewer's region is not known yet," never "not your turn." A
   * find is never learned here: it arrives later as its own reveal beat.
   */
  onSearch?: () => void;
  /** A search RPC is in flight; disables the button without hiding it. */
  searchPending?: boolean;
  /**
   * Every downed body within reach (rpg-project#368 P3), then current
   * lootable placements within reach, each in the order received. The
   * panel renders one button per target, without reordering or marking
   * which bodies hold anything.
   */
  lootTargets?: readonly { subject: string; name: string }[];
  onLoot?: (subject: string) => void;
  /** A loot RPC is in flight; disables the buttons without hiding them. */
  lootPending?: boolean;
  /** Let one round pass on the world clock. Absent: the screen draws no Wait. */
  onWait?: () => void;
  waitLoading?: boolean;
  /**
   * Every NAMED prop within reach — the only props the pick-up verb can
   * target, since it names its target by the author's placement id. Whether
   * one can actually be picked up is the seam's answer, refused by name.
   */
  holdTargets?: readonly { id: string; ref: string }[];
  onHold?: (id: string) => void;
  holdPending?: boolean;
  /**
   * Declare the departure (design R6/R7). Offered wherever the viewer
   * stands, because WHAT A DEPARTURE MEANS is the server's call: at a
   * scenario's bound exit while carrying its artifact it ends the run; from
   * anywhere else it drops what is carried and the run goes on. The client
   * says leave and reads the answer off the beats.
   */
  onLeave?: () => void;
  leavePending?: boolean;
  /**
   * The authored way out the viewer is STANDING ON, if any — the button
   * says so. Never a gate: `AtlasExit`'s own doc comment is explicit that
   * the exits list is "for drawing the way out, not for gating it", because
   * R9 needs a departure from anywhere to be possible.
   */
  leaveExitId?: string;
  /**
   * What the viewer is carrying, as placement ids — so the button can name
   * the COST of leaving from the wrong cell before the click, not after
   * (Kirk's walk, 2026-09-04: he dropped the heirloom and found out
   * afterwards). Empty means nothing to drop, and the button says nothing
   * about dropping; a client that joined after the pickup also shows
   * nothing, which under-claims rather than lying.
   */
  leaveHolding?: readonly string[];
  /** Explicit Concepts diagnostic surface; allowed independently of DEV. */
  diagnosticsEnabled?: boolean;
}

export type CombatExperienceProps = CombatExperienceBaseProps &
  (
    | {
        diceWitnessRole: 'roller';
        onDiceReleaseRequest: (event: DicePresentationReleasedEvent) => void;
        onDiceSemanticReleaseRequest: () => void;
      }
    | {
        diceWitnessRole?: 'spectator';
        onDiceReleaseRequest?: never;
        onDiceSemanticReleaseRequest?: never;
      }
  );

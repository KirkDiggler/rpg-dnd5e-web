import {
  ClockKind,
  LifeState,
  ReactChoice,
  Slot,
  Verb,
  type Declaration,
  type Participant,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ActionInformationContent } from './ActionInformationContent';
import {
  actionTooltipText,
  buildActionTooltip,
  informationDescription,
  informationDetail,
  slotLabel,
  type ActionTooltip,
} from './actionTooltip';
import { formatAttackRollArithmetic } from './attackArithmetic';
import { castLabel } from './castLabel';
import styles from './CombatExperience.module.css';
import { isDeathSaveExecutableShape } from './deathSaveDeclaration';
import { EffectRows } from './EffectRows';
import { OrganizedActionSurface } from './OrganizedActionSurface';
import {
  reactionWindowAnswers,
  reactionWindowDeclaration,
  reactionWindowKind,
  reactionWindowMover,
} from './reactionWindow';
import { shortfallText } from './shortfallText';
import {
  NOT_YOUR_TURN,
  standingActionsBlocked,
  type StandingAction,
} from './standingActions';
import type {
  CombatExperienceActionPresentation,
  CombatExperienceRollWindow,
} from './types';
import { isExecutableVerb } from './verbRegistry';

function CostBadge({ slot }: { slot: Slot }) {
  const label = slotLabel(slot);
  const mark =
    slot === Slot.ACTION
      ? 'A'
      : slot === Slot.BONUS
        ? 'B'
        : slot === Slot.REACTION
          ? 'R'
          : '◇';
  return (
    <span
      className={styles.costBadge}
      data-cost={label.toLowerCase().replaceAll(' ', '-')}
      title={label}
      aria-label={label}
    >
      {mark}
    </span>
  );
}

function declarationLabel(declaration: Declaration): string {
  if (declaration.verb === Verb.ATTACK) {
    return declaration.attack?.name || 'Attack';
  }
  if (declaration.verb === Verb.ACTIVATE) {
    // The server authors the label. There is deliberately no ref-to-name table
    // here: "Rage" is what the ability calls itself, and a client that mapped
    // refs to names would go stale the first time one was renamed.
    return declaration.ability?.name || 'Ability';
  }
  if (declaration.verb === Verb.DEATH_SAVE) {
    return declaration.deathSave?.name || 'Death Save';
  }
  // The reaction names itself, exactly as the ability and the weapon do. The
  // two answers are not labels the server sends — the verb implies them
  // (`ReactChoice`), so they are written where the panel draws them.
  if (declaration.verb === Verb.REACT) {
    return declaration.reaction?.name || 'Reaction';
  }
  // The spell names its own row; `castLabel` is the single place that answer
  // lives, and the only place the pending protos field changes anything.
  if (declaration.verb === Verb.CAST) {
    return castLabel(declaration);
  }
  // Speak names itself, like the two reaction answers above and unlike the
  // weapon, the ability and the spell: the server compiles no action
  // definition for it, so there is no authored label to prefer. The lines it
  // offers are authored, and they are drawn on the target step, not here.
  if (declaration.verb === Verb.SPEAK) {
    return 'Speak';
  }
  return 'Move';
}

/**
 * The post-roll window's own sentence: the total the player is deciding about,
 * with the face of the d20 and the bonus that got it there shown apart.
 *
 * BOTH NUMBERS, NOT ONE. The total is what the decision is about, but the face
 * is what a natural 1 and a natural 20 are read off, and no answer moves it —
 * so a panel that showed only the total would hide the one number a d6 can
 * never rescue.
 *
 * The bonus is the difference and is never sent separately: two numbers that
 * must agree, sent twice, are free to disagree.
 */
function rollWindowHeadline(
  roll: CombatExperienceRollWindow | undefined | null
): string {
  if (!roll) return 'Your roll is on the table';
  return `You rolled ${roll.rollArithmetic ?? formatAttackRollArithmetic(roll.roll, roll.total)}`;
}

function declarationIcon(declaration: Declaration): string {
  if (declaration.verb === Verb.ATTACK) return '⚔';
  if (declaration.verb === Verb.ACTIVATE) return '✦';
  if (declaration.verb === Verb.DEATH_SAVE) return '✚';
  if (declaration.verb === Verb.REACT) return '⚡';
  if (declaration.verb === Verb.CAST) return '✧';
  if (declaration.verb === Verb.SPEAK) return '❝';
  return '➜';
}

/**
 * The hover/focus card — SIGHTED USERS ONLY, and `aria-hidden` for that
 * reason. It is revealed with `visibility`, and a node hidden that way is an
 * unreliable `aria-describedby` target (Copilot on #839): the spec keeps a
 * directly-referenced hidden node in the description, but support for that
 * has never been uniform. So the description is a separate, genuinely
 * rendered sr-only node (`ActionDescription`) and this card is decoration,
 * which also stops the same sentence being announced twice.
 *
 * Rendered as a SIBLING of the button, never a child. `.actionOffer:disabled`
 * carries `opacity: 0.48`, and opacity applies to the whole subtree — nested
 * inside the button, this card was washed out to 48% exactly when it mattered
 * most: on the refused offer whose refusal it exists to explain. Opacity also
 * opens a stacking context, which trapped the card's `z-index` inside the
 * button and let the dock's identity row paint straight over it. Two symptoms,
 * one cause (Kirk, screenshot 2026-08-28).
 */
function ActionTooltipCard({ tooltip }: { tooltip: ActionTooltip }) {
  return (
    <span className={styles.actionTooltip} aria-hidden="true">
      <strong>{tooltip.title}</strong>
      <span>{informationDescription(tooltip.description)}</span>
      {tooltip.lines.map(informationDetail).map((line, index) => (
        <span key={`${index}:${line.label}`}>
          <em>{line.label}</em>
          {line.value}
        </span>
      ))}
      <EffectRows lines={tooltip.effects} />
      {tooltip.refusal && (
        <span className={styles.actionTooltipRefusal}>{tooltip.refusal}</span>
      )}
    </span>
  );
}

/**
 * The button's accessible description: the same facts as the card, flattened.
 *
 * Rendered OUTSIDE the button on purpose. Text inside a button joins its
 * accessible NAME, and a name that recites the whole tooltip is worse than no
 * tooltip at all. Absolutely positioned and clipped, so it costs the flex row
 * no layout.
 */
function ActionDescription({
  tooltip,
  id,
}: {
  tooltip: ActionTooltip;
  id: string;
}) {
  return (
    <span className={styles.semanticOnly} id={id}>
      {actionTooltipText(tooltip)}
    </span>
  );
}

function ActionDeclaration({
  declaration,
  armed,
  authorityFresh,
  index,
  showCost = true,
  onSelect,
}: {
  declaration: Declaration;
  armed: boolean;
  authorityFresh: boolean;
  /** Disambiguates the tooltip id: one verb can compile many offers, and two
   * of them may share a declaration id within a render. */
  index: number;
  /**
   * Whether to draw the cost badge. Default true, which is every turn-clock
   * row: a death save carries a "No turn slot" badge there and that badge is
   * a real statement, because a turn economy exists around it and this row is
   * free WITHIN it.
   *
   * FALSE ON THE WORLD CLOCK (rpg-project#457 R3). There is no economy there
   * at all — Move's own rule, not a discount — so a badge would be this
   * client inventing a price where the server said there is none, and worse,
   * implying a budget the player could run out of.
   */
  showCost?: boolean;
  onSelect: (declaration: Declaration) => void;
}) {
  const label = declarationLabel(declaration);
  const unavailable = shortfallText(declaration.why) || 'Unavailable';
  const tooltip = buildActionTooltip(declaration);
  const describedById = `action-desc-${declaration.id}-${index}`;

  return (
    // Positioned wrapper. The card anchors to THIS, not to the button, so the
    // disabled button's opacity can never reach it.
    <span className={styles.actionOfferSlot}>
      <button
        type="button"
        className={`${styles.actionOffer} ${armed ? styles.actionOfferArmed : ''}`}
        disabled={!authorityFresh || !declaration.available}
        // The authored weapon identity, kept addressable without putting a raw
        // ref in a player's tooltip. Asserting on this is how "the client never
        // maps refs to names itself" stays checkable.
        data-attack-ref={declaration.attack?.ref || undefined}
        aria-describedby={describedById}
        aria-pressed={armed}
        onClick={() => onSelect(declaration)}
      >
        <span className={styles.actionIcon} aria-hidden="true">
          {declarationIcon(declaration)}
        </span>
        <span className={styles.actionLabel}>
          {label}
          {declaration.verb === Verb.MOVE &&
            declaration.remaining !== undefined && (
              <small>{declaration.remaining} ft</small>
            )}
        </span>
        {showCost && <CostBadge slot={declaration.slot} />}
        {!declaration.available && (
          <span className={styles.semanticOnly}>
            Unavailable: {unavailable}
          </span>
        )}
      </button>
      {/* Stale authority is announced ONCE by the dock's own status line;
          repeating it in every tooltip is noise, and two copies of the same
          sentence is a worse read than one. */}
      <ActionTooltipCard tooltip={tooltip} />
      <ActionDescription tooltip={tooltip} id={describedById} />
    </span>
  );
}

export interface ActionDockProps {
  clock: ClockKind;
  viewerMember: string;
  participants: readonly Participant[];
  declarations: readonly Declaration[];
  authorityFresh: boolean;
  /** Omitted keeps the existing production dock semantics. */
  actionPresentation?: CombatExperienceActionPresentation;
  /** Fixed presentation slot outside all action/reaction/spectator gates. */
  desktopStatus?: ReactNode;
  /** Caller-owned targeting portal host; placement only, outside action gates. */
  desktopTargeting?: ReactNode;
  targetingControlsActive?: boolean;
  desktopTargetingHeight?: number;
  onOpenEquipment?: () => void;
  equipmentOpen?: boolean;
  onCenterView?: () => void;
  /** Optional composition slot; the dock still owns the existing End Turn gate. */
  endTurnTarget?: HTMLElement | null;
  endTurnBlocked?: boolean;
  armedDeclarationId?: string;
  /** Roster names, for the one place the dock names somebody who is not the
   * viewer: the mover an open reaction window is posed against. */
  memberNames?: ReadonlyMap<string, string>;
  /**
   * The d20 an open POST-ROLL window is asking about, and what it stands at.
   *
   * IT COMES FROM THE BEAT, not from Afford. The declaration says what may be
   * spent; only `RollWindowOpened` says what was rolled, because the struck
   * beat that would otherwise carry the numbers is not written until after the
   * answer. Absent while the beat has not landed — the panel still poses the
   * question, because a window nobody can answer is worse than one whose
   * numbers are a moment late.
   *
   * THE TARGET'S AC IS NOT HERE AND MUST NOT BE. A window that leaked it would
   * tell the player whether the swing lands before they choose, which is the
   * whole decision (post-roll design R7).
   */
  rollWindow?: CombatExperienceRollWindow | null;
  /** False while the matching live local d20 is still visibly settling. */
  rollWindowReady?: boolean;
  /** `choice` is sent only for a VERB_REACT declaration, whose two answers
   * the verb implies rather than the server listing them as candidates. */
  onSelectDeclaration: (
    declaration: Declaration,
    choice?: ReactChoice,
    option?: string
  ) => void;
  /**
   * The selector of the cast whose option menu is open, or undefined when none
   * is. Held as an id rather than a declaration for the same reason
   * `armedDeclarationId` is: the row is looked back up in the CURRENT
   * declarations, so a menu whose offer has gone stops being drawn.
   */
  optionDeclarationId?: string;
  /** Answer the open menu with one of the ids the declaration listed. */
  onSelectCastOption?: (optionId: string) => void;
  /** Close the menu without casting. */
  onCancelCastOption?: () => void;
  /** Clear the selected declaration locally without spending anything. */
  onCancelSelection?: () => void;
  onEndTurn: (declaration: Declaration) => void;
  /** Wait: the client's own world-clock control, drawn where End Turn sits in
   * a fight. Not a server-offered row; the server refuses with words. */
  onWait?: () => void;
  waitLoading?: boolean;
  /** Search, Loot, Hold, Leave — drawn in every clock state, because they
   * are offered in every clock state. What gates them is the TURN, not the
   * dock: see `standingActionsBlocked`. */
  standingActions?: readonly StandingAction[];
  explorationControls?: ReactNode;
  actionUtilityControls?: ReactNode;
}

/**
 * Why the standing verbs are not clickable right now, or null when they
 * are.
 *
 * FREE ON YOUR TURN, REFUSED OFF IT (design §4.4). Out of combat there is
 * no turn economy and they are simply free. In a fight the engine refuses
 * them off-turn, and the button says so rather than sending a call that
 * comes back refused — whose turn it is is public (`Turn.active`, the same
 * fact the dock already reads to decide whose commands to draw), so this
 * is presentation of a known fact and not a rule invented here. The server
 * stays the authority either way: on-turn the button is enabled and the
 * seam still refuses out of range, already held, or closed.
 */
/** The standing verbs, drawn like the declarations beside them. */
function StandingActionGroup({
  actions,
  blocked,
  onBeforeSelect,
}: {
  actions: readonly StandingAction[];
  blocked: string | null;
  onBeforeSelect?: () => void;
}) {
  return (
    <div className={styles.actionGroup} data-testid="standing-actions">
      <span className={styles.groupLabel}>Explore</span>
      {actions.map((action) => (
        <span className={styles.actionOfferSlot} key={action.key}>
          <button
            type="button"
            className={styles.actionOffer}
            data-testid={action.key}
            disabled={blocked !== null || action.pending === true}
            title={blocked ?? action.title}
            onClick={() => {
              onBeforeSelect?.();
              action.onSelect();
            }}
          >
            <span className={styles.actionIcon} aria-hidden="true">
              {action.icon}
            </span>
            <span className={styles.actionLabel}>{action.label}</span>
          </button>
          {/* ONLY WHAT IS THIS BUTTON'S OWN. "Not your turn" is a fact
              about these verbs that nothing else on screen states, so it
              is announced here and names its action. Stale authority and
              "waiting" are already said once by the row above, and
              repeating them per button would read the same sentence five
              times — noise for a screen reader, and an ambiguous query
              for anything looking for that text. */}
          {blocked === NOT_YOUR_TURN && (
            <span className={styles.semanticOnly}>
              {action.label} unavailable: {blocked}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

/**
 * The menu a cast declared, drawn exactly as it was sent.
 *
 * ONE BUTTON PER OPTION THE SERVER LISTED, labelled with the label it
 * authored. There is deliberately no id-to-name table and no grouping here:
 * "Grovel" is no more derivable from `grovel` than "Vicious Mockery" is from
 * its ref, and a client that assembled Command's vocabulary would be authoring
 * 5e content — the same reason `castLabel` refuses to prettify a spell ref.
 *
 * THE REACTION WINDOW IS THE SHAPE THIS COPIES: a question posed in the dock
 * with its answers beside it. What differs is where the answers come from —
 * the window's two are implied by the verb, and these arrive on the wire.
 *
 * CANCEL IS AN ANSWER TOO. Nothing has been sent while this is open, so
 * backing out has to be reachable without casting something the player did not
 * mean; a menu whose only exit is picking a word is a trap.
 */
function CastOptionGroup({
  declaration,
  authorityFresh,
  onSelectOption,
  onCancel,
}: {
  declaration: Declaration;
  authorityFresh: boolean;
  onSelectOption: (optionId: string) => void;
  onCancel?: () => void;
}) {
  return (
    <div
      className={`${styles.actionGroup} ${styles.describedOptions}`}
      data-testid="cast-options"
    >
      <span className={styles.groupLabel}>{castLabel(declaration)}</span>
      {declaration.options.map((option, index) => (
        <span
          className={`${styles.actionOfferSlot} ${styles.describedOption}`}
          key={`${option.id}:${index}`}
        >
          <button
            type="button"
            className={styles.actionOffer}
            data-testid={`cast-option-${option.id}`}
            aria-description={informationDescription(option.description)}
            disabled={!authorityFresh}
            onClick={() => onSelectOption(option.id)}
          >
            <span className={styles.actionIcon} aria-hidden="true">
              {declarationIcon(declaration)}
            </span>
            <span className={styles.actionLabel}>{option.label}</span>
          </button>
          <span
            className={styles.optionDescription}
            role="note"
            aria-label={`${option.label} description`}
            tabIndex={0}
          >
            {informationDescription(option.description)}
          </span>
        </span>
      ))}
      {onCancel && (
        <span className={styles.actionOfferSlot}>
          <button
            type="button"
            className={styles.actionOffer}
            data-testid="cast-option-cancel"
            onClick={onCancel}
          >
            <span className={styles.actionIcon} aria-hidden="true">
              ✕
            </span>
            {/* NO COST BADGE. Backing out spends nothing, and a badge here
                would price a refusal. */}
            <span className={styles.actionLabel}>Cancel</span>
          </button>
        </span>
      )}
    </div>
  );
}

// exactlyOne is CORRECT ONLY FOR END TURN, and would be a bug anywhere else
// now that a verb can compile many offers. End Turn compiles exactly one, so
// "more than one" there really is a producer defect. VERB_ACTIVATE routinely
// has six; ask for those by id, never by verb.
function exactlyOne(
  declarations: readonly Declaration[],
  verb: Verb
): Declaration | undefined {
  const matches = declarations.filter(
    (declaration) => declaration.verb === verb
  );
  return matches.length === 1 ? matches[0] : undefined;
}

function EndTurnPlacement({
  target,
  children,
}: {
  target?: HTMLElement | null;
  children: ReactNode;
}) {
  return target ? createPortal(children, target) : children;
}

export function ActionDock(props: ActionDockProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const framed = Boolean(props.desktopStatus);
  useEffect(() => {
    const node = frame.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() =>
      setHeight(node.getBoundingClientRect().height)
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [framed]);
  if (!props.desktopStatus) return <ActionDockContents {...props} />;
  return (
    <div
      ref={frame}
      className={styles.desktopDock}
      data-desktop-dock="true"
      style={
        {
          '--desktop-dock-height': height ? `${height}px` : undefined,
          '--desktop-targeting-clearance': props.desktopTargetingHeight
            ? `${props.desktopTargetingHeight + 16}px`
            : '0px',
        } as CSSProperties
      }
    >
      {props.desktopStatus}
      <div className={styles.desktopDockActions}>
        <ActionDockContents {...props} />
      </div>
      {props.desktopTargeting}
    </div>
  );
}

function ActionDockContents({
  clock,
  viewerMember,
  participants,
  declarations,
  authorityFresh,
  actionPresentation,
  desktopStatus,
  targetingControlsActive,
  onOpenEquipment,
  equipmentOpen,
  onCenterView,
  endTurnTarget,
  endTurnBlocked = false,
  armedDeclarationId,
  memberNames,
  rollWindow,
  rollWindowReady = true,
  onSelectDeclaration,
  optionDeclarationId,
  onSelectCastOption,
  onCancelCastOption,
  onCancelSelection,
  onEndTurn,
  onWait,
  waitLoading = false,
  standingActions = [],
  explorationControls,
  actionUtilityControls,
}: ActionDockProps) {
  // THE STANDING VERBS ARE DRAWN IN EVERY CLOCK STATE, which is the whole
  // of Kirk's second walk finding: every one of his four runs was inside a
  // fight from round 1, so a dock that only drew them out of combat drew
  // them never. They are disabled off-turn with the reason, rather than
  // hidden — a verb you cannot see is one you cannot learn exists.
  const blocked = standingActionsBlocked(
    clock,
    viewerMember,
    participants,
    authorityFresh
  );
  const standingGroup = standingActions.length > 0 && (
    <StandingActionGroup
      actions={standingActions}
      blocked={blocked}
      onBeforeSelect={onCancelSelection}
    />
  );
  // Camera recovery is not an action-economy decision. This same control can
  // remain available even when the game-action/roll presentation gate is shut.
  const centerControl =
    actionPresentation?.mode === 'organized-hud' && onCenterView ? (
      <button
        type="button"
        className={styles.organizedCollection}
        onClick={onCenterView}
      >
        Center on me
      </button>
    ) : null;
  // Equipment used to live outside the action dock's early returns. Keep
  // that access in every clock/roll state; opening a sheet is not spending
  // an action, and any equipment intent still goes to the existing API.
  const equipmentControl =
    actionPresentation?.mode === 'organized-hud' && onOpenEquipment ? (
      <button
        type="button"
        className={`${styles.organizedCollection} ${styles.organizedEquipmentShortcut}`}
        data-testid="session-combat-equipment-button"
        aria-pressed={equipmentOpen}
        onClick={onOpenEquipment}
      >
        Equipment
      </button>
    ) : null;
  const movementHint =
    clock === ClockKind.WORLD && actionPresentation?.desktopIcons ? (
      <small
        className={styles.desktopMovementHint}
        title={
          authorityFresh
            ? 'No turn economy on the world clock.'
            : 'Waiting for current Turn and Afford authority.'
        }
      >
        {authorityFresh
          ? 'Click the floor to move'
          : 'Actions may be out of date'}
      </small>
    ) : null;
  const standing =
    actionPresentation?.mode === 'organized-hud'
      ? (standingGroup ||
          actionUtilityControls ||
          explorationControls ||
          centerControl ||
          equipmentControl ||
          movementHint) && (
          <div
            className={styles.organizedSecondary}
            role="group"
            aria-label="Map utilities"
          >
            {actionUtilityControls && (
              <div className={styles.actionUtilityControls}>
                {actionUtilityControls}
              </div>
            )}
            {(standingGroup || explorationControls) && (
              <details className={styles.organizedExplore}>
                <summary>Explore</summary>
                <div className={styles.exploreContent}>
                  {standingGroup}
                  {explorationControls && (
                    <div className={styles.exploreExtras}>
                      {explorationControls}
                    </div>
                  )}
                </div>
              </details>
            )}
            {centerControl}
            {movementHint}
            {equipmentControl}
          </div>
        )
      : standingGroup;

  // AHEAD OF EVERY "NOT YOUR TURN" RETURN BELOW, because that is precisely
  // when a reaction window is posed: the mover is a monster, the initiative
  // is its, and the fight is frozen waiting on THIS viewer's answer. Drawn
  // under the two returns it would never be drawn at all.
  //
  // It replaces the dock rather than joining it. Nothing else is declarable
  // while a window is open — every other verb comes back with the
  // WINDOW_OPEN shortfall — so a row of refused buttons beside the question
  // would only invite clicks that cannot land.
  const reactionWindow = reactionWindowDeclaration(declarations);
  let reactionContent: ReactNode = null;
  if (reactionWindow) {
    const reactionInformation = buildActionTooltip(reactionWindow);
    const windowKind = reactionWindowKind(reactionWindow);
    const settling = windowKind === 'roll' && !rollWindowReady;
    if (settling && clock !== ClockKind.WORLD) {
      return (
        <div className={styles.actionRow}>
          <div
            className={styles.passiveActionRow}
            data-testid="roll-window-settling"
            role="status"
            aria-live="polite"
          >
            <span>Attack roll</span>
            <strong>Your d20 is settling</strong>
            <small>The choice follows the matching die.</small>
          </div>
          {(centerControl || equipmentControl) && (
            <div
              className={styles.organizedSecondary}
              role="group"
              aria-label="Map utilities"
            >
              {centerControl}
              {equipmentControl}
            </div>
          )}
        </div>
      );
    }
    const answers = reactionWindowAnswers(windowKind);
    const moverId = reactionWindowMover(reactionWindow);
    const moverName =
      (moverId && memberNames?.get(moverId)) || moverId || 'Something';
    // WHAT THE QUESTION IS ABOUT. The movement window names the mover it is
    // posed against; the post-roll window names the viewer's own d20, and
    // there is nobody else in it.
    const headline =
      windowKind === 'choice'
        ? 'Choose your reaction'
        : windowKind === 'movement'
          ? `${moverName} is leaving your reach`
          : rollWindowHeadline(
              // MATCHED TO THE OFFER, never taken on trust. The beat and the
              // declaration are two arrivals; one window's numbers drawn under
              // another's question would be a lie the player acts on.
              rollWindow && rollWindow.offerRef === reactionWindow.reaction?.ref
                ? rollWindow
                : null
            );
    // ON THE WORLD CLOCK NOTHING WAITS (rpg-project#924): the window is the
    // viewer's own roll, and the rest of the table plays on beside it.
    const waits = clock === ClockKind.WORLD ? '' : ' The fight waits on you.';
    const prompt =
      windowKind === 'choice'
        ? `Choose an effect, or decline.${waits}`
        : windowKind === 'movement'
          ? `Strike now, or hold your reaction.${waits}`
          : `Spend it, or keep it.${waits}`;
    reactionContent = settling ? (
      <div
        className={styles.passiveActionRow}
        data-testid="roll-window-settling"
        role="status"
        aria-live="polite"
      >
        <span>Roll</span>
        <strong>Your d20 is settling</strong>
        <small>The choice follows the matching die.</small>
      </div>
    ) : (
      <>
        <div
          className={styles.passiveActionRow}
          data-testid="reaction-window"
          data-window-kind={windowKind}
        >
          <span>{declarationLabel(reactionWindow)}</span>
          <strong>{headline}</strong>
          <div
            className={styles.reactionInformation}
            role="region"
            aria-label={`${declarationLabel(reactionWindow)} information`}
            tabIndex={0}
          >
            <ActionInformationContent
              description={reactionInformation.description}
              lines={reactionInformation.lines}
              effects={reactionInformation.effects}
            />
          </div>
          <small>
            {authorityFresh
              ? prompt
              : 'Waiting for current Turn and Afford authority.'}
          </small>
        </div>
        <div
          className={`${styles.actionGroup} ${styles.describedOptions}`}
          data-testid="reaction-choices"
        >
          <span className={styles.groupLabel}>Reaction</span>
          {reactionWindow.options.length > 0 ? (
            reactionWindow.options.map((option) => (
              <span
                className={`${styles.actionOfferSlot} ${styles.describedOption}`}
                key={option.id}
              >
                <button
                  type="button"
                  className={styles.actionOffer}
                  data-testid={`reaction-option-${option.id}`}
                  aria-description={informationDescription(option.description)}
                  disabled={!authorityFresh}
                  onClick={() =>
                    onSelectDeclaration(
                      reactionWindow,
                      ReactChoice.STRIKE,
                      option.id
                    )
                  }
                >
                  <span className={styles.actionLabel}>{option.label}</span>
                  <CostBadge slot={reactionWindow.slot} />
                </button>
                <span
                  className={styles.optionDescription}
                  role="note"
                  aria-label={`${option.label} description`}
                  tabIndex={0}
                >
                  {informationDescription(option.description)}
                </span>
              </span>
            ))
          ) : (
            <span className={styles.actionOfferSlot}>
              <button
                type="button"
                className={styles.actionOffer}
                data-testid="reaction-strike"
                disabled={!authorityFresh}
                onClick={() =>
                  onSelectDeclaration(reactionWindow, ReactChoice.STRIKE)
                }
              >
                <span className={styles.actionIcon} aria-hidden="true">
                  {declarationIcon(reactionWindow)}
                </span>
                <span className={styles.actionLabel}>{answers.take}</span>
                <CostBadge slot={reactionWindow.slot} />
              </button>
            </span>
          )}
          <span className={styles.actionOfferSlot}>
            <button
              type="button"
              className={styles.actionOffer}
              data-testid="reaction-hold"
              disabled={!authorityFresh}
              onClick={() =>
                onSelectDeclaration(reactionWindow, ReactChoice.HOLD)
              }
            >
              <span className={styles.actionIcon} aria-hidden="true">
                {answers.declineIcon}
              </span>
              {/* HOLDING COSTS NOTHING (plan R1: the reaction is spent when
                  it is taken), so this button carries no cost badge — one
                  here would say the refusal is priced. */}
              <span className={styles.actionLabel}>{answers.decline}</span>
            </button>
          </span>
        </div>
      </>
    );
    // ON THE TURN CLOCK IT REPLACES THE DOCK (see above); on the world clock
    // it joins it, drawn by the world-clock branches below.
    if (clock !== ClockKind.WORLD) {
      return (
        <div className={styles.actionRow}>
          {reactionContent}
          {standing}
        </div>
      );
    }
  }

  // EVERY OFFER AFFORD SENDS IS DRAWN, and which verbs those are is ONE
  // QUESTION to the registry rather than a hand-written list
  // (rpg-dnd5e-web#1104). Afford mints the rows — one per cantrip this build
  // can actually cast and none for one it cannot, one per social verb on
  // either clock — so the client decides nothing about membership. What this
  // filter decides is what gets DRAWN, which is why a verb missing from it
  // was never a dead button but no button at all: dropped before the arm,
  // before the click, before anything downstream could be wrong about it.
  //
  // THE DEATH-SAVE SHAPE CHECK STAYS HERE. It asks about one declaration's
  // shape rather than about the verb, so the registry has no business
  // answering it.
  const executableDeclarations = declarations.filter(
    (declaration) =>
      isExecutableVerb(declaration.verb) &&
      (declaration.verb !== Verb.DEATH_SAVE ||
        isDeathSaveExecutableShape(declaration, 'display'))
  );

  // WHAT THE WORLD CLOCK DRAWS: the rows Afford sent, and no row it did not.
  // Afford used to return an empty list outside a fight, so that branch drew a
  // message and nothing else and that was the whole truth. It now returns the
  // social verbs (rpg-project#457 R3), and drawing only the message would hide
  // rows the SERVER SENT — a player standing in front of the goblin would be
  // looking at a creature they are being offered a way to deal with, with
  // nothing on screen saying so.
  //
  // MOVE IS THE ONE OMISSION, and it is not this client withholding an
  // affordance: on the world clock movement is the FLOOR CLICK, which the
  // message immediately above advertises in as many words, and the view sends
  // an empty move selector there precisely because there is no Move
  // declaration to echo. A Move row here would be a second, competing
  // affordance for the thing the panel already tells you how to do.
  const worldClockDeclarations = executableDeclarations.filter(
    (declaration) => declaration.verb !== Verb.MOVE
  );

  // WAIT is the world clock's End Turn: one control, in End Turn's place, that
  // costs the character one round and does nothing else. It is drawn LAST in
  // both world-clock branches (nothing ahead of `{standing}` moves) and never
  // on the turn clock, where End Turn owns the place.
  const waitControl = onWait ? (
    <EndTurnPlacement target={endTurnTarget}>
      <button
        type="button"
        className={styles.endTurn}
        disabled={!authorityFresh || waitLoading}
        title={
          authorityFresh ? 'Let one round pass' : 'Actions may be out of date'
        }
        onClick={onWait}
      >
        {waitLoading ? 'Waiting…' : 'Wait'}
      </button>
    </EndTurnPlacement>
  ) : null;

  if (clock === ClockKind.WORLD && actionPresentation?.desktopIcons) {
    // Same two-level composition as combat: offers, then one utility footer.
    // The compact/mobile branch below retains its existing standing-control
    // positions; only desktop replaces the old exploration banner with a hint.
    return (
      <div className={styles.actionRow} data-testid="world-clock-actions">
        <OrganizedActionSurface
          declarations={worldClockDeclarations}
          authorityFresh={authorityFresh}
          presentation={actionPresentation}
          armedDeclarationId={armedDeclarationId}
          onSelectDeclaration={onSelectDeclaration}
          onCancelSelection={onCancelSelection}
          secondaryControls={standing}
          embedded={Boolean(desktopStatus)}
          externalCancel={targetingControlsActive}
        />
        {reactionContent}
        {waitControl}
      </div>
    );
  }
  if (clock === ClockKind.WORLD) {
    // THE WORLD CLOCK HAS ROWS NOW (rpg-project#457 R3, rpg-project#458).
    // Afford used to return an empty list here, so this branch drew a message
    // and nothing else, and that was the whole truth. It now returns the
    // social verbs — the front room goblin is standing in the doorway and the
    // entire scenario is talking to it — so drawing only the message would
    // hide rows the SERVER SENT and leave a player looking at a creature they
    // are being offered a way to deal with.
    //
    // ONLY WHAT AFFORD RETURNED, and no local decision about which. This
    // draws `executableDeclarations`, which is the same registry-filtered
    // list the turn clock draws; if the server sends nothing, nothing is
    // drawn and the message stands alone exactly as before.
    return (
      <div className={styles.actionRow}>
        <div className={styles.passiveActionRow}>
          <span>Exploration</span>
          <strong>
            {authorityFresh
              ? 'Click the floor to move'
              : 'Actions may be out of date'}
          </strong>
          <small>
            {authorityFresh
              ? 'No turn economy on the world clock.'
              : 'Waiting for current Turn and Afford authority.'}
          </small>
        </div>
        {standing}
        {/* AFTER `{standing}`, NOT BEFORE IT, and the order is load-bearing
            rather than aesthetic. React reconciles these children BY POSITION,
            and this dock returns a differently shaped tree per clock — the
            "Synchronizing" branch below is `[status, standing]`. Inserting
            anything AHEAD of `{standing}` here moves it from slot 1 to slot 2,
            so the first render that crosses from one branch to the other
            REMOUNTS the whole standing-actions subtree: Search, Loot, Hold and
            Leave all get fresh DOM nodes, and whatever was already holding one
            — a focus, a pointer, a test's handle — is left pointing at a
            detached button whose click goes nowhere.

            Found exactly that way: three SessionEncounterView search scenes
            went red against a group that rendered NOTHING AT ALL, because the
            empty slot was enough. Rendered last, `{standing}` keeps slot 1 in
            every branch and this group is simply mounted beside it.

            It is also rendered unconditionally, empty or not, for the same
            reason one step smaller: a group that came and went would shift
            nothing now, but would the moment anything followed it. */}
        <div
          className={styles.actionGroup}
          data-testid="world-clock-actions"
          role="group"
          aria-label="Actions"
        >
          {worldClockDeclarations.length > 0 && (
            <span className={styles.groupLabel}>Actions</span>
          )}
          {worldClockDeclarations.map((declaration, index) => (
            <ActionDeclaration
              key={`${declaration.id}-${index}`}
              declaration={declaration}
              armed={declaration.id === armedDeclarationId}
              authorityFresh={authorityFresh}
              index={index}
              // A ROW WITH NO COST SHOWS NO PRICE. Afford sends these at
              // Slot.NONE because the world clock has no economy to charge
              // against, so a badge here would invent a price the server said
              // there is none of. A row that DOES arrive priced still draws
              // its badge, so this reads what the server sent rather than
              // applying a blanket rule about the clock.
              showCost={
                declaration.slot !== Slot.NONE &&
                declaration.slot !== Slot.UNSPECIFIED
              }
              onSelect={onSelectDeclaration}
            />
          ))}
        </div>
        {/* A free-roam player's own waiting roll (rpg-project#924) joins the
            dock LAST, after the actions group, for the same by-position
            reason `{standing}` keeps slot 1. */}
        {reactionContent}
        {waitControl}
      </div>
    );
  }
  if (clock !== ClockKind.TURN) {
    return (
      <div className={styles.actionRow}>
        <div className={styles.passiveActionRow}>
          <span>Synchronizing</span>
          <strong>Actions are not ready</strong>
          <small>Waiting for coherent Turn and Afford authority.</small>
        </div>
        {standing}
      </div>
    );
  }

  const activeParticipant = participants.find(
    (participant) => participant.active
  );
  if (!activeParticipant || activeParticipant.member !== viewerMember) {
    return (
      <div className={styles.actionRow}>
        <div className={styles.passiveActionRow}>
          <span>Watching</span>
          <strong>
            {activeParticipant?.name ?? 'Another participant'}’s turn
          </strong>
          <small>
            {participants.find(
              (participant) => participant.member === viewerMember
            )?.lifeState === LifeState.STABILIZED
              ? 'You are stable. Waiting for recovery.'
              : 'Your commands return when the initiative reaches you.'}
          </small>
        </div>
        {standing}
      </div>
    );
  }

  // ALL OF THEM NOW. Help was held back while its declaration said
  // TARGET_KIND_MEMBER and carried no candidate universe — a control nothing
  // could drive. rpg-toolkit#1274 gave it one, so the client no longer has to
  // decline to draw anything, which is the state this filter should always be
  // in: the server decides what is offered, and the dock draws it.
  const endTurn = exactlyOne(declarations, Verb.END_TURN);
  // LOOKED BACK UP IN THE CURRENT DECLARATIONS, never held as the row that was
  // clicked. A menu drawn from a captured declaration would go on offering a
  // word after Afford withdrew the spell that had it — the same staleness the
  // armed row is judged for one render later, and the reason this is an id.
  const optionMatches = optionDeclarationId
    ? executableDeclarations.filter(
        (declaration) =>
          declaration.id === optionDeclarationId &&
          declaration.verb === Verb.CAST &&
          declaration.available &&
          declaration.options.length > 0
      )
    : [];
  const optionDeclaration =
    optionMatches.length === 1 ? optionMatches[0] : undefined;
  const selectedMoveMatches =
    armedDeclarationId === undefined
      ? []
      : executableDeclarations.filter(
          (declaration) =>
            declaration.id === armedDeclarationId &&
            declaration.verb === Verb.MOVE
        );
  const moveIsSelected = selectedMoveMatches.length === 1;

  return (
    <div className={styles.actionRow}>
      {/* The desktop opt-in keeps offers mounted and shows a choice tray.
          For the compact/legacy dock, THE QUESTION TAKES THE PLACE OF THE OFFERS,
          it does not queue behind
          them. Drawn as one more group in this row, the menu landed past the
          right edge: `.actionRow` is a nowrap flex line inside a dock fixed at
          174px, the Actions group alone measured 1250px wide, and the four
          option buttons started at x=1272 — clipped at 1600px and entirely
          offscreen at 1280 and below. Kirk's walk read that as the row
          deselecting and nothing appearing, which is exactly what it looked
          like (2026-09-12).

          NOT A CLAIM THAT NOTHING ELSE IS DECLARABLE. The reaction window
          replaces the dock because every other verb really is refused while it
          is open; this replaces it only because the question and the offers
          cannot both fit, and every one of those offers is still perfectly
          castable — which is why Cancel is part of the menu rather than an
          afterthought. One click back and the rows return. */}
      {optionDeclaration &&
      onSelectCastOption &&
      !actionPresentation?.desktopIcons ? (
        <CastOptionGroup
          declaration={optionDeclaration}
          authorityFresh={authorityFresh}
          onSelectOption={onSelectCastOption}
          onCancel={onCancelCastOption}
        />
      ) : actionPresentation?.mode === 'organized-hud' ? (
        <OrganizedActionSurface
          declarations={declarations}
          authorityFresh={authorityFresh}
          presentation={actionPresentation}
          armedDeclarationId={armedDeclarationId}
          onSelectDeclaration={onSelectDeclaration}
          onCancelSelection={onCancelSelection}
          secondaryControls={standing}
          embedded={Boolean(desktopStatus)}
          externalCancel={targetingControlsActive}
          optionDeclaration={optionDeclaration}
          onSelectCastOption={onSelectCastOption}
          onCancelCastOption={onCancelCastOption}
        />
      ) : (
        <div className={styles.actionGroupWithDivider}>
          <div className={styles.actionGroup}>
            <span className={styles.groupLabel}>Actions</span>
            {executableDeclarations.map((declaration, index) => (
              <ActionDeclaration
                key={`${declaration.id}:${index}`}
                declaration={declaration}
                armed={armedDeclarationId === declaration.id}
                authorityFresh={authorityFresh}
                index={index}
                onSelect={onSelectDeclaration}
              />
            ))}
            {moveIsSelected && onCancelSelection && (
              <span className={styles.actionOfferSlot}>
                <button
                  type="button"
                  className={styles.actionOffer}
                  aria-label="Cancel selected action"
                  onClick={onCancelSelection}
                >
                  <span className={styles.actionIcon} aria-hidden="true">
                    ✕
                  </span>
                  <span className={styles.actionLabel}>Cancel</span>
                </button>
              </span>
            )}
          </div>
        </div>
      )}
      {/* Ordinary organized mode hosts Explore in its collection row;
          compact option selection and the default dock keep their own standing group. */}
      {actionPresentation?.mode !== 'organized-hud' ||
      (optionDeclaration &&
        onSelectCastOption &&
        !actionPresentation?.desktopIcons)
        ? standing
        : null}
      {!authorityFresh && (
        <div className={styles.authorityStale} role="status">
          Actions may be out of date
        </div>
      )}
      {endTurn && (
        <EndTurnPlacement target={endTurnTarget}>
          <button
            type="button"
            className={styles.endTurn}
            aria-description={actionTooltipText(buildActionTooltip(endTurn))}
            disabled={!authorityFresh || endTurnBlocked || !endTurn.available}
            title={
              !authorityFresh
                ? 'Actions may be out of date'
                : endTurnBlocked
                  ? 'Finish the Death Save roll before ending turn'
                  : endTurn.available
                    ? actionTooltipText(buildActionTooltip(endTurn))
                    : shortfallText(endTurn.why) || 'Unavailable'
            }
            onClick={() => onEndTurn(endTurn)}
          >
            End turn
            <span aria-hidden="true">→</span>
            {endTurnBlocked ? (
              <span className={styles.semanticOnly}>
                Unavailable: finish the Death Save roll first
              </span>
            ) : (
              !endTurn.available && (
                <span className={styles.semanticOnly}>
                  Unavailable: {shortfallText(endTurn.why) || 'Unavailable'}
                </span>
              )
            )}
          </button>
        </EndTurnPlacement>
      )}
    </div>
  );
}

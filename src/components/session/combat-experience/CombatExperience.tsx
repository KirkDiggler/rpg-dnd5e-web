import type { DicePresentationRequestedEvent } from '@/components/ui/dice/dicePresentationEvent';
import { useDiceDials } from '@/feel/useFeelDials';
import { PortraitProvider } from '@/portraits';
import { heldCountsText } from '@/utils/heldCounts';
import {
  ClockKind,
  LifeState,
  MemberKind,
  Standing,
  TargetKind,
  Verb,
  type Participant,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
} from 'react';
import { propLabel } from '../holdingAffordances';
import {
  authoredWords as exitWords,
  holdingPhrase as holdingWords,
} from '../holdingBeat';
import type { PartySide } from '../partySide';
import { ActionDock } from './ActionDock';
import { presentCharacterData } from './characterPresentation';
import { CharacterStatusRail } from './CharacterStatusRail';
import styles from './CombatExperience.module.css';
import { DamageToasts } from './DamageToasts.tsx';
import { DesktopEffects } from './DesktopEffects';
import { DesktopStatusSection } from './DesktopStatusSection';
import { LocalWorldDieTile } from './LocalWorldDieTile';
import { MemberPortrait } from './MemberPortrait';
import { RelocateCutOverlay } from './RelocateCutOverlay';
import { RollFlashToasts } from './RollFlashToasts';
import { RollHistoryProvider } from './RollHistoryProvider';
import { movementBudgetFeet, selectCombatExperience } from './selection';
import { SharingMode } from './SharingMode';
import { speechAtSpeakers, voicesAtPlaces } from './speechAtSpeakers';
import type { StandingAction } from './standingActions';
import { StoryLog } from './StoryLog';
import { StoryNotices } from './StoryNotices';
import { holdStoryUntilSettled } from './storyReveal';
import { TargetSurface } from './TargetSurface';
import type { CombatExperienceProps } from './types';
import { useDamageToasts } from './useDamageToasts';
import {
  isDiceChoiceSettlementReady,
  useDiceSettleGate,
} from './useDiceSettleGate';
import { useRollFlash } from './useRollFlash';
import { useStoryNotices } from './useStoryNotices';

const EMPTY_PORTRAIT_MEMBERS = [] as const;

export function CombatExperience(props: CombatExperienceProps): ReactElement {
  // Capture only images this HUD displays, not every remembered creature in the site.
  const members = useMemo(() => {
    const wanted = new Set([props.viewerMember]);
    if (props.clock === ClockKind.TURN) {
      for (const participant of props.participants)
        wanted.add(participant.member);
    }
    return (
      props.portraits?.members.filter((member) => wanted.has(member.id)) ??
      EMPTY_PORTRAIT_MEMBERS
    );
  }, [
    props.viewerMember,
    props.clock,
    props.participants,
    props.portraits?.members,
  ]);
  return (
    <PortraitProvider
      scopeKey={props.portraits?.scopeKey ?? ''}
      members={members}
    >
      {props.storyExperiences ? (
        <RollHistoryProvider
          story={props.story}
          experiences={props.storyExperiences}
        >
          <CombatExperienceContent {...props} />
        </RollHistoryProvider>
      ) : (
        <CombatExperienceContent {...props} />
      )}
    </PortraitProvider>
  );
}

function labelOf(value?: string): string {
  if (!value) return 'Adventurer';
  return value
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase()}${part.slice(1)}`)
    .join(' ');
}

function DeathSaveProgress({ participant }: { participant: Participant }) {
  if (participant.lifeState === LifeState.STABILIZED) {
    return (
      <span
        className={styles.deathSaveProgress}
        aria-label={`${participant.name} life state`}
      >
        Stable
      </span>
    );
  }
  const progress = participant.deathSaves;
  if (!progress) return null;
  return (
    <span
      className={styles.deathSaveProgress}
      data-testid="death-save-progress"
      aria-label={`${participant.name} death saves`}
    >
      <span className={styles.deathSavePips} aria-hidden="true">
        {Array.from({ length: progress.successes }, (_, index) => (
          <i key={`success:${index}`} data-testid="death-save-success-pip" />
        ))}
        {Array.from({ length: progress.failures }, (_, index) => (
          <i
            key={`failure:${index}`}
            data-testid="death-save-failure-pip"
            data-failure="true"
          />
        ))}
      </span>
      <span>
        {progress.successes} successes · {progress.successesNeeded} to stabilize
      </span>
      <span>
        {progress.failures} failures · {progress.failuresRemaining} remaining
      </span>
    </span>
  );
}

function InitiativeEntry({
  participant,
  viewerMember,
  side,
}: {
  participant: Participant;
  viewerMember: string;
  /** Where this participant stands for the viewer (rpg-project#733): a
   *  companion stands with the party. Absent draws the entry as before. */
  side?: PartySide;
}) {
  const you = participant.member === viewerMember;
  // A creature on the party's side that is not a player is a companion: the
  // tooltip says so, since its portrait alone reads as one more monster.
  const companion = side === 'party' && participant.kind !== MemberKind.PLAYER;
  return (
    <div
      className={`${styles.initiativeEntry} ${participant.active ? styles.initiativeEntryActive : ''} ${participant.standing === Standing.DOWNED ? styles.initiativeEntryDowned : ''} ${participant.concentrating ? styles.initiativeEntryConcentrating : ''}`}
      title={`${participant.name}${you ? ' (you)' : ''}${companion ? ' · with the party' : ''}${participant.standing === Standing.DOWNED ? ' · downed' : ''}${participant.concentrating ? ' · concentrating' : ''}`}
      data-active={participant.active}
      data-concentrating={participant.concentrating}
      data-side={side}
    >
      <span className={styles.initiativePortrait}>
        <MemberPortrait memberId={participant.member} name={participant.name} />
      </span>
      <span className={styles.initiativeName}>
        {you ? 'You' : participant.name}
      </span>
      <DeathSaveProgress participant={participant} />
    </div>
  );
}

interface InformationalStatus {
  key: string;
  label: string;
  detail: string;
  icon: string;
  tone: 'neutral' | 'warm' | 'cool' | 'danger';
}

function StatusBadge({ status }: { status: InformationalStatus }) {
  return (
    <span
      className={`${styles.effectBadge} ${styles[`effect_${status.tone}`]}`}
      title={
        status.detail ? `${status.label} · ${status.detail}` : status.label
      }
      data-informational="true"
    >
      <span aria-hidden="true">{status.icon}</span>
      {status.label}
    </span>
  );
}

function CombatExperienceContent({
  portraits,
  layout = 'review-frame',
  viewerMember,
  viewerName,
  viewerClassRefId,
  memberNames,
  clock,
  round,
  participants,
  initiative = { clock, round, participants },
  participantSides,
  declarations,
  characterData,
  privateStatus,
  privateStatusMessage,
  onRetryPrivateStatus,
  authorityFresh,
  actionPresentation,
  endTurnBlocked = false,
  presentationState,
  phase,
  showTurnNotice,
  logMode,
  streamState,
  story,
  storyFeedback,
  record,
  onRecordShownChange,
  result,
  rollWindow,
  diceEvents,
  diceSemanticFallback,
  diceWitnessRole,
  localWorldDieControl,
  localWorldDieSettled = false,
  localWorldDieSettledPresentationId,
  location,
  navigationControls,
  navigationSupplement,
  explorationControls,
  actionUtilityControls,
  turnAccessory,
  sceneNotice,
  pacingNotice,
  monsterTurnIds,
  onNotificationInteractionChange,
  partySharing,
  relocateCut,
  renderMap,
  hoveredTarget,
  onSelectDeclaration,
  onSelectCastOption,
  onChangeCastOption,
  onCancelCastOption,
  onCancelSelection,
  onTargetClick,
  onChooseSpeakTarget,
  onApproachTarget,
  onSpeakOption,
  onInteractOption,
  onConfirmTargets,
  onEndTurn,
  onLogModeChange,
  onOpenEquipment,
  onCenterView,
  equipmentOpen,
  onSearch,
  searchPending = false,
  lootTargets = [],
  onLoot,
  lootPending = false,
  onWait,
  waitLoading = false,
  holdTargets = [],
  onHold,
  holdPending = false,
  onLeave,
  leavePending = false,
  leaveExitId,
  leaveHolding = [],
  onDiceSemanticReleaseRequest,
  diagnosticsEnabled,
}: CombatExperienceProps) {
  const initiativeScroll = useRef<HTMLDivElement>(null);
  const [endTurnTarget, setEndTurnTarget] = useState<HTMLSpanElement | null>(
    null
  );
  const [targetingHost, setTargetingHost] = useState<HTMLDivElement | null>(
    null
  );
  const [targetingHeight, setTargetingHeight] = useState(0);
  const [headerBottom, setHeaderBottom] = useState(0);
  const scrollInitiative = (direction: -1 | 1) => {
    const order = initiativeScroll.current;
    if (order)
      order.scrollLeft += direction * Math.max(96, order.clientWidth * 0.75);
  };
  // A die is only worth waiting for when THIS viewer is the one rolling it.
  //
  // Spectating is the case that made the first version of this wrong: an
  // 'auto'-settled record still carries a neutral release in `diceEvents`, so
  // "are there dice events" answered yes for a monster's swing at the player
  // and held a log line nobody was rolling for. There is also no suspense to
  // protect there — the roll is not the viewer's to make, and catch-up history
  // must never be paced at all.
  const diePresented =
    diceWitnessRole === 'roller' &&
    !diceSemanticFallback &&
    !localWorldDieSettled &&
    diceEvents.length > 0;
  // `result` goes visible when the die is THROWN, not when it lands. Hold it
  // until the die is observed at rest — see useDiceSettleGate.ts.
  const { settledResult } = useDiceSettleGate({
    result,
    diePresented,
  });
  const rollWindowRequest = rollWindow?.presentationId
    ? diceEvents.find(
        (event): event is DicePresentationRequestedEvent =>
          event.type === 'dice-presentation-requested' &&
          event.presentationId === rollWindow.presentationId
      )
    : undefined;
  const rollWindowReady = Boolean(
    rollWindow &&
    isDiceChoiceSettlementReady({
      awaitsDiceSettlement: rollWindow.awaitsDiceSettlement === true,
      presentationId: rollWindow.presentationId,
      activePresentationId: rollWindowRequest?.presentationId,
      settledPresentationId: localWorldDieSettledPresentationId,
      physicalPresentationAvailable:
        rollWindowRequest?.authoritySeq !== undefined,
      semanticFallback: diceSemanticFallback === true,
    })
  );
  const damageToasts = useDamageToasts(settledResult);
  // `?rollFlash=` (diceDials.ts) — LIVE (#906 batch 2). `settledResult` is
  // the SAME signal useDamageToasts uses — see rollFlash.ts's own doc
  // comment for why that already produces "at settle" for the roller and
  // "at result arrival" for a spectator, with no extra logic needed here.
  const rollFlashDial = useDiceDials().rollFlash;
  const rollFlashes = useRollFlash(
    settledResult,
    rollFlashDial === 'toast' || rollFlashDial === 'both'
  );
  // The log narrates the same beat the toast announces, so it waits on the
  // same signal. Withholding the toast alone would have left the strike, its
  // damage, and the downed line that follows still spoiling the roll from the
  // log — see storyReveal.ts.
  const revealedStory = holdStoryUntilSettled(
    holdStoryUntilSettled(
      story,
      result && !settledResult ? result.attackId : undefined
    ),
    rollWindowReady ? undefined : rollWindow?.storyId
  );
  const desktopHotbar = Boolean(actionPresentation?.desktopIcons);
  const noticesEnabled = Boolean(storyFeedback);
  const storyNotices = useStoryNotices({
    monsterTurnIds,
    onInteractionChange: onNotificationInteractionChange,
    story: revealedStory,
    scope: storyFeedback?.scopeKey ?? '',
    enabled: noticesEnabled,
    streamState,
  });
  // A creature's answer to the viewer speaks above it while its notice shows
  // (rpg-project#842): the map is handed who says what, nothing more.
  // NO INPUT DURING THE CUT (rpg-project#925): the veil takes every pointer;
  // this takes every key until it ends (it always ends: relocateCut.ts).
  useEffect(() => {
    if (!relocateCut) return;
    const swallow = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', swallow, true);
    return () => window.removeEventListener('keydown', swallow, true);
  }, [relocateCut]);
  const speech = speechAtSpeakers(storyNotices);
  // An unseen speaker's voice marks the place it came from (rpg-project#934).
  const voices = voicesAtPlaces(storyNotices, revealedStory);
  const renderMapWithSpeech: typeof renderMap = (props) =>
    renderMap({ ...props, speech, voices });
  const activeParticipant = participants.find(
    (participant) => participant.active
  );
  const isViewerTurn = activeParticipant?.member === viewerMember;

  /**
   * Search, Loot, Hold and Leave, as dock actions (Kirk's second walk:
   * "these should be buttons like the other actions I can take").
   *
   * Built here rather than in the dock because this component is what
   * holds the offers — which bodies are down beside you, which props you
   * can reach — and the dock's job is to draw what it is handed. The
   * ORDER is fixed and not sorted by anything: a list that reordered
   * itself as the party moved would move the button out from under a
   * finger mid-fight.
   */
  const standingActions: StandingAction[] = [];
  if (onSearch) {
    standingActions.push({
      key: 'session-combat-search-button',
      label: searchPending ? 'Searching…' : 'Search',
      icon: '🔍',
      title: "Search the room you're standing in",
      pending: searchPending,
      onSelect: onSearch,
    });
  }
  if (onLoot) {
    // One button per supplied target, in order. Every downed body in reach
    // is offered alike (design P3); lootable placements follow them.
    for (const target of lootTargets) {
      standingActions.push({
        key: `session-combat-loot-${target.subject}`,
        label: lootPending ? 'Looting…' : `Loot ${target.name}`,
        icon: '🖐',
        title: `Loot ${target.name}`,
        pending: lootPending,
        onSelect: () => onLoot(target.subject),
      });
    }
  }
  if (onHold) {
    for (const target of holdTargets) {
      standingActions.push({
        key: `session-combat-hold-${target.id}`,
        label: holdPending ? 'Holding…' : `Hold the ${propLabel(target)}`,
        icon: '✋',
        title: `Pick up the ${propLabel(target)}`,
        pending: holdPending,
        onSelect: () => onHold(target.id),
      });
    }
  }
  if (onLeave) {
    standingActions.push({
      key: 'session-combat-leave-button',
      label: leavePending ? 'Leaving…' : leaveLabel(leaveExitId, leaveHolding),
      icon: '🚪',
      title: leaveExitId
        ? `Leave through the ${exitWords(leaveExitId)}. Carrying what the run is about, that ends it`
        : 'Leave the dungeon. Away from a way out, whatever you carry stays where you stood',
      pending: leavePending,
      onSelect: onLeave,
    });
  }
  const selection = authorityFresh
    ? selectCombatExperience(declarations, presentationState)
    : null;
  const armedMatches = declarations.filter(
    (offer) => offer.id === presentationState.armedDeclarationId
  );
  const targetingDeclaration =
    armedMatches.length === 1 ? armedMatches[0] : undefined;
  // A CARRIED CONVERSATION STAYS ON SCREEN while authority is re-read
  // (rpg-project#924): the panel draws the last-good lines, display only —
  // every send re-asks fresh authority — and re-reads them when it lands.
  const surfaceSelection =
    selection ??
    (!authorityFresh &&
    presentationState.conversationSelected &&
    targetingDeclaration?.verb === Verb.SPEAK
      ? { declaration: targetingDeclaration, candidate: null, whyText: null }
      : null);
  const targetingControlsActive =
    desktopHotbar &&
    phase === 'targeting' &&
    (!targetingDeclaration ||
      targetingDeclaration.verb === Verb.SPEAK ||
      targetingDeclaration.targetKind === TargetKind.MEMBER);
  // Action information exists independently of effects. No unrelated offer
  // supplies a default context while the player has nothing selected.
  const effectSource = armedMatches.length === 1 ? armedMatches[0] : undefined;
  const movementRemainingFeet = movementBudgetFeet(declarations);
  const hp = characterData?.hitPoints;
  const hpPercent = hp?.max
    ? Math.max(0, Math.min(100, Math.round((hp.current / hp.max) * 100)))
    : 0;
  const presentedCharacter = characterData
    ? presentCharacterData(characterData)
    : undefined;
  const statuses: InformationalStatus[] = presentedCharacter
    ? [
        ...presentedCharacter.features.map((feature, index) => ({
          key: `feature:${feature.ref?.module}:${feature.ref?.type}:${feature.ref?.id}:${index}`,
          label: feature.name,
          detail: feature.detail,
          icon: feature.icon,
          tone: feature.tone,
        })),
        ...presentedCharacter.conditions.map((condition, index) => ({
          key: `condition:${condition.ref?.module}:${condition.ref?.type}:${condition.ref?.id}:${index}`,
          label: [condition.name, heldCountsText(condition.have)]
            .filter(Boolean)
            .join(' '),
          detail: condition.detail,
          icon: condition.icon,
          tone: condition.tone,
        })),
        ...presentedCharacter.resources.map((resource, index) => ({
          key: `resource:${resource.key}:${index}`,
          label: `${resource.name} ${resource.current}/${resource.maximum}`,
          detail: `${resource.current}/${resource.maximum}`,
          icon: resource.icon,
          tone: resource.tone,
        })),
      ]
    : [];

  if (characterData?.lifeState === LifeState.STABILIZED) {
    statuses.push({
      key: 'life-state',
      label: 'Stable',
      detail: 'Stabilized',
      icon: '✚',
      tone: 'cool',
    });
  }

  return (
    <div
      className={`${styles.combatExperience} ${layout === 'fill-parent' ? styles.combatExperienceFillParent : ''}`}
      data-layout={layout}
      data-action-presentation={actionPresentation?.mode}
      data-desktop-hotbar={desktopHotbar ? 'true' : undefined}
      data-portraits={portraits ? 'true' : undefined}
      style={
        desktopHotbar
          ? ({
              '--hud-story-top': `${Math.max(120, headerBottom + 14)}px`,
            } as CSSProperties)
          : undefined
      }
    >
      <div className={styles.gameFrame} data-testid="combat-experience-shell">
        <RelocateCutOverlay cut={relocateCut ?? null} />
        <div
          data-testid="session-combat-map"
          className={styles.map}
          aria-label="Encounter map"
        >
          <TargetSurface
            phase={phase}
            selection={surfaceSelection}
            movementRemainingFeet={movementRemainingFeet}
            isViewerTurn={isViewerTurn}
            showTurnNotice={showTurnNotice}
            pacingNotice={pacingNotice}
            changedOptionNotice={presentationState.changedOptionNotice}
            mapFirst={
              desktopHotbar
                ? {
                    declaration: targetingDeclaration,
                    selectedMembers:
                      presentationState.selectedCandidateMembers ?? [],
                    authorityFresh,
                    turnAllowed: clock !== ClockKind.TURN || isViewerTurn,
                    optionId: presentationState.selectedOption,
                  }
                : undefined
            }
            mapFirstHost={desktopHotbar ? targetingHost : undefined}
            onMapFirstHeightChange={setTargetingHeight}
            castOptionId={
              desktopHotbar
                ? (presentationState.selectedOption ?? undefined)
                : undefined
            }
            onChangeCastOption={
              desktopHotbar &&
              authorityFresh &&
              targetingDeclaration?.available &&
              targetingDeclaration.options.length > 0 &&
              onChangeCastOption
                ? () => onChangeCastOption(targetingDeclaration)
                : undefined
            }
            memberNames={memberNames}
            location={location}
            navigationControls={navigationControls}
            navigationSupplement={navigationSupplement}
            onHeaderBottomChange={desktopHotbar ? setHeaderBottom : undefined}
            renderMap={renderMapWithSpeech}
            hoveredTarget={hoveredTarget}
            onTargetClick={onTargetClick}
            speakTarget={presentationState.speakTarget}
            onChooseSpeakTarget={onChooseSpeakTarget}
            onApproachTarget={onApproachTarget}
            onSpeakOption={onSpeakOption}
            onInteractOption={onInteractOption}
            onConfirmTargets={onConfirmTargets}
            onCancelSelection={
              actionPresentation?.mode === 'organized-hud'
                ? onCancelSelection
                : undefined
            }
          />
          {sceneNotice && (
            <div
              className={styles.sceneNotice}
              role="status"
              aria-label="Scene updates"
            >
              {sceneNotice}
            </div>
          )}
        </div>

        {initiative.clock === ClockKind.TURN ? (
          <div
            data-testid="session-combat-initiative"
            className={styles.initiative}
            aria-label={`Round ${initiative.round} initiative`}
          >
            <span className={styles.roundMarker}>
              <small>Round</small>
              {initiative.round}
            </span>
            {actionPresentation?.mode === 'organized-hud' && (
              <button
                type="button"
                className={styles.initiativeArrow}
                aria-label="Previous in initiative"
                onClick={() => scrollInitiative(-1)}
              >
                ‹
              </button>
            )}
            <div
              className={styles.initiativeOrder}
              ref={initiativeScroll}
              role={
                actionPresentation?.mode === 'organized-hud'
                  ? 'group'
                  : undefined
              }
              aria-label={
                actionPresentation?.mode === 'organized-hud'
                  ? 'Initiative order'
                  : undefined
              }
              tabIndex={
                actionPresentation?.mode === 'organized-hud' ? 0 : undefined
              }
            >
              {initiative.participants.map((participant) => (
                <InitiativeEntry
                  key={participant.member}
                  participant={participant}
                  viewerMember={viewerMember}
                  side={participantSides?.get(participant.member)}
                />
              ))}
            </div>
            {actionPresentation?.mode === 'organized-hud' && (
              <button
                type="button"
                className={styles.initiativeArrow}
                aria-label="Next in initiative"
                onClick={() => scrollInitiative(1)}
              >
                ›
              </button>
            )}
          </div>
        ) : initiative.clock === ClockKind.WORLD ? (
          <div
            data-testid="session-combat-free-roam"
            className={styles.freeRoamStatus}
          >
            <span>World clock</span>
            <strong>Free roam</strong>
            <SharingMode sharing={partySharing} />
          </div>
        ) : (
          <div
            data-testid="session-combat-synchronizing"
            className={styles.freeRoamStatus}
          >
            <span>Authority</span>
            <strong>Synchronizing</strong>
            <SharingMode sharing={partySharing} />
          </div>
        )}

        {noticesEnabled ? (
          <StoryNotices entries={storyNotices} />
        ) : (
          <>
            <DamageToasts toasts={damageToasts} />
            <RollFlashToasts flashes={rollFlashes} />
          </>
        )}

        <StoryLog
          story={revealedStory}
          record={record}
          onRecordShownChange={onRecordShownChange}
          mode={logMode}
          streamState={streamState}
          onModeChange={onLogModeChange}
          result={settledResult}
          diagnosticsEnabled={diagnosticsEnabled}
          initialCollapsed={desktopHotbar || Boolean(storyFeedback)}
          compactPreview={desktopHotbar || Boolean(storyFeedback)}
          announceUpdates={!noticesEnabled}
        />

        {diceWitnessRole === 'roller' &&
          phase === 'awaiting-roll' &&
          localWorldDieControl !== null && (
            <div className={styles.localWorldDieControlLayer}>
              {localWorldDieControl !== undefined ? (
                localWorldDieControl
              ) : (
                <LocalWorldDieTile
                  mode={diceSemanticFallback ? 'fallback' : 'ready'}
                  pickupReady={!diceSemanticFallback}
                  onRevealResult={
                    diceSemanticFallback
                      ? onDiceSemanticReleaseRequest
                      : undefined
                  }
                />
              )}
            </div>
          )}

        <div data-testid="session-combat-dock" className={styles.dock}>
          {!desktopHotbar && (
            <div
              className={styles.identityRow}
              role="group"
              aria-label={
                desktopHotbar ? 'Effects and resources' : 'Your status'
              }
            >
              <div className={styles.viewerPortrait}>
                <MemberPortrait
                  memberId={viewerMember}
                  name={viewerName}
                  framing="portrait"
                />
              </div>
              <div className={styles.viewerIdentity}>
                <strong>{viewerName}</strong>
                <span>
                  {characterData
                    ? `Level ${characterData.level} ${labelOf(viewerClassRefId)}`
                    : labelOf(viewerClassRefId)}
                </span>
              </div>
              {!desktopHotbar && hp && (
                <div className={styles.hpBlock}>
                  <div className={styles.hpLabel}>
                    <span>Hit points</span>
                    <strong>
                      {hp.current}/{hp.max}
                    </strong>
                  </div>
                  <div className={styles.hpTrack}>
                    <span style={{ width: `${hpPercent}%` }} />
                  </div>
                </div>
              )}
              {!desktopHotbar && characterData?.armorClassDetail && (
                <div
                  className={styles.statBlock}
                  title={characterData.armorClassDetail.note}
                >
                  <small>Armor</small>
                  <strong>{characterData.armorClassDetail.total}</strong>
                </div>
              )}
              {!desktopHotbar && characterData && (
                <div className={styles.statBlock}>
                  <small>{isViewerTurn ? 'Move' : 'Speed'}</small>
                  <strong>
                    {isViewerTurn && movementRemainingFeet !== undefined
                      ? movementRemainingFeet
                      : characterData.baseSpeedFeet}{' '}
                    ft
                  </strong>
                </div>
              )}
              {statuses.length > 0 && (
                <div
                  className={styles.effects}
                  aria-label={
                    desktopHotbar
                      ? 'Active effects and resources'
                      : 'Character status'
                  }
                >
                  {statuses.map((status) => (
                    <StatusBadge key={status.key} status={status} />
                  ))}
                </div>
              )}
              {!desktopHotbar && privateStatus !== 'ready' && (
                <div className={styles.privateStatus} role="status">
                  <strong>
                    {privateStatus === 'loading'
                      ? 'Loading private status'
                      : privateStatus === 'stale'
                        ? 'Private status may be out of date'
                        : 'Private status unavailable'}
                  </strong>
                  {privateStatusMessage && (
                    <small>{privateStatusMessage}</small>
                  )}
                  {onRetryPrivateStatus && (
                    <button type="button" onClick={onRetryPrivateStatus}>
                      Retry private status
                    </button>
                  )}
                </div>
              )}
              {characterData &&
                onOpenEquipment &&
                actionPresentation?.mode !== 'organized-hud' && (
                  <button
                    type="button"
                    className={styles.equipmentButton}
                    data-testid="session-combat-equipment-button"
                    aria-pressed={equipmentOpen}
                    title="Equipment"
                    onClick={onOpenEquipment}
                  >
                    <span aria-hidden="true">♜</span>
                    Equipment
                  </button>
                )}
            </div>
          )}

          <ActionDock
            clock={clock}
            viewerMember={viewerMember}
            participants={participants}
            declarations={declarations}
            authorityFresh={authorityFresh}
            actionPresentation={actionPresentation}
            targetingControlsActive={targetingControlsActive}
            desktopTargetingHeight={
              targetingControlsActive ? targetingHeight : 0
            }
            desktopTargeting={
              desktopHotbar ? (
                <div
                  ref={setTargetingHost}
                  className={styles.desktopTargetingSlot}
                  data-testid="desktop-targeting-host"
                />
              ) : undefined
            }
            desktopStatus={
              desktopHotbar ? (
                <DesktopStatusSection
                  identity={
                    <>
                      <div className={styles.viewerPortrait}>
                        <MemberPortrait
                          memberId={viewerMember}
                          name={viewerName}
                          framing="portrait"
                        />
                      </div>
                      <div className={styles.viewerIdentity}>
                        <strong>{viewerName}</strong>
                        <span>
                          {characterData
                            ? `Level ${characterData.level} ${labelOf(viewerClassRefId)}`
                            : labelOf(viewerClassRefId)}
                        </span>
                      </div>
                    </>
                  }
                  hitPoints={hp}
                  hpPercent={hpPercent}
                  armor={characterData?.armorClassDetail}
                  movementLabel={
                    clock === ClockKind.TURN && isViewerTurn ? 'Move' : 'Speed'
                  }
                  movementFeet={
                    clock === ClockKind.TURN && isViewerTurn
                      ? movementRemainingFeet
                      : characterData?.baseSpeedFeet
                  }
                  movementStale={
                    clock === ClockKind.TURN && isViewerTurn && !authorityFresh
                  }
                  privateStatus={privateStatus}
                  privateStatusMessage={privateStatusMessage}
                  onRetry={onRetryPrivateStatus}
                >
                  {presentedCharacter && (
                    <CharacterStatusRail
                      key={viewerMember}
                      character={presentedCharacter}
                      privateStatus={privateStatus}
                      memberNames={memberNames}
                      notes={statuses.filter(
                        (status) => status.key === 'life-state'
                      )}
                    />
                  )}
                  <DesktopEffects
                    hideWhenEmpty
                    declaration={effectSource}
                    targetMember={
                      effectSource?.id === presentationState.armedDeclarationId
                        ? presentationState.selectedCandidateMember
                        : undefined
                    }
                    targetName={
                      presentationState.selectedCandidateMember
                        ? memberNames.get(
                            presentationState.selectedCandidateMember
                          )
                        : undefined
                    }
                    authorityFresh={authorityFresh}
                    icons={actionPresentation?.desktopEffectIcons}
                  />
                </DesktopStatusSection>
              ) : undefined
            }
            onOpenEquipment={onOpenEquipment}
            equipmentOpen={equipmentOpen}
            onCenterView={onCenterView}
            endTurnTarget={
              actionPresentation?.mode === 'organized-hud'
                ? endTurnTarget
                : undefined
            }
            endTurnBlocked={endTurnBlocked}
            armedDeclarationId={
              presentationState.armedDeclarationId ?? undefined
            }
            memberNames={memberNames}
            rollWindow={rollWindow}
            rollWindowReady={rollWindowReady}
            onSelectDeclaration={onSelectDeclaration}
            optionDeclarationId={
              presentationState.optionDeclarationId ?? undefined
            }
            onSelectCastOption={onSelectCastOption}
            onCancelCastOption={onCancelCastOption}
            onCancelSelection={onCancelSelection}
            onEndTurn={onEndTurn}
            onWait={onWait}
            waitLoading={waitLoading}
            standingActions={standingActions}
            explorationControls={explorationControls}
            actionUtilityControls={actionUtilityControls}
          />
        </div>
        {actionPresentation?.mode === 'organized-hud' && (
          <span
            ref={setEndTurnTarget}
            className={styles.organizedEndTurnSlot}
            role="group"
            aria-label="Turn controls"
          >
            {turnAccessory && (
              <span className={styles.turnAccessory}>{turnAccessory}</span>
            )}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * What the Leave button says.
 *
 * # It never claims a departure is free
 *
 * Away from every authored way out, the drop is CERTAIN — no exit at all
 * is the scenario's bound exit — so the button names what it costs. That
 * is design R9's price, and the walk that asked for this line is a carrier
 * who paid it without being told.
 *
 * ON an authored way out it says what is true and no more: which way out,
 * and what is being carried through it. IT DOES NOT SAY THE HOLDING IS
 * SAFE, because this client cannot know that. `GetAtlasResponse.exits` is
 * every authored exit — structure, not scenario — and nothing on the wire
 * says which one the scenario BOUND. A dungeon with two ways out, bound to
 * one, would otherwise read "Leave through the sally port" with no warning
 * and drop the artifact anyway: Kirk's walk again, with the button now
 * actively reassuring him. A label that omits a cost is survivable; one
 * that implies its absence is not.
 *
 * Carrying nothing, there is no cost either way and the button says
 * nothing about one.
 */
function leaveLabel(
  exitId: string | undefined,
  holding: readonly string[]
): string {
  // The PHRASE, not the count: an id that renders to nothing (`-`) would
  // otherwise produce "Leave (drops )". `holdingPhrase` documents exactly
  // this distinction for exactly this kind of caller.
  const carried = holdingWords(holding);
  if (exitId) {
    const through = `Leave through the ${exitWords(exitId)}`;
    return carried ? `${through} with ${carried}` : through;
  }
  return carried ? `Leave (drops ${carried})` : 'Leave';
}

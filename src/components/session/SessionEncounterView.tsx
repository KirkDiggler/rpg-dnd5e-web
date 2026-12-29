import { indexOccupantPassages } from './occupantPassages';
/**
 * Production SessionService game route.
 *
 * SessionCanvas keeps atlas floors, walls, doors, sightings, movement paths,
 * and animation. CombatExperience is the same renderer reviewed by
 * `?concept=session-combat`: panel-first exact declarations, owner-private
 * CharacterData, release-gated Story/dice, and developer-only raw Debug.
 * Delivered events enter one immediate authority/query funnel; only the
 * other-member Story cursor is paced. No selector, reach, movement price,
 * damage, HP, equipment, or other game rule is constructed here.
 */
import { sessionClient } from '@/api/client';
import { useGetCharacter } from '@/api/hooks';
import { useCharacterData } from '@/api/useCharacterData';
import { useEquipItem } from '@/api/useEquipItem';
import { useSessionAfford } from '@/api/useSessionAfford';
import { useSessionCastAim } from '@/api/useSessionCastAim';
import { useSessionHold } from '@/api/useSessionHold';
import { useSessionInteract } from '@/api/useSessionInteract';
import { useSessionKnowledge } from '@/api/useSessionKnowledge';
import { useSessionLeave } from '@/api/useSessionLeave';
import {
  getSessionLoot,
  type LootTargetParams,
  useSessionLoot,
} from '@/api/useSessionLoot';
import { useSessionRest } from '@/api/useSessionRest';
import type { SpeakTarget } from '@/api/useSessionSpeak';
import { useSessionStatus } from '@/api/useSessionStatus';
import { useSessionTrade } from '@/api/useSessionTrade';
import { useSessionTurn } from '@/api/useSessionTurn';
import { useSessionUnpack } from '@/api/useSessionUnpack';
import { useSessionWait } from '@/api/useSessionWait';
import { useSetDiscoverySharing } from '@/api/useSetDiscoverySharing';
import { useSetSneaking } from '@/api/useSetSneaking';
import { useTableHands } from '@/api/useTableHands';
import { type TableMove, useTableMove } from '@/api/useTableMove';
import { useTables } from '@/api/useTables';
import { useUnequipItem } from '@/api/useUnequipItem';
import type { DicePresentationRequestedEvent } from '@/components/ui/dice/dicePresentationEvent';
import {
  createNeutralVisualThrowProfile,
  type VisualThrowProfileV1,
} from '@/components/ui/dice/visualThrowProfile';
import type { CompositionSource } from '@/compositions/compositionSource';
import { mark } from '@/dev/perfMarks';
import { CLICK_TO_ACT_DIAL } from '@/feel/controlDials';
import { useDialValues } from '@/feel/dialStore';
import { useDiceDials } from '@/feel/useFeelDials';
import type { LiveDiceDrawerProps } from '@/playback/liveDice';
import { errorMessage } from '@/utils/combatFormat';
import type {
  VendorStockEntry,
  WatchZone,
  WorldNPCDescriptor,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import type { Money } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  ClockKind,
  DoorState,
  MemberKind,
  Standing,
  TargetKind,
  Verb,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  type Act,
  ClockMark,
  EndingResult,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  type ComponentType,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { classLabel } from '../game/encounterDockHelpers';
import { EquipmentPopover } from '../game/equipment/EquipmentPopover';
import type { EquipIntent, ItemLike } from '../game/equipment/equipmentTypes';
import { computeCarried } from '../game/equipment/equipmentTypes';
import { type CubeCoord, cubeToWorld, HEX_SIZE } from '../hex-grid/hexMath';
import { resolveMainHandPresentation } from '../hex-grid/mainHandWeapons';
import { resolveOffHandPresentation } from '../hex-grid/offHandEquipment';
import { Button } from '../ui/Button';
import type { TrayPlaneProjection } from '../ui/dice/trayPlaneProjection';
import { ErrorDisplay, LoadingOverlay } from '../ui/Feedback';
import type { ActDeliveryMetadata } from './actFeed';
import { refreshKeysForAct } from './actRefreshKeys';
import { ownWalk } from './arrivingWalk';
import {
  type AtlasPathIndex,
  buildAtlasPathIndex,
  INTERACTION_REACH,
} from './atlasPath';
import {
  atlasPropAt as atlasPropAtOf,
  atlasPropCell as atlasPropCellOf,
} from './atlasPropAt';
import { regionAt } from './atlasRegion';
import {
  applyCellKnowledge,
  buildScene3D,
  hiddenPlacedPropIds,
  positionToCube,
  propWorldPosition,
  resolveSceneLayout,
} from './atlasToScene3D';
import { cellKnowledge } from './cellKnowledge';
import { clickToActOffers } from './clickToAct';
import { CombatExperience } from './combat-experience/CombatExperience';
import {
  type DesktopHotbarLayout,
  hotbarRows,
  type HotbarRows,
} from './combat-experience/desktopHotbarLayout';
import { liveActionPresentation } from './combat-experience/liveActionPresentation';
import { LocalWorldDieTile } from './combat-experience/LocalWorldDieTile';
import {
  reactionWindowDeclaration,
  reactionWindowMover,
} from './combat-experience/reactionWindow';
import { walkOffFor } from './combat-experience/relocateCut';
import { movementBudgetFeet } from './combat-experience/selection';
import { useDesktopHotbarFrame } from './combat-experience/useDesktopHotbarFrame';
import { useSessionCombatExperience } from './combat-experience/useSessionCombatExperience';
import { useDeathSaveTruthHold } from './deathSaveTruthHold';
import { holdDownedReveal } from './downedReveal';
import { FactionLegend } from './FactionLegend';
import { exitAt, holdTargets, lootTargets } from './holdingAffordances';
import {
  authoredWords,
  exitCarrierFromAct,
  holdingPhrase,
} from './holdingBeat';
import { localWorldDieDimensions } from './local-world-die/diceDials';
import {
  createLocalWorldDieAttemptSnapshot,
  type LocalWorldDieAttemptSnapshot,
} from './local-world-die/localWorldDieAttemptSnapshot';
import { localWorldDieReleaseEvent } from './local-world-die/localWorldDieAuthority';
import type {
  LocalWorldDieCommand,
  LocalWorldDieHeldState,
} from './local-world-die/localWorldDieCommand';
import { LocalWorldDieLayer } from './local-world-die/LocalWorldDieLayer';
import {
  fingerprintLocalWorldDieColliders,
  preSimulateLocalWorldDie,
} from './local-world-die/localWorldDiePreSimulation';
import { publishLocalWorldDie } from './local-world-die/localWorldDiePublish';
import { LocalWorldDieWitnessInbox } from './local-world-die/localWorldDieWitnessInbox';
import type {
  LocalWorldDieWitnessExpectation,
  LocalWorldDieWitnessPlan,
} from './local-world-die/localWorldDieWitnessPlan';
import { consumeLocalWorldDieWitnessStream } from './local-world-die/localWorldDieWitnessStream';
import { LootDialog, type LootPreview } from './LootDialog';
import { isWalking, type MoveAnswer } from './moveController';
import { ObservationMarkers } from './ObservationMarkers';
import { resolveName } from './participantNames';
import {
  companionsLine,
  companionsStanding,
  type PartySide,
  sideOf,
  stancesBySubject,
} from './partySide';
import { cubeToPosition } from './positionBridge';
import { isRefusal, refusalMessage } from './refusal';
import { RestDialog } from './RestDialog';
import { RunEndedToast } from './RunEndedToast';
import { SeatKnowledgeProbe } from './SeatKnowledgeProbe';
import { SessionCanvas } from './SessionCanvas';
import { isSightedDowned, sightingsToEntities } from './sightingEntities';
import { SneakToggle } from './SneakToggle';
import { sitOrInteract } from './tables/sitOrInteract';
import {
  sightKey,
  useStepOffersRefresh,
  useTableListRefresh,
} from './tables/tableListRefresh';
import { TableNotice, TableRefreshNotice } from './tables/TableNotice';
import { staleSafe } from './tables/tableOffers';
import { TablePanel } from './tables/TablePanel';
import {
  refusalMeansStaleList,
  tableRefusalSentence,
} from './tables/tableRefusal';
import { TablesRefused } from './tables/TablesRefused';
import {
  seatedTableOf,
  sittableGuards,
  tableOfGuard,
} from './tables/tableState';
import { useAutoShowNotice } from './tables/useAutoShowNotice';
import { type RollAck } from './tables/useCupShow';
import { useTurnNotice } from './tables/useTurnNotice';
import { useAttackTruth } from './useAttackTruth';
import {
  type SessionRefreshKey,
  useCoalescedSessionRefreshes,
} from './useCoalescedSessionRefreshes';
import { useDungeonScene } from './useDungeonScene';
import { hailTurnFocus, useMonsterTurnFocus } from './useMonsterTurnFocus';
import { useMoveController } from './useMoveController';
import { useSessionActStream } from './useSessionActStream';
import { useSessionRecordStream } from './useSessionRecordStream';
import { type MoveOutcome, useSessionWalk } from './useSessionWalk';
import { type TurnBeat, useTurnOrderFollow } from './useTurnOrderFollow';
import { membersDuringWalk, useWalkDiscovery } from './useWalkDiscovery';
import { useWalkPresentation } from './useWalkPresentation';
import { VendorPopover } from './vendor/VendorPopover';
import { watchZoneCells, zonesBehindWalkers } from './watchZoneCells';

export interface SessionEncounterViewProps {
  DiceRenderer?: ComponentType<LiveDiceDrawerProps>;
  sessionId: string;
  characterId?: string;
  playerId: string;
  onBack: () => void;
  compositionSource?: CompositionSource;
}

function CenteredCard({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 32,
      }}
    >
      {children}
    </div>
  );
}

/**
 * A key boundary makes session/member state replacement synchronous. Every
 * private cache, selection, Story/Debug controller, timer, and stale callback
 * belongs to exactly one mounted scope.
 */
export function SessionEncounterView(props: SessionEncounterViewProps) {
  return (
    <SessionEncounterScope
      key={`${props.sessionId}\u0000${props.characterId ?? ''}\u0000${props.playerId}`}
      {...props}
    />
  );
}

function SessionEncounterScope({
  DiceRenderer,
  sessionId,
  characterId,
  playerId,
  onBack,
  compositionSource,
}: SessionEncounterViewProps) {
  const member = characterId ?? '';
  // GetCharacter is the local owner's complete creation projection and the
  // only private session source that carries Appearance.hair. Peer looks stay
  // on public roster Customization and never trigger another sheet read.
  const { data: ownerCharacter } = useGetCharacter(member);
  const {
    atlas,
    snapshot,
    view: knowledgeView,
    holding: viewerHolding,
    roster,
    doors,
    loading: atlasLoading,
    error: atlasError,
    refetch: refetchAtlas,
    refetchView,
    refetchWhere,
    refetchRoster,
    acceptAct: acceptKnowledgeAct,
  } = useSessionKnowledge(sessionId, member);
  const portraitMembers = useMemo(() => [...roster.values()], [roster]);
  const wherePosition = snapshot?.where?.position ?? null;
  const currentRegionName = useMemo(
    () =>
      atlas?.regions.find(
        (region) => region.id === regionAt(atlas, wherePosition)
      )?.name,
    [atlas, wherePosition]
  );
  const whereLoading = atlasLoading;
  const whereError = atlasError;
  const sightings = knowledgeView.sightings;
  const sightAreas = knowledgeView.areas;
  const refetchDoors = refetchView;
  // Gameplay never fetches World Builder YAML, regardless of account role.
  // This route renders only the geometry/observations supplied by the session.
  const {
    presentation: roomScene,
    placedPropIds,
    loading: roomSceneLoading,
    error: roomSceneError,
  } = useDungeonScene('');
  const {
    setSharing,
    loading: sharingPending,
    error: sharingError,
  } = useSetDiscoverySharing();
  const { setSneaking, error: sneakError } = useSetSneaking();
  // A DECLARATION IS IN FLIGHT UNTIL ITS RE-READ LANDS (rpg-project#606).
  // The hook's own `loading` clears when SetSneaking answers, before the
  // view is re-read, and in that window the toggle still shows the old
  // `view.sneaking`. This covers both round trips. It is pending state, not
  // the mode: the mode is only ever `view.sneaking` (R6).
  const [sneakDeclaring, setSneakDeclaring] = useState(false);
  const { loot, loading: looting } = useSessionLoot();
  const [lootPanel, setLootPanel] = useState<{
    params: LootTargetParams;
    opener: HTMLElement | null;
    preview: LootPreview;
  } | null>(null);
  const { wait, loading: waiting } = useSessionWait();
  // GAME TABLES (rpg-project#1458). The tables are read once and then kept
  // by `TableStepAct` acts; every number on the panel is the server's.
  const tables = useTables(sessionId, member);
  const {
    acceptActs: acceptTableActs,
    refetch: refetchTables,
    refreshOffers,
    ticket: answerTicket,
    noteAnswer,
  } = tables;
  // A step of a table carries none of my offers: after one arrives (a burst is
  // one read) the offers are read again, for the offers alone.
  const [offersFailed, setOffersFailed] = useState(false);
  const noteTableStepOffers = useStepOffersRefresh(refreshOffers, {
    onFailed: setOffersFailed,
  });

  const pastHands = useTableHands(sessionId, member);
  const { tableMove, loading: tableMoving } = useTableMove();
  const [tableNotice, setTableNotice] = useState<string | null>(null);
  const seatedTable = useMemo(
    () => seatedTableOf(tables.tables, member),
    [tables.tables, member]
  );
  // A guard can be sat with only while the server offers the sit at that table.
  const sitGuards = useMemo(
    () =>
      sittableGuards(
        tables.tables,
        member,
        (id) => tables.answers.get(id)?.offers
      ),
    [tables.tables, tables.answers, member]
  );
  // A move at a game table asks the server and keeps the offers on its answer
  // (the table itself reaches me as acts); an older answer never replaces a newer.
  const moveAtTable = useCallback(
    async (
      params: Parameters<typeof tableMove>[0],
      options?: Parameters<typeof tableMove>[1]
    ) => {
      const sent = answerTicket();
      const response = await tableMove(params, options);
      noteAnswer(response.table, sent);
      return response;
    },
    [tableMove, answerTicket, noteAnswer]
  );
  // A move at a game table. The answer is not read: the table arrives as
  // acts. A refusal is the server's words in the notice.
  const [rollAck, setRollAck] = useState<RollAck>(null);
  const handleTableMove = useCallback(
    (tableId: string, move: TableMove) => {
      if (!member) return;
      setTableNotice(null);
      if (move.case === 'roll') setRollAck('pending');
      void (async () => {
        try {
          await moveAtTable({ session: sessionId, member, tableId, move });
          if (move.case === 'roll') setRollAck({ at: Date.now() });
        } catch (error) {
          if (move.case === 'roll') setRollAck(null);
          setTableNotice(tableRefusalSentence(error));
          // A refusal that says my list is wrong (an unseen table, already at a
          // table I show as not sitting at): read the list again once.
          if (refusalMeansStaleList(error)) void refetchTables();
        }
      })();
    },
    [moveAtTable, member, sessionId, refetchTables]
  );
  const { onFailed: handleShowFailed, onSettled: handleShowSettled } =
    useAutoShowNotice(setTableNotice);
  const { onFailed: handlePlayOnFailed, onSettled: handlePlayOnSettled } =
    useAutoShowNotice(setTableNotice);
  const { onFailed: handleTurnFailed, onTurned: handleTurnSettled } =
    useTurnNotice(setTableNotice);
  const handleTableSit = useCallback(
    (subject: string) => {
      const table = tableOfGuard(tables.tables, subject);
      if (!table) return;
      handleTableMove(table.id, { case: 'sit', value: {} });
    },
    [tables.tables, handleTableMove]
  );
  const { hold, loading: holding } = useSessionHold();
  const { leave, loading: leaving } = useSessionLeave();
  const {
    clock: affordClock,
    declarations: affordDeclarations,
    fresh: affordFresh,
    invalidate: invalidateAfford,
    refetch: refetchAfford,
  } = useSessionAfford(sessionId, member);
  const {
    clock: turnClock,
    active: turnActive,
    round: turnRound,
    participants: turnParticipants,
    fresh: turnFresh,
    revision: turnRevision,
    invalidate: invalidateTurn,
    refetch: refetchTurn,
  } = useSessionTurn(sessionId, member);
  const {
    characterData,
    loading: characterDataLoading,
    error: characterDataError,
    refetch: refetchCharacterData,
    replace: replaceCharacterData,
  } = useCharacterData(member, playerId);

  const { equipItem, loading: equipping } = useEquipItem();
  const { unequipItem, loading: unequipping } = useUnequipItem();
  const { interact } = useSessionInteract();
  const { trade, loading: tradeLoading } = useSessionTrade();
  const { unpack, loading: unpacking } = useSessionUnpack();
  const { rest, loading: resting } = useSessionRest();
  const [restOpen, setRestOpen] = useState(false);
  const [restError, setRestError] = useState<string | null>(null);
  /** The server's refusal of an equip or unequip (not your turn, downed,
   * cannot afford, body armour mid-fight) — shown as its own words, with the
   * hands left as the last confirmed sheet drew them. */
  const [equipNotice, setEquipNotice] = useState<string | null>(null);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [runEnded, setRunEnded] = useState<string | null>(null);
  const [endingCause, setEndingCause] = useState('');
  // The result the ending declares, beside its name (rpg-project#733).
  // Unspecified for an ending that states none, so the toast shows none.
  const [runResult, setRunResult] = useState<EndingResult>(
    EndingResult.UNSPECIFIED
  );
  const [doorNotice, setDoorNotice] = useState<string | null>(null);
  const [unpackNotice, setUnpackNotice] = useState<string | null>(null);
  /** The hold/drop/leave/wait notice is a refusal, never an outcome.
   * Loot refusals stay in LootDialog. */
  const [holdingNotice, setHoldingNotice] = useState<string | null>(null);
  /** WHO WALKED OUT WITH IT. `Ended` names an ending key and nothing else,
   * so the overlay's carrier is remembered from the departure that
   * preceded it — a member who left THROUGH AN AUTHORED EXIT while holding
   * something (`holdingBeat.ts`'s `exitCarrier`). Null until one does, and
   * the overlay simply does not claim a carrier while it is. */
  const [carrier, setCarrier] = useState<{
    member: string;
    exit: string;
    holding: readonly string[];
  } | null>(null);
  const [activeVendor, setActiveVendor] = useState<{
    subject: string;
    descriptor: WorldNPCDescriptor;
  } | null>(null);
  const [vendorNotice, setVendorNotice] = useState<string | null>(null);
  const [encounterContent, setEncounterContent] =
    useState<HTMLDivElement | null>(null);
  const desktopHotbar = useDesktopHotbarFrame(encounterContent);
  // Session-local rows outlive turn/spectator dock mounts. This is not durable
  // preference storage and intentionally carries no favorite identities.
  const [desktopRows, setDesktopRows] = useState<HotbarRows>(1);
  const desktopCustomization = useMemo(
    () => ({
      layout: { rows: desktopRows, favoriteIdsBySection: {} },
      onChange: ({ rows }: DesktopHotbarLayout): void =>
        setDesktopRows(hotbarRows(rows)),
    }),
    [desktopRows]
  );

  // THE RUN ENDING NO LONGER TAKES THE SCREEN AWAY (rpg-dnd5e-web#999). What
  // used to live here — `inert` on the whole scene, `aria-hidden` over it, and
  // focus dragged onto the modal's one button — is gone. Nothing is sealed off
  // and nothing is stolen; the ending announces itself in a toast and the
  // player keeps the log, the story and the camera.
  //
  // WHAT STAYS SEALED IS THE VERBS, and each one at its own call site below,
  // the way doors, hexes, loot and search were already gated. Reading is not
  // playing: a run that has ended still declares nothing, spends no turn and
  // opens no door, but it can be looked at for as long as the player likes.

  const otherMembers = useMemo(
    () => sightingsToEntities(sightings, member),
    [member, sightings]
  );
  const {
    sceneAtlas,
    sceneVisible,
    departure,
    playback: discovery,
  } = useWalkDiscovery(member, atlas, knowledgeView.visibleCells, otherMembers);
  const layoutOutcome = useMemo(
    () => (sceneAtlas ? resolveSceneLayout(sceneAtlas) : null),
    [sceneAtlas]
  );
  // The ONE scene build, memoized by the atlas and the room it was
  // handed. A build either succeeds whole or reports a named refusal;
  // it never half-constructs. `scene` stays null whenever the build
  // refused, so a scene this view could not build can never refresh
  // `lastGoodSceneRef` below — the cached prior scene is never
  // re-drawn as if it were the current one.
  // PLACED PROPS ABSENT FROM THIS VIEWER'S ATLAS (rpg-dnd5e-web#1182): the
  // authored placement-id universe minus what the atlas says is present. A
  // scene item whose id is here is a placement this viewer cannot see — in
  // reserve, held by somebody, or concealed from them — and the renderer
  // suppresses it. Names only, never state: the universe is the authored
  // `place[].id`, the present set is `atlas.placed[].id`.
  const hiddenPlacedIds = useMemo(
    () => hiddenPlacedPropIds(placedPropIds, sceneAtlas?.placed),
    [sceneAtlas, placedPropIds]
  );
  // FOG OF WAR (rpg-project#586): what this seat knows per cell — the atlas is
  // every known cell, `visible_cells` the ones its character sees now. Read off
  // what the server sent; no visibility is computed here or below.
  const atlasCells = sceneAtlas?.cells;
  const seatKnowledge = useMemo(
    () => (atlasCells ? cellKnowledge(atlasCells, sceneVisible) : null),
    [atlasCells, sceneVisible]
  );
  const sceneBuild = useMemo(() => {
    if (!sceneAtlas || !layoutOutcome?.ok) return null;
    // A dungeon whose room is still being read is not yet a scene.
    // Building one now would draw the atlas's own legacy props for a
    // frame and then replace them with the authored room — the wrong
    // room, briefly, which reads as a rendering fault. The ordinary
    // loading state covers the gap instead.
    if (roomSceneLoading) return null;
    try {
      const built = {
        ...buildScene3D(
          sceneAtlas,
          HEX_SIZE,
          layoutOutcome.layout,
          roomScene ?? undefined,
          hiddenPlacedIds
        ),
        rememberedPropPresentationIds: new Set(
          knowledgeView.props.flatMap((s) =>
            s.presentation && s.currentVia.length === 0
              ? [s.presentation.id]
              : []
          )
        ),
        currentDoorIds: new Set(
          knowledgeView.doors.flatMap((s) =>
            s.door && s.currentVia.length > 0 ? [s.door.door] : []
          )
        ),
      };
      // Benchmark harness: a scene built (every rebuild marks; the first
      // is the open). A mark is a timestamp, not state, so this stays a
      // pure-enough memo: no render reads it.
      mark('play:scene:built');
      return {
        ok: true as const,
        scene: seatKnowledge
          ? applyCellKnowledge(built, seatKnowledge, sceneAtlas, HEX_SIZE)
          : built,
      };
    } catch (error) {
      return {
        ok: false as const,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }, [
    sceneAtlas,
    layoutOutcome,
    roomScene,
    roomSceneLoading,
    hiddenPlacedIds,
    knowledgeView.props,
    knowledgeView.doors,
    seatKnowledge,
  ]);
  // THE RED FLOOR (sneaking, rpg-project#619, R15): the cells of the zones
  // the server sent, painted over the fog floor. No sneaking check gates it:
  // the server sends no zones to a seat that is not sneaking, and an empty
  // list paints nothing. The seat's own cell is not excluded: standing in a
  // zone is where the roll happens, so it shows red too.
  // ONE movement per actor, whoever they are (rpg-dnd5e-web#961). Declared
  // ahead of the walk hook, which feeds it the local player's route, and of
  // the red floor, which waits on it.
  const moves = useMoveController(sessionId, member);
  const scene = sceneBuild?.ok ? sceneBuild.scene : null;
  const observationMarkers = useMemo(() => {
    if (!scene) return [];
    const props = knowledgeView.props.flatMap((s) => {
      if (s.observedEmpty || !s.shape.value || s.presentation) return [];
      const drawn = scene.props.find((p) => p.id === s.shape.value?.id);
      return drawn
        ? [
            {
              id: s.shape.value.id,
              label: s.name || s.shape.value.id,
              position: propWorldPosition(drawn, HEX_SIZE),
              knowledge: s.currentVia.length
                ? ('visible' as const)
                : ('remembered' as const),
            },
          ]
        : [];
    });
    const doorMarkers = knowledgeView.doors.flatMap((s) => {
      const drawn = scene.doorGaps.find((d) => d.connection === s.door?.door);
      return drawn && s.door
        ? [
            {
              id: s.door.door,
              label: `Door ${DoorState[s.door.state]}`,
              position: drawn.position,
              knowledge: s.currentVia.length
                ? ('visible' as const)
                : ('remembered' as const),
            },
          ]
        : [];
    });
    return [...props, ...doorMarkers];
  }, [scene, knowledgeView.props, knowledgeView.doors]);
  // An unreadable room is an integrity error, not a transient load: it
  // surfaces as a visible scene-error outcome until a later read or
  // build succeeds. A room this view could not read is the SAME kind of
  // failure as a scene it could not build — named and visible, never a
  // quietly legacy-looking room. "This dungeon has no authored room" is
  // a different answer and never arrives here (`useDungeonScene`), so
  // every dungeon without one keeps the ordinary refresh behavior
  // below.
  const scenePresentationError =
    roomSceneError ??
    (sceneBuild && !sceneBuild.ok ? sceneBuild.message : null);
  // Once owner-private CharacterData has been confirmed it remains valid
  // presentation input while a background refresh is loading or reports a
  // transient status error. Neither condition may freeze newer public door /
  // path snapshots behind the prior scene.
  const canDrawSceneNow =
    !!scene && scene.floorTiles.size > 0 && !!wherePosition;
  const lastGoodSceneRef = useRef<typeof scene>(null);
  const lastGoodPositionRef = useRef<ReturnType<typeof positionToCube> | null>(
    null
  );
  const lastGoodPathIndexRef = useRef<AtlasPathIndex | null>(null);
  if (canDrawSceneNow) {
    lastGoodSceneRef.current = scene;
    lastGoodPositionRef.current = positionToCube(wherePosition);
  }
  const canDrawScene =
    lastGoodSceneRef.current !== null && lastGoodPositionRef.current !== null;

  // Only coherent snapshots authorize movement. WORLD/WORLD echoes the empty
  // selector; TURN/TURN requires one exact available non-empty Move offer.
  const moveOffers = affordDeclarations.filter(
    (declaration) =>
      declaration.verb === Verb.MOVE &&
      declaration.targetKind === TargetKind.PATH &&
      declaration.available &&
      declaration.id.length > 0
  );
  const authorityFresh =
    turnFresh &&
    affordFresh &&
    turnClock !== ClockKind.UNSPECIFIED &&
    turnClock === affordClock;
  const moveDeclarationId: string | undefined = authorityFresh
    ? turnClock === ClockKind.WORLD
      ? ''
      : turnClock === ClockKind.TURN && moveOffers.length === 1
        ? moveOffers[0]!.id
        : undefined
    : undefined;

  const authorityFreshRef = useRef(authorityFresh);
  authorityFreshRef.current = authorityFresh;
  const isMoveAuthorityFresh = useCallback(() => authorityFreshRef.current, []);
  const staleMoveRecoveryRef = useRef<(declarationId: string) => void>(
    () => {}
  );
  const moveAcceptedRef = useRef<() => void>(() => {});
  const handleStaleMoveRefusal = useCallback((declarationId: string) => {
    staleMoveRecoveryRef.current(declarationId);
  }, []);
  const handleMoveAccepted = useCallback(() => {
    moveAcceptedRef.current();
  }, []);
  // The approach walk (rpg-project#753 R4) needs the walk hook and the
  // sightings, both declared after the combat hook that asks for it; the
  // same late-bound ref the Move callbacks above use.
  const approachRef = useRef<
    (target: SpeakTarget, outcome: MoveOutcome) => boolean
  >(() => false);
  const approachSpeakTarget = useCallback(
    (target: SpeakTarget, outcome: MoveOutcome) =>
      approachRef.current(target, outcome),
    []
  );

  // Every accepted Move answer: its steps begin a new journey, and the
  // controller learns whether the walk goes on from the stream after the
  // answer's `through`. Own acts that reach it while the Move is in flight
  // are held for the answer (rpg-project#890).
  const { answerMove, moveDispatched, moveFailed, continueOwnWalk } = moves;
  const answerLocalMove = useCallback(
    (answer: MoveAnswer) =>
      discovery.bind(answerMove(member, answer), answer.continues),
    [answerMove, discovery, member]
  );
  const localMoveDispatched = useCallback(
    (destination: CubeCoord) => {
      discovery.begin(destination);
      moveDispatched(member);
    },
    [discovery, moveDispatched, member]
  );
  const localMoveFailed = useCallback(() => {
    discovery.reset();
    moveFailed(member);
  }, [discovery, moveFailed, member]);

  const occupantPassages = useMemo(
    () => indexOccupantPassages(otherMembers),
    [otherMembers]
  );
  const pathIndex = useMemo(
    () =>
      atlas && !occupantPassages.error
        ? buildAtlasPathIndex(
            atlas,
            doors,
            occupantPassages.blocked,
            occupantPassages.passThrough,
            occupantPassages.walkInto,
            occupantPassages.holds
          )
        : null,
    [atlas, doors, occupantPassages]
  );
  if (canDrawSceneNow) {
    lastGoodPathIndexRef.current = pathIndex;
  }

  const {
    displayPosition,
    busy: walking,
    walkTo,
    approach,
    bump,
    walkToCell,
    onWalkAnimationComplete,
    moveError,
  } = useSessionWalk(
    sessionId,
    member,
    pathIndex,
    wherePosition,
    refetchWhere,
    moveDeclarationId,
    handleStaleMoveRefusal,
    isMoveAuthorityFresh,
    handleMoveAccepted,
    answerLocalMove,
    localMoveDispatched,
    localMoveFailed
  );

  // A movement is something the viewer WATCHES happen, so it lives only as
  // long as they can see the actor. The wire tells us about every roster
  // member's steps whether or not they are in sight, so without this an
  // unseen actor banks a route and `useHexMovePath` replays it the moment
  // they are sighted again — a remembered skeleton walking across the map
  // instead of simply being at its new cell (rpg-dnd5e-web#961 follow-up).
  const liveSighted = useMemo(() => {
    const ids = new Set<string>([member]);
    for (const sighted of otherMembers) {
      if (!sighted.remembered) ids.add(sighted.subject);
    }
    return ids;
  }, [otherMembers, member]);
  const { forgetUnsighted: forgetUnsightedMovements } = moves;
  // The presentation bridge checks sight when the cursor releases a walk.
  // This guard also drops motion when an actor leaves sight mid-route.
  useEffect(() => {
    forgetUnsightedMovements(liveSighted);
  }, [liveSighted, forgetUnsightedMovements]);

  // A cached scene is not an available render surface when the error branch
  // replaces SessionCanvas. Use the same fact for queued and active walks.
  const canPresentMovement =
    canDrawScene && !scenePresentationError && runEnded === null;
  useEffect(() => {
    if (!canPresentMovement) discovery.reset();
  }, [canPresentMovement, discovery]);
  const presentableMembers = useMemo(
    () => (canPresentMovement ? liveSighted : new Set<string>()),
    [canPresentMovement, liveSighted]
  );
  const presentableActivityMembers = useMemo(
    () =>
      new Set(
        canPresentMovement
          ? otherMembers
              .filter(
                (body) => !body.remembered && !isSightedDowned(body.standing)
              )
              .map((body) => body.subject)
          : []
      ),
    [canPresentMovement, otherMembers]
  );
  const walkPresentation = useWalkPresentation({
    session: sessionId,
    member,
    liveSighted,
    canPresent: canPresentMovement,
    beginRoute: moves.beginRoute,
    forgetRoute: moves.forgetRoute,
    continueOwnWalk,
  });

  const publicMemberNames = useMemo(
    () => new Map([...roster].map(([id, entry]) => [id, entry.name])),
    [roster]
  );
  const publicMemberRoles = useMemo(() => {
    const roles = new Map<string, 'player' | 'monster'>();
    for (const [id, entry] of roster) {
      if (entry.kind === MemberKind.PLAYER) roles.set(id, 'player');
      if (entry.kind === MemberKind.MONSTER) roles.set(id, 'monster');
    }
    return roles;
  }, [roster]);
  const experienceClock =
    turnClock === affordClock ? turnClock : ClockKind.UNSPECIFIED;
  const coherentDeclarations = useMemo(
    () => (experienceClock === ClockKind.UNSPECIFIED ? [] : affordDeclarations),
    [experienceClock, affordDeclarations]
  );
  // WHO THE CANVAS RINGS WHILE THE FIGHT IS FROZEN. Read from the viewer's
  // OWN declarations and nowhere else: a member who was not offered the
  // window has nothing to answer and sees no ring, which is the same rule
  // the dock's panel follows. Undefined at every other moment.
  const reactionWindow = reactionWindowDeclaration(coherentDeclarations);
  // A POST-ROLL WINDOW RINGS NOBODY, and that falls out rather than being
  // special-cased: it is posed about the viewer's own d20, with no mover and
  // no candidates, so the reader answers undefined and the canvas stays as it
  // was (rpg-project#398).
  const reactionMover = reactionWindow
    ? reactionWindowMover(reactionWindow)
    : undefined;
  // A path preview is actionable only with coherent Move authority. Known
  // WORLD/WORLD uses the valid empty selector and remains unlocked; partial,
  // mismatched, missing, or duplicate authority is shown as locked rather than
  // advertising a path the click handler must refuse.
  const turnLocked =
    !authorityFresh ||
    moveDeclarationId === undefined ||
    (turnClock === ClockKind.TURN && turnActive !== member);

  const invalidateAuthoritySnapshots = useCallback(() => {
    authorityFreshRef.current = false;
    invalidateTurn();
    invalidateAfford();
  }, [invalidateAfford, invalidateTurn]);

  const refreshCallbacks = useMemo(
    () => ({
      characterData: refetchCharacterData,
      turn: refetchTurn,
      afford: refetchAfford,
      view: refetchView,
      where: refetchWhere,
      roster: refetchRoster,
      doors: refetchDoors,
      atlas: refetchAtlas,
      tables: refetchTables,
    }),
    [
      refetchTables,
      refetchAfford,
      refetchAtlas,
      refetchCharacterData,
      refetchDoors,
      refetchRoster,
      refetchTurn,
      refetchView,
      refetchWhere,
    ]
  );
  const scheduleRefresh = useCoalescedSessionRefreshes(
    `${sessionId}\u0000${member}`,
    refreshCallbacks
  );
  // What I can see may have changed (my walk, a door, someone in or out of
  // sight, a step for a table I do not list): ask the server for the table
  // list again, coalesced; sight is never worked out here.
  const noteTableActs = useTableListRefresh({
    scheduleRefresh,
    member,
    listed: tables.tables,
    sightedAs: sightKey(liveSighted),
  });

  // THE TURN ORDER FOLLOWS THE FIGHT (rpg-project#685): clock acts and the
  // paced story move the strip's marker between Turn snapshots. Display only;
  // action authority stays the snapshot's.
  const turnSnapshot = useMemo(
    () => ({
      active: turnActive,
      round: turnRound,
      participants: turnParticipants,
      revision: turnRevision,
    }),
    [turnActive, turnParticipants, turnRevision, turnRound]
  );
  const refetchTurnSnapshot = useCallback(
    () => scheduleRefresh(['turn']),
    [scheduleRefresh]
  );
  const monsterCamera = useMonsterTurnFocus({
    scope: `${sessionId}\u0000${member}`,
    sightings: otherMembers,
  });
  const turnOrder = useTurnOrderFollow({
    scope: `${sessionId}\u0000${member}`,
    member,
    snapshot: turnSnapshot,
    refetch: refetchTurnSnapshot,
  });

  // The canvas's hovered member, for the target panel's effect rows only
  // (rpg-project#520). Presentation: it never reaches a command.
  const [hoveredTarget, setHoveredTarget] = useState<string | null>(null);

  const followTurnOrder = turnOrder.onTurnBeat;
  const focusMonsterTurn = monsterCamera.onTurnBeat;
  const onTurnBeat = useCallback(
    (beat: TurnBeat) => {
      followTurnOrder(beat);
      focusMonsterTurn(beat);
    },
    [followTurnOrder, focusMonsterTurn]
  );
  const combat = useSessionCombatExperience({
    memberTargetingMode: desktopHotbar ? 'map-first' : 'legacy',
    session: sessionId,
    member,
    clock: experienceClock,
    active: turnActive,
    authorityFresh,
    memberNames: publicMemberNames,
    memberRoles: publicMemberRoles,
    participants: turnParticipants,
    declarations: coherentDeclarations,
    invalidateAuthoritySnapshots,
    scheduleRefresh,
    // A heard sound's bearing is measured from here (rpg-project#569).
    viewerCell: wherePosition,
    onTurnBeat,
    onPresentWalk: walkPresentation.presentWalk,
    hasAttackRenderer: Boolean(DiceRenderer),
    presentableMembers,
    presentableActivityMembers,
    approach: approachSpeakTarget,
    // Click a hostile to attack (rpg-project#872): the ordinary route to the
    // server's approach cell, planned on the same map every walk uses.
    walkToApproach: walkToCell,
  });
  // ONE CAMERA PATH (rpg-project#923): the guard's hail centres the view
  // through the keyed presentation focus a monster's turn start uses. The
  // hail wins while it stands; it is the viewer's own conversation.
  const hailCamera = useMemo(
    () => hailTurnFocus(combat.hailFocus, otherMembers),
    [combat.hailFocus, otherMembers]
  );
  // THE CUT'S CAMERA (rpg-project#925): once the view is dark, the camera
  // goes to where the character was set down, through the same keyed focus,
  // so the fade-in opens on them wherever the cells are.
  const relocateCamera = useMemo(() => {
    const cut = combat.relocateCut;
    if (!cut?.to || cut.phase === 'out') return null;
    return {
      key: `relocate\u0000${cut.key}`,
      position: positionToCube(cut.to),
    };
  }, [combat.relocateCut]);
  const cameraPresentationFocus =
    relocateCamera ?? hailCamera ?? monsterCamera.focus;
  // THE DIAL (rpg-project#872 D2), remembered per browser. Off, no offers
  // reach the map and a creature click behaves exactly as before.
  const clickToActOn = useDialValues()[CLICK_TO_ACT_DIAL] === 'on';
  const creatureOffers = useMemo(
    () =>
      clickToActOn
        ? { ...clickToActOffers(coherentDeclarations), sitAt: sitGuards }
        : undefined,
    [clickToActOn, coherentDeclarations, sitGuards]
  );
  // The same cursor hold protects a queued watcher's floor overlay before
  // its route starts, not just while the route is already interpolating.
  const walkingMembers = useMemo(() => {
    const out = new Set(
      [...combat.heldMovementMembers].filter((who) => liveSighted.has(who))
    );
    for (const [who, movement] of moves.movements) {
      if (liveSighted.has(who) && isWalking(movement)) out.add(who);
    }
    return out;
  }, [combat.heldMovementMembers, liveSighted, moves.movements]);
  const shownZonesRef = useRef<readonly WatchZone[]>(knowledgeView.watchZones);
  const shownZones = useMemo(
    () =>
      zonesBehindWalkers(
        shownZonesRef.current,
        knowledgeView.watchZones,
        walkingMembers
      ),
    [knowledgeView.watchZones, walkingMembers]
  );
  useEffect(() => {
    shownZonesRef.current = shownZones;
  }, [shownZones]);
  const zoneCells = useMemo(() => watchZoneCells(shownZones), [shownZones]);
  const presentationBase = lastGoodSceneRef.current;
  const sceneForPresentation = useMemo(
    () =>
      presentationBase && zoneCells.size > 0
        ? { ...presentationBase, watchZoneCells: zoneCells }
        : presentationBase,
    [presentationBase, zoneCells]
  );
  const {
    participants: visibleParticipants,
    characterData: saveCharacterData,
  } = useDeathSaveTruthHold({
    scopeKey: `${sessionId}\u0000${member}`,
    presentationKey: combat.concealedDeathSavePresentationKey,
    conceal: combat.concealsDeathSaveTruth,
    participants: turnParticipants,
    characterData,
  });
  // The strip, and the dock's "whose turn" with it, draw the followed order.
  const turnOrderParticipants = useMemo(
    () => turnOrder.project(visibleParticipants),
    [turnOrder, visibleParticipants]
  );
  const { characterData: visibleCharacterData, ...initiative } = useAttackTruth(
    {
      clock: experienceClock,
      round: turnOrder.round,
      participants: turnOrderParticipants,
      characterData: saveCharacterData,
    },
    member,
    combat.unresolvedAttackTargets
  );
  // Which side of the table each participant stands on for this viewer
  // (rpg-project#733): its kind and the believed stance on its sighting. A
  // companion stays a monster in initiative order; only its side is drawn.
  const participantSides = useMemo(() => {
    const stances = stancesBySubject(sightings);
    const sides = new Map<string, PartySide>();
    for (const p of turnOrderParticipants) {
      const side = sideOf(p.kind, stances.get(p.member));
      if (side) sides.set(p.member, side);
    }
    return sides;
  }, [sightings, turnOrderParticipants]);
  // THE FLOOR HAS ONE HANDLER AND EXPLICIT COMBAT MEANINGS. A cell-targeted
  // cast owns the next floor click; otherwise a TURN click walks only while
  // Move is selected. On WORLD the floor click IS the Move, except while an
  // offer is armed (rpg-project#785): an armed Attack, Cast or Activate owns
  // the next click exactly as on the turn clock, and cancelling it gives the
  // floor back. This makes a missed Attack/member target a no-op rather than
  // an accidental walk and keeps the canvas ignorant of declaration kinds.
  //
  // During CELL aiming, `SessionCanvas` also sends a clicked creature's
  // observed occupied hex here. That keeps exposed-floor and entity-mesh aim
  // on this one conversion/submission path without selecting a victim.
  const [areaAim, setAreaAim] = useState<CubeCoord | null>(null);
  const areaTargets = useSessionCastAim(
    sessionId,
    member,
    combat.cellCastDeclarationId,
    areaAim ? cubeToPosition(areaAim) : null,
    coherentDeclarations
  );

  const worldOfferArmed =
    experienceClock === ClockKind.WORLD &&
    combat.presentationState.armedDeclarationId !== null &&
    !combat.presentationState.movementSelected;
  const handleGroundClick = useCallback(
    (coord: CubeCoord, prop?: string) => {
      if (combat.cellCastArmed) {
        // The exact conversion a walk's path cells go through — one
        // coordinate space, one converter, no second opinion about which of
        // cube's three axes the wire carries.
        combat.onCellClick(cubeToPosition(coord));
        return;
      }
      if (
        (experienceClock === ClockKind.WORLD && !worldOfferArmed) ||
        (experienceClock === ClockKind.TURN && combat.movementEnabled)
      ) {
        // A PROP'S CLICK STAYS THE WALK IT ALWAYS WAS (rpg-project#959): the
        // same cell, the same path. It only carries the prop, so its menu
        // opens on arrival when the fresh offer lists anything for it.
        if (prop) {
          const outcome = combat.propMenuOnArrival(prop);
          if (!walkToCell(coord, outcome)) outcome.refused();
        } else {
          combat.cancelPropArrival();
          walkTo(coord);
        }
      }
    },
    [combat, experienceClock, walkTo, walkToCell, worldOfferArmed]
  );

  staleMoveRecoveryRef.current = (declarationId) =>
    combat.recoverStaleDeclaration(declarationId, Verb.MOVE);
  moveAcceptedRef.current = () => {
    combat.invalidateAuthority();
    scheduleRefresh(['turn', 'afford']);
  };

  // `struck` and `downed` both refresh 'view' (see refreshKeysForEvent
  // below), so the killing blow's DOWNED standing arrives from the server
  // while the player's own d20 is still tumbling. Hold the felled subject on
  // its feet until that roll has actually been revealed; nothing else about
  // the sighting is touched. See downedReveal.ts.
  const lastSceneMembers = useRef<readonly (typeof otherMembers)[number][]>([]);
  const revealedMembers = useMemo(
    () =>
      holdDownedReveal(
        otherMembers,
        combat.unresolvedAttackTargets,
        lastSceneMembers.current
      ),
    [otherMembers, combat.unresolvedAttackTargets]
  );
  const sceneMembers = useMemo(
    () => membersDuringWalk(revealedMembers, departure),
    [revealedMembers, departure]
  );
  useLayoutEffect(() => {
    lastSceneMembers.current = sceneMembers;
  }, [sceneMembers]);
  // WHERE A SPEAK TARGET STANDS, as this viewer knows it: a creature's live
  // sighting (never a remembered one), a prop's atlas cell. The walk toward
  // it is the ordinary Move composition, stopping within reach.
  approachRef.current = (target, outcome) => {
    const cell =
      target.case === 'memberId'
        ? revealedMembers.find(
            (sighted) => sighted.subject === target.value && !sighted.remembered
          )?.position
        : atlasPropCell(target.value);
    return cell ? approach(cell, INTERACTION_REACH, outcome) : false;
  };
  const atlasPropCell = (prop: string): CubeCoord | undefined =>
    atlasPropCellOf(atlas, prop);
  // A floor click on a prop's cell, while Speak offers an approach, is a
  // click on that prop (a prop has no mesh handler of its own). ANY prop
  // with an id counts, a passable floor prop such as a rug included, so with
  // Speak armed a click on a rug's cell approaches the rug rather than
  // walking onto it. Cell scenery and placed footprints both count
  // (`atlasPropAt`). A creature on the cell wins: its click never reaches
  // the floor.
  const atlasPropAt = (coord: CubeCoord): string | undefined =>
    atlasPropAtOf(atlas, coord);

  const localWorldDieOpenDoors = useMemo(
    () =>
      new Set(
        [...doors]
          .filter(([, door]) => door.state === DoorState.OPEN)
          .map(([id]) => id)
      ),
    [doors]
  );
  const localWorldDieRequest = combat.diceEvents.find(
    (event): event is DicePresentationRequestedEvent =>
      event.type === 'dice-presentation-requested'
  );
  const localWorldDieProjectionRef = useRef<TrayPlaneProjection | undefined>(
    undefined
  );
  const localWorldDieCommandId = useRef(1);
  const localWorldDieProfile = useRef<VisualThrowProfileV1 | undefined>(
    undefined
  );
  const localWorldDiePlanningOperation = useRef(0);
  const admittedWitnessPlans = useRef(new Set<string>());
  const witnessInbox = useRef(
    new LocalWorldDieWitnessInbox({
      ttlMs: 1_500,
      capacity: 16,
      // A peer published a throw and this client never matched it to a roll.
      // Nothing else on this path is audible, so without this the feature can
      // die completely and look exactly like nobody having rolled.
      onExpired: (plan) =>
        console.warn(
          'shared die: a peer published a throw this client never matched',
          {
            presentationId: plan.presentationId,
            roller: plan.roller,
            attempt: plan.attempt,
          }
        ),
    })
  );
  const witnessExpectationRef = useRef<
    LocalWorldDieWitnessExpectation | undefined
  >(undefined);
  const localWorldDieAttemptSnapshotRef = useRef<
    LocalWorldDieAttemptSnapshot | undefined
  >(undefined);
  const [localWorldDieCommand, setLocalWorldDieCommand] =
    useState<LocalWorldDieCommand>({ id: 0, kind: 'reset' });
  const [localWorldDieReady, setLocalWorldDieReady] = useState(false);
  const [localWorldDieRolling, setLocalWorldDieRolling] = useState(false);
  const [localWorldDiePendingRoll, setLocalWorldDiePendingRoll] =
    useState(false);
  const [localWorldDieAttemptState, setLocalWorldDieAttemptState] = useState({
    presentationId: localWorldDieRequest?.presentationId,
    attempt: 1,
  });
  const localWorldDieAttempt =
    localWorldDieAttemptState.presentationId ===
    localWorldDieRequest?.presentationId
      ? localWorldDieAttemptState.attempt
      : 1;
  const [localWorldDieWitnessActive, setLocalWorldDieWitnessActive] =
    useState(false);
  const [
    localWorldDieSettledPresentationId,
    setLocalWorldDieSettledPresentationId,
  ] = useState<string>();
  const localWorldDieSettled =
    localWorldDieSettledPresentationId !== undefined &&
    localWorldDieSettledPresentationId === localWorldDieRequest?.presentationId;
  const [localWorldDiePresentationFailed, setLocalWorldDiePresentationFailed] =
    useState(false);
  const localWorldDiePhysical =
    combat.diceWitnessRole === 'roller' &&
    combat.phase === 'awaiting-roll' &&
    !combat.diceSemanticFallback &&
    localWorldDieRequest?.authoritySeq !== undefined;
  const snapshotScene = lastGoodSceneRef.current;
  const localWorldDieAttemptScopeKey =
    localWorldDieRequest && snapshotScene
      ? `${sessionId.length}:${sessionId}:${localWorldDieRequest.presentationId.length}:${localWorldDieRequest.presentationId}:${localWorldDieRequest.roller.entityId.length}:${localWorldDieRequest.roller.entityId}:${localWorldDieAttempt}`
      : undefined;
  if (!localWorldDieAttemptScopeKey || !snapshotScene) {
    localWorldDieAttemptSnapshotRef.current = undefined;
  } else if (
    localWorldDieAttemptSnapshotRef.current?.scopeKey !==
    localWorldDieAttemptScopeKey
  ) {
    localWorldDieAttemptSnapshotRef.current =
      createLocalWorldDieAttemptSnapshot({
        scopeKey: localWorldDieAttemptScopeKey,
        scene: snapshotScene,
        openDoorIds: localWorldDieOpenDoors,
      });
  }
  const localWorldDieAttemptSnapshot = localWorldDieAttemptSnapshotRef.current;
  const [localWorldDieFingerprintState, setLocalWorldDieFingerprintState] =
    useState<
      Readonly<{ scopeKey: string; fingerprint: Uint8Array }> | undefined
    >(undefined);
  const localWorldDieFingerprint =
    localWorldDieFingerprintState &&
    localWorldDieAttemptSnapshot &&
    localWorldDieFingerprintState.scopeKey ===
      localWorldDieAttemptSnapshot.scopeKey
      ? localWorldDieFingerprintState.fingerprint
      : undefined;

  useEffect(() => {
    let active = true;
    if (!localWorldDieAttemptSnapshot) return;
    void fingerprintLocalWorldDieColliders(
      localWorldDieAttemptSnapshot.colliders
    ).then((fingerprint) => {
      if (!active) return;
      setLocalWorldDieFingerprintState({
        scopeKey: localWorldDieAttemptSnapshot.scopeKey,
        fingerprint,
      });
    });
    return () => {
      active = false;
    };
  }, [localWorldDieAttemptSnapshot]);

  const witnessExpectation = useMemo(
    () =>
      combat.diceWitnessRole === 'spectator' &&
      localWorldDieRequest?.roller.role === 'player' &&
      localWorldDieRequest.roller.entityId !== member &&
      localWorldDieFingerprint
        ? {
            session: sessionId,
            presentationId: localWorldDieRequest.presentationId,
            roller: localWorldDieRequest.roller.entityId,
            attempt: localWorldDieAttempt,
            viewerMember: member,
            fingerprint: localWorldDieFingerprint,
          }
        : undefined,
    [
      combat.diceWitnessRole,
      localWorldDieAttempt,
      localWorldDieFingerprint,
      localWorldDieRequest,
      member,
      sessionId,
    ]
  );
  witnessExpectationRef.current = witnessExpectation;

  const playWitnessPlan = useCallback((plan: LocalWorldDieWitnessPlan) => {
    const identity = `${plan.presentationId}:${plan.attempt}`;
    if (admittedWitnessPlans.current.has(identity)) return;
    admittedWitnessPlans.current.add(identity);
    setLocalWorldDieWitnessActive(true);
    setLocalWorldDieCommand({
      id: localWorldDieCommandId.current++,
      kind: 'witness',
      plan,
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void consumeLocalWorldDieWitnessStream({
      session: sessionId,
      member,
      signal: controller.signal,
      onPlan: (wirePlan) => {
        const plan = witnessInbox.current.offer(
          wirePlan,
          witnessExpectationRef.current,
          performance.now()
        );
        if (plan) playWitnessPlan(plan);
      },
      // Shared dice are decorative: losing the stream must never stop play.
      // But it must not be inaudible either — say it once, then carry on.
      onUnavailable: () =>
        console.warn('shared die: witness plan stream unavailable'),
    });
    return () => controller.abort();
  }, [member, playWitnessPlan, sessionId]);

  useEffect(() => {
    localWorldDiePlanningOperation.current += 1;
    setLocalWorldDieAttemptState({
      presentationId: localWorldDieRequest?.presentationId,
      attempt: 1,
    });
    admittedWitnessPlans.current.clear();
    setLocalWorldDieWitnessActive(false);
    setLocalWorldDieSettledPresentationId(undefined);
    setLocalWorldDiePresentationFailed(false);
    setLocalWorldDiePendingRoll(false);
    localWorldDieProfile.current = undefined;
  }, [localWorldDieRequest?.presentationId]);

  useEffect(() => {
    if (!witnessExpectation) return;
    const plan = witnessInbox.current.reconsider(
      witnessExpectation,
      performance.now()
    );
    if (plan) playWitnessPlan(plan);
  }, [playWitnessPlan, witnessExpectation]);

  useEffect(() => {
    if (localWorldDiePhysical) return;
    localWorldDiePlanningOperation.current += 1;
    setLocalWorldDieCommand({
      id: localWorldDieCommandId.current++,
      kind: 'reset',
    });
    setLocalWorldDieReady(false);
    setLocalWorldDieRolling(false);
    localWorldDieProjectionRef.current = undefined;
  }, [localWorldDiePhysical]);

  const handleLocalWorldDieHeld = useCallback(
    (held: LocalWorldDieHeldState | undefined) => {
      if (localWorldDieRolling) return;
      setLocalWorldDieCommand(
        held
          ? {
              id: localWorldDieCommandId.current++,
              kind: 'held',
              held,
            }
          : { id: localWorldDieCommandId.current++, kind: 'reset' }
      );
    },
    [localWorldDieRolling]
  );
  const failLocalWorldDiePresentation = useCallback(() => {
    localWorldDiePlanningOperation.current += 1;
    setLocalWorldDieRolling(false);
    setLocalWorldDiePendingRoll(false);
    setLocalWorldDiePresentationFailed(true);
    setLocalWorldDieCommand({
      id: localWorldDieCommandId.current++,
      kind: 'reset',
    });
  }, []);

  const handleLocalWorldDieRelease = useCallback(
    (held: LocalWorldDieHeldState, profile: VisualThrowProfileV1) => {
      localWorldDieProfile.current = profile;
      setLocalWorldDieRolling(true);
      const snapshot = localWorldDieAttemptSnapshotRef.current;
      if (!snapshot) {
        failLocalWorldDiePresentation();
        return;
      }
      const operation = ++localWorldDiePlanningOperation.current;
      setLocalWorldDieCommand({
        id: localWorldDieCommandId.current++,
        kind: 'held',
        held,
      });
      void preSimulateLocalWorldDie({
        scene: snapshot.scene,
        colliders: snapshot.colliders,
        held,
        profile,
      }).then(
        async (terminal) => {
          if (
            localWorldDiePlanningOperation.current !== operation ||
            !localWorldDiePhysical
          )
            return;
          const request = localWorldDieRequest;
          const authoritySeq = request?.authoritySeq;
          if (request && authoritySeq !== undefined) {
            try {
              await publishLocalWorldDie({
                session: sessionId,
                member,
                presentationId: request.presentationId,
                authoritySeq,
                attempt: localWorldDieAttempt,
                plan: terminal,
              });
              if (localWorldDiePlanningOperation.current !== operation) return;
            } catch (error) {
              if (localWorldDiePlanningOperation.current !== operation) return;
              // Decorative transport failure keeps the authoritative actor
              // functional through the same local planned playback — but it
              // means nobody else will see this throw, which is worth saying.
              console.warn('shared die: publishing this throw failed', error);
            }
          }
          setLocalWorldDieCommand({
            id: localWorldDieCommandId.current++,
            kind: 'released',
            held,
            profile,
            plannedTerminal: terminal,
          });
        },
        () => {
          if (localWorldDiePlanningOperation.current !== operation) return;
          failLocalWorldDiePresentation();
        }
      );
    },
    [
      failLocalWorldDiePresentation,
      localWorldDieAttempt,
      localWorldDiePhysical,
      localWorldDieRequest,
      member,
      sessionId,
    ]
  );
  // `?dieScale=`/`?rollFlash=` (diceDials.ts) — LIVE (#906 batch 2). Note
  // dieScale specifically: LocalWorldDieLayer.tsx only mounts while a throw
  // is in flight, so in practice a drawer edit here takes effect the next
  // time the die is thrown, not mid-throw.
  const diceDials = useDiceDials();
  // The no-drag "Roll" button below needs the same held-height default the
  // drag gesture uses.
  const localWorldDieDimensionsForNeutralRoll = useMemo(
    () => localWorldDieDimensions(diceDials.dieScale),
    [diceDials.dieScale]
  );
  // The die-anchored flash (`?rollFlash=die`/`both`) — round 3 fix: this
  // USED to be gated on `localWorldDieSettled` + `combat.result`, but
  // `localWorldDieSettled` only flips true at the END of the 750ms hold
  // (`handleLocalWorldDieTerminal`), by which point the layer is already
  // being torn down — the flash never actually rendered. LocalWorldDieLayer
  // now triggers and renders its own flash internally, from the moment the
  // die is physically at rest (see its own doc comment), using
  // `authoritativeFace` it already has — so this view only needs to pass
  // whether die-mode is on at all. Passed to the SAME LocalWorldDieLayer
  // instance used for both the roller's own throw AND a spectator's witness
  // playback (see `localWorldDieLayer` below), so a witnessed throw flashes
  // too.
  const dieRollFlashEnabled =
    diceDials.rollFlash === 'die' || diceDials.rollFlash === 'both';
  const runLocalWorldDieNeutralRoll = useCallback(() => {
    const origin = lastGoodPositionRef.current;
    if (!origin) return;
    const world = cubeToWorld(origin, HEX_SIZE);
    const authoritySeq = localWorldDieRequest?.authoritySeq;
    handleLocalWorldDieRelease(
      {
        position: [world.x, world.z],
        height: localWorldDieDimensionsForNeutralRoll.holdHeightDefault,
      },
      createNeutralVisualThrowProfile(
        Number((authoritySeq ?? 0n) & 0xffff_ffffn)
      )
    );
  }, [
    handleLocalWorldDieRelease,
    localWorldDieRequest,
    localWorldDieDimensionsForNeutralRoll,
  ]);
  const handleLocalWorldDieRoll = useCallback(() => {
    if (!localWorldDieReady) {
      setLocalWorldDiePendingRoll(true);
      return;
    }
    runLocalWorldDieNeutralRoll();
  }, [localWorldDieReady, runLocalWorldDieNeutralRoll]);

  useEffect(() => {
    if (!localWorldDiePendingRoll || !localWorldDieReady) return;
    setLocalWorldDiePendingRoll(false);
    runLocalWorldDieNeutralRoll();
  }, [
    localWorldDiePendingRoll,
    localWorldDieReady,
    runLocalWorldDieNeutralRoll,
  ]);

  const handleLocalWorldDieFailureReveal = useCallback(() => {
    const request = localWorldDieRequest;
    if (!request) return;
    const authoritySeq = request.authoritySeq;
    const profile =
      localWorldDieProfile.current ??
      createNeutralVisualThrowProfile(
        Number((authoritySeq ?? 0n) & 0xffff_ffffn)
      );
    setLocalWorldDiePresentationFailed(false);
    setLocalWorldDiePendingRoll(false);
    setLocalWorldDieSettledPresentationId(request.presentationId);
    setLocalWorldDieRolling(false);
    setLocalWorldDieCommand({
      id: localWorldDieCommandId.current++,
      kind: 'reset',
    });
    combat.onDiceReleaseRequest(localWorldDieReleaseEvent(request, profile));
  }, [combat, localWorldDieRequest]);

  const handleLocalWorldDieTerminal = useCallback(
    (kind: 'settled' | 'off-table' | 'failure') => {
      if (localWorldDieWitnessActive) {
        if (kind === 'off-table') {
          setLocalWorldDieAttemptState({
            presentationId: localWorldDieRequest?.presentationId,
            attempt: localWorldDieAttempt + 1,
          });
        }
        if (kind === 'settled' && localWorldDieRequest) {
          combat.onWitnessDiceSettlement(localWorldDieRequest.presentationId);
        }
        setLocalWorldDieWitnessActive(false);
        setLocalWorldDieCommand({
          id: localWorldDieCommandId.current++,
          kind: 'reset',
        });
        return;
      }
      if (kind === 'failure') {
        failLocalWorldDiePresentation();
        return;
      }
      if (kind === 'off-table') {
        setLocalWorldDieAttemptState({
          presentationId: localWorldDieRequest?.presentationId,
          attempt: localWorldDieAttempt + 1,
        });
        setLocalWorldDieRolling(false);
        setLocalWorldDieCommand({
          id: localWorldDieCommandId.current++,
          kind: 'reset',
        });
        return;
      }
      const request = localWorldDieRequest;
      const profile = localWorldDieProfile.current;
      if (!request || !profile) return;
      setLocalWorldDieSettledPresentationId(request.presentationId);
      setLocalWorldDieRolling(false);
      setLocalWorldDieCommand({
        id: localWorldDieCommandId.current++,
        kind: 'reset',
      });
      combat.onDiceReleaseRequest(localWorldDieReleaseEvent(request, profile));
    },
    [
      combat,
      failLocalWorldDiePresentation,
      localWorldDieAttempt,
      localWorldDieRequest,
      localWorldDieWitnessActive,
    ]
  );

  // ONE DELIVERED-ACT FUNNEL (rpg-project#630, event-stream R14): every
  // act revokes action authority, patches knowledge, and schedules the reads
  // its family changed (`actRefreshKeys.ts`, paired with the v1 table it
  // replaces). A same-id run arrives whole and is funnelled in one pass.
  // The run's sharing dial (rpg-project#935), read once per session.
  const { partySharing } = useSessionStatus(sessionId);
  const { acceptStreamActs, invalidateAuthority } = combat;
  const { acceptActs: acceptTurnOrderActs, reset: resetTurnOrder } = turnOrder;
  const handleSessionActs = useCallback(
    (run: readonly Act[], metadata: ActDeliveryMetadata) => {
      // Every delivered act revokes action authority before the coalesced
      // snapshots can begin. Last-good values remain display-only.
      invalidateAuthority();
      const keys = new Set<SessionRefreshKey>(['turn', 'afford']);
      noteTableActs(run);
      if (metadata.source === 'catchup') discovery.reset();
      for (const act of run) {
        acceptKnowledgeAct(act);
        if (
          metadata.source === 'live' &&
          act.session === sessionId &&
          canPresentMovement
        ) {
          // The Story cursor paces other actors, not our own Move. Its answer
          // may cover only a prefix; let the controller reconcile `through`
          // and any held segments before associating their discoveries.
          const walk = ownWalk(act, member);
          if (walk) {
            const started = continueOwnWalk(member, walk);
            if (started) discovery.bind(started.seq);
          }
          discovery.accept(act);
        }
        for (const key of refreshKeysForAct(act, member)) keys.add(key);

        // Remote routes are released by the existing presentation cursor,
        // not by delivery. Knowledge and authority still update immediately.

        // Remembered BEFORE the ending arrives, because the ending names no
        // carrier — see `carrier`'s own comment.
        const carried = exitCarrierFromAct(act);
        if (carried) setCarrier(carried);
        // A door act clears the door notice, except the member's own: the
        // notice their own click made (its response says what the click did)
        // stays until their next door click, whichever of the response and
        // their own door act lands first (rpg-project#1448). An act that
        // names no actor clears as it always did.
        if (act.body.case === 'door' && act.body.value.by?.id !== member) {
          setDoorNotice(null);
        }
        if (
          act.body.case === 'clock' &&
          act.body.value.mark === ClockMark.ENDED
        ) {
          // Equipment must disappear in the same authoritative update, before
          // the modal receives focus or can be layered over the panel.
          setEquipmentOpen(false);
          setEndingCause(act.act);
          setRunEnded(act.body.value.ending);
          setRunResult(act.body.value.outcome);
        }
      }
      scheduleRefresh([...keys]);
      // The turn order, story log, toasts and dice read the same run (R14).
      acceptTurnOrderActs(run, metadata);
      acceptStreamActs(run, metadata);
      acceptTableActs(run, metadata.source);
      noteTableStepOffers(run);
    },
    [
      acceptKnowledgeAct,
      canPresentMovement,
      continueOwnWalk,
      discovery,
      sessionId,
      acceptStreamActs,
      acceptTableActs,
      acceptTurnOrderActs,
      invalidateAuthority,
      member,
      noteTableActs,
      noteTableStepOffers,
      scheduleRefresh,
    ]
  );

  const handleStreamAgedOut = useCallback(() => {
    discovery.reset();
    invalidateAuthority();
    resetTurnOrder();
    scheduleRefresh(['characterData', 'turn', 'afford', 'atlas']);
    // A fresh coherent snapshot restores geometry, observations and carriage.
    void refetchTables();
  }, [
    discovery,
    invalidateAuthority,
    resetTurnOrder,
    scheduleRefresh,
    refetchTables,
  ]);
  const streamState = useSessionActStream(
    sessionId,
    member,
    handleSessionActs,
    handleStreamAgedOut
  );
  // THE DEBUG PANEL READS THE RECORD (rpg-project#628, event-stream R14):
  // streamed only while the panel is showing — Debug visible and the log
  // expanded, as StoryLog reports it; the story and toasts read the act
  // stream above.
  const [recordShown, setRecordShown] = useState(false);
  const record = useSessionRecordStream(sessionId, member, recordShown);

  // A NEW POSITION RE-READS THE VIEW. This is also how seen-now follows the
  // seat (fog of war, rpg-project#586): the member's own `moved` re-reads
  // `where`, and the new position lands here, so `visible_cells` is re-read
  // after every own step without a second read in the refresh table.
  useEffect(() => {
    if (!wherePosition) return;
    scheduleRefresh(['view']);
  }, [scheduleRefresh, wherePosition]);
  useEffect(() => {
    if (!member) return;
    scheduleRefresh(['afford', 'turn']);
  }, [member, scheduleRefresh]);
  const handleMovementPainted = useCallback(
    (paintedMember: string, seq: number, reached: number) => {
      moves.movementPainted(paintedMember, seq, reached);
      walkPresentation.movementPainted(paintedMember, seq, reached);
      // Only the local player's command path holds a reconcile open.
      // Remote completion releases presentation, never authoritative rules.
      if (paintedMember === member) {
        discovery.finish(seq);
        onWalkAnimationComplete();
      }
    },
    [discovery, moves, member, onWalkAnimationComplete, walkPresentation]
  );

  const handleDoorClick = useCallback(
    (door: string) => {
      const state = doors.get(door)?.state;
      if (!member || state === undefined || state === DoorState.UNSPECIFIED)
        return;
      setDoorNotice(null);
      void (async () => {
        try {
          if (state === DoorState.OPEN) {
            await sessionClient.closeDoor({ session: sessionId, member, door });
            setDoorNotice('The door closes.');
          } else if (state === DoorState.LOCKED) {
            const response = await sessionClient.unlock({
              session: sessionId,
              member,
              door,
            });
            // A KEY OPENED IT (rpg-project#1448): no die was rolled, so no
            // total or DC is read.
            setDoorNotice(
              response.key
                ? `You unlock it with the ${response.key.name || response.key.item}. The door swings open.`
                : response.beaten
                  ? `Picked the lock — ${response.total} vs DC ${response.dc}. The door swings open.`
                  : `The lock holds — ${response.total} vs DC ${response.dc}.`
            );
          } else {
            await sessionClient.openDoor({ session: sessionId, member, door });
            setDoorNotice('The door opens.');
          }
          scheduleRefresh(['doors']);
        } catch (error) {
          setDoorNotice(errorMessage(error));
        }
      })();
    },
    [doors, member, scheduleRefresh, sessionId]
  );

  // Vendor NPC interaction (rpg-api#903 Phase 1, SessionService.Interact).
  // No client-side reach/adjacency check — same law every other session
  // verb keeps; an out-of-range click surfaces the server's own refusal as
  // `vendorNotice` rather than being pre-empted here.
  const handleVendorInteract = useCallback(
    (subject: string) => {
      if (!member) return;
      setVendorNotice(null);
      // Clear any already-open vendor before firing — a failed or
      // descriptor-less response for THIS click must never leave a
      // PREVIOUS vendor's stale popover on screen (Copilot review, PR #920).
      setActiveVendor(null);
      // Whether the creature had something to interact about.
      const tryInteract = async (): Promise<boolean> => {
        const response = await interact({
          session: sessionId,
          actor: member,
          target: subject,
        });
        if (!response.npcDescriptor) return false;
        setEquipmentOpen(false);
        setActiveVendor({ subject, descriptor: response.npcDescriptor });
        return true;
      };
      void (async () => {
        if (sitGuards.has(subject)) {
          // A world creature that also holds a seat: Sit never takes his
          // own verb away, so his interact is tried first.
          await sitOrInteract({
            interact: tryInteract,
            sit: () => handleTableSit(subject),
          });
          return;
        }
        try {
          await tryInteract();
        } catch (error) {
          setVendorNotice(errorMessage(error));
        }
      })();
    },
    [interact, member, sessionId, sitGuards, handleTableSit]
  );

  // Vendor purchase (rpg-project#369/#370, SessionService.Trade). One
  // item per click, quantity read off the row itself (LIMITED rows carry
  // a real count; UNLIMITED rows default to 1 — see vendorStock.ts's own
  // `quantity ?? 0` convention for the same reason). `give.items` is
  // always empty this wave — one-directional acquisition only — but
  // `give.currency` carries the row's own server-computed price
  // (rpg-toolkit#1534). `entry.price` is already required for the Buy
  // button to be enabled (vendorStockPurchasable), so the extra guard
  // below is defense in depth, not new UI.
  //
  // ONE UNIT PER CLICK (Kirk, live testing: "first implementation is one
  // item by one item" — a row's remaining stock count is NOT how many to
  // buy). Repeat clicks buy more, one at a time — no quantity picker this
  // wave. `entry.price` is the unit price already, so with quantity fixed
  // at 1 it's also the exact amount to offer, no scaling needed.
  const handleVendorBuy = useCallback(
    (entry: VendorStockEntry) => {
      const price = entry.price;
      if (!member || !activeVendor || !price) return;
      const quantity = 1;
      setVendorNotice(null);
      void (async () => {
        try {
          const response = await trade({
            session: sessionId,
            actor: member,
            target: activeVendor.subject,
            direction: 'buy',
            equipmentType: entry.equipmentType,
            equipmentId: entry.equipmentId,
            quantity,
            price,
          });
          if (response.npcDescriptor) {
            setActiveVendor({
              subject: activeVendor.subject,
              descriptor: response.npcDescriptor,
            });
            setVendorNotice(`Bought ${entry.displayName}.`);
            // Unlike EquipItem/UnequipItem, TradeResponse carries the
            // VENDOR's descriptor, not the buyer's CharacterData — there
            // is nothing here to replaceCharacterData from. Without this,
            // the bought item wouldn't reach the equipment panel until
            // some unrelated stream event (e.g. turnEnded) happened to
            // include 'characterData' in its own refresh set — a real
            // gap caught live: free-roam vendor purchases have no turn
            // boundary to piggyback on at all.
            void refetchCharacterData();
          }
        } catch (error) {
          setVendorNotice(errorMessage(error));
        }
      })();
    },
    [activeVendor, member, refetchCharacterData, sessionId, trade]
  );

  // Vendor sale (rpg-toolkit#1537) — the mirror of handleVendorBuy above.
  // ONE UNIT PER CLICK, same correction as Buy: a carried stack's full
  // count is not how many to sell — repeat clicks sell more, one at a
  // time, no quantity picker this wave. `item.equipmentType` is the
  // real `shared.EquipmentType` now (rpg-api-protos#301), not the
  // lossy display `kind` — every carried item has one, so no
  // "can't resolve type" guard is needed here anymore.
  const handleVendorSell = useCallback(
    (item: ItemLike) => {
      const equipmentType = item.equipmentType;
      const unitPrice = item.price;
      if (!member || !activeVendor || !unitPrice) return;
      const quantity = 1;
      // `ItemLike.price` is deliberately a plain `{copper}` shape
      // (equipmentTypes.ts's own "no generated proto types" rule, so the
      // /concepts bench can keep feeding fixture data) — cast at this one
      // boundary where it actually crosses into the generated-proto-typed
      // Trade request, same as this file's other Money-shaped literals in
      // tests. Quantity fixed at 1, so this is also the exact amount to
      // expect back, no scaling needed.
      const price = { ...unitPrice } as Money;
      setVendorNotice(null);
      void (async () => {
        try {
          const response = await trade({
            session: sessionId,
            actor: member,
            target: activeVendor.subject,
            direction: 'sell',
            equipmentType,
            equipmentId: item.ref.id,
            quantity,
            price,
          });
          if (response.npcDescriptor) {
            setActiveVendor({
              subject: activeVendor.subject,
              descriptor: response.npcDescriptor,
            });
            setVendorNotice(`Sold ${item.name}.`);
            // Same reasoning as handleVendorBuy: TradeResponse carries
            // only the vendor's descriptor, and a sale changes BOTH the
            // wallet and the inventory on the actor's own CharacterData.
            void refetchCharacterData();
          }
        } catch (error) {
          setVendorNotice(errorMessage(error));
        }
      })();
    },
    [activeVendor, member, refetchCharacterData, sessionId, trade]
  );

  // WHERE THE VIEWER STANDS, as a cube coordinate — the one input both
  // offers below need. Null until GetWhere has answered, which is what
  // makes both lists empty rather than wrong.
  const viewerCube = useMemo(
    () => (wherePosition ? positionToCube(wherePosition) : null),
    [wherePosition]
  );
  // Bodies and current lootable placements share the Loot menu. The
  // affordance helper checks reach, never which body is worth looting.
  const targetsToLoot = useMemo(
    () => lootTargets(revealedMembers, viewerCube, atlas),
    [revealedMembers, viewerCube, atlas]
  );
  const propsToHold = useMemo(
    () => holdTargets(atlas, viewerCube),
    [atlas, viewerCube]
  );
  // Which way out they are standing on, for the button to name — NOT a
  // gate on offering Leave (`AtlasExit`'s own doc comment, and R9: the
  // carrier has to be able to leave from the vault and drop it there).
  const standingOnExit = useMemo(
    () => exitAt(atlas, viewerCube),
    [atlas, viewerCube]
  );

  const handleLoot = useCallback(
    (target: string) => {
      if (!member) return;
      const params = { session: sessionId, member, target };
      const opener =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setLootPanel({ params, opener, preview: { state: 'loading' } });
      function showPreview(preview: LootPreview): void {
        // Closing or opening another offer makes this answer irrelevant.
        setLootPanel((current) =>
          current?.params === params ? { ...current, preview } : current
        );
      }
      void getSessionLoot(params).then(
        (contents) => showPreview({ state: 'ready', contents }),
        (error: unknown) =>
          showPreview({ state: 'refused', message: refusalMessage(error) })
      );
    },
    [member, sessionId]
  );

  const confirmLoot = async (leave: string[]): Promise<void> => {
    if (!lootPanel || looting) return;
    const { params } = lootPanel;
    // The response says nothing about the outcome; the act still drives
    // view/sheet refreshes and any private discovery arrives separately.
    await loot(leave.length > 0 ? { ...params, leave } : params);
    setLootPanel((current) => (current?.params === params ? null : current));
  };

  // Wait: one round passes for this member. The answer is not read; the wait
  // and whatever the round brought arrive as acts. A refusal (in a fight,
  // downed, the run ended) is the server's words in the same notice.
  const handleWait = useCallback(() => {
    if (!member) return;
    setHoldingNotice(null);
    void (async () => {
      try {
        await wait({ session: sessionId, member });
      } catch (error) {
        setHoldingNotice(errorMessage(error));
      }
    })();
  }, [wait, member, sessionId]);

  // No client-side check that the prop IS holdable — the wire does not say
  // and the rule half refuses by name (`holdingAffordances.ts`). The prop
  // leaving the map arrives as the beat, which patches the atlas above.
  const handleHold = useCallback(
    (target: string) => {
      if (!member) return;
      setHoldingNotice(null);
      void (async () => {
        try {
          await hold({ session: sessionId, member, target });
        } catch (error) {
          setHoldingNotice(errorMessage(error));
        }
      })();
    },
    [hold, member, sessionId]
  );

  // The client just says leave (design R6/R7). It reads NOTHING out of the
  // answer: whether that ended the run, dropped what was carried, or
  // simply removed one member is the server's call, and it arrives on the
  // EXITED and ENDED beats like every other world fact.
  const handleLeave = useCallback(() => {
    if (!member) return;
    setHoldingNotice(null);
    void (async () => {
      try {
        await leave({ session: sessionId, member });
      } catch (error) {
        setHoldingNotice(errorMessage(error));
      }
    })();
  }, [leave, member, sessionId]);

  const handleEquipIntent = useCallback(
    async (intent: EquipIntent) => {
      if (!member) return;
      if (intent.kind === 'Unpack') {
        // SessionService.Unpack (rpg-toolkit#1546) — no counterparty, no
        // reach, no story beat, and (unlike EquipItem/UnequipItem)
        // UnpackResponse carries no CharacterData to apply directly, so
        // a refetch is the only way to see the unpacked contents land.
        setUnpackNotice(null);
        try {
          await unpack({
            session: sessionId,
            actor: member,
            itemId: intent.ref.id,
            quantity: intent.quantity,
          });
          setUnpackNotice(`Unpacked ${intent.name}.`);
          void refetchCharacterData();
        } catch (error) {
          setUnpackNotice(errorMessage(error));
        }
        return;
      }
      setEquipNotice(null);
      try {
        const response =
          intent.kind === 'EquipItem'
            ? await equipItem({
                characterId: member,
                item: intent.ref,
                slotKey: intent.slotKey,
              })
            : await unequipItem({
                characterId: member,
                slotKey: intent.slotKey,
              });
        if (!response.character) {
          throw new Error('Equipment response did not include CharacterData');
        }
        // Full authoritative replacement only — no client equipment/AC rules.
        replaceCharacterData(response.character);
      } catch (error) {
        // No optimistic update ran, so the last confirmed private state is
        // already what stays on screen. A refusal says why in the server's own
        // words; any other failure stays on the mutation hook's error.
        if (isRefusal(error)) setEquipNotice(refusalMessage(error));
      }
    },
    [
      equipItem,
      member,
      refetchCharacterData,
      replaceCharacterData,
      sessionId,
      unequipItem,
      unpack,
    ]
  );

  // Everyone seated rests together; the roster is the table's own list.
  const restMembers = useMemo(
    () =>
      [...roster]
        .filter(([, entry]) => entry.kind === MemberKind.PLAYER)
        .map(([id, entry]) => ({ id, name: entry.name })),
    [roster]
  );
  const handleRest = useCallback(
    async (resters: readonly { member: string; hitDice: number }[]) => {
      setRestError(null);
      try {
        // The outcome arrives on the RESTED beats; nothing is read here.
        await rest({ session: sessionId, resters });
        setRestOpen(false);
      } catch (error) {
        setRestError(refusalMessage(error));
        throw error;
      }
    },
    [rest, sessionId]
  );

  const ownRoster = roster.get(member);
  const characterName = ownRoster?.name || 'You';
  const classRefId = ownRoster?.classRef || undefined;
  const raceRefId = ownRoster?.raceRef || undefined;
  const localIsDowned =
    initiative.participants.find((participant) => participant.member === member)
      ?.standing === Standing.DOWNED;
  const mainHandResolution = useMemo(
    () => resolveMainHandPresentation(visibleCharacterData?.equipped ?? {}),
    [visibleCharacterData?.equipped]
  );
  const offHandResolution = useMemo(
    () => resolveOffHandPresentation(visibleCharacterData?.equipped ?? {}),
    [visibleCharacterData?.equipped]
  );
  // Every owned item with a resolved ref — shared by EquipmentPopover's
  // `items` and the vendor Sell tab's own carried-stack computation below,
  // rather than filtering the same list twice. Reads `visibleCharacterData`
  // (not the raw `characterData`), same as every other player-facing
  // derivation around it — a concealed death-save window must hold this
  // back too, not just the combat presentation.
  const ownedItems = useMemo(
    () =>
      (visibleCharacterData?.inventory ?? []).filter(
        (
          item
        ): item is typeof item & {
          ref: NonNullable<typeof item.ref>;
        } => item.ref !== undefined
      ),
    [visibleCharacterData?.inventory]
  );
  // Sellable: carried (unequipped) with a server-computed price.
  // `equipmentType` (rpg-api-protos#301) is always present now, so
  // there's no "gear-kind items excluded" restriction anymore — that
  // was only ever a stand-in for the missing real type, not a design
  // choice about what should be sellable.
  const sellableItems = useMemo(
    () =>
      computeCarried(ownedItems, visibleCharacterData?.equipped ?? {}).filter(
        ({ item }) => item.price !== undefined
      ),
    [ownedItems, visibleCharacterData?.equipped]
  );
  const loading = atlasLoading || whereLoading || roomSceneLoading;
  const blockingError = atlasError ?? whereError;
  const privateStatus = characterData
    ? characterDataError
      ? ('stale' as const)
      : characterDataLoading
        ? ('loading' as const)
        : ('ready' as const)
    : characterDataError
      ? ('unavailable' as const)
      : ('loading' as const);
  const localWorldDieControl =
    combat.diceWitnessRole === 'roller' &&
    combat.phase === 'awaiting-roll' &&
    (combat.diceSemanticFallback || localWorldDiePhysical) ? (
      localWorldDiePresentationFailed ? (
        <LocalWorldDieTile
          mode="fallback"
          onRevealResult={handleLocalWorldDieFailureReveal}
        />
      ) : localWorldDieRolling ? (
        <LocalWorldDieTile mode="status" />
      ) : combat.diceSemanticFallback ? (
        <LocalWorldDieTile
          mode="fallback"
          onRevealResult={combat.onDiceSemanticReleaseRequest}
        />
      ) : localWorldDieAttemptSnapshot &&
        !localWorldDieRolling &&
        !localWorldDieSettled ? (
        <LocalWorldDieTile
          mode="ready"
          pickupReady={localWorldDieReady}
          scene={localWorldDieAttemptSnapshot.scene}
          projectionRef={localWorldDieProjectionRef}
          onHeldChange={handleLocalWorldDieHeld}
          onRelease={handleLocalWorldDieRelease}
          onRoll={handleLocalWorldDieRoll}
        />
      ) : null
    ) : null;
  const localWorldDieLayer =
    (localWorldDiePhysical || localWorldDieWitnessActive) &&
    localWorldDieAttemptSnapshot &&
    localWorldDieRequest ? (
      <LocalWorldDieLayer
        command={localWorldDieCommand}
        scene={localWorldDieAttemptSnapshot.scene}
        colliders={localWorldDieAttemptSnapshot.colliders}
        authoritativeFace={localWorldDieRequest.die.authoritativeResult}
        projectionRef={localWorldDieProjectionRef}
        onReadyChange={setLocalWorldDieReady}
        onTerminal={handleLocalWorldDieTerminal}
        rollFlashEnabled={dieRollFlashEnabled}
      />
    ) : null;

  const actionPresentation = useMemo(
    () => ({
      ...liveActionPresentation({
        desktop: desktopHotbar,
        declarations: coherentDeclarations,
        knownCantrips: ownerCharacter?.knownCantrips,
        knownSpells: ownerCharacter?.knownSpells,
        features: visibleCharacterData?.features,
      }),
      ...(desktopHotbar ? { desktopCustomization } : {}),
    }),
    [
      coherentDeclarations,
      desktopHotbar,
      desktopCustomization,
      ownerCharacter?.knownCantrips,
      ownerCharacter?.knownSpells,
      visibleCharacterData?.features,
    ]
  );

  let content: React.ReactNode;
  if (!characterId) {
    content = (
      <CenteredCard>
        <ErrorDisplay
          title="No character selected"
          message="Can't place you in this session without a character."
        />
        <Button variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
      </CenteredCard>
    );
  } else if (canDrawScene) {
    // Placement only: these retain their own state, refusals and real callbacks.
    const sneakControl = turnClock === ClockKind.WORLD && snapshot?.view && (
      <SneakToggle
        sneaking={snapshot.view.sneaking}
        disabled={sneakDeclaring || !member || runEnded !== null}
        onChange={(next) => {
          if (!member) return;
          setSneakDeclaring(true);
          void setSneaking({ session: sessionId, member, sneaking: next })
            .then(() => refetchView())
            .catch(() => undefined)
            .finally(() => setSneakDeclaring(false));
        }}
      />
    );
    const sessionTools = (
      <>
        {turnClock === ClockKind.WORLD && runEnded === null && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setRestError(null);
              setRestOpen(true);
            }}
          >
            Short rest
          </Button>
        )}
        {snapshot?.discoverySharing !== undefined && (
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <input
              type="checkbox"
              aria-label="Share discoveries with party"
              checked={snapshot.discoverySharing}
              disabled={
                sharingPending ||
                !member ||
                snapshot?.discoverySharing === undefined ||
                runEnded !== null
              }
              onChange={(event) => {
                if (!member) return;
                void setSharing({
                  session: sessionId,
                  member,
                  sharing: event.target.checked,
                })
                  .then(() => refetchAtlas())
                  .catch(() => undefined);
              }}
            />
            Share discoveries
          </label>
        )}
        {!desktopHotbar && sneakControl}
      </>
    );
    content = (
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <div
          ref={setEncounterContent}
          data-testid="session-encounter-content"
          style={{
            position: 'absolute',
            inset: 0,
            container: 'organized-hud / size',
          }}
        >
          {seatKnowledge && (
            <SeatKnowledgeProbe
              knowledge={seatKnowledge}
              watchZoneCells={zoneCells}
            />
          )}
          <CombatExperience
            storyExperiences={
              DiceRenderer ? combat.storyExperiences : undefined
            }
            turnAccessory={
              DiceRenderer && (
                <>
                  {combat.verdicts.map((text, index) => (
                    <span role="status" key={index}>
                      {text}
                    </span>
                  ))}
                  <DiceRenderer
                    active={combat.activeThrows}
                    openExperienceIds={combat.openExperienceIds}
                  />
                </>
              )
            }
            relocateCut={combat.relocateCut}
            partySharing={partySharing}
            portraits={{
              scopeKey:
                playerId && sessionId && member
                  ? JSON.stringify([playerId, sessionId, member])
                  : '',
              members: portraitMembers,
            }}
            layout="fill-parent"
            actionPresentation={actionPresentation}
            navigationControls={
              <>
                <Button variant="ghost" size="sm" onClick={onBack}>
                  Back
                </Button>
                {!desktopHotbar && sessionTools}
              </>
            }
            actionUtilityControls={desktopHotbar ? sneakControl : undefined}
            explorationControls={
              desktopHotbar ? (
                <>
                  {sessionTools}
                  <FactionLegend roster={roster} inline />
                </>
              ) : undefined
            }
            sceneNotice={
              <>
                {walking && <span>Walking…</span>}
                {(moveError || occupantPassages.error) && !walking && (
                  <span style={{ color: 'var(--color-error, #f87171)' }}>
                    {moveError || occupantPassages.error}
                  </span>
                )}
                {doorNotice && <span>{doorNotice}</span>}
                {sharingError && (
                  <span role="alert">{sharingError.message}</span>
                )}
                {sneakError && <span role="alert">{sneakError.message}</span>}
                {holdingNotice && <span>{holdingNotice}</span>}
                {vendorNotice && <span>{vendorNotice}</span>}
                <TableNotice
                  notice={tableNotice ?? tables.listRefusal}
                  seated={!!seatedTable}
                />
                <TableRefreshNotice
                  failed={offersFailed}
                  onRetry={noteTableStepOffers.retry}
                />
                {unpackNotice && <span>{unpackNotice}</span>}
                {equipNotice && <span role="alert">{equipNotice}</span>}
              </>
            }
            onCenterView={() => setFocusRequest((value) => value + 1)}
            viewerMember={member}
            viewerName={characterName}
            viewerClassRefId={classRefId}
            memberNames={publicMemberNames}
            clock={experienceClock}
            round={turnOrder.round}
            participants={turnOrderParticipants}
            initiative={initiative}
            participantSides={participantSides}
            declarations={coherentDeclarations}
            characterData={visibleCharacterData}
            privateStatus={privateStatus}
            privateStatusMessage={
              characterDataError ? errorMessage(characterDataError) : undefined
            }
            onRetryPrivateStatus={() => void refetchCharacterData()}
            authorityFresh={authorityFresh}
            // ENDING A TURN IN A RUN THAT IS OVER IS REFUSED VISIBLY. The
            // scene-wide `inert` used to swallow this click along with
            // everything else (#999); with the scene readable again the button
            // has to say for itself that it is spent, rather than looking live
            // and quietly doing nothing. Every other verb on this call is
            // already withheld the same way, by being handed nothing to do.
            endTurnBlocked={combat.endTurnBlocked || runEnded !== null}
            presentationState={combat.presentationState}
            phase={combat.phase}
            showTurnNotice={combat.showTurnNotice}
            logMode={combat.logMode}
            streamState={streamState}
            story={combat.story}
            storyFeedback={{ scopeKey: `${sessionId}\u0000${member}` }}
            record={record}
            onRecordShownChange={setRecordShown}
            result={combat.result}
            rollWindow={combat.rollWindow}
            diceEvents={combat.diceEvents}
            diceSemanticFallback={combat.diceSemanticFallback}
            diceRollerName={combat.diceRollerName}
            localWorldDieControl={localWorldDieControl}
            localWorldDieSettled={localWorldDieSettled}
            localWorldDieSettledPresentationId={
              localWorldDieSettledPresentationId
            }
            location={{
              name:
                snapshotScene?.roomScene?.scene.name ??
                currentRegionName ??
                'Dungeon',
              area: snapshotScene?.roomScene
                ? 'Authored room'
                : 'Current chamber',
            }}
            pacingNotice={combat.pacingNotice}
            monsterTurnIds={combat.monsterTurnIds}
            onNotificationInteractionChange={
              combat.onNotificationInteractionChange
            }
            hoveredTarget={hoveredTarget}
            renderMap={({
              attackableTargets,
              selectedTargets,
              onTargetClick,
              onApproachClick,
              speech,
              voices,
            }) => (
              <>
                {/* Which colour is which side (rpg-project#375 §7). Renders
                    nothing until a declared faction is on the roster. */}
                {!desktopHotbar && <FactionLegend roster={roster} />}
                {scenePresentationError ? (
                  // THE REFUSED CANONICAL PRESENTATION IS AN INTEGRITY
                  // ERROR, not a transient load. The map area says so by
                  // name, and the cached prior scene is never drawn as if
                  // the invalid current one were valid. Only unusable
                  // scene interaction is disabled (the map and its
                  // handlers are simply not mounted); game-rule
                  // eligibility elsewhere is untouched.
                  <div
                    data-testid="scene-presentation-error"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 16,
                    }}
                  >
                    <ErrorDisplay
                      title="Can't draw this room"
                      message={scenePresentationError}
                    />
                  </div>
                ) : (
                  <SessionCanvas
                    touchPanEnabled
                    touchPinchEnabled
                    touchRotateEnabled
                    focusRequest={focusRequest}
                    monsterTurnFocus={cameraPresentationFocus}
                    // The dungeon's own starting facing, read from the ATLAS
                    // and nowhere else (rpg-project#374: rpg-api reads it from
                    // the atlas mirror only, and there is no second source
                    // here either). Absent when the author stated none, and
                    // absent entirely for a dungeon with no start — the wire
                    // omits `start` in that case, because a zero-valued one
                    // would claim the party arrives at the origin looking
                    // nowhere.
                    startFacing={atlas?.start?.facing || undefined}
                    scene={sceneForPresentation!}
                    hexSize={HEX_SIZE}
                    compositionSource={compositionSource}
                    characterId={member}
                    characterName={characterName}
                    classRefId={classRefId}
                    raceRefId={raceRefId}
                    localCustomization={ownerCharacter?.appearance}
                    localIsDowned={localIsDowned}
                    mainHandPresentation={mainHandResolution.presentation}
                    offHandPresentation={offHandResolution.presentation}
                    roster={roster}
                    doors={doors}
                    dungeonKey={atlas?.dungeonKey}
                    onDoorClick={
                      runEnded === null ? handleDoorClick : undefined
                    }
                    onInteractClick={
                      runEnded === null ? handleVendorInteract : undefined
                    }
                    onSitClick={runEnded === null ? handleTableSit : undefined}
                    myPosition={displayPosition ?? lastGoodPositionRef.current!}
                    movements={moves.movements}
                    heldMovementMembers={combat.heldMovementMembers}
                    activityCues={combat.activityCues}
                    onActivityCueConsumed={combat.settleActivityCue}
                    onHexClick={
                      runEnded === null
                        ? (coord: CubeCoord) => {
                            const prop = atlasPropAt(coord);
                            if (prop && onApproachClick) {
                              onApproachClick({ case: 'propId', value: prop });
                              return;
                            }
                            // CLICK A THING (rpg-project#959): with nothing
                            // armed, a prop the offer lists opens its menu.
                            if (
                              prop &&
                              !combat.cellCastArmed &&
                              combat.onPropClick(prop)
                            )
                              return;
                            handleGroundClick(coord, prop);
                          }
                        : undefined
                    }
                    onCancelSelection={combat.onCancelSelection}
                    onEntityClick={
                      runEnded === null ? onTargetClick : undefined
                    }
                    onPropUnderFigure={
                      runEnded === null
                        ? (cell: CubeCoord) => {
                            const prop = atlasPropAt(cell);
                            return (
                              prop !== undefined &&
                              !combat.cellCastArmed &&
                              combat.onPropClick(prop)
                            );
                          }
                        : undefined
                    }
                    onApproachClick={
                      runEnded === null && onApproachClick
                        ? (subject: string) =>
                            onApproachClick({
                              case: 'memberId',
                              value: subject,
                            })
                        : undefined
                    }
                    onBumpClick={
                      runEnded === null
                        ? (subject: string) => {
                            const body = revealedMembers.find(
                              (m) => m.subject === subject
                            );
                            if (body) bump(body.position);
                          }
                        : undefined
                    }
                    clickToAct={runEnded === null ? creatureOffers : undefined}
                    onStrikeClick={
                      runEnded === null ? combat.onStrike : undefined
                    }
                    onSpeakToClick={
                      runEnded === null ? combat.onSpeakTo : undefined
                    }
                    onHoverEntity={setHoveredTarget}
                    cellAimEnabled={
                      runEnded === null ? combat.cellCastArmed : false
                    }
                    onLocalLanding={discovery.land}
                    onMovementPainted={
                      runEnded === null ? handleMovementPainted : undefined
                    }
                    otherMembers={sceneMembers}
                    attackableTargets={
                      runEnded === null ? [...attackableTargets] : []
                    }
                    selectedTargets={
                      runEnded === null ? selectedTargets : undefined
                    }
                    reactionMover={
                      runEnded === null ? reactionMover : undefined
                    }
                    pathIndex={
                      occupantPassages.error
                        ? null
                        : lastGoodPathIndexRef.current
                    }
                    movementPreviewEnabled={
                      (experienceClock === ClockKind.WORLD &&
                        !worldOfferArmed) ||
                      (experienceClock === ClockKind.TURN &&
                        combat.movementEnabled)
                    }
                    onAreaAim={setAreaAim}
                    areaTargets={areaTargets}
                    areaFootprint={
                      runEnded === null ? combat.cellCastFootprint : undefined
                    }
                    sightAreas={sightAreas}
                    turnLocked={turnLocked}
                    movementBudgetFeet={movementBudgetFeet(
                      coherentDeclarations
                    )}
                    fitRequest={sceneAtlas?.regions.length ?? 0}
                    speech={speech}
                    selfWalkOff={walkOffFor(combat.relocateCut)}
                    voices={voices}
                    presentationLayer={
                      <>
                        {localWorldDieLayer}
                        <ObservationMarkers markers={observationMarkers} />
                      </>
                    }
                  />
                )}
              </>
            )}
            onSelectDeclaration={combat.onSelectDeclaration}
            onSelectCastOption={combat.onSelectCastOption}
            onChangeCastOption={combat.onChangeCastOption}
            onCancelCastOption={combat.onCancelCastOption}
            onCancelSelection={combat.onCancelSelection}
            onTargetClick={combat.onTargetClick}
            onChooseSpeakTarget={combat.onChooseSpeakTarget}
            onApproachTarget={combat.onApproachTarget}
            onSpeakOption={combat.onSpeakOption}
            onInteractOption={combat.onInteractOption}
            onConfirmTargets={combat.onConfirmTargets}
            onEndTurn={combat.onEndTurn}
            // The log's own mode switch is deliberately NOT gated on the run
            // having ended: changing what the log shows is reading, and
            // reading is the whole point of #999.
            onLogModeChange={combat.onLogModeChange}
            onOpenEquipment={
              visibleCharacterData
                ? () => {
                    // Both popovers anchor to the exact same corner
                    // (`.equip-popover`'s own CSS) — only one at a time.
                    setActiveVendor(null);
                    setEquipmentOpen((open) => !open);
                  }
                : undefined
            }
            equipmentOpen={visibleCharacterData ? equipmentOpen : false}
            lootTargets={targetsToLoot}
            onLoot={runEnded === null ? handleLoot : undefined}
            lootPending={looting}
            onWait={runEnded === null ? handleWait : undefined}
            waitLoading={waiting}
            holdTargets={propsToHold}
            onHold={runEnded === null ? handleHold : undefined}
            holdPending={holding}
            onLeave={runEnded === null ? handleLeave : undefined}
            leavePending={leaving}
            leaveExitId={standingOnExit?.id}
            leaveHolding={viewerHolding}
            {...(combat.diceWitnessRole === 'roller'
              ? {
                  diceWitnessRole: 'roller' as const,
                  onDiceReleaseRequest: combat.onDiceReleaseRequest,
                  onDiceSemanticReleaseRequest:
                    combat.onDiceSemanticReleaseRequest,
                }
              : { diceWitnessRole: 'spectator' as const })}
          />

          <div
            style={{
              position: 'fixed',
              zIndex: 40,
              left: 0,
              right: 0,
              bottom: 174,
              height: 0,
            }}
          >
            {runEnded === null && visibleCharacterData && (
              <EquipmentPopover
                open={equipmentOpen}
                characterName={characterName}
                classLabel={classLabel(classRefId) ?? undefined}
                slots={visibleCharacterData.slots}
                equipped={visibleCharacterData.equipped}
                items={ownedItems}
                armorClass={
                  visibleCharacterData.armorClassDetail
                    ? {
                        total: visibleCharacterData.armorClassDetail.total,
                        note: visibleCharacterData.armorClassDetail.note,
                      }
                    : undefined
                }
                mainHandDamage={visibleCharacterData.mainHandDamage}
                onIntent={(intent) => void handleEquipIntent(intent)}
                busy={equipping || unequipping || unpacking}
                walletCopper={visibleCharacterData.wallet?.copper}
                held={viewerHolding}
              />
            )}
            {runEnded === null && activeVendor && (
              <VendorPopover
                open
                displayName={activeVendor.descriptor.displayName}
                inventory={activeVendor.descriptor.inventory}
                onClose={() => setActiveVendor(null)}
                onBuy={(entry: VendorStockEntry) => handleVendorBuy(entry)}
                carriedItems={sellableItems}
                onSell={(item) => handleVendorSell(item)}
                busy={tradeLoading}
                walletCopper={visibleCharacterData?.wallet?.copper}
              />
            )}
            {runEnded === null && <TablesRefused refused={tables.refused} />}
            {runEnded === null && seatedTable && (
              <TablePanel
                tavern
                key={JSON.stringify([sessionId, member, seatedTable.id])}
                table={seatedTable}
                viewerMember={member}
                memberNames={publicMemberNames}
                walletCopper={visibleCharacterData?.wallet?.copper}
                playing={
                  tables.playing?.tableId === seatedTable.id
                    ? tables.playing
                    : null
                }
                busy={tableMoving}
                behind={tables.behind}
                pastHands={pastHands}
                rollAck={rollAck}
                answer={staleSafe(
                  tables.answers.get(seatedTable.id),
                  offersFailed
                )}
                onShow={({ timeoutMs }) =>
                  moveAtTable(
                    {
                      session: sessionId,
                      member,
                      tableId: seatedTable.id,
                      move: { case: 'show', value: {} },
                    },
                    { timeoutMs }
                  ).then(() => undefined)
                }
                onPlayOn={({ timeoutMs }) =>
                  moveAtTable(
                    {
                      session: sessionId,
                      member,
                      tableId: seatedTable.id,
                      move: { case: 'playOn', value: {} },
                    },
                    { timeoutMs }
                  ).then(() => undefined)
                }
                onPlayOnFailed={handlePlayOnFailed}
                onPlayOnSettled={handlePlayOnSettled}
                onTurn={(index, face, { timeoutMs, move: turnMove }) =>
                  moveAtTable(
                    {
                      session: sessionId,
                      member,
                      tableId: seatedTable.id,
                      move: {
                        case: 'turn',
                        // The offer's own name, verbatim; an unnamed offer sends an unnamed turn.
                        value: turnMove
                          ? { index, face, move: turnMove }
                          : { index, face },
                      },
                    },
                    { timeoutMs }
                  ).then(() => undefined)
                }
                onTurnFailed={handleTurnFailed}
                onTurnSettled={handleTurnSettled}
                caughtUp={tables.caughtUp}
                onShowFailed={handleShowFailed}
                onShowSettled={handleShowSettled}
                notice={tableNotice}
                onMove={(move) => handleTableMove(seatedTable.id, move)}
              />
            )}
          </div>
        </div>

        {runEnded !== null && !combat.pendingAttackCauses.has(endingCause) && (
          <RunEndedToast
            ending={runEnded}
            result={runResult}
            // Who came with the party: allied creatures this viewer last saw
            // standing (rpg-project#733). Read off the sightings' believed
            // stance; a companion never joins the roster.
            companionsLine={companionsLine(companionsStanding(sightings))}
            // Names the carrier when one walked out through an authored exit
            // holding something, and says nothing about one otherwise — a run
            // that ended for any other reason had no carrier, and the toast
            // must not invent one.
            carrierLine={
              carrier
                ? `${resolveName(publicMemberNames, carrier.member, member)} carried ${holdingPhrase(
                    carrier.holding
                  )} out through the ${authoredWords(carrier.exit)}.`
                : undefined
            }
            onLeave={onBack}
          />
        )}
      </div>
    );
  } else if (scenePresentationError) {
    // FIRST-LOAD REFUSAL: the atlas arrived with an invalid nonempty
    // presentation and no prior scene was ever drawn. The refusal gets
    // the same visible named treatment as a layout refusal — never a
    // silent "nothing to draw" and never a legacy fallback.
    content = (
      <CenteredCard>
        <ErrorDisplay
          title="Can't draw this room"
          message={scenePresentationError}
        />
        <Button variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
      </CenteredCard>
    );
  } else if (loading) {
    content = <LoadingOverlay visible text="Loading the tomb…" />;
  } else if (blockingError) {
    content = (
      <CenteredCard>
        <ErrorDisplay
          title="Couldn't load the session"
          message={errorMessage(blockingError)}
          onRetry={() => {
            void refetchAtlas();
            void refetchWhere();
            void refetchCharacterData();
          }}
        />
        <Button variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
      </CenteredCard>
    );
  } else if (layoutOutcome && !layoutOutcome.ok) {
    content = (
      <CenteredCard>
        <ErrorDisplay
          title="Can't draw this map yet"
          message={layoutOutcome.message}
        />
        <Button variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
      </CenteredCard>
    );
  } else {
    content = (
      <CenteredCard>
        <ErrorDisplay
          title="Nothing to draw"
          message="The session has no atlas cells, or no known position for you yet."
        />
        <Button variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
      </CenteredCard>
    );
  }

  return createPortal(
    <div
      data-testid="session-encounter-view"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-primary, #0a0a0a)',
      }}
    >
      {content}
      {lootPanel && (
        <LootDialog
          preview={lootPanel.preview}
          pending={looting}
          opener={lootPanel.opener}
          onClose={() => setLootPanel(null)}
          onLoot={confirmLoot}
        />
      )}
      <RestDialog
        open={restOpen && turnClock === ClockKind.WORLD}
        onOpenChange={setRestOpen}
        members={restMembers}
        onRest={handleRest}
        error={restError}
        pending={resting}
      />
    </div>,
    document.body
  );
}

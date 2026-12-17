import { useGetCharacter } from '@/api/hooks';
import { useSeatedElsewhere } from '@/api/useSeatedElsewhere';
import { useAuthoringGate } from '@/author/useAuthoringGate';
import { SeatNotice } from '@/components/game/SeatNotice';
import type { CompositionSource } from '@/compositions/compositionSource';
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AnswerWaypointShape } from '../world-building/answerTableShape';
import { BundlesPanel } from '../world-building/BundlesPanel';
import { castMemberOf } from '../world-building/cast';
import { WORLD_BUILDING_CATALOG_BY_REF as wallCatalog } from '../world-building/catalog';
import { documentPlacementNames } from '../world-building/placementNames';
import { regionLabelPoint } from '../world-building/regionLabel';
import { cellOwners } from '../world-building/roomDraft';
import { appendWaypoint } from '../world-building/routeEdits';
import {
  pickedCells,
  RoutePickContext,
  type RoutePicking,
  type RoutePickRequest,
} from '../world-building/routePicking';
import { RowRefusalsContext } from '../world-building/rowRefusals';
import { SharedLinesContext } from '../world-building/sharedLinesContext';
import type { SiteScope } from '../world-building/siteScope';
import { StepWordsContext } from '../world-building/stepWordsContext';
import type { IdFactory, KeyValueStorage } from '../world-building/types';
import {
  useRoomPublishing,
  type RoomPublishingCapability,
} from '../world-building/useRoomPublishing';
import { staticWallFit } from '../world-building/wallSectionAssets';
import type { WorkspaceBounds } from '../world-building/workspaceGeometry';
import { WorldBuildingConcept } from '../world-building/WorldBuildingConcept';
import { WorldBuildingViewport } from '../world-building/WorldBuildingViewport';
import { stepWordsOf } from './conversationSteps';
import { defaultDraftKey } from './draftFile';
import { freshKeyFor, useDungeonLibrary } from './dungeonLibrary';
import {
  DEFAULT_ENCOUNTER_SECTION,
  ENCOUNTER_GROUPS,
  sectionPlaceOf,
  type EncounterSectionKey,
} from './encounterNav';
import './encounterStudio.css';
import { AboutPanel } from './FieldHelp';
import {
  clampInspectorWidth,
  INSPECTOR_DEFAULT_WIDTH,
  inspectorDocks,
  inspectorMaxWidth,
  readInspectorWidth,
  writeInspectorWidth,
  type InspectorView,
} from './inspectorWidth';
import { JoinInspector } from './JoinInspector';
import { layoutCellCenter } from './layoutGeometry';
import type { LayoutPlacedEditing } from './LayoutPlacedOverlay';
import { LayoutFooter, LayoutRoomList } from './LayoutRoomList';
import { LayoutViewport } from './LayoutViewport';
import { createOverviewSelector } from './overviewColours';
import { cellsBounds, contentBounds } from './overviewFrame';
import { placeName } from './placeName';
import { PlacesJoinList } from './PlacesJoinList';
import {
  browserPublicationStorage,
  clearPublication,
  readPublication,
  writePublication,
  type PublicationRecord,
} from './publicationMemory';
import {
  refusalJumps,
  type RefusalJump,
  type RefusalTarget,
} from './refusalJump';
import { RevealContextProvider } from './reveal';
import { keyOfPath, keyOfTarget, nameOfKey } from './revealKey';
import { saidInStep } from './runSpeech';
import {
  useRunWatch,
  watchUnavailableReason,
  type WatchedRun,
} from './runWatch';
import { sharedLinesInForm } from './sharedLinesView';
import { StudioBehaviours } from './StudioBehaviours';
import { StudioCast } from './StudioCast';
import { StudioConcealments } from './StudioConcealments';
import { StudioCreaturePalette } from './StudioCreaturePalette';
import { StudioDoorControls } from './StudioDoorControls';
import { StudioDraftFile, type DraftFileKey } from './StudioDraftFile';
import { StudioEndings } from './StudioEndings';
import { StudioExits } from './StudioExits';
import { StudioInspector } from './StudioInspector';
import { StudioInspectorResize } from './StudioInspectorResize';
import { StudioInteractions } from './StudioInteractions';
import { StudioItems } from './StudioItems';
import { StudioOpen, type OpenedFile } from './StudioOpen';
import { StudioParty } from './StudioParty';
import {
  RefusalList,
  StudioPlayButton,
  StudioPublish,
  StudioRefusalCount,
} from './StudioPublish';
import {
  currentRefusals,
  keyRefusalOf,
  playUnavailableReason,
  PUBLISH_RUNNING_TITLE,
  publishStatusText,
  studioReadBackOf,
} from './studioPublishing';
import {
  studioInspectionOf,
  type EncounterStudioSession,
  type EncounterStudioView,
  type LayoutFrame,
  type LayoutTool,
  type RoomDraft,
  type RoomHexCell,
  type StudioDoorEditing,
  type StudioHome,
  type StudioSocialSection,
  type StudioWallEditing,
} from './studioSession';
import { StudioSidebar, type StudioSidebarSection } from './StudioSidebar';
import { StudioSitePanel, type SiteOperation } from './StudioSitePanel';
import { StudioStatuses } from './StudioStatuses';
import { StudioTabBar } from './StudioTabBar';
import { StudioThreads } from './StudioThreads';
import { StudioWallControls } from './StudioWallControls';
import { StudioWallPieces, type WallPieceGroup } from './StudioWallPieces';
import { StudioWatch } from './StudioWatch';
import { StudioWatchTimeline } from './StudioWatchTimeline';
import type { ThreadHub } from './threadHubs';
import { useFollowGuard } from './useFollowGuard';
import { useItemWords } from './useItemWords';
import { useMachineWords } from './useMachineWords';
import { usePlacesView } from './usePlacesView';
import { useRevealController, type RevealKey } from './useReveal';
import {
  useSavedRunReplay,
  useWatchIdentity,
  useWatchSave,
} from './useSavedRun';
import { useSettledRefusals } from './useSettledRefusals';
import { useStatusWords } from './useStatusWords';
import { useStudioLabels } from './useStudioLabels';
import { layoutStepsOf, useStudioStep } from './useStudioStep';
import { useWatchLeave } from './watchLeave';
import {
  browserStorage,
  readWatchWidth,
  WATCH_WIDTH_STORAGE_KEY,
  writeWatchWidth,
} from './watchPanel';

/** A section key's on-screen word (rpg-project#970, ruled 2026-11-16). */
const sectionLabel = (key: EncounterSectionKey): string =>
  sectionPlaceOf(key).label;

/** A mount with no route into the game cannot play; the capability then
 * carries no character, so Play says so rather than launching nowhere. */
const NO_PLAY = (): void => {};

/** Holds a hidden subtree still: while it stays inactive React skips it, so
 * Layout gestures never re-render the mounted 3D block. Becoming active (or
 * the render that turns it inactive) renders it with current props. */
const FrozenWhileHidden = memo(
  function FrozenWhileHidden({
    children,
  }: {
    active: boolean;
    children: ReactNode;
  }): React.JSX.Element {
    return <>{children}</>;
  },
  (previous, next) => !previous.active && !next.active
);

interface EncounterStudioWorkspaceProps {
  compositionSource: CompositionSource;
  storage?: KeyValueStorage;
  idFactory?: IdFactory;
  onBack?: () => void;
  /** The character picked on Home, the same value World Builder receives;
   * null when none is picked. Play seats it (R18). */
  characterId?: string | null;
  /** App's route into the game on the started encounter, the same callback
   * World Builder receives. A mount without it has no route into play, so
   * Play is unavailable as it is without a character. */
  onPlay?: (encounterId: string, characterId: string) => void;
  /** A run the studio was watching before this mount: the game hands the
   * tab back here (rpg-project#1004). */
  initialWatch?: WatchedRun | null;
  /** Routes this tab to the game on a watched run, remembering it for the
   * way back (App's handlePlayWatched). */
  onPlayWatched?: (encounterId: string, characterId: string) => void;
  /** The studio stopped watching this run: the game's way back is
   * retired. */
  onWatchEnded?: (run: WatchedRun) => void;
  /** The studio started watching a run (App remembers it across a reload,
   * rpg-project#1008). */
  onWatchStarted?: (run: WatchedRun) => void;
  /** `initialWatch` names a run started from another draft than the one
   * this studio opened: it is not watched here (rpg-project#1008). */
  onWatchLost?: (run: WatchedRun) => void;
}
interface StudioSurfaceProps {
  session: EncounterStudioSession;
  home: StudioHome;
  view: EncounterStudioView;
  layoutTool: LayoutTool;
  frame: LayoutFrame;
  onHomeChange(next: StudioHome): void;
  onViewChange(next: EncounterStudioView): void;
  onLayoutToolChange(next: LayoutTool): void;
  onFrameChange(next: LayoutFrame): void;
  onBack?: () => void;
  characterId: string | null;
  onPlay?: (encounterId: string, characterId: string) => void;
  initialWatch?: WatchedRun | null;
  onPlayWatched?: (encounterId: string, characterId: string) => void;
  onWatchEnded?: (run: WatchedRun) => void;
  onWatchStarted?: (run: WatchedRun) => void;
  onWatchLost?: (run: WatchedRun) => void;
  /** Where the studio remembers this draft's last saved key (S6-T7). */
  storage: KeyValueStorage;
}

/** Presentation homes share the same mounted owner and canonical selection. */
function StudioSurface({
  session,
  home,
  view,
  layoutTool,
  frame,
  onHomeChange,
  onViewChange,
  onLayoutToolChange,
  onFrameChange,
  onBack,
  characterId,
  onPlay,
  initialWatch = null,
  onPlayWatched,
  onWatchEnded,
  onWatchStarted,
  onWatchLost,
  storage,
}: StudioSurfaceProps): React.JSX.Element {
  const navId = useId();
  const groupTabId = (label: string): string =>
    `${navId}-group-${label.replace(/\s+/g, '-')}`;
  const sectionTabId = (key: string): string => `${navId}-section-${key}`;
  /** The one reveal contract for every jump (rpg-project#983); items
   * register by the same path map the jumps resolve through. */
  const revealController = useRevealController();
  revealController.setResolver((path) => keyOfPath(path, session.document));
  revealController.setNamer((key) => nameOfKey(key, session.document));
  /** A jump's reveal waits for the jump's own navigation (home, section,
   * selection) to commit, then lands (rpg-project#983): it is queued here
   * and fired by the effect below, never on a clock. */
  const [queuedReveal, setQueuedReveal] = useState<{
    key: RevealKey;
    nonce: number;
  } | null>(null);
  const queueReveal = (key: RevealKey): void =>
    setQueuedReveal((was) => ({ key, nonce: (was?.nonce ?? 0) + 1 }));
  const [encounterSection, setEncounterSection] = useState<EncounterSectionKey>(
    DEFAULT_ENCOUNTER_SECTION
  );
  const [mapPalette, setMapPalette] = useState<'rooms' | 'props' | 'creatures'>(
    'props'
  );
  const [groundRef, setGroundRef] = useState<string | null>(null);
  const [groundBrush, setGroundBrush] = useState<'paint' | 'erase' | null>(
    null
  );
  const groundCatalog = session.groundEditing.catalog;
  const selectedRegion =
    session.arrange?.kind === 'region' ? session.arrange.region : undefined;
  /** THE ACTIVE REGION (rpg-project#725 R5): where region floor tools put
   * the cells they brush, reassigning any another region held. The implicit
   * region by default, and again when the chosen one is removed. Workspace
   * state, never written to the document. */
  const room = session.document.draft.room;
  const [activeChoice, setActiveChoice] = useState<string | null>(null);
  const activeRegionId =
    activeChoice !== null &&
    room.regions.some((region) => region.id === activeChoice)
      ? activeChoice
      : room.implicitRegionId;
  /** A region New region just created is made active once it is selected. */
  const [activateCreated, setActivateCreated] = useState(false);
  useEffect(() => {
    if (!activateCreated || !selectedRegion) return;
    setActiveChoice(selectedRegion.id);
    setActivateCreated(false);
  }, [activateCreated, selectedRegion]);
  const createRegion = (name: string): boolean => {
    if (!session.regionEditing.createRegion(name)) return false;
    setActivateCreated(true);
    setSidebarOpen(true);
    return true;
  };
  const commitStroke = (
    cells: readonly RoomHexCell[],
    mode: 'paint' | 'erase'
  ): boolean => {
    if (groundBrush !== null) {
      if (groundBrush === 'paint' && groundRef === null) return false;
      return session.groundEditing.paint(
        cells,
        groundBrush === 'erase' ? null : groundRef
      );
    }
    return mode === 'paint'
      ? session.commitFloor(cells, mode, activeRegionId)
      : session.commitFloor(cells, mode);
  };
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  /** The Inspector shown beside an Encounter page: opened by choosing a
   * placed thing there, closed by its × or by leaving the Encounter side. */
  const [encounterInspector, setEncounterInspector] = useState(false);
  /** WHILE WATCHING the inspector is closed so the map and the watch panel
   * get its width (rpg-project#1011, the operator's look), and has its own
   * open state: the author's own (`sidebarOpen`) is untouched, so it is
   * back as it was when the watch ends. A watch starts with it closed. */
  const [watchInspector, setWatchInspector] = useState(false);
  /** The inspector's width (rpg-project#979): the viewer's own, kept in the
   * browser, clamped to half the workspace as the window changes. */
  const [inspectorWidth, setInspectorWidth] = useState(
    () => readInspectorWidth(storage) ?? INSPECTOR_DEFAULT_WIDTH
  );
  const [workspaceWidth, setWorkspaceWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const measure = (): void => setWorkspaceWidth(window.innerWidth);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  const panelView: InspectorView = home === 'encounter' ? 'encounter' : view;
  const inspectorMax = inspectorMaxWidth(workspaceWidth, panelView);
  const inspectorShown = clampInspectorWidth(inspectorWidth, inspectorMax);
  /** The work area's height, for a docked inspector to fill it: set on the
   * root as `--es-work-height`, outside React, as the area resizes. */
  const workAreaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const area = workAreaRef.current;
    const root = area?.closest<HTMLElement>('.encounter-studio');
    if (!area || !root) return;
    const measure = (): void =>
      root.style.setProperty(
        '--es-work-height',
        `${area.getBoundingClientRect().height}px`
      );
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, []);
  const commitInspectorWidth = (width: number): void => {
    setInspectorWidth(width);
    writeInspectorWidth(storage, width);
  };
  const [sections, setSections] = useState<
    Record<StudioHome, StudioSidebarSection>
  >({ build: 'inspector', encounter: 'tables' });
  const section = sections[home];
  const showSection = (next: StudioSidebarSection): void => {
    setSections((current) => ({ ...current, [home]: next }));
    setSidebarOpen(true);
  };
  // Clicking a thing opens the inspector, even when the author hid it. A
  // key that stays the same (a preview rerender) never reopens it.
  const selectionKey = session.arrange?.selectionKey ?? null;
  const shownKey = useRef(selectionKey);
  useEffect(() => {
    if (selectionKey !== null && selectionKey !== shownKey.current)
      setSidebarOpen(true);
    shownKey.current = selectionKey;
  }, [selectionKey]);
  // A new selection takes the mark away (rpg-project#983); a jump's own
  // selection is made in the same commit as its queued reveal, which the
  // next effect lands after this one has cleared.
  useEffect(() => {
    revealController.clear();
  }, [selectionKey, revealController]);
  useEffect(() => {
    if (queuedReveal) revealController.reveal(queuedReveal.key);
  }, [queuedReveal, revealController]);
  const changeTool = (next: LayoutTool): void => {
    setGroundBrush(null);
    if (next !== layoutTool) session.cancelTransients();
    onLayoutToolChange(next);
  };
  const labels = useStudioLabels(
    session,
    view,
    layoutTool === 'label',
    () => changeTool('label'),
    () => {
      changeTool('select');
      showSection('inspector');
    }
  );
  const startLabel = (): void => {
    if (session.doorEditing.active) session.doorEditing.setActive(false);
    changeTool('label');
    labels.activate();
    setSidebarOpen(true);
  };
  /** Both surfaces edit the same walls. Only the overview replaces the prop palette. */
  const overviewWall =
    home === 'build' && view === '3d' && layoutTool === 'wall';
  const [pieceGroup, setPieceGroup] = useState<WallPieceGroup>('Walls');
  const [sectionRef, setSectionRef] = useState<string | null>(null);
  const choosePieceGroup = (group: WallPieceGroup) => {
    if (group === 'Doors') session.doorEditing.setActive(true);
    else if (session.doorEditing.active) session.doorEditing.setActive(false);
    else session.cancelTransients();
    setPieceGroup(group);
  };
  const wallEntry = session.wallEditing.assetRef
    ? wallCatalog.get(session.wallEditing.assetRef)
    : undefined;
  const body =
    wallEntry?.source === 'generated' &&
    staticWallFit(wallEntry)?.kind === 'body'
      ? wallEntry.asset
      : null;
  const armTool = (next: 'wall' | 'door' | 'label'): void => {
    if (next === 'label') {
      startLabel();
      return;
    }
    labels.editing.onCancel();
    if (next === 'wall') {
      if (session.doorEditing.active) session.doorEditing.setActive(false);
      if (view === '3d') session.setPropTool('select');
      setPieceGroup('Walls');
      changeTool('wall');
    } else if (session.doorEditing.setActive(true)) onLayoutToolChange('door');
    setSidebarOpen(true);
  };
  /** A request the Layout surface fits to its own size. */
  const [frameTarget, setFrameTarget] = useState<{
    bounds: WorkspaceBounds;
    nonce: number;
    occluders(): readonly { left: number; right: number }[];
  }>();
  /** Frame world bounds in the part of the map the open inspector leaves,
   * measured when Layout applies the request, after the inspector opens. */
  const frameBounds = (bounds: WorkspaceBounds, standing = false): void =>
    setFrameTarget((current) => ({
      bounds,
      standing,
      nonce: (current?.nonce ?? 0) + 1,
      occluders: () => {
        const sidebar = document.getElementById('studio-sidebar');
        const rect =
          sidebar && !sidebar.hidden ? sidebar.getBoundingClientRect() : null;
        return rect && rect.width > 0 ? [rect] : [];
      },
    }));
  // A jump is a one-shot camera request, not an inspector selection or a
  // paint target. Mounting the other view consumes the same world bounds.
  const [cameraFrame, setCameraFrame] = useState<{
    regionId: string | null;
    bounds: WorkspaceBounds;
  }>();
  const jumpToRoom = (regionId: string, bounds: WorkspaceBounds | null) => {
    if (!bounds) return;
    setCameraFrame({ regionId, bounds });
    frameBounds(bounds);
  };
  const showEntire = () => {
    const bounds = contentBounds(session.document.draft);
    setCameraFrame({ regionId: null, bounds });
    frameBounds(bounds);
  };
  /** A REPLACED DOCUMENT IS FRAMED WHOLE (rpg-project#725 R3). Zoom is
   * relative to the derived grid's fit, and the view keeps its on-screen scale
   * while paint grows the grid — but an import or an open replaces the whole
   * document, so the view refits to the new content instead of keeping the
   * old room's scale and centre. The request stands until the view is
   * navigated: the Site panel that imported it closes after the replacement,
   * and the surface refits at its working size. */
  const [refitPending, setRefitPending] = useState(false);
  useEffect(() => {
    if (!refitPending) return;
    setRefitPending(false);
    const bounds = contentBounds(session.document.draft);
    setCameraFrame({ regionId: null, bounds });
    frameBounds(bounds, true);
  }, [refitPending, session.document]);
  const replaceDocument = (draft: RoomDraft, scope: SiteScope): boolean => {
    if (!session.importDocument(draft, scope)) return false;
    setRefitPending(true);
    return true;
  };
  const replacingSession = useMemo(
    () => ({ ...session, importDocument: replaceDocument }),
    // replaceDocument closes over session only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session]
  );
  const selectOverview = useMemo(createOverviewSelector, []);
  const overview = useMemo(
    () =>
      selectOverview(session.document.draft, session.regionEditing.resolutions),
    [selectOverview, session.document.draft, session.regionEditing.resolutions]
  );
  /** One 3D label per resolved region, in its overview colour (S3-T7). */
  const regionLabels = useMemo(() => {
    return session.document.draft.room.regions.flatMap((region) => {
      const colour = overview.sizes.get(region.id)
        ? overview.colours.get(region.id)
        : undefined;
      const location = regionLabelPoint(region);
      return colour && location && region.name
        ? [{ id: region.id, text: region.name, location, colour }]
        : [];
    });
  }, [session.document.draft.room.regions, overview]);
  const finishProjection = session.regionEditing.finishes?.projection;
  const unappliedFinishes = useMemo(
    () =>
      new Set(
        (finishProjection?.regions ?? [])
          .filter((region) => region.status === 'unresolved')
          .map((region) => region.id)
      ),
    [finishProjection]
  );
  const changeSection = (next: StudioSidebarSection): void => {
    showSection(next);
  };
  const exitDoor = (): void => {
    session.doorEditing.setActive(false);
    onLayoutToolChange('select');
  };
  const exitWall = (): void => {
    if (session.doorEditing.active) session.doorEditing.setActive(false);
    changeTool('select');
  };
  useEffect(() => {
    if (!overviewWall) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        if (session.doorEditing.active) session.doorEditing.setActive(false);
        session.cancelTransients();
        onLayoutToolChange('select');
      }
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [overviewWall, session, onLayoutToolChange]);
  const activateGround = (brush: 'paint' | 'erase'): void => {
    session.doorEditing.setActive(false);
    labels.editing.onCancel();
    changeTool(brush);
    setGroundBrush(brush);
  };
  const changeHome = (next: StudioHome): void => {
    if (next === home) return;
    // Explicit navigation retires map gestures, not document or selection.
    session.setPropTool('select');
    if (session.doorEditing.active) session.doorEditing.setActive(false);
    labels.editing.onCancel();
    session.cancelTransients();
    onLayoutToolChange('select');
    onHomeChange(next);
    setEncounterInspector(false);
    setSidebarOpen(true);
  };
  /** Add members on the map: Build, in the view last used, with the
   * concealment armed; map clicks then toggle membership until Done or
   * Escape. A view switch disarms, as every armed gesture does. */
  const armConcealment = (id: string): void => {
    changeHome('build');
    session.concealments.armMembers(id);
  };
  /** The move is armed in the map view last used; the next floor click there
   * moves the creature. */
  const moveSelectedCreature = (): void => {
    if (session.arrange?.kind !== 'actor') return;
    changeHome('build');
    if (session.doorEditing.active) session.doorEditing.setActive(false);
    onLayoutToolChange('select');
    session.setPropTool('move');
    setSidebarOpen(true);
  };
  /** The party start is armed in the map view the author is in; the next
   * floor click there places it. */
  const placePartyStart = (): void => {
    if (session.doorEditing.active) session.doorEditing.setActive(false);
    labels.editing.onCancel();
    onLayoutToolChange('select');
    session.armPartyStart();
    setSidebarOpen(true);
  };
  const openDefinitions = (section: StudioSocialSection): void => {
    changeHome('encounter');
    setEncounterSection(section);
    // From a creature's inspector, "Edit sides" lands on its faction and
    // "Open behaviours" on the behaviour it runs (rpg-project#983).
    if (session.arrange?.kind !== 'actor') return;
    const binding = session.document.draft.room.monsterBindings?.[
      session.arrange.monster.id
    ] as { faction?: string; behaviors?: { use?: unknown }[] } | undefined;
    const use = binding?.behaviors?.[0]?.use;
    if (section === 'factions' && binding?.faction)
      queueReveal({ kind: 'faction', id: binding.faction });
    if (section === 'behaviours' && typeof use === 'string')
      queueReveal({ kind: 'routine', id: use });
  };
  /** The hub a read-back connection named: Threads opens on its thread
   * (rpg-project#973). */
  const [focusHub, setFocusHub] = useState<ThreadHub | null>(null);
  /** The behaviour a read-back routine named: Behaviours opens on it
   * (rpg-project#970). */
  const [focusRoutine, setFocusRoutine] = useState<string | null>(null);
  const [focusItem, setFocusItem] = useState<string | null>(null);
  const [focusStatus, setFocusStatus] = useState<string | null>(null);
  const openFact = (id: string, hub: ThreadHub['kind'] = 'fact'): void => {
    // The hub's row in Threads, or the routine's in Behaviours, is revealed.
    queueReveal({ kind: hub, id });
    if (hub === 'routine') {
      setFocusRoutine(id);
      openDefinitions('behaviours');
      return;
    }
    setFocusHub({ kind: hub, id });
    openDefinitions('facts');
  };
  /** The last imported file's key, for its draft (S4-Q2). */
  const [fileKey, setFileKey] = useState<DraftFileKey | null>(null);
  const [siteOperation, setSiteOperation] = useState<SiteOperation | null>(
    null
  );
  const [copyOrigin, setCopyOrigin] = useState<{
    sourceKey: string;
    returnKey: string;
  } | null>(null);
  /** Save and Play (R15–R18): the publishing hook World Builder uses, hosted
   * here so the draft file and the server save share its one key. The
   * owner's lock is its busy boundary; the preview asks the server only
   * while the gate says the server accepts authoring (S6-Q3). */
  const gate = useAuthoringGate();
  /** Watch a run (rpg-project#1004): the same launch as Play, but the
   * started run is watched here instead of entered. The intent is set by
   * the button pressed, and read when the launch hands its session over. */
  const [watch, setWatch] = useState<WatchedRun | null>(() =>
    initialWatch &&
    (initialWatch.room === undefined ||
      initialWatch.room === session.document.draft.id)
      ? initialWatch
      : null
  );
  const watching = watch !== null;
  useEffect(() => setWatchInspector(false), [watching]);
  const inspectorOpen = watching ? watchInspector : sidebarOpen;
  const toggleInspector = (): void =>
    watching
      ? setWatchInspector((open) => !open)
      : setSidebarOpen((open) => !open);
  /** A remembered watch of another draft is not drawn over this one; App
   * hears so once and falls back to Home (rpg-project#1008). */
  const lostWatch = useRef(watch === null ? initialWatch : null);
  useEffect(() => {
    if (lostWatch.current) onWatchLost?.(lostWatch.current);
    // Once, for the watch this mount was handed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const watchIntent = useRef(false);
  const enterWatch = useRef<(run: WatchedRun) => void>(() => {});
  const capability = useMemo<RoomPublishingCapability>(
    () => ({
      characterId: onPlay ? characterId : null,
      onPlay: (encounterId: string, seat: string) => {
        if (watchIntent.current) {
          watchIntent.current = false;
          enterWatch.current({ session: encounterId, member: seat });
          return;
        }
        (onPlay ?? NO_PLAY)(encounterId, seat);
      },
    }),
    [characterId, onPlay]
  );
  const playCharacter = capability.characterId;
  /** The key this draft was last saved under, across mounts (R16, S6-T7):
   * a reopened studio neither re-asks before overwriting it nor forgets it. */
  const [remembered, setRemembered] = useState<PublicationRecord | null>(() => {
    const record = readPublication(storage);
    return record && record.roomId === session.document.draft.id
      ? record
      : null;
  });
  const rememberedKey =
    remembered && remembered.roomId === session.document.draft.id
      ? remembered.key
      : null;
  const publishing = useRoomPublishing({
    draft: session.document.draft,
    scope: session.document.scope,
    capability,
    onImportDraft: replaceDocument,
    onBusyChange: session.publishing.setBusy,
    previewEnabled: gate.state === 'live',
    rememberedSavedKey: rememberedKey,
  });
  /** One key per draft (R16): seeded once per draft id from the imported
   * file's key for that draft, else the slug of the room name. */
  const draftId = session.document.draft.id;
  const seededFor = useRef<string | null>(null);
  const { setKey: setPublishKey } = publishing;
  /** The engine's read-back, and the places mode drawn from it
   * (rpg-project#968, #972). */
  const readBack = studioReadBackOf(publishing, gate.state);
  /** The engine's machine words, asked once while the server is up
   * (rpg-project#1015); none draws the machines in their ids. */
  const machineWords = useMachineWords({ enabled: gate.state === 'live' });
  const itemWords = useItemWords({ enabled: gate.state === 'live' });
  const statusWords = useStatusWords({ enabled: gate.state === 'live' });
  const placesView = usePlacesView(session, readBack);
  /** A way pointer on a record's or a secret's entry opens the join its way
   * goes through, as Places selects it (rpg-project#973). The pointer names
   * the way; the way's own statement names its join. */
  const [pendingJoin, setPendingJoin] = useState<string | null>(null);
  /** A pointer whose way Places does not hold (no read-back yet, or a
   * stale one) has no opener: it renders as text. */
  const wayOpener = (wayId: string): (() => void) | null => {
    const join = placesView.places?.joins.find((candidate) =>
      candidate.ways.some((way) => way.statement.about?.id === wayId)
    );
    if (!join) return null;
    return () => {
      changeHome('build');
      setSidebarOpen(true);
      setPendingJoin(join.id);
      queueReveal({ kind: 'join', id: join.id });
    };
  };
  // The join is selected once Build is the home, where the map's selection
  // can be cleared for it.
  const { selectJoin } = placesView;
  useEffect(() => {
    if (pendingJoin === null || home !== 'build') return;
    setPendingJoin(null);
    selectJoin(pendingJoin);
  }, [pendingJoin, home, selectJoin]);
  useEffect(() => {
    if (seededFor.current === draftId) return;
    seededFor.current = draftId;
    setPublishKey(
      fileKey?.roomId === draftId
        ? fileKey.key
        : remembered?.roomId === draftId
          ? remembered.key
          : defaultDraftKey(session.document)
    );
    // Seeded once per draft id; later name edits never rename the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);
  const adoptFileKey = (next: DraftFileKey): void => {
    setFileKey(next);
    setPublishKey(next.key);
    // A different file is not the file this draft saved: forget the save.
    clearPublication(storage);
    setRemembered(null);
  };
  /** Every successful save is remembered for the draft, once: the hook
   * hands each save a new `savedFor`, so a forget (an import) is never
   * undone by the save it forgot. */
  const { saver: publishSaver, savedFor } = publishing;
  const rememberedSave = useRef(savedFor);
  useEffect(() => {
    if (savedFor === rememberedSave.current) return;
    rememberedSave.current = savedFor;
    if (publishSaver.status !== 'saved' || !savedFor) return;
    const record = { roomId: savedFor.roomId, key: savedFor.key };
    writePublication(storage, record);
    setRemembered(record);
    // A successful copy is now this draft's saved destination. Abandoned
    // proposals are restored by changeSiteOperation instead.
    if (siteOperation === 'copy') {
      setCopyOrigin(null);
      setSiteOperation('save');
    }
  }, [publishSaver.status, savedFor, storage, siteOperation]);
  /** Open from the server (R24, S7): the world's encounters and the
   * references, listed only while the panel is open and the server accepts
   * authoring. */
  const library = useDungeonLibrary({
    enabled:
      (siteOperation === 'world' ||
        siteOperation === 'references' ||
        siteOperation === 'copy') &&
      gate.state === 'live',
  });
  const changeSiteOperation = (next: SiteOperation | null): void => {
    if (publishing.busy || next === siteOperation) return;
    publishing.cancelOverwrite();
    if (siteOperation === 'copy' && copyOrigin) {
      setPublishKey(copyOrigin.returnKey);
      setCopyOrigin(null);
    }
    if (next === 'copy') {
      setCopyOrigin({
        sourceKey: rememberedKey ?? publishing.key.trim(),
        returnKey: publishing.key.trim(),
      });
      setPublishKey(
        freshKeyFor(
          session.document,
          new Set([
            ...library.taken,
            publishing.key.trim(),
            ...(rememberedKey ? [rememberedKey] : []),
          ])
        )
      );
    }
    setSiteOperation(next);
  };
  /** Opening is the import. One's own file seeds its key as saved, so the
   * next Save and Play does not ask (R16); another member's file or a
   * reference is a copy: a fresh key and no remembered save. */
  const openFile = ({ read, key, source }: OpenedFile): void => {
    if (!replaceDocument(read.draft, read.scope)) return;
    const roomId = read.draft.id;
    setSiteOperation('save');
    if (source === 'mine') {
      const record = { roomId, key };
      setFileKey(record);
      setPublishKey(key);
      writePublication(storage, record);
      setRemembered(record);
      return;
    }
    const fresh = freshKeyFor(
      { draft: read.draft, scope: read.scope },
      library.taken
    );
    setFileKey({ key: fresh, roomId });
    setPublishKey(fresh);
    clearPublication(storage);
    setRemembered(null);
  };
  /** The memory follows a rename of the remembered key, and the key field
   * follows a rename of its key (S7-Q7). */
  const renamedOnServer = (from: string, to: string): void => {
    if (remembered?.key === from) {
      const record = { roomId: remembered.roomId, key: to };
      writePublication(storage, record);
      setRemembered(record);
    }
    if (fileKey?.key === from) setFileKey({ ...fileKey, key: to });
    if (publishing.key.trim() === from) setPublishKey(to);
  };
  /** A delete of the remembered key forgets it; the key field stays. */
  const deletedOnServer = (key: string): void => {
    if (remembered?.key !== key) return;
    clearPublication(storage);
    setRemembered(null);
  };
  const jumps = refusalJumps(
    currentRefusals(publishing, gate.state),
    session.document
  );
  /** The header's list of the current refusals is open (R34). */
  const [refusalsOpen, setRefusalsOpen] = useState(false);
  /** The header counts a refused KEY too (R34), in the server's words; the
   * Save panel shows that sentence at the key field instead of its list
   * (R16), so it joins the header's list only. */
  const keyRefusal = keyRefusalOf(publishing);
  const headerJumps: RefusalJump[] = keyRefusal
    ? [{ path: '', message: keyRefusal, target: { kind: 'key' } }, ...jumps]
    : jumps;
  /** What the header shows: the last settled refusals while a check is out. */
  const shownRefusals = useSettledRefusals(
    headerJumps,
    publishing.preview.status === 'validating',
    draftId
  );
  // At zero the list closes, so it never reopens on its own.
  if (refusalsOpen && shownRefusals.length === 0) setRefusalsOpen(false);
  const refusalCountRef = useRef<HTMLButtonElement>(null);
  const closeRefusals = (): void => {
    setRefusalsOpen(false);
    refusalCountRef.current?.focus();
  };
  /** A key jump asks the Save panel to focus the key field; a new nonce is
   * a new jump, consumed once. */
  const [keyFocus, setKeyFocus] = useState(0);
  const rowRefusals = useMemo(
    () => ({
      refusals: shownRefusals.map(({ path, message }) => ({ path, message })),
    }),
    // The list is rebuilt every render; its words are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(shownRefusals.map((j) => [j.path, j.message]))]
  );
  /** PICK ON MAP (rpg-project#720). A row under Encounter asks for a cell or
   * a route; Build opens on the Layout armed for it, each click is a
   * waypoint, and Done writes the route back through the row as one edit and
   * returns to the section the row is in. */
  const [routePick, setRoutePick] = useState<{
    request: RoutePickRequest;
    waypoints: AnswerWaypointShape[];
    section: EncounterSectionKey;
    /** Where the pick was asked from: an Encounter section returns there; a
     * Build inspector (a post's cells, rpg-project#975 D) reopens it. */
    from: 'encounter' | 'build';
    /** The Encounter-side inspector was open when the pick was asked. */
    fromPanel: boolean;
    /** The Build view it was asked from, returned to when it ends. */
    fromView: EncounterStudioView;
    document: unknown;
  } | null>(null);
  const routePicking: RoutePicking = {
    arm: (request) => {
      const section = encounterSection;
      const from = home === 'build' ? 'build' : 'encounter';
      const fromPanel = encounterInspector;
      changeHome('build');
      if (view !== 'layout') switchView('layout');
      setSidebarOpen(false);
      setRoutePick({
        request,
        waypoints: [...request.route],
        section,
        from,
        fromPanel,
        fromView: view,
        document: session.document,
      });
    },
  };
  const finishPick = (
    commit: boolean,
    waypoints = routePick?.waypoints ?? []
  ): void => {
    const pick = routePick;
    setRoutePick(null);
    if (!pick) return;
    if (commit) pick.request.onDone(waypoints);
    // Back where it was asked, the thing it was for is landed on and marked
    // (rpg-project#975 C review).
    const revealed = pick.request.revealPath
      ? keyOfPath(pick.request.revealPath, session.document)
      : null;
    if (revealed) queueReveal(revealed);
    if (pick.from === 'build') {
      setSidebarOpen(true);
      if (pick.fromView !== 'layout') switchView(pick.fromView);
      return;
    }
    changeHome('encounter');
    setEncounterSection(pick.section);
    if (pick.fromPanel) setEncounterInspector(true);
  };
  const pickCell = (cell: { q: number; r: number }): void => {
    if (!routePick) return;
    if (routePick.request.mode === 'cell')
      return finishPick(true, [{ q: cell.q, r: cell.r }]);
    // A set of cells (rpg-project#975 C): a click adds a cell, or takes it
    // away again.
    if (routePick.request.mode === 'cells')
      return setRoutePick({
        ...routePick,
        waypoints: pickedCells(routePick.waypoints, cell, (c) =>
          cellOwners(session.document.draft).has(`${c.q},${c.r}`)
        ),
      });
    setRoutePick({
      ...routePick,
      waypoints: appendWaypoint(routePick.waypoints, cell),
    });
  };
  const picking = routePick !== null && home === 'build' && view === 'layout';
  // Leaving the Layout any other way cancels the pick, as every armed
  // gesture is retired by a view switch.
  // So does any change to the document under it — a keyboard Undo among
  // them — since the row the pick answers may no longer be the row it was.
  useEffect(() => {
    if (
      routePick &&
      (!(home === 'build' && view === 'layout') ||
        routePick.document !== session.document)
    ) {
      setRoutePick(null);
      // A pick asked from Build's inspector (rpg-project#975 D) reopens it
      // however it ends — a keyboard Undo mid-pick among them.
      if (routePick.from === 'build') setSidebarOpen(true);
    }
  }, [routePick, home, view, session.document]);
  const finishPickRef = useRef(finishPick);
  finishPickRef.current = finishPick;
  useEffect(() => {
    if (!picking) return;
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') finishPickRef.current(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [picking]);
  const copyKeyRefused =
    siteOperation === 'copy' && copyOrigin?.sourceKey === publishing.key.trim();
  const pressPlay = (): void => {
    if (copyKeyRefused) return;
    watchIntent.current = false;
    if (siteOperation !== 'copy') setSiteOperation('save');
    void publishing.saveAndPlay();
  };
  const watchReason = watchUnavailableReason();
  /** Ending a watch leaves its run (rpg-project#1008): the character is
   * seated in it until it does, and a later launch would be refused. */
  const watchLeave = useWatchLeave();
  /** Runs this studio left: a seat read before the leave is no longer
   * offered for abandoning. */
  const [freed, setFreed] = useState<ReadonlySet<string>>(() => new Set());
  const endWatch = (): void => {
    if (watch) setFreed((was) => new Set(was).add(watch.session));
    setWatch(null);
    watchLeave.clearRefusal();
    if (watch) onWatchEnded?.(watch);
  };
  /** Leaves the watched run, then stops watching. False when the leave was
   * refused: the refusal is shown and the watch stays until the operator
   * stops anyway. */
  const stopWatching = async (): Promise<boolean> => {
    if (!watch) return true;
    if (!(await watchLeave.leaveRun(watch))) return false;
    endWatch();
    return true;
  };
  /** The character's seat elsewhere, the lobby flow's own notice: read on
   * mount and learnt from a refused watch launch. The watched run's own
   * seat, and a run this studio already left, are not "another run". */
  const seated = useSeatedElsewhere(playCharacter);
  const seatElsewhere =
    seated.seat !== null &&
    seated.seat.session !== watch?.session &&
    (seated.seat.refused || !freed.has(seated.seat.session))
      ? seated.seat
      : null;
  const seatHolder = useGetCharacter(seatElsewhere?.character ?? '');
  /** The one automatic relaunch after Abandon run freed the seat: a second
   * refusal shows as the launch's own error, never offered again. */
  const relaunched = useRef(false);
  const launchWatch = (): void => {
    if (siteOperation !== 'copy') setSiteOperation('save');
    watchIntent.current = true;
    void publishing.saveAndPlay();
  };
  const pressWatch = async (): Promise<void> => {
    if (copyKeyRefused || watchReason || seatElsewhere) return;
    // A second watch leaves the first run before starting the next.
    if (watch && !(await stopWatching())) return;
    relaunched.current = false;
    launchWatch();
  };
  const launchFailure = publishing.launch.failure;
  useEffect(() => {
    if (!launchFailure || !watchIntent.current) return;
    watchIntent.current = false;
    if (relaunched.current) {
      relaunched.current = false;
      return;
    }
    void seated.noteRefusal(launchFailure);
    // A new failure only; the seat hook's callbacks are stable per character.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchFailure]);
  enterWatch.current = (run) => {
    relaunched.current = false;
    closeSavedRun.current();
    const started = { ...run, room: session.document.draft.id };
    setWatch(started);
    onWatchStarted?.(started);
    setSiteOperation(null);
    if (home === 'encounter') changeHome('build');
    if (view !== 'layout') switchView('layout');
  };
  const run = useRunWatch(watch, session.document.draft);
  /** A watch that starts closes an open saved run. */
  const closeSavedRun = useRef<() => void>(() => {});
  /** One step from the Layout (rpg-project#1006): offered at the live step
   * only, from the seat's cell as the record last put it. */
  const studioStep = useStudioStep(watch, run.view.steps.length);
  const layoutSteps = layoutStepsOf(watch, run, studioStep);
  /** The watch panel's width the viewer chose (null: the default), kept
   * in the browser as a per-viewer convenience. */
  const [watchWidth, setWatchWidth] = useState<number | null>(() =>
    readWatchWidth(browserStorage())
  );
  const resizeWatch = (next: number | null): void => {
    setWatchWidth(next);
    if (next !== null) writeWatchWidth(browserStorage(), next);
    else {
      try {
        browserStorage()?.setItem(WATCH_WIDTH_STORAGE_KEY, '');
      } catch {
        // The store refused: the default still holds for this visit.
      }
    }
  };
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(session.document.draft.name);
  const [renameError, setRenameError] = useState<string | null>(null);
  useEffect(() => {
    setName(session.document.draft.name);
    setRenameError(null);
  }, [session.document]);
  const switchView = (next: EncounterStudioView): void => {
    if (next === view) return;
    if (session.doorEditing.active) session.doorEditing.setActive(false);
    if (layoutTool === 'door') onLayoutToolChange('select');
    session.cancelTransients();
    setRenaming(false);
    // Layout unmounts. Keep its live frame, not the jump it already applied.
    // A new jump made in 3D must still reach the next Layout mount.
    if (view === 'layout') setFrameTarget(undefined);
    onViewChange(next);
  };
  const spatial = home !== 'encounter';
  /** The Encounter-side panel shows a placed creature or prop only: with
   * nothing placed selected it closes rather than show the room view. */
  const encounterPanel =
    encounterInspector &&
    (session.arrange?.kind === 'actor' || session.arrange?.kind === 'scene');
  const panelOpen = spatial ? inspectorOpen : encounterPanel;
  // Once per studio session: the first visit to 3D mounts the viewport.
  const [visited3d, setVisited3d] = useState(view === '3d');
  useEffect(() => {
    if (view === '3d') setVisited3d(true);
  }, [view]);
  const inspection = studioInspectionOf(
    session.arrange,
    session.document.draft.scene
  );
  const placementNames = useMemo(
    () => documentPlacementNames(session.document),
    [session.document]
  );
  /** The watched seat by its character's name, the creatures by theirs
   * (the placements' display names); an id only when there is none. */
  const seatCharacter = useGetCharacter(watch?.member ?? '');
  const seatName = seatCharacter.data?.name;
  const watchNames = useMemo(() => {
    const names = new Map(placementNames);
    if (watch && seatName) names.set(watch.member, seatName);
    return names;
  }, [placementNames, watch, seatName]);
  /** Save this run (rpg-project#1013): the whole record and the draft's
   * snapshot, as one file. */
  const watchSave = useWatchSave({
    watch,
    lastBeat: run.feed.rows[run.feed.rows.length - 1]?.id ?? '',
    seatName,
    draft: session.document.draft,
    names: placementNames,
    readBack: readBack.readBack,
    dungeonKey: publishing.key,
  });
  /** Open a saved run (rpg-project#1013): read-only, through the watch's
   * own fold, drawn from the file's snapshot. While one is open the map,
   * the panel and the timeline show it instead of a watch. */
  /** The open encounter as the studio's own check last answered it
   * (rpg-project#1017): its key and the server's content hash of its text,
   * which a run's `scene_content` is compared with. No call of its own. */
  const previewHash =
    publishing.preview.status === 'errors'
      ? null
      : (publishing.preview.contentHash ?? null);
  /** While a check is in flight the hash held is the previous text's: it
   * is not compared until the current text's answer arrives. */
  const previewChecking = publishing.preview.status === 'validating';
  const openEncounter = useMemo(
    () => ({
      key: publishing.key.trim(),
      contentHash: previewHash,
      checking: previewChecking,
    }),
    [publishing.key, previewHash, previewChecking]
  );
  const openUnreachable = publishing.preview.status === 'unreachable';
  const watchIdentity = useWatchIdentity({
    rows: run.feed.rows,
    session: watch ? `${watch.session}/${watch.member}` : '',
    watching: watch !== null,
    open: openEncounter,
    openUnreachable,
  });
  const savedRun = useSavedRunReplay({
    draft: session.document.draft,
    dungeonKey: publishing.key,
    names: watchNames,
    readBack: readBack.readBack,
    open: openEncounter,
    openUnreachable,
  });
  const replaying = savedRun.watch !== null && watch === null;
  const shownWatch = replaying ? savedRun.watch : watch;
  const followed = useFollowGuard(savedRun);
  const shownRun = replaying ? followed.run : run;
  const shownNames = replaying ? savedRun.names : watchNames;
  const savedRunInput = useRef<HTMLInputElement>(null);
  /** Where the studio was before a saved run opened: Close goes back. */
  const beforeReplay = useRef<{
    home: StudioHome;
    view: EncounterStudioView;
    siteOperation: typeof siteOperation;
    sidebarOpen: boolean;
  } | null>(null);
  /** A watch that starts takes the canvas; nothing to go back to. */
  closeSavedRun.current = () => {
    beforeReplay.current = null;
    savedRun.close();
  };
  const closeReplay = (): void => {
    const before = beforeReplay.current;
    beforeReplay.current = null;
    savedRun.close();
    if (!before) return;
    if (before.home !== home) changeHome(before.home);
    if (before.view !== view) switchView(before.view);
    setSiteOperation(before.siteOperation);
    setSidebarOpen(before.sidebarOpen);
  };
  const replayPanel = savedRun.panel && {
    ...savedRun.panel,
    onClose: closeReplay,
  };
  /** What each member said in the shown step: the speech marks. */
  const saidThisStep = useMemo(
    () =>
      saidInStep(shownRun.feed.rows, shownRun.from, shownRun.upTo, shownNames),
    [shownRun.feed.rows, shownRun.from, shownRun.upTo, shownNames]
  );
  /** A refusal's noun, in words, for its jump button. */
  const refusalNounName = (target: RefusalTarget): string => {
    switch (target.kind) {
      case 'creature':
        return placementNames.get(target.id) ?? target.id;
      case 'prop':
        return (
          session.document.draft.scene.items.find(
            (item) => item.id === target.id
          )?.label || target.id
        );
      case 'door':
        return `Door ${target.target.doorId}`;
      case 'hex':
        return `Hex ${target.cell.q}, ${target.cell.r}`;
      case 'region':
        return (
          session.document.draft.room.regions.find(
            (region) => region.id === target.id
          )?.name || target.id
        );
      case 'castMember':
        return castMemberOf(session.document, target.ref)?.name ?? target.ref;
      case 'home':
        return target.id
          ? `${sectionLabel(target.section)} · ${target.id}`
          : sectionLabel(target.section);
      case 'ending':
        return `Ending ${target.id}`;
      case 'key':
        return 'File key';
    }
  };
  /** A refusal lands at the thing (R17): a placed thing, door, hex or cast
   * member is selected and its inspector opened on Build; a root policy
   * opens its Encounter section, an ending its own form. */
  /** A jump lands on the item (rpg-project#983): after the selection or
   * section below, the item its path names — the line, the row, the post,
   * the faction — is revealed. A path names a place inside the thing; a
   * target with no path is revealed as the thing itself. */
  const jumpTo = (target: RefusalTarget, path?: string): void => {
    const key =
      (path ? keyOfPath(path, session.document) : null) ?? keyOfTarget(target);
    if (key) queueReveal(key);
    const inspect = (selected: boolean): void => {
      if (!selected) return;
      if (
        home === 'encounter' &&
        (target.kind === 'creature' || target.kind === 'prop')
      ) {
        setEncounterInspector(true);
        showSection('inspector');
        return;
      }
      changeHome('build');
      showSection('inspector');
    };
    switch (target.kind) {
      case 'creature': {
        // The map shows what the jump selected: the Layout centres on it.
        const monster = session.document.draft.room.monsterDeclarations.find(
          (entry) => entry.id === target.id
        );
        if (monster && view === 'layout')
          onFrameChange({
            ...frame,
            center: layoutCellCenter(monster.startingCell.location),
          });
        return inspect(session.creatures.select(target.id));
      }
      case 'prop': {
        const item = session.document.draft.scene.items.find(
          (entry) => entry.id === target.id
        );
        if (item && view === 'layout')
          onFrameChange({
            ...frame,
            center: { x: item.transform.x, z: item.transform.z },
          });
        return inspect(session.selectScene([target.id]));
      }
      case 'door':
        return inspect(session.doorEditing.select(target.target));
      case 'hex':
        return inspect(session.selectHex(target.cell));
      case 'region':
        return inspect(session.selectRegion(target.id));
      case 'castMember':
        return inspect(session.cast.select(target.ref));
      case 'home':
        changeHome('encounter');
        setEncounterSection(target.section);
        if (target.section === 'behaviours' && target.id)
          setFocusRoutine(target.id);
        if (target.section === 'items' && target.id) setFocusItem(target.id);
        if (target.section === 'statuses' && target.id)
          setFocusStatus(target.id);
        // A row (`target.row`) is landed on by the reveal above, which opens
        // it on the way (rpg-project#983).
        return;
      case 'ending':
        // The reveal above lands on the ending, which opens its form.
        changeHome('encounter');
        setEncounterSection('endings');
        return;
      case 'key':
        changeSiteOperation('save');
        setKeyFocus((was) => was + 1);
        return;
    }
  };
  const armedConcealment = session.concealments.armedId;
  /** While a concealment is armed, a Layout click on a hex, prop, door or
   * wall toggles membership instead of selecting it (rpg-project#578). */
  const pickMember = armedConcealment !== null;
  /** The Layout answers an armed party start or creature move through the
   * session's any-view intents, so one gesture works on both maps. The 3D
   * viewport callbacks stay fenced to the 3D presentation. */
  const placeOnLayout = (cell: RoomHexCell): boolean => {
    const authoring = session.viewportProps.roomAuthoring;
    if (!authoring) return false;
    if (authoring.tool === 'start') {
      session.placePartyStartAt(cell);
      return true;
    }
    if (authoring.tool !== 'move') return false;
    if (session.arrange?.kind === 'actor') {
      session.commitArrange({
        kind: 'actor-start',
        target: { kind: 'actor', id: session.arrange.target.id },
        location: cell,
      });
      session.setPropTool('select');
      return true;
    }
    if (session.arrange?.kind === 'start') {
      session.commitArrange({
        kind: 'start-position',
        target: { kind: 'start' },
        location: cell,
      });
      session.setPropTool('select');
      return true;
    }
    return false;
  };
  const layoutWallEditing: StudioWallEditing = pickMember
    ? {
        ...session.wallEditing,
        select: (id) => {
          if (id !== null) session.concealments.pick({ kind: 'prop', id });
          return false;
        },
      }
    : session.wallEditing;
  const layoutDoorEditing: StudioDoorEditing = pickMember
    ? {
        ...session.doorEditing,
        select: (target) => {
          if (target !== null)
            session.concealments.pick({ kind: 'prop', id: target.doorId });
          return false;
        },
      }
    : session.doorEditing;
  const concealedCells = armedConcealment
    ? session.document.scope.concealments?.[armedConcealment]?.cells
    : undefined;
  const placedEditing: LayoutPlacedEditing = pickMember
    ? {
        selected: { kind: 'nothing' },
        names: placementNames,
        selectCreature: () => false,
        selectProp: (id) =>
          void session.concealments.pick({ kind: 'prop', id }),
        selectPartyStart: () => false,
      }
    : {
        selected: inspection.selection,
        picked: inspection.pick ?? undefined,
        names: placementNames,
        selectCreature: (id) => session.creatures.select(id),
        selectProp: (id, extend) => {
          const current = session.viewportProps.selectedIds;
          session.selectScene(
            extend ? (current.includes(id) ? current : [...current, id]) : [id]
          );
        },
        selectPartyStart: () => session.selectPartyStart(),
      };
  const armedTool =
    home !== 'build' ? null : session.doorEditing.active ||
      (session.doorEditing.selectedTarget &&
        ['select', 'move'].includes(
          session.viewportProps.roomAuthoring?.tool ?? 'select'
        )) ? (
      <StudioDoorControls editing={session.doorEditing} onExit={exitDoor} />
    ) : view !== 'layout' ? null : layoutTool === 'wall' ? (
      <StudioWallControls
        session={session}
        onDismiss={() => setSidebarOpen(false)}
        onExitWallTool={exitWall}
      />
    ) : layoutTool === 'door' ? (
      <StudioDoorControls editing={session.doorEditing} onExit={exitDoor} />
    ) : layoutTool === 'label' ? (
      labels.controls
    ) : null;

  // The engine's refusals reach every row in the workspace, Factions and the
  // inspector included, not only Tables and Bundles (R34).
  const surface = (
    <section
      className="encounter-studio"
      aria-label="Encounter Studio workspace"
      data-home={home}
      data-inspector={
        !panelOpen
          ? undefined
          : inspectorDocks(workspaceWidth, panelView)
            ? 'docked'
            : 'overlay'
      }
      style={
        { '--es-inspector-width': `${inspectorShown}px` } as React.CSSProperties
      }
    >
      <header className="es-header">
        {onBack && (
          <button
            type="button"
            disabled={session.publishing.busy}
            title={session.publishing.busy ? PUBLISH_RUNNING_TITLE : undefined}
            onClick={() => setConfirmLeave(true)}
          >
            Back
          </button>
        )}
        <div className="es-title">
          <h1>Encounter Studio</h1>
          {renaming ? (
            <form
              aria-label="Rename encounter"
              className="es-buttons"
              onSubmit={(event) => {
                event.preventDefault();
                if (session.renameDocument(name)) setRenaming(false);
                else
                  setRenameError(
                    'Rename refused. Use a nonblank name of at most 120 characters; review the document notice.'
                  );
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  setRenaming(false);
                }
              }}
            >
              <input
                aria-label="Encounter name"
                value={name}
                maxLength={120}
                autoFocus
                onChange={(event) => setName(event.target.value)}
              />
              <button type="submit">Apply encounter name</button>
              <button type="button" onClick={() => setRenaming(false)}>
                Cancel rename
              </button>
              {renameError && <span role="alert">{renameError}</span>}
            </form>
          ) : (
            <button
              type="button"
              aria-label={`Rename encounter ${session.document.draft.name}`}
              onClick={() => {
                setName(session.document.draft.name);
                setRenameError(null);
                setRenaming(true);
              }}
            >
              {session.document.draft.name}
            </button>
          )}
        </div>
        <nav className="es-buttons" aria-label="Studio home">
          {(['build', 'encounter'] as const).map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={home === value}
              onClick={() => changeHome(value)}
            >
              {value[0].toUpperCase() + value.slice(1)}
            </button>
          ))}
        </nav>
        <nav className="es-buttons" aria-label="Studio view" hidden={!spatial}>
          <button
            type="button"
            aria-pressed={view === 'layout'}
            onClick={() => switchView('layout')}
          >
            Layout
          </button>
          <button
            type="button"
            aria-pressed={view === '3d'}
            onClick={() => switchView('3d')}
          >
            3D
          </button>
        </nav>
        <StudioRefusalCount
          ref={refusalCountRef}
          count={shownRefusals.length}
          open={refusalsOpen}
          onPress={() => setRefusalsOpen((open) => !open)}
        />
        <div className="es-save">
          <span className="es-local-state">
            <span className="es-local">BROWSER RECOVERY</span>
            <span role="status">{session.saveStatus}</span>
          </span>
          <button
            type="button"
            aria-expanded={siteOperation !== null}
            aria-controls="studio-site"
            disabled={publishing.busy}
            onClick={() =>
              changeSiteOperation(siteOperation === null ? 'save' : null)
            }
          >
            Site
          </button>
          <StudioPlayButton
            publishing={publishing}
            gate={gate}
            characterId={playCharacter}
            roomId={draftId}
            panelOpen={siteOperation !== null}
            disabledReason={
              copyKeyRefused
                ? 'Choose a different key for the copy.'
                : undefined
            }
            onPress={pressPlay}
          />
          <button
            type="button"
            disabled={
              watchReason !== null ||
              playUnavailableReason(gate.state, playCharacter) !== null ||
              copyKeyRefused ||
              publishing.busy ||
              watchLeave.leaving ||
              seatElsewhere !== null
            }
            title={
              watchReason ??
              (seatElsewhere
                ? 'Abandon the other run first'
                : 'Start a run of this encounter and watch it on the Layout')
            }
            aria-describedby={watchReason ? 'studio-watch-reason' : undefined}
            aria-pressed={watch !== null}
            onClick={() => void pressWatch()}
          >
            Watch a run
          </button>
          {watchReason && (
            <span id="studio-watch-reason" className="es-help">
              {watchReason}
            </span>
          )}
          <button
            type="button"
            disabled={watch !== null}
            title={
              watch
                ? 'Stop watching first'
                : 'Open a run saved from the watch, and walk it on the Layout'
            }
            onClick={() => savedRunInput.current?.click()}
          >
            Open a saved run
          </button>
          <input
            ref={savedRunInput}
            type="file"
            accept=".jsonl,.json,.ndjson,text/plain,application/json"
            hidden
            data-testid="studio-open-saved-run"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!file) return;
              const before = beforeReplay.current ?? {
                home,
                view,
                siteOperation,
                sidebarOpen,
              };
              void savedRun.open(file).then((opened) => {
                if (!opened) return;
                beforeReplay.current = before;
                setSiteOperation(null);
                if (home === 'encounter') changeHome('build');
                if (view !== 'layout') switchView('layout');
              });
            }}
          />
          {savedRun.error && (
            <span role="alert" className="es-warning">
              {savedRun.error}
            </span>
          )}
        </div>
      </header>
      {seatElsewhere && (
        <div className="es-seat-notice">
          <SeatNotice
            seated={seated}
            name={seatHolder.data?.name}
            onAbandoned={(afterRefusal) => {
              setFreed((was) => new Set(was).add(seatElsewhere.session));
              if (!afterRefusal) return;
              relaunched.current = true;
              launchWatch();
            }}
          />
        </div>
      )}
      {session.autosaveBlocked && (
        <p className="es-warning" role="alert">
          Autosave is paused. The displayed draft is in memory. “Replace
          unreadable local draft” overwrites the unreadable stored data with
          this draft.
        </p>
      )}
      {refusalsOpen && shownRefusals.length > 0 && (
        <section
          id="studio-refusals"
          className="es-refusals-panel"
          role="group"
          aria-label="Current refusals"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            closeRefusals();
          }}
        >
          <p className="es-help">
            The engine refuses this draft. Each refusal opens the thing to fix.
          </p>
          <RefusalList
            jumps={shownRefusals}
            nameOf={refusalNounName}
            placeOf={(path) => placeName(path, session.document)}
            onJump={(target, path) => {
              setRefusalsOpen(false);
              jumpTo(target, path);
            }}
          />
          <button type="button" onClick={closeRefusals}>
            Close refusals
          </button>
        </section>
      )}
      {siteOperation !== null && (
        <StudioSitePanel
          name={session.document.draft.name}
          status={publishStatusText(publishing, draftId)}
          operation={siteOperation}
          busy={publishing.busy}
          onOperation={changeSiteOperation}
          onClose={() => changeSiteOperation(null)}
          recovery={
            <button type="button" onClick={session.saveLocalDraft}>
              {session.autosaveBlocked
                ? 'Replace unreadable local draft'
                : 'Save browser recovery'}
            </button>
          }
        >
          {(siteOperation === 'world' || siteOperation === 'references') && (
            <StudioOpen
              key={siteOperation}
              source={siteOperation}
              library={library}
              gate={gate.state}
              publishing={session.publishing.busy}
              onOpen={openFile}
              onRenamed={renamedOnServer}
              onDeleted={deletedOnServer}
            />
          )}
          {(siteOperation === 'import' || siteOperation === 'download') && (
            <StudioDraftFile
              key={siteOperation}
              mode={siteOperation === 'import' ? 'import' : 'export'}
              session={replacingSession}
              draftKey={publishing.key}
              onKeyChange={publishing.setKey}
              onFileKey={adoptFileKey}
            />
          )}
          {(siteOperation === 'save' || siteOperation === 'copy') && (
            <StudioPublish
              copy={siteOperation === 'copy'}
              copySourceKey={
                siteOperation === 'copy' ? copyOrigin?.sourceKey : null
              }
              publishing={publishing}
              gate={gate}
              characterId={playCharacter}
              launchErrorShownElsewhere={seatElsewhere?.refused === true}
              jumps={jumps}
              focusKey={keyFocus}
              onKeyFocused={() => setKeyFocus(0)}
              nameOf={refusalNounName}
              placeOf={(path) => placeName(path, session.document)}
              onJump={(target, path) => {
                changeSiteOperation(null);
                jumpTo(target, path);
              }}
            />
          )}
        </StudioSitePanel>
      )}
      {session.notice !== null && (
        <div className="es-warning" role="alert">
          <span>{session.notice}</span>
          <button type="button" onClick={session.dismissNotice}>
            Dismiss notice
          </button>
        </div>
      )}
      {confirmLeave && (
        <div
          className="es-warning"
          role="alertdialog"
          aria-label="Confirm leaving Encounter Studio"
        >
          <span>
            Leave Encounter Studio? Only successfully saved local drafts are
            kept. Changes still in memory and unfinished gestures may be lost.
            {watch && ' Leaving also leaves the run you are watching.'}
          </span>
          {watch && watchLeave.refusal && (
            <span role="alert">{watchLeave.refusal}</span>
          )}
          <span className="es-buttons">
            <button
              type="button"
              disabled={watchLeave.leaving}
              onClick={() => {
                const leaveStudio = (): void => {
                  session.cancelTransients();
                  onBack?.();
                };
                if (!watch) {
                  leaveStudio();
                  return;
                }
                void stopWatching().then((left) => {
                  if (left) leaveStudio();
                });
              }}
            >
              Leave Encounter Studio
            </button>
            {watch && watchLeave.refusal && (
              <button
                type="button"
                onClick={() => {
                  endWatch();
                  session.cancelTransients();
                  onBack?.();
                }}
              >
                Leave anyway, the run stays open
              </button>
            )}
            <button type="button" onClick={() => setConfirmLeave(false)}>
              Keep editing
            </button>
          </span>
        </div>
      )}
      <div className="es-tools-container">
        <div
          className="es-toolbar"
          role="toolbar"
          aria-label="Studio editing tools"
        >
          {session.propTool === 'move' && session.arrange?.kind === 'actor' && (
            <div className="es-buttons" role="status">
              <strong>
                Moving {session.arrange.mapName ?? session.arrange.monster.id} ·
                click the destination hex
              </strong>
              <button
                type="button"
                onClick={() => session.setPropTool('select')}
              >
                Cancel creature move
              </button>
            </div>
          )}
          {home === 'build' &&
            session.viewportProps.roomAuthoring?.tool === 'start' && (
              <div className="es-buttons" role="status">
                <strong>Placing party start · click the floor</strong>
                <button
                  type="button"
                  onClick={() => session.setPropTool('select')}
                >
                  Cancel party start
                </button>
              </div>
            )}
          {home === 'build' && armedConcealment && (
            <div className="es-buttons" role="status">
              <strong>
                Adding members to {armedConcealment} · click hexes, props, doors
                and walls
              </strong>
              <button
                type="button"
                onClick={() => session.concealments.disarm()}
              >
                Done adding members
              </button>
            </div>
          )}
          {picking && routePick && (
            <div
              className="es-buttons es-route-pick"
              role="status"
              aria-label="Pick on map"
            >
              <strong>
                {routePick.request.mode === 'cell'
                  ? `Picking a cell for ${routePick.request.label} · click the cell to walk to`
                  : routePick.request.mode === 'cells'
                    ? `Picking cells for ${routePick.request.label} · click a cell to add or take it away · ${routePick.waypoints.length} ${routePick.waypoints.length === 1 ? 'cell' : 'cells'}`
                    : `Picking a route for ${routePick.request.label} · click cells in walking order · ${routePick.waypoints.length} ${routePick.waypoints.length === 1 ? 'waypoint' : 'waypoints'}`}
              </strong>
              {routePick.request.mode === 'route' && (
                <>
                  <button
                    type="button"
                    disabled={routePick.waypoints.length === 0}
                    onClick={() =>
                      setRoutePick({
                        ...routePick,
                        waypoints: routePick.waypoints.slice(0, -1),
                      })
                    }
                  >
                    Undo last waypoint
                  </button>
                  <button
                    type="button"
                    disabled={routePick.waypoints.length === 0}
                    onClick={() => finishPick(true)}
                  >
                    Done picking route
                  </button>
                </>
              )}
              {routePick.request.mode === 'cells' && (
                <button type="button" onClick={() => finishPick(true)}>
                  Done picking cells
                </button>
              )}
              <button type="button" onClick={() => finishPick(false)}>
                Cancel picking
              </button>
            </div>
          )}
          {session.creatures.placement && (
            <div className="es-buttons" role="status">
              <strong>
                Placing {session.creatures.placement.name} · click the map
              </strong>
              <button type="button" onClick={() => session.cancelTransients()}>
                Cancel creature placement
              </button>
            </div>
          )}
          {home === 'build' &&
            !(shownWatch && view === 'layout') &&
            (view === 'layout' ? (
              <div
                className="es-buttons"
                role="group"
                aria-label="Layout tools"
              >
                <button
                  type="button"
                  aria-pressed={layoutTool === 'select'}
                  onClick={() => {
                    if (session.doorEditing.active)
                      session.doorEditing.setActive(false);
                    labels.editing.onCancel();
                    changeTool('select');
                  }}
                >
                  Select
                </button>
                <div
                  className="es-buttons es-region-floor-tools"
                  role="group"
                  aria-label="Region floor"
                >
                  <span>Region floor</span>
                  {(
                    [
                      ['paint', 'Add floor'],
                      ['erase', 'Remove floor'],
                      ['rectangle', 'Floor rectangle'],
                    ] as const
                  ).map(([tool, label]) => (
                    <button
                      type="button"
                      key={tool}
                      aria-pressed={groundBrush === null && layoutTool === tool}
                      onClick={() => {
                        if (session.doorEditing.active)
                          session.doorEditing.setActive(false);
                        labels.editing.onCancel();
                        changeTool(tool);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {(
                  [
                    ['wall', 'Wall'],
                    ['door', 'Door'],
                    ['label', 'Note'],
                  ] as const
                ).map(([tool, label]) => (
                  <button
                    type="button"
                    key={tool}
                    aria-pressed={layoutTool === tool}
                    onClick={() => armTool(tool)}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={placesView.on}
                  onClick={placesView.toggle}
                >
                  Places
                </button>
              </div>
            ) : (
              <div className="es-buttons" role="group" aria-label="Prop tools">
                {(['select', 'move', 'rotate'] as const).map((tool) => (
                  <button
                    type="button"
                    key={tool}
                    aria-pressed={
                      !overviewWall &&
                      session.viewportProps.roomAuthoring?.tool === tool
                    }
                    onClick={() => {
                      if (overviewWall) changeTool('select');
                      session.setPropTool(tool);
                    }}
                  >
                    {tool[0].toUpperCase() + tool.slice(1)}
                  </button>
                ))}
              </div>
            ))}
          {home === 'build' && view === '3d' && (
            <button
              type="button"
              aria-pressed={overviewWall}
              onClick={() => (overviewWall ? exitWall() : armTool('wall'))}
            >
              Wall
            </button>
          )}
          {home === 'build' && view === '3d' && (
            <button
              type="button"
              aria-pressed={session.doorEditing.active}
              onClick={() => armTool('door')}
            >
              Door
            </button>
          )}
          {home === 'encounter' && <strong>Encounter configuration</strong>}
          {spatial && (
            <button
              type="button"
              aria-expanded={inspectorOpen}
              aria-controls="studio-sidebar"
              aria-keyshortcuts="N"
              onClick={toggleInspector}
            >
              Inspector (N)
            </button>
          )}
          <div
            className="es-buttons"
            role="group"
            aria-label="Document history"
          >
            <button
              type="button"
              // A pick holds its waypoints against the document as armed: no
              // history move while one is armed (rpg-project#720 review).
              disabled={!session.canUndo || routePick !== null}
              onClick={session.undo}
            >
              Undo
            </button>
            <button
              type="button"
              disabled={!session.canRedo || routePick !== null}
              onClick={session.redo}
            >
              Redo
            </button>
          </div>
          {home === 'build' && view === 'layout' && !shownWatch && (
            <div
              className="es-buttons es-ground-tools"
              role="group"
              aria-label="Ground appearance tools"
            >
              <label>
                Ground
                <select
                  aria-label="Ground paint appearance"
                  value={groundRef ?? ''}
                  onChange={(event) => {
                    const ref = event.target.value || null;
                    setGroundRef(ref);
                    if (ref) activateGround('paint');
                    else if (groundBrush) changeTool('select');
                  }}
                  disabled={groundCatalog.status !== 'ready'}
                >
                  <option value="">Choose ground…</option>
                  {groundCatalog.status === 'ready' &&
                    groundCatalog.catalog.styles.map((style) => (
                      <option key={style.ref} value={style.ref}>
                        {style.displayName}
                      </option>
                    ))}
                </select>
              </label>
              <button
                type="button"
                aria-pressed={groundBrush === 'paint'}
                disabled={
                  groundRef === null || groundCatalog.status !== 'ready'
                }
                onClick={() => activateGround('paint')}
              >
                Paint
              </button>
              <button
                type="button"
                aria-pressed={groundBrush === 'erase'}
                onClick={() => activateGround('erase')}
              >
                Erase
              </button>
              <span className="es-brush-status" aria-live="polite">
                {groundBrush === 'erase'
                  ? 'Restore room base'
                  : 'Existing floor only'}
              </span>
              {groundCatalog.status === 'ready' && groundCatalog.preview && (
                <span role="status">Candidate ground preview</span>
              )}
              {groundCatalog.status === 'error' && (
                <span role="status">{groundCatalog.message}</span>
              )}
            </div>
          )}
          {home === 'build' && view === '3d' && (
            <p className="es-help">
              {overviewWall
                ? 'Wall pieces · Drag a wall or fit a piece to an existing wall · Esc exits · Middle drag orbits · Shift-middle pans · Wheel zooms'
                : session.viewportProps.roomAuthoring?.tool === 'repeat'
                  ? 'Repeat active · Drag on floor to repeat pieces · Esc / right-click cancels'
                  : 'Drag assets onto ground or tabletop · Middle drag orbits · Shift-middle pans · Wheel zooms'}
            </p>
          )}
        </div>
        <div className="es-context-layer">
          <StudioSidebar
            open={panelOpen}
            section={section}
            onSectionChange={changeSection}
            onToggle={
              spatial ? toggleInspector : () => setEncounterInspector(false)
            }
            keyboardEnabled={spatial}
            compact={home === 'build' || encounterPanel}
            resize={
              <StudioInspectorResize
                width={inspectorShown}
                max={inspectorMax}
                onCommit={commitInspectorWidth}
              />
            }
          >
            {home === 'build' && placesView.selectedJoin && (
              <JoinInspector
                join={placesView.selectedJoin}
                document={session.document}
                current={placesView.current}
                onJump={jumpTo}
                onOpenFact={openFact}
                wayOpener={wayOpener}
              />
            )}
            {((home === 'build' && !placesView.selectedJoin) ||
              (home === 'encounter' && encounterPanel)) && (
              // A post's cells are picked on the map from here
              // (rpg-project#975 D).
              <RoutePickContext.Provider value={routePicking}>
                <StudioInspector
                  session={session}
                  inspection={inspection}
                  view={view}
                  layoutTool={layoutTool}
                  armedTool={armedTool}
                  onConfigure={openDefinitions}
                  onOpenFact={openFact}
                  wayOpener={wayOpener}
                  readBack={readBack}
                  onOpenJoin={placesView.selectJoin}
                  onJump={jumpTo}
                  onMoveCreature={moveSelectedCreature}
                  onFrameChange={onFrameChange}
                  onArmTool={armTool}
                  onPlacePartyStart={placePartyStart}
                  onOpenCastMember={(ref) =>
                    jumpTo({ kind: 'castMember', ref })
                  }
                  onOpenRegion={(regionId) => {
                    session.selectRegion(regionId);
                  }}
                  activeRegionId={activeRegionId}
                  onMakeActive={setActiveChoice}
                />
              </RoutePickContext.Provider>
            )}
          </StudioSidebar>
        </div>
      </div>
      <div className="es-work-area" ref={workAreaRef}>
        <div
          className="es-map-workspace"
          aria-hidden={!spatial}
          inert={!spatial}
          style={!spatial ? { visibility: 'hidden' } : undefined}
        >
          {view === 'layout' && (
            <div className="es-layout">
              {spatial && (
                <LayoutRoomList
                  draft={session.document.draft}
                  overview={overview}
                  selectedRegionId={selectedRegion?.id ?? null}
                  onSelect={(regionId, bounds) => {
                    if (!session.selectRegion(regionId)) return;
                    setSidebarOpen(true);
                    jumpToRoom(regionId, bounds);
                  }}
                  activeRegionId={activeRegionId}
                  onActivate={setActiveChoice}
                  onCreate={createRegion}
                  unappliedFinishes={unappliedFinishes}
                  onShowEntire={showEntire}
                >
                  <PlacesJoinList
                    view={placesView}
                    selectedRegionId={selectedRegion?.id ?? null}
                  />
                </LayoutRoomList>
              )}
              <div className="es-layout-main">
                <div
                  className={
                    shownWatch ? 'es-canvas es-canvas-watching' : 'es-canvas'
                  }
                  style={
                    shownWatch && watchWidth !== null
                      ? ({
                          '--es-watch-width': `${watchWidth}px`,
                        } as React.CSSProperties)
                      : undefined
                  }
                >
                  <LayoutViewport
                    draft={session.document.draft}
                    tool={shownWatch ? 'select' : layoutTool}
                    groundCatalog={groundCatalog}
                    groundBrush={groundBrush}
                    frame={frame}
                    onFrameChange={onFrameChange}
                    onCommit={commitStroke}
                    onRefuse={session.refuseEdit}
                    labelEditing={labels.editing}
                    documentContext={session.document}
                    wallEditing={layoutWallEditing}
                    doorEditing={layoutDoorEditing}
                    regionEditing={session.regionEditing}
                    overview={overview}
                    selectedRegion={selectedRegion}
                    onSelectRegion={(id) => {
                      if (!session.selectRegion(id)) return;
                      setSidebarOpen(true);
                      // A map click keeps Layout where the author clicked.
                      const size = overview.sizes.get(id);
                      const bounds = size && cellsBounds(size.cells);
                      if (bounds) setCameraFrame({ regionId: id, bounds });
                    }}
                    patternStart={
                      session.regionEditing.finishes?.projection.regions.find(
                        (r) => r.id === selectedRegion?.id
                      )?.marker
                    }
                    onExitDoorTool={exitDoor}
                    intentEpoch={session.intentEpoch}
                    onExitWallTool={exitWall}
                    onSelectHex={(cell) => {
                      if (pickMember)
                        session.concealments.pick({ kind: 'cell', cell });
                      else if (!placeOnLayout(cell)) session.selectHex(cell);
                    }}
                    onClearSelection={() => {
                      placesView.clearJoin();
                      void session.clearSelection();
                    }}
                    placedEditing={shownWatch ? undefined : placedEditing}
                    watching={
                      shownWatch
                        ? {
                            members: Object.values(shownRun.view.members),
                            names: shownNames,
                            selectedId: shownRun.selected,
                            onSelect: shownRun.setSelected,
                            // A saved run is read-only: no step.
                            steps: replaying ? undefined : layoutSteps,
                            said: saidThisStep,
                            trail: replaying
                              ? followed.controls.active?.cells
                              : undefined,
                            // A refusal belongs to the Live step.
                            tried:
                              !replaying && run.step === null
                                ? studioStep.tried
                                : null,
                          }
                        : undefined
                    }
                    exits={session.document.scope.exits}
                    concealedCells={concealedCells}
                    frameTarget={frameTarget}
                    places={placesView.layer}
                    routePick={
                      picking && routePick
                        ? {
                            mode: routePick.request.mode,
                            waypoints: routePick.waypoints,
                            onPick: pickCell,
                          }
                        : undefined
                    }
                  />
                  {watch && (
                    <StudioWatch
                      watch={watch}
                      run={run}
                      timeline={(onOpenMachine, machineWords) => (
                        <StudioWatchTimeline
                          readBack={readBack.readBack}
                          machineWords={machineWords}
                          onOpenMachine={onOpenMachine}
                          watch={watch}
                          run={run}
                          draft={session.document.draft}
                          names={watchNames}
                          refusal={studioStep.refusal}
                        />
                      )}
                      stepping={studioStep}
                      readBack={readBack.readBack}
                      names={watchNames}
                      width={watchWidth}
                      onResize={resizeWatch}
                      onStop={() => void stopWatching()}
                      save={watchSave}
                      identity={watchIdentity}
                      stopping={watchLeave.leaving}
                      stopRefusal={watchLeave.refusal}
                      onStopAnyway={endWatch}
                      onPlayInGame={
                        onPlayWatched
                          ? () => onPlayWatched(watch.session, watch.member)
                          : undefined
                      }
                    />
                  )}
                  {replaying && savedRun.watch && (
                    <StudioWatch
                      watch={savedRun.watch}
                      run={shownRun}
                      timeline={(onOpenMachine, machineWords) =>
                        savedRun.watch && (
                          <StudioWatchTimeline
                            machineWords={machineWords}
                            onOpenMachine={onOpenMachine}
                            watch={savedRun.watch}
                            run={shownRun}
                            draft={savedRun.draft}
                            names={savedRun.names}
                          />
                        )
                      }
                      follow={followed.controls}
                      readBack={savedRun.readBack}
                      names={savedRun.names}
                      width={watchWidth}
                      onResize={resizeWatch}
                      onStop={closeReplay}
                      replay={replayPanel}
                    />
                  )}
                </div>
                <LayoutFooter draft={session.document.draft} />
              </div>
            </div>
          )}
          {/* The 3D canvas mounts on the first visit to 3D and then stays
              mounted, hidden while Layout is active, so a view switch is a
              visibility change, not a renderer and texture rebuild
              (rpg-dnd5e-web#1271). Hidden, its render loop is paused and the
              block is frozen; the palette and scene tree are ordinary DOM
              and render only while 3D is shown. */}
          {visited3d && (
            <FrozenWhileHidden active={view === '3d' && spatial}>
              <div
                className={`es-3d ${home !== 'build' ? 'es-3d-inspection' : ''}`}
                style={view === '3d' ? undefined : { display: 'none' }}
                aria-hidden={view !== '3d'}
                inert={view !== '3d'}
              >
                {view === '3d' && (
                  <aside
                    hidden={home !== 'build'}
                    className="es-props es-palette wb-panel"
                    aria-label="Placement palettes"
                  >
                    {overviewWall && (
                      <StudioWallPieces
                        session={session}
                        group={pieceGroup}
                        chooseGroup={choosePieceGroup}
                        section={sectionRef}
                        chooseSection={setSectionRef}
                        exit={exitWall}
                      />
                    )}
                    <div hidden={overviewWall}>
                      <nav
                        className="es-buttons"
                        aria-label="Placement palette"
                      >
                        <button
                          type="button"
                          aria-pressed={mapPalette === 'rooms'}
                          onClick={() => {
                            if (mapPalette !== 'rooms')
                              session.cancelTransients();
                            setMapPalette('rooms');
                          }}
                        >
                          Rooms
                        </button>
                        <button
                          type="button"
                          aria-pressed={mapPalette === 'props'}
                          onClick={() => {
                            if (mapPalette !== 'props')
                              session.cancelTransients();
                            setMapPalette('props');
                          }}
                        >
                          Props
                        </button>
                        <button
                          type="button"
                          aria-pressed={mapPalette === 'creatures'}
                          onClick={() => {
                            if (mapPalette !== 'creatures')
                              session.cancelTransients();
                            setMapPalette('creatures');
                          }}
                        >
                          Monsters &amp; NPCs
                        </button>
                      </nav>
                      {mapPalette === 'rooms' && (
                        <LayoutRoomList
                          draft={session.document.draft}
                          overview={overview}
                          selectedRegionId={cameraFrame?.regionId ?? null}
                          onSelect={jumpToRoom}
                          onShowEntire={showEntire}
                        />
                      )}
                      <div
                        hidden={mapPalette !== 'props'}
                        aria-label="Prop palette"
                      >
                        {session.propControls.palette}
                      </div>
                      {home === 'build' && mapPalette === 'creatures' && (
                        <StudioCreaturePalette
                          session={session}
                          onConfigure={() => {
                            changeHome('encounter');
                            setEncounterSection('cast');
                          }}
                          onPlace={(id, appearanceRef) => {
                            const accepted = session.creatures.armPlacement(
                              id,
                              appearanceRef
                            );
                            if (accepted) setSidebarOpen(true);
                            return accepted;
                          }}
                        />
                      )}
                    </div>
                  </aside>
                )}
                <div className="es-canvas">
                  <WorldBuildingViewport
                    {...session.viewportProps}
                    {...(overviewWall && session.viewportProps.roomAuthoring
                      ? {
                          brushRef: null,
                          roomAuthoring: {
                            ...session.viewportProps.roomAuthoring,
                            tool:
                              pieceGroup === 'Doors'
                                ? ('door' as const)
                                : ('wall' as const),
                            wallDraw: {
                              body:
                                pieceGroup === 'Walls' && body
                                  ? {
                                      height: body.boundsMeters[1],
                                      thickness: body.boundsMeters[2],
                                    }
                                  : null,
                              editing: session.wallEditing,
                            },
                            onWallGesture: session.wallEditing.create,
                            doorEditing:
                              pieceGroup === 'Doors'
                                ? {
                                    ...session.doorEditing,
                                    create: (id, point) =>
                                      session.doorEditing.create(
                                        id,
                                        point,
                                        true
                                      ),
                                  }
                                : undefined,
                            sectionPlacement:
                              pieceGroup === 'Windows & sections' && sectionRef
                                ? {
                                    ref: sectionRef,
                                    editing: session.wallEditing,
                                  }
                                : undefined,
                          },
                        }
                      : {})}
                    cameraFrame={cameraFrame}
                    regionLabels={regionLabels}
                    active={view === '3d' && spatial}
                    studioCanvas
                  />
                </div>
                {view === '3d' && (
                  <aside
                    hidden={home !== 'build'}
                    className="es-props wb-panel"
                    aria-label="Scene and selected props"
                  >
                    {session.propControls.tree}
                  </aside>
                )}
              </div>
            </FrozenWhileHidden>
          )}
        </div>
        <section
          className="es-encounter-home"
          aria-label="Encounter configuration"
          hidden={home !== 'encounter'}
        >
          {/* THE ENCOUNTER SIDE'S NAVIGATION (rpg-project#982): the groups
              as the primary tab bar, the chosen group's sections as the
              secondary bar attached under it, and the section's panel
              attached under that. */}
          <div className="es-encounter-nav">
            <StudioTabBar
              level="primary"
              label="Encounter groups"
              tabs={ENCOUNTER_GROUPS.map((group) => ({
                key: group.label,
                label: group.label,
              }))}
              selected={sectionPlaceOf(encounterSection).group}
              onSelect={(label) => {
                setEncounterSection(
                  ENCOUNTER_GROUPS.find((group) => group.label === label)!
                    .sections[0]!.key
                );
              }}
              idOf={groupTabId}
              panelId={`${navId}-group`}
            />
          </div>
          <div
            role="tabpanel"
            id={`${navId}-group`}
            aria-labelledby={groupTabId(sectionPlaceOf(encounterSection).group)}
            className="es-encounter-group"
          >
            <StudioTabBar<EncounterSectionKey>
              level="secondary"
              label="Encounter tools"
              tabs={
                ENCOUNTER_GROUPS.find(
                  (group) =>
                    group.label === sectionPlaceOf(encounterSection).group
                )!.sections
              }
              selected={sectionPlaceOf(encounterSection).section}
              onSelect={(key) => {
                setEncounterSection(key);
              }}
              idOf={sectionTabId}
              panelId={`${navId}-section`}
            />
            <div
              role="tabpanel"
              id={`${navId}-section`}
              aria-labelledby={sectionTabId(
                sectionPlaceOf(encounterSection).section
              )}
              className="es-encounter-panel"
              data-layout={
                LIST_DETAIL_SECTIONS.has(encounterSection)
                  ? 'list-detail'
                  : undefined
              }
            >
              {home === 'encounter' && encounterSection === 'cast' && (
                <StudioCast
                  session={session}
                  onShowPlacement={(id) => {
                    // The one arbiter holds the placement; its inspector
                    // opens beside the Cast page, the author stays put.
                    if (!session.creatures.select(id)) return;
                    setEncounterInspector(true);
                    showSection('inspector');
                  }}
                />
              )}
              {home === 'encounter' && encounterSection === 'intel' && (
                <section
                  aria-label="Records definitions"
                  className="es-social-panel"
                >
                  <h2>Records</h2>
                  <AboutPanel>
                    <p>
                      Define records and what they reveal here. Select a
                      creature or declared prop on the map to assign the records
                      it holds in its inspector. Record ids and revealed fact
                      ids are different references.
                    </p>
                  </AboutPanel>
                  {session.socialControls.intel}
                </section>
              )}
              {home === 'encounter' &&
                (encounterSection === 'factions' ||
                  encounterSection === 'dispositions') && (
                  // SIDES (rpg-project#970): who the sides are, then how they
                  // stand — the factions first, their dispositions under them.
                  <section aria-label="Sides" className="es-social-panel">
                    <h2>Sides</h2>
                    <AboutPanel>
                      <p>
                        Define factions and shared policy here, then how the
                        sides stand to each other. Assign individual placed
                        creatures in their inspector on the map. A mind names a
                        placed individual, not a reusable creature recipe.
                      </p>
                    </AboutPanel>
                    <section aria-label="Factions definitions">
                      {session.socialControls.factions}
                    </section>
                    <section aria-label="Dispositions definitions">
                      {session.socialControls.dispositions}
                    </section>
                  </section>
                )}
              {home === 'encounter' && encounterSection === 'party' && (
                <StudioParty session={session} />
              )}
              {home === 'encounter' && encounterSection === 'endings' && (
                // WAYS OUT (rpg-project#970): the exits, each set on its hex and
                // listed here with a jump to it, then the endings.
                <section aria-label="Ways out" className="es-ways-out">
                  <h2>Ways out</h2>
                  <StudioExits
                    exits={session.document.scope.exits ?? []}
                    onJump={jumpTo}
                  />
                  <StudioEndings session={session} />
                </section>
              )}
              {home === 'encounter' && encounterSection === 'concealments' && (
                <StudioConcealments
                  session={session}
                  onArmMembers={armConcealment}
                  onOpenIntel={() => setEncounterSection('intel')}
                />
              )}
              {/* Conversations stays mounted, hidden, as Bundles does: an
                  arrest's cells are picked on the map, and Done writes
                  through the section's newest commit (rpg-project#975 C). */}
              <RoutePickContext.Provider value={routePicking}>
                <div hidden={encounterSection !== 'interactions'}>
                  <StudioInteractions
                    session={session}
                    readBack={readBack}
                    check={{
                      state: readBack.readBackIsCurrent
                        ? 'current'
                        : jumps.length > 0
                          ? 'refused'
                          : 'checking',
                      refusals: jumps,
                    }}
                    onJump={jumpTo}
                  />
                </div>
              </RoutePickContext.Provider>
              {home === 'encounter' && encounterSection === 'behaviours' && (
                <StudioBehaviours
                  document={session.document}
                  readBack={readBack}
                  focus={focusRoutine}
                  onSelect={setFocusRoutine}
                  onJump={jumpTo}
                  onOpenFact={openFact}
                  onCommitDefinition={session.commitBehaviorDefinition}
                  machineWords={machineWords.words}
                  // A step's refusal names an index into the text: while
                  // the next check is out the held ones may name another
                  // step, so step marks wait for it (rpg-project#1018).
                  refusals={
                    publishing.preview.status === 'validating' ? [] : jumps
                  }
                />
              )}
              {home === 'encounter' && encounterSection === 'items' && (
                <StudioItems
                  document={session.document}
                  readBack={readBack}
                  focus={focusItem}
                  onSelect={setFocusItem}
                  onJump={jumpTo}
                  itemWords={itemWords.words}
                  itemWordsUnavailable={
                    itemWords.status === 'unavailable' ? itemWords.reason : null
                  }
                  onCommitItem={session.commitCustomItem}
                  onAddItem={session.addCustomItem}
                  onRemoveItem={session.removeCustomItem}
                  refusals={
                    publishing.preview.status === 'validating' ? [] : jumps
                  }
                />
              )}
              {home === 'encounter' && encounterSection === 'statuses' && (
                <StudioStatuses
                  document={session.document}
                  readBack={readBack}
                  focus={focusStatus}
                  onSelect={setFocusStatus}
                  onJump={jumpTo}
                  enabled={gate.state === 'live'}
                  statusWords={statusWords.words}
                  statusWordsUnavailable={
                    statusWords.status === 'unavailable'
                      ? statusWords.reason
                      : null
                  }
                  onCommitStatus={session.commitStatus}
                  onAddStatus={session.addStatus}
                  onRemoveStatus={session.removeStatus}
                  refusals={
                    publishing.preview.status === 'validating' ? [] : jumps
                  }
                />
              )}
              {home === 'encounter' && encounterSection === 'facts' && (
                <StudioThreads
                  document={session.document}
                  readBack={readBack}
                  focus={focusHub}
                  onSelect={setFocusHub}
                  onJump={jumpTo}
                  onOpenFact={openFact}
                  wayOpener={wayOpener}
                />
              )}
              <RoutePickContext.Provider value={routePicking}>
                <div hidden={encounterSection !== 'bundles'}>
                  <h2>Bundles</h2>
                  <AboutPanel>
                    <p>
                      A behaviour written once and used as one line. A table row
                      that says <code>use: pursuer</code> rolls as one share,
                      and the bundle's own rows roll inside it.
                    </p>
                  </AboutPanel>
                  <BundlesPanel
                    key={session.document.draft.id}
                    scope={session.document.scope}
                    onChange={(bundles) => session.commitBundles(bundles)}
                  />
                </div>
              </RoutePickContext.Provider>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
  // A CARRIER'S `use:` IN ITS LINES (rpg-project#1027): how many lines the
  // engine says the conversation holds, and the way to it on Conversations.
  const sharedLinesShown = sharedLinesInForm(readBack.readBack, (id) =>
    jumpTo({ kind: 'home', section: 'interactions' }, `conversations.${id}`)
  );
  // WHAT EACH STEP DOES (rpg-project#1033), for a line's Advances: from
  // the read-back while it describes the draft.
  const stepWords = stepWordsOf(
    readBack.readBackIsCurrent ? readBack.readBack : null,
    session.document
  );
  return (
    <RevealContextProvider controller={revealController}>
      <RowRefusalsContext.Provider value={rowRefusals}>
        <SharedLinesContext.Provider value={sharedLinesShown}>
          <StepWordsContext.Provider value={stepWords}>
            {surface}
          </StepWordsContext.Provider>
        </SharedLinesContext.Provider>
      </RowRefusalsContext.Provider>
    </RevealContextProvider>
  );
}

/** The Encounter sections that are one list beside its detail
 * (rpg-project#984): their panel is a fixed height the piece fills, and only
 * its two panes scroll. Every other section scrolls as one pane in it. */
const LIST_DETAIL_SECTIONS: ReadonlySet<string> = new Set([
  'cast',
  'concealments',
  'facts',
  'behaviours',
  'items',
  'statuses',
]);

export function EncounterStudioWorkspace({
  compositionSource,
  storage,
  idFactory,
  onBack,
  characterId = null,
  onPlay,
  initialWatch = null,
  onPlayWatched,
  onWatchEnded,
  onWatchStarted,
  onWatchLost,
}: EncounterStudioWorkspaceProps): React.JSX.Element {
  const [home, setHome] = useState<StudioHome>('build');
  const [view, setView] = useState<EncounterStudioView>('layout');
  const [layoutTool, setLayoutTool] = useState<LayoutTool>('select');
  const [frame, setFrame] = useState<LayoutFrame>({
    center: { x: 0, z: 0 },
    zoom: 1,
  });
  /** The owner's publishing latch, mirrored synchronously: leaving the
   * studio while a save or launch is in flight is refused, as World Builder
   * refuses Back (R15). */
  const publishBusyRef = useRef(false);
  const handlePublishBusy = useCallback((busy: boolean) => {
    publishBusyRef.current = busy;
  }, []);
  const leave = useMemo(
    () =>
      onBack
        ? () => {
            if (!publishBusyRef.current) onBack();
          }
        : undefined,
    [onBack]
  );
  const publicationStorage = storage ?? browserPublicationStorage;
  const renderPresentation = useCallback(
    (session: EncounterStudioSession): ReactNode => (
      <StudioSurface
        session={session}
        home={home}
        view={view}
        layoutTool={layoutTool}
        frame={frame}
        onHomeChange={setHome}
        onViewChange={setView}
        onLayoutToolChange={setLayoutTool}
        onFrameChange={setFrame}
        onBack={leave}
        characterId={characterId}
        onPlay={onPlay}
        initialWatch={initialWatch}
        onPlayWatched={onPlayWatched}
        onWatchEnded={onWatchEnded}
        onWatchStarted={onWatchStarted}
        onWatchLost={onWatchLost}
        storage={publicationStorage}
      />
    ),
    [
      home,
      view,
      layoutTool,
      frame,
      leave,
      characterId,
      onPlay,
      initialWatch,
      onPlayWatched,
      onWatchEnded,
      onWatchStarted,
      onWatchLost,
      publicationStorage,
    ]
  );
  return (
    <WorldBuildingConcept
      roomMode
      compositionSource={compositionSource}
      storage={storage}
      idFactory={idFactory}
      onPublishBusyChange={handlePublishBusy}
      studioPresentation={{
        home,
        view,
        render: renderPresentation,
      }}
    />
  );
}

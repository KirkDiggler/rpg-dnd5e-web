/**
 * SessionCanvas — the actual Three.js scene for the session route, split
 * out of `SessionEncounterView.tsx` so that file's data-orchestration
 * (fetch atlas/position/character, gate on layout, show loading/error
 * states) can be unit-tested without a WebGL canvas (jsdom can't provide
 * one — same reasoning `EncounterMap.test.tsx`'s own doc comment gives for
 * stubbing `HexGrid`). This component is the thing that gets stubbed
 * there.
 *
 * `SessionScene` (the part that actually needs the R3F context — it calls
 * `useCameraControls`, which needs `useThree`) is exported separately so
 * `SessionCanvas.test.tsx` can render it directly through
 * `@react-three/test-renderer`, the same way `SyntyHexWall.test.tsx`
 * renders `SyntyHexWall` directly rather than nesting a second `<Canvas>`
 * inside the test renderer's own root.
 *
 * # Armed server candidates on the map
 *
 * `attackableTargets` contains only available candidates from the exact Attack
 * declaration the player armed in the panel. With no armed declaration it is
 * empty: a direct map click never chooses or dispatches an action. Candidates
 * receive the existing quiet ring and brighter hover ring; unavailable
 * candidates remain visible as entities but receive no ring and cannot route a
 * dispatch. The caller still owns whether a bare floor click is currently a
 * movement intent; occupied cells never fall through to that floor callback.
 *
 * BOTH the ground-plane raycast AND each entity's OWN mesh route through
 * the SAME resolution, for click AND hover alike — `HexEntity` has its
 * own `onClick`/`onPointerOver`/`onPointerOut` (wired here to
 * `handleTargetClick`/`setMeshHoveredSubject`, unlike the old `HexGrid`
 * route's per-entity selection flow) specifically because its model
 * geometry sits in front of the invisible ground plane along the same
 * ray the ground plane's own raycast uses, and — caught live, TWICE —
 * neither a click NOR a hover on that geometry ever reached the ground
 * plane behind it on its own: `HexEntity`'s own `handleClick`
 * unconditionally calls `event.stopPropagation()`, and R3F simply never
 * fires a synthetic pointer event on an object BEHIND the nearest
 * intersected one, handler-or-not, for hover any more than for click.
 * Without a handler wired here for BOTH event types, a click landing on
 * a model was a no-op and a hover over one never resolved to "you're
 * looking at this entity" at all — the affordance only ever worked over
 * bare floor beside the model. `effectiveHoveredHex` prefers the
 * entity's own KNOWN position while the mesh reports it hovered (no
 * raycast intersection point needed — the position is already known),
 * falling back to the ground plane's own hit otherwise.
 */

import type { CharacterCustomizationContainer } from '@/character/customization/outfitCustomization';
import { VoiceCue } from '@/components/hex-grid/VoiceCue';
import type { CompositionSource } from '@/compositions/compositionSource';
import { useCameraDials } from '@/feel/useFeelDials';
import type { ActivityCueRequest } from '@/npc-activities/activityTypes';
import type { ActivityCueSettlement } from '@/npc-activities/sayActivityPresentation';
import { CAMERA_OFFSET } from '@/rendering/calibrationConstants';
import { ClearanceFrames } from '@/rendering/ClearanceBinding';
import { ClearanceView } from '@/rendering/clearanceMaterial';
import { PlayerClearance } from '@/rendering/playerClearance';
import { refId } from '@/utils/refs';
import type { HairCustomization } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/customization/v1alpha1/types_pb';
import type {
  DoorInfo,
  Footprint,
  PublicMemberInfo,
  SightArea,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  FootprintOrigin,
  FootprintShape,
  MemberKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { Canvas } from '@react-three/fiber';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as THREE from 'three';
import { DevPerfProbe } from '../../dev/DevPerfProbe';
import { PerfMarkFirstFrame } from '../../dev/PerfMarkFirstFrame';
import { readPerfProbeQuery } from '../../dev/perfProbeQuery';
import { floorPickingBounds } from '../hex-grid/floorPickingBounds';
import { HexEntity, type HexEntityProps } from '../hex-grid/HexEntity';
import { coordToKey, cubeToWorld, type CubeCoord } from '../hex-grid/hexMath';
import type { MainHandPresentation } from '../hex-grid/mainHandPresentation';
import { resolveMainHandPresentationByRefKey } from '../hex-grid/mainHandWeapons';
import type { OffHandPresentation } from '../hex-grid/offHandEquipment';
import { resolveOffHandPresentationByRefKey } from '../hex-grid/offHandEquipment';
import { PathPreview } from '../hex-grid/PathPreview';
import { driftToward } from '../hex-grid/presentationDrift';
import { useCameraControls } from '../hex-grid/useCameraControls';
import { useHexInteraction } from '../hex-grid/useHexInteraction';
import { AreaFootprintPreview } from './AreaFootprintPreview';
import { AreaTargetOutline } from './AreaTargetOutline';
import type { AtlasPathIndex } from './atlasPath';
import type { Scene3D } from './atlasToScene3D';
import {
  creatureVerbs,
  verbEnabled,
  verbLabel,
  type ClickToActOffers,
  type CreatureVerb,
} from './clickToAct';
import type { VoiceAtPlace } from './combat-experience/speechAtSpeakers';
import { CreatureVerbMenu } from './CreatureVerbMenu';
import { DungeonEnvironment } from './DungeonEnvironment';
import { factionColors } from './factionColor';
import { LocalWorldDieWarmup } from './local-world-die/LocalWorldDieLayer';
import { materialChannelsFromProto } from './materialChannels';
import { facingWhileWalking, type Movements } from './moveController';
import type { HoverAct } from './moveIndicator';
import { MoveIndicator } from './MoveIndicator.tsx';
import { positionToCube } from './positionBridge';
import { RoomCutawayView } from './RoomCutawayView';
import { sessionCanvasStyle } from './sessionCanvasStyle';
import { SessionExitMarkers } from './SessionExitMarkers';
import { SightAreaOverlay } from './SightAreaOverlay';
import { isSightedDowned, type SightedMember } from './sightingEntities';
import { stanceRingColor } from './stanceRing';
import { startAzimuth } from './startAzimuth';
import { blocksTheWay, targetClickIntent } from './targetClickIntent';
import { useAreaAim } from './useAreaAim';
import { useMoveIndicator } from './useMoveIndicator';

const EMPTY_ROSTER: ReadonlyMap<string, PublicMemberInfo> = new Map();

/** The passive, persistent in-reach ring — the SAME hue `MoveIndicator`'s
 * own `'target'` kind uses for the hover state, at a much quieter
 * opacity so it reads as "you can hit this" without competing with the
 * model itself. Kirk's own ruling: "leaves the model readable... hover
 * state can add a little more, the passive in-reach state should be
 * quiet." */
const ATTACKABLE_RING_COLOR = '#f97316';
// `PathPreview` treats a single-cell path's one cell as its own
// "destination" and multiplies the opacity it's given by 1.5x (its own
// per-path emphasis rule, designed for a multi-cell walk preview) — this
// is the BASE value so the rendered ring lands at the intended ~0.22.
const ATTACKABLE_RING_OPACITY = 0.15;

/** The mover a reaction window is posed against (rpg-project#316) — a
 * DIFFERENT hue from the in-reach rings on purpose. Those say "you may hit
 * this"; this one says "this one is leaving, and the fight is waiting on
 * you", which is a question and not an inventory. Violet reads as neither
 * the attackable orange nor the movement preview. */
const REACTION_MOVER_RING_COLOR = '#a78bfa';
/** Brighter than the passive in-reach ring, and for the same reason: it is
 * the one thing on the board being asked about. `PathPreview` multiplies a
 * single-cell path's opacity by 1.5x, so this lands at ~0.45. */
const REACTION_MOVER_RING_OPACITY = 0.3;

/**
 * The model-resolving id inside an authored monster ref —
 * "dnd5e:monsters:skeleton" -> "skeleton", the vocabulary
 * `resolveMonsterModelUrl` already speaks (rpg-project#264: the roster's
 * authored ref replaces deriving this by stripping the subject's ordinal;
 * the derivation survives only as the missing-entry fallback above).
 * `undefined` in, or a string that is not a ref, is `undefined` out.
 */
function monsterRefIdFrom(monsterRef: string | undefined): string | undefined {
  if (!monsterRef) return undefined;
  return refId(monsterRef) ?? undefined;
}

export interface SessionCanvasProps {
  scene: Scene3D;
  hexSize: number;
  compositionSource?: CompositionSource;
  characterId: string;
  /** Public roster identity; never owner-private CharacterData. */
  characterName: string;
  /** Public roster body ref; private CharacterData does not choose models. */
  classRefId: string | undefined;
  /** Public roster race ref; private CharacterData does not choose models. */
  raceRefId?: string;
  /** Owner Appearance and peer PublicMemberInfo.customization share this
   * complete structural container. The legacy hair prop remains test-only
   * compatibility for older callers. */
  localCustomization?: CharacterCustomizationContainer;
  localHair?: HairCustomization;
  /** Public turn-participant standing for the local player; never derived from
   * owner-private HP state. */
  localIsDowned?: boolean;
  /** Owner-authoritative equipped main-hand presentation for the LOCAL player,
   * resolved from their own private sheet. A peer's hands are not this: they
   * come from that peer's sighting, per observer and snapshotted when they were
   * seen (`SightedMember.equipment`, rpg-toolkit#1615), and are resolved in the
   * `otherMembers` branch below. Never pass this one to a peer — it is the
   * truth, and what a peer is entitled to is testimony. */
  mainHandPresentation?: MainHandPresentation;
  /** Owner-authoritative reviewed off-hand presentation for the LOCAL player.
   * A peer's off hand comes from their sighting; see above. */
  offHandPresentation?: OffHandPresentation;
  myPosition: CubeCoord;
  /**
   * The viewer's own walk-off during a relocation cut (rpg-project#925):
   * toward `to`, for show. The figure is drawn offset; `myPosition` is
   * untouched.
   */
  selfWalkOff?: {
    readonly key: string;
    readonly to: { readonly x: number; readonly y: number };
    readonly durationMs: number;
  };
  /** The dungeon's authored starting facing (`GetAtlasResponse.start`),
   * or absent when the author stated none — in which case the camera sits
   * exactly where it always has. Presentation only: it aims the first
   * frame and gates nothing. */
  startFacing?: string;
  /** Every actor's movement-in-progress, keyed by member id
   * (`moveController.ts`). ONE shape for everyone: the local player's
   * route arrives whole from their own Move answer, everyone else's a
   * cell at a time off the stream, and both produce the same object. This
   * is what actually triggers a walk clip — `useHexMovePath` animates on
   * a CHANGING sequence, so an actor absent from this map snaps, which is
   * exactly what every non-local actor used to do always
   * (rpg-dnd5e-web#961). */
  movements?: Movements;
  /** Live bodies with queued/active presentation must not jump to newer snapshots. */
  heldMovementMembers?: ReadonlySet<string>;
  activityCues?: ReadonlyMap<string, ActivityCueRequest>;
  onActivityCueConsumed?: (input: ActivityCueSettlement) => void;
  /** Fires when a floor hex is clicked (and it isn't an attack — see this
   * component's own doc comment) — the request-shaping/pathfinding and
   * the `Move` RPC itself live in the caller (`useSessionWalk`), not
   * here; this component only owns the raycast. */
  onHexClick?: (coord: CubeCoord) => void;
  /** Presentation callers may temporarily yield pointer hit-testing to an
   * overlaid target/option surface without changing scene/camera behavior. */
  interactionEnabled?: boolean;
  /** Opt-in touch gesture preview; default camera input is unchanged. */
  touchPanEnabled?: boolean;
  /** Smooth orthographic pinch within the opted-in touch camera. */
  touchPinchEnabled?: boolean;
  touchRotateEnabled?: boolean;
  /** Changed request counter invokes camera focus without altering zoom/heading. */
  focusRequest?: number;
  /** Observer-filtered, keyed turn-start focus; never the viewer/orbit target. */
  monsterTurnFocus?: import('./useMonsterTurnFocus').MonsterTurnFocus | null;
  /** Changed counter requests the shared camera's known-floor fit (Home).
   * A supplied initial value fits on mount; absent leaves framing unchanged. */
  fitRequest?: number;
  /** Local map-selection cancel invoked only by a quick right click. The
   * camera owns click-vs-drag classification so right-drag remains pan. */
  onCancelSelection?: () => void;
  /** Fires when a click lands on an `attackableTargets` entity's cell —
   * see this component's own doc comment. `onHexClick` is NOT also
   * called in that case unless `cellAimEnabled` gives the occupied cell to
   * CELL aiming instead. */
  onEntityClick?: (subject: string) => void;
  /**
   * A click on a figure that has nothing of its own to do, standing on a
   * cell: true when the cell's prop took the click (rpg-project#959) — a
   * friend standing on the grate does not hide the grate. False leaves the
   * click as it was (nothing).
   */
  onPropUnderFigure?: (cell: CubeCoord) => boolean;
  /** Fires when a click lands on a live, sighted creature that is NOT in
   * `attackableTargets`, while the caller offers an approach (an armed
   * Speak choosing who to talk to — rpg-project#753 R4). The walk toward
   * it is the caller's; this component only owns the click. Absent, such a
   * click means nothing, as before. */
  onApproachClick?: (subject: string) => void;
  /** Fires on the move picker when a click lands on a live body whose state
   * blocks and that is neither attackable nor allied (rpg-project#835 R8):
   * the caller walks up to him and into his cell (`findAtlasBump`), and the
   * server stops the walk. Absent, such a click means nothing, as before. */
  onBumpClick?: (subject: string) => void;
  /** CLICK A CREATURE TO ACT (rpg-project#872): the server's offers a click
   * reads (`clickToActOffers`). Present only while the dial is on; absent, a
   * click on a creature behaves exactly as before (D2). */
  clickToAct?: ClickToActOffers;
  /** A click that attacks a hostile: the caller swings at once when he is in
   * reach, or walks to the server's approach cell and swings on arrival. */
  onStrikeClick?: (subject: string) => void;
  /** A click that speaks to a creature the Speak row lists. */
  onSpeakToClick?: (subject: string) => void;
  /** "Sit down" on a guard seated at a table (rpg-project#1458). */
  onSitClick?: (subject: string) => void;
  /** An armed CELL cast owns creature clicks as cell placement. The creature's
   * observed `otherMembers` position routes through the same `onHexClick` seam
   * as exposed floor; MEMBER selection remains unchanged when false. */
  cellAimEnabled?: boolean;
  /** Fires with the subject under the cursor, or `null` — presentation
   * only (drives the panel's "Attack <name>" hover label); this
   * component makes no affordability judgment of its own. */
  onHoverEntity?: (subject: string | null) => void;
  /** Fires once an actor's walk ANIMATION finishes painting its route —
   * presentation-only, for ANY actor now, not just the local player. The
   * `reached` count is how many cells were actually painted; today that
   * is only ever the whole route, and reporting it per cell later is an
   * extra call rather than a changed shape (`moveController.ts`). */
  onMovementPainted?: (member: string, seq: number, reached: number) => void;
  onLocalLanding?: (seq: number, cell: CubeCoord) => void;
  /** Every OTHER member the local player currently perceives
   * (`GetView.sightings`, mapped by `sightingsToEntities`). Drawn as a
   * player or monster `HexEntity` per `member.kind` (rpg-dnd5e-web#792 —
   * see this component's render below for the split). Each one now reads
   * its movement out of `movements` exactly as the local player does, so
   * a walking peer walks instead of sliding; an actor with no movement in
   * flight still just relocates on the next `GetView`. Undefined/empty
   * draws nothing extra. */
  otherMembers?: readonly SightedMember[];
  /** The session roster keyed by member id (`useSessionRoster` —
   * rpg-project#264): the PUBLIC identity each sighted member renders
   * with. A missing map (fetch failed, not landed yet) or a missing
   * entry degrades every lookup below to the pre-roster behavior —
   * neutral placeholder for players, subject-derived ref for monsters —
   * never a blocked render. */
  roster?: ReadonlyMap<string, PublicMemberInfo>;
  /** Live door state keyed by door id (`useSessionDoors` —
   * rpg-project#268): drives the leaf each doorway renders. Missing map
   * or entry falls back to a shut leaf — the pre-doors look. */
  doors?: ReadonlyMap<string, DoorInfo>;
  /** Fires with the clicked door's id — the open/unlock affordance lives
   * in the caller, which knows who acts and what the door's state is. */
  onDoorClick?: (door: string) => void;
  /** The dungeon key this room was fetched by. A door's live id is
   * `<key>/<itemId>`, so the canonical branch needs the prefix to join the
   * `doors` map above to the item that draws the door. */
  dungeonKey?: string;
  /** Fires when a click lands on a MEMBER_KIND_WORLD member's cell (a
   * placed world NPC, e.g. a vendor) — routed separately from
   * `onEntityClick`, which is gated on `attackableTargets` and a world NPC
   * is never an attack candidate. The Interact RPC and range/adjacency are
   * entirely the caller's concern; this component only owns the click. */
  onInteractClick?: (subject: string) => void;
  /** Subject ids the caller currently offers as AFFORDABLE candidates for
   * whatever member-targeted verb is armed (rpg-project#249) — see this
   * component's own doc comment on why this is narrower than every in-reach
   * candidate. Undefined/empty means nothing is targetable right now.
   *
   * NOT HOSTILE-ONLY, despite the name it kept from when Attack was the only
   * verb that took a member. Bardic Inspiration and Help name allies here, and
   * whose side a subject is on is Afford's answer, never this component's. */
  attackableTargets?: string[];
  /** Opt-in member targeting: ordered local choices, never authorization. */
  selectedTargets?: readonly string[];
  /** The mover an open reaction window is posed against — ringed while THIS
   * viewer holds the window, and undefined at every other moment. One
   * subject: a window names a single mover, and several windows over the
   * same step are all that mover's. */
  reactionMover?: string;
  /** The atlas's movement graph (`atlasPath.ts`'s `buildAtlasPathIndex`) —
   * the SAME index `useSessionWalk` builds its `MoveRequest` path from.
   * Feeds the hover/path indicator via `useMoveIndicator`. `undefined`/
   * `null` simply means nothing is drawn under the cursor yet
   * (`moveIndicator.ts`'s own doc comment). `SessionEncounterView` pins
   * this to the last successfully-loaded atlas rather than passing a
   * live one straight through, so in practice this is only ever null
   * before the FIRST atlas load. */
  pathIndex?: AtlasPathIndex | null;
  /** Whether a non-target floor hover may draw a prospective movement path.
   * Combat passes true only after the player explicitly selects Move; callers
   * that omit it retain the exploration/default canvas behavior. */
  movementPreviewEnabled?: boolean;
  /** Provider-authored outline for the exact armed CELL cast. Placement uses
   * the existing effective floor/entity hover and never derives coverage. */
  areaFootprint?: Footprint;
  onAreaAim?: (aim: CubeCoord | null) => void;
  areaTargets?: readonly string[];
  sightAreas?: readonly SightArea[];
  /** Not this member's turn — non-attackable hover shows the locked state.
   * Defaults to `false`. */
  turnLocked?: boolean;
  /** Feet of movement left this turn, from the MOVE declaration's
   * `remaining`. Shades the hover path's over-budget tail; it never
   * shortens the path or blocks the click (`moveIndicator.ts`'s own doc
   * comment). `undefined` outside a turn, or whenever no single MOVE
   * declaration reports a budget — the whole path then reads affordable,
   * which is the pre-budget behavior. */
  movementBudgetFeet?: number;
  /** Optional presentation-only R3F layer. Concepts use this to prove
   * temporary world-space effects without teaching SessionCanvas game rules. */
  presentationLayer?: ReactNode;
  /** Who is saying which line right now, by member id, drawn above them as
   * speech (rpg-project#842). Presentation only: the story notices decide it. */
  speech?: ReadonlyMap<string, string>;
  /** Voices from speakers the viewer did not see, at the place each came
   * from (rpg-project#934). Presentation only: the story notices decide it. */
  voices?: readonly VoiceAtPlace[];
}

/** Renders inside the Canvas — `useCameraControls` needs the R3F context
 * (`useThree`), so it cannot run in the component that owns `<Canvas>`
 * itself. */
export function SessionScene({
  hexSize,
  touchPanEnabled = false,
  touchPinchEnabled = false,
  touchRotateEnabled = false,
  focusRequest,
  monsterTurnFocus,
  fitRequest,
  scene,
  characterId,
  characterName,
  classRefId,
  raceRefId,
  localCustomization,
  localHair,
  mainHandPresentation,
  offHandPresentation,
  localIsDowned = false,
  myPosition,
  selfWalkOff,
  startFacing,
  movements,
  heldMovementMembers,
  activityCues,
  onActivityCueConsumed,
  onHexClick,
  onCancelSelection,
  onEntityClick,
  onPropUnderFigure,
  onApproachClick,
  onBumpClick,
  clickToAct,
  onStrikeClick,
  onSpeakToClick,
  onSitClick,
  cellAimEnabled = false,
  onHoverEntity,
  onMovementPainted,
  onLocalLanding,
  otherMembers,
  roster,
  doors,
  onDoorClick,
  dungeonKey,
  onInteractClick,
  attackableTargets,
  selectedTargets,
  reactionMover,
  pathIndex = null,
  movementPreviewEnabled = true,
  areaFootprint,
  onAreaAim,
  areaTargets,
  sightAreas = [],
  turnLocked = false,
  movementBudgetFeet,
  presentationLayer,
  voices,
  speech,
  compositionSource,
}: SessionCanvasProps) {
  const pickingBounds = useMemo(
    () => floorPickingBounds(scene.floorTiles.values(), hexSize),
    [scene.floorTiles, hexSize]
  );
  // One swatch per declared faction on the roster, by first appearance
  // (`factionColor.ts`) — the same table the sides legend reads, so the
  // map and the key agree. Empty for a dungeon that declares none.
  const factionPalette = useMemo(
    () => factionColors(roster ?? EMPTY_ROSTER),
    [roster]
  );
  // Stable base target, seeded ONCE from the character's starting position
  // and frozen after that (HexGrid.tsx's own `initialTargetRef` pattern —
  // see its doc comment). `useCameraControls` mutates this same object in
  // place as the player pans (WASD/right-drag), and its own effects
  // re-initialize whenever the TARGET REFERENCE changes — a fresh
  // `new THREE.Vector3(...)` built inline on every render (Copilot review,
  // PR #764) would snap the camera back to the character on any unrelated
  // re-render, silently discarding whatever the player just panned to.
  const selfDrift = useMemo(
    () =>
      selfWalkOff
        ? driftToward(
            selfWalkOff.key,
            myPosition,
            positionToCube(selfWalkOff.to),
            hexSize,
            selfWalkOff.durationMs
          )
        : undefined,
    [selfWalkOff, myPosition, hexSize]
  );
  const target = cubeToWorld(myPosition, hexSize);
  const initialTargetRef = useRef<THREE.Vector3 | null>(null);
  if (initialTargetRef.current === null) {
    initialTargetRef.current = new THREE.Vector3(target.x, 0, target.z);
  }

  // Slice 2: the camera now CONTINUOUSLY follows the local player
  // (`focusTarget`, HexGrid.tsx's own pattern — `useCameraControls` lerps
  // its target toward this whenever the reference changes, and a manual
  // pan clears it) instead of the slice-1 frozen seed alone, so a walk
  // across the tomb stays in frame rather than leaving the character to
  // exit-stage as they cross into another room.
  const focusTarget = useMemo(
    () => new THREE.Vector3(target.x, 0, target.z),
    [target.x, target.z]
  );
  // LIVE (#906 batch 2) — see HexGrid.tsx's own identical note: rotateSpeed/
  // panSpeed/orbitPivot/the zoom-pitch ladder apply on the next render, no
  // remount; perspective/fovDeg/minDistance/maxDistance stay URL-only.
  const cameraDials = useCameraDials();
  // Revealed-floor bbox — HexGrid.tsx's own `revealedBounds` computation,
  // equivalent for this route's `scene.floorTiles`. Feeds `Home`'s
  // on-demand fit (#906, cameraFit.ts) only; never acted on by itself.
  const revealedBounds = useMemo(() => {
    if (scene.floorTiles.size === 0) return null;
    let minX = Infinity,
      maxX = -Infinity;
    let minZ = Infinity,
      maxZ = -Infinity;
    for (const tile of scene.floorTiles.values()) {
      const worldPos = cubeToWorld(
        { x: tile.x, y: tile.y, z: tile.z },
        hexSize
      );
      minX = Math.min(minX, worldPos.x);
      maxX = Math.max(maxX, worldPos.x);
      minZ = Math.min(minZ, worldPos.z);
      maxZ = Math.max(maxZ, worldPos.z);
    }
    return {
      centerX: (minX + maxX) / 2,
      centerZ: (minZ + maxZ) / 2,
      width: maxX - minX + hexSize * 2,
      height: maxZ - minZ + hexSize * 2,
    };
  }, [scene.floorTiles, hexSize]);
  const presentationFocus = useMemo(() => {
    if (!monsterTurnFocus) return null;
    const position = cubeToWorld(monsterTurnFocus.position, hexSize);
    return {
      key: monsterTurnFocus.key,
      position: new THREE.Vector3(position.x, 0, position.z),
    };
  }, [monsterTurnFocus, hexSize]);
  useCameraControls({
    target: initialTargetRef.current,
    presentationFocus,
    focusTarget,
    panSpeed: cameraDials.panSpeed,
    rotateSpeed: cameraDials.rotateSpeed,
    orbitPivot: cameraDials.orbitPivot,
    dragRotate: cameraDials.dragRotate,
    minZoom: cameraDials.zoomMin,
    maxZoom: cameraDials.zoomMax,
    curve: cameraDials.curve,
    perspective: cameraDials.perspective,
    minDistance: cameraDials.minDistance,
    maxDistance: cameraDials.maxDistance,
    revealedBounds,
    onQuickRightClick: onCancelSelection,
    touchPanEnabled,
    touchPinchEnabled,
    touchRotateEnabled,
    focusRequest,
    fitRequest,
    // WHERE THE CAMERA STARTS, from the dungeon's own start facing
    // (rpg-project#374). Seeds the hook's azimuth once, at mount; the
    // moment a player turns the camera it is theirs. Undefined for a
    // dungeon that states none, which leaves the historical 45°.
    initialAzimuth: startAzimuth(startFacing),
  });

  const attackableSet = useMemo(
    () => new Set(attackableTargets ?? []),
    [attackableTargets]
  );

  const memberTargeting = selectedTargets !== undefined;
  const targetMarkerFor = (
    subject: string,
    remembered = false
  ): HexEntityProps['targetMarker'] => {
    if (!memberTargeting || remembered || !attackableSet.has(subject))
      return undefined;
    const index = selectedTargets.indexOf(subject);
    return { selected: index >= 0, order: index >= 0 ? index + 1 : undefined };
  };

  // ONE lookup for every actor, self included — the whole point of
  // rpg-dnd5e-web#961. `characterId` is the local player's member id, the
  // same key the controller stores peers under.
  const selfMovement = movements?.get(characterId);

  const membersBySubject = useMemo(
    () => new Map((otherMembers ?? []).map((m) => [m.subject, m])),
    [otherMembers]
  );

  // The ONE place a target click is resolved — both the ground plane's
  // own fallback (a click that lands on an entity's cell without going
  // through the entity's own mesh, e.g. a remembered/inert entity with no
  // handlers of its own) and each live entity's `HexEntity.onClick` call
  // this directly. See this module's own doc comment on why the entity
  // mesh needs its own wired handler at all.
  //
  // A MEMBER_KIND_WORLD subject (a placed world NPC) routes to
  // `onInteractClick` unconditionally — it is never an attack candidate, so
  // it would never appear in `attackableSet` and a click on it would
  // otherwise be silently swallowed by the gate below.
  //
  // Which branch a click takes is `targetClickIntent`'s. A remembered
  // sighting is where the creature WAS: walking toward a memory is not an
  // approach to anyone, nor a bump. CELL aiming selects a place, not a
  // victim: it submits the sighting's position through the floor seam.
  const bumpArmed = Boolean(onBumpClick) && movementPreviewEnabled;
  // The verbs a click on him offers (rpg-project#872), only while the dial
  // is on: undefined keeps every creature click exactly as it was.
  const verbsFor = useCallback(
    (
      subject: string,
      observed: SightedMember | undefined
    ): CreatureVerb[] | undefined =>
      clickToAct
        ? creatureVerbs({
            member: observed,
            attack: clickToAct.attackReach.get(subject) ?? null,
            speakListed: clickToAct.speakListed.has(subject),
            speakApproachable: clickToAct.speakApproachable,
            sittable: clickToAct.sitAt?.has(subject) ?? false,
            bumpable: bumpArmed && blocksTheWay(observed),
          })
        : undefined,
    [clickToAct, bumpArmed]
  );
  // The creature whose choices are open (D3), by subject.
  const [verbMenu, setVerbMenu] = useState<string | null>(null);
  const actOnVerb = useCallback(
    (subject: string, verb: CreatureVerb) => {
      setVerbMenu(null);
      if (!verbEnabled(verb)) return;
      if (verb.verb === 'attack') onStrikeClick?.(subject);
      else if (verb.verb === 'speak') onSpeakToClick?.(subject);
      else if (verb.verb === 'sit') onSitClick?.(subject);
      else onBumpClick?.(subject);
    },
    [onStrikeClick, onSpeakToClick, onSitClick, onBumpClick]
  );
  const handleTargetClick = useCallback(
    (subject: string) => {
      const observed = membersBySubject.get(subject);
      const intent = targetClickIntent({
        observed,
        isSelf: subject === characterId,
        memberTargeting,
        cellAim: cellAimEnabled,
        attackable: attackableSet.has(subject),
        approachArmed: Boolean(onApproachClick),
        moveArmed: bumpArmed,
        verbs: verbsFor(subject, observed),
      });
      setVerbMenu(intent === 'menu' ? subject : null);
      switch (intent) {
        case 'select':
        case 'attack':
          onEntityClick?.(subject);
          return;
        case 'aim':
          onHexClick?.(observed!.position);
          return;
        case 'interact':
          onInteractClick?.(subject);
          return;
        case 'approach':
          onApproachClick?.(subject);
          return;
        case 'bump':
          onBumpClick?.(subject);
          return;
        case 'strike':
          onStrikeClick?.(subject);
          return;
        case 'speak':
          onSpeakToClick?.(subject);
          return;
        case 'sit':
          onSitClick?.(subject);
          return;
        case 'none':
          if (observed && !memberTargeting)
            onPropUnderFigure?.(observed.position);
          return;
        case 'menu':
          return;
      }
    },
    [
      membersBySubject,
      memberTargeting,
      characterId,
      cellAimEnabled,
      onHexClick,
      attackableSet,
      onEntityClick,
      onApproachClick,
      onInteractClick,
      onBumpClick,
      onStrikeClick,
      onSpeakToClick,
      onSitClick,
      onPropUnderFigure,
      bumpArmed,
      verbsFor,
    ]
  );

  // Click-to-walk: the raycast/hover/validity machinery is the SAME
  // ground-plane convention `HexGrid`'s own `useHexInteraction` already
  // established (worldToCube, floor-membership gating) — reused rather
  // than re-derived. In practice a click that lands on a LIVE entity's
  // cell is caught by that entity's own `onClick` (wired below) before
  // it ever reaches the ground plane at all; this `hit` check remains as
  // the fallback for an entity with no handlers of its own (remembered/
  // inert — see `HexEntity`'s own `interactionProps`), so its cell still
  // never falls through to a walk attempt.
  const handleGroundClick = useCallback(
    (coord: CubeCoord) => {
      setVerbMenu(null);
      const key = coordToKey(coord);
      if (memberTargeting && key === coordToKey(myPosition)) {
        handleTargetClick(characterId);
        return;
      }
      // A GHOST IS NOT A HIT (rpg-project#961): a remembered member is
      // where someone was last seen, not someone standing there, and pathing
      // already walks through it (`occupantPassages`). Its cell is the floor:
      // the ordinary walk, or the thing standing on it (rpg-project#959).
      const hit = otherMembers?.find(
        (member) => !member.remembered && coordToKey(member.position) === key
      );
      if (hit) {
        handleTargetClick(hit.subject);
        return;
      }
      if (!memberTargeting) onHexClick?.(coord);
    },
    [
      otherMembers,
      handleTargetClick,
      onHexClick,
      memberTargeting,
      myPosition,
      characterId,
    ]
  );

  const freeAreaAim = useAreaAim(
    cellAimEnabled &&
      (areaFootprint?.shape === FootprintShape.TRIANGLE ||
        areaFootprint?.origin === FootprintOrigin.POINT),
    hexSize,
    onHexClick,
    areaFootprint?.origin === FootprintOrigin.POINT
  );

  const { groundPlaneProps, hoveredHex } = useHexInteraction({
    hexSize,
    floorTiles: scene.floorTiles,
    onHexClick: handleGroundClick,
  });

  // Which subject the pointer is directly over, reported by the entity's
  // OWN mesh (`HexEntity.onPointerOver`/`onPointerOut`, wired below) —
  // Kirk's own live-walk finding: the ground plane's `onPointerMove`
  // never resolves while the cursor is over a model sitting in front of
  // it along the same ray (the exact reason `onClick` needed the same
  // fix), so the hex-based lookup below alone only ever caught a hover on
  // bare floor, never the model itself.
  const [meshHoveredSubject, setMeshHoveredSubject] = useState<string | null>(
    null
  );

  // Clears the sticky mesh-hover the moment the subject it names STOPS
  // being an attack target it PREVIOUSLY was one -- the fight ending
  // (attackableTargets -> undefined) is the case caught live
  // (rpg-project#251 web#771: "the path looks like it continues from the
  // downed skeleton"), and a target dying/dropping out of reach mid-fight
  // is the same shape one level narrower. Necessary because `onPointerOut`
  // alone cannot be trusted to fire here: a downed/dead entity's mesh
  // typically swaps to a different pose/geometry that no longer occupies
  // the same screen space the standing pose did, so the pointer never
  // technically "leaves" a mesh that's already gone -- see this module's
  // own effectiveHoveredHex doc comment above for why a stale subject
  // then pins the WHOLE indicator (path origin included) to that entity's
  // last-known cell regardless of where the floor is hovered next.
  //
  // Deliberately keyed on "was attackable, now isn't" rather than "isn't
  // currently attackable" -- the latter would ALSO fire for a plain
  // free-roam hover (attackableTargets never defined at all, e.g. no
  // fight in progress), which must keep reporting via onHoverEntity
  // exactly as it always has. `prevAttackableRef` is this hook's only
  // memory of "was" across renders.
  const prevAttackableRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const wasAttackable = prevAttackableRef.current.has(
      meshHoveredSubject ?? ''
    );
    const stillAttackable = meshHoveredSubject
      ? (attackableTargets?.includes(meshHoveredSubject) ?? false)
      : false;
    if (meshHoveredSubject && wasAttackable && !stillAttackable) {
      setMeshHoveredSubject(null);
    }
    prevAttackableRef.current = new Set(attackableTargets ?? []);
  }, [attackableTargets, meshHoveredSubject]);

  // The EFFECTIVE hovered cell for both the indicator's rendering
  // position and the entity lookup below: the entity's own known
  // position while the pointer is over its mesh (no raycast needed — we
  // already know exactly which cell it occupies), falling back to the
  // ground plane's own raycast hit otherwise.
  const effectiveHoveredHex = useMemo(() => {
    if (memberTargeting && meshHoveredSubject === characterId)
      return myPosition;
    if (meshHoveredSubject) {
      return (
        otherMembers?.find((m) => m.subject === meshHoveredSubject)?.position ??
        hoveredHex
      );
    }
    return hoveredHex;
  }, [
    meshHoveredSubject,
    otherMembers,
    hoveredHex,
    memberTargeting,
    characterId,
    myPosition,
  ]);

  const displayedAim = freeAreaAim ?? effectiveHoveredHex;
  useEffect(() => {
    onAreaAim?.(cellAimEnabled ? displayedAim : null);
  }, [onAreaAim, cellAimEnabled, displayedAim]);

  // Which OTHER member, if any, sits under the hovered cell — the mesh's
  // own report wins outright when present; otherwise the SAME geometric
  // lookup this module has always used (cheap — otherMembers is small).
  const hoveredEntityId = useMemo(() => {
    if (meshHoveredSubject) return meshHoveredSubject;
    if (!hoveredHex) return null;
    const key = coordToKey(hoveredHex);
    if (memberTargeting && key === coordToKey(myPosition)) return characterId;
    if (!otherMembers) return null;
    return (
      otherMembers.find((m) => coordToKey(m.position) === key)?.subject ?? null
    );
  }, [
    meshHoveredSubject,
    hoveredHex,
    otherMembers,
    memberTargeting,
    characterId,
    myPosition,
  ]);

  // Presentation-only: report the hovered subject up so the panel can
  // show "Attack <name>" (or its shortfall) — this component makes no
  // affordability judgment of its own. Only fires on an actual change so
  // a caller's state setter doesn't churn every render.
  const lastReportedHoverRef = useRef<string | null>(null);
  useEffect(() => {
    if (lastReportedHoverRef.current === hoveredEntityId) return;
    lastReportedHoverRef.current = hoveredEntityId;
    onHoverEntity?.(hoveredEntityId);
  }, [hoveredEntityId, onHoverEntity]);

  const hoveredEntityIsAttackable = hoveredEntityId
    ? attackableSet.has(hoveredEntityId)
    : false;
  // The bump's hover (rpg-project#835 R8): the same decision the click
  // makes, so the hint shows exactly where a click walks into him.
  const hoveredMember = hoveredEntityId
    ? membersBySubject.get(hoveredEntityId)
    : undefined;
  const hoveredIntent = hoveredEntityId
    ? targetClickIntent({
        observed: hoveredMember,
        isSelf: hoveredEntityId === characterId,
        memberTargeting,
        cellAim: cellAimEnabled,
        attackable: hoveredEntityIsAttackable,
        approachArmed: Boolean(onApproachClick),
        moveArmed: bumpArmed,
        verbs: verbsFor(hoveredEntityId, hoveredMember),
      })
    : 'none';
  const hoveredEntityIsBumpable = hoveredIntent === 'bump';
  // The hover names what the click does before it is made (rpg-project#872
  // D1): "Attack Guard", "Speak to Guard", the choices, or "Out of reach".
  const hoverAct = useMemo((): HoverAct | null => {
    if (!hoveredEntityId || !hoveredMember || !clickToAct) return null;
    const verbs = verbsFor(hoveredEntityId, hoveredMember) ?? [];
    const name = hoveredMember.name;
    if (hoveredIntent === 'menu') {
      return {
        hint: verbs.map((verb) => verbLabel(verb, name)).join(' · '),
        tone: 'verb',
        walkTo: null,
      };
    }
    if (hoveredIntent === 'strike') {
      const reach = clickToAct.attackReach.get(hoveredEntityId);
      return {
        hint: `Attack ${name}`,
        tone: 'attack',
        walkTo: reach?.kind === 'approach' ? positionToCube(reach.cell) : null,
      };
    }
    if (hoveredIntent === 'sit') {
      return { hint: 'Sit down', tone: 'verb', walkTo: null };
    }
    if (hoveredIntent === 'speak') {
      return { hint: `Speak to ${name}`, tone: 'verb', walkTo: null };
    }
    if (
      hoveredIntent === 'none' &&
      verbs.length === 1 &&
      !verbEnabled(verbs[0]!)
    ) {
      return { hint: 'Out of reach', tone: 'refused', walkTo: null };
    }
    return null;
  }, [hoveredEntityId, hoveredMember, clickToAct, verbsFor, hoveredIntent]);
  // Attack hover remains its own orange target affordance. Every other floor
  // marker is prospective movement and therefore exists only while Move is
  // explicitly selected (or an exploration caller keeps the default enabled).
  const moveIndicatorHovered =
    !memberTargeting &&
    (movementPreviewEnabled || hoveredEntityIsAttackable || hoverAct)
      ? effectiveHoveredHex
      : null;
  const moveIndicatorSelection = useMoveIndicator({
    hovered: moveIndicatorHovered,
    from: myPosition,
    pathIndex,
    locked: turnLocked,
    hoveredEntityId,
    attackable: hoveredEntityIsAttackable,
    bumpable: hoveredEntityIsBumpable,
    budgetFeet: movementBudgetFeet,
    act: hoverAct,
  });

  // The open choices follow the creature's live sighting and the server's
  // current offers; a memory, or a creature with nothing left to offer,
  // closes them.
  const verbMenuMember = verbMenu ? membersBySubject.get(verbMenu) : undefined;
  const verbMenuVerbs =
    verbMenu && verbMenuMember && !verbMenuMember.remembered
      ? (verbsFor(verbMenu, verbMenuMember) ?? [])
      : [];
  useEffect(() => {
    if (!verbMenu) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setVerbMenu(null);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [verbMenu]);

  // The passive, persistent in-reach rings — every attackable target's
  // own cell, at the quiet opacity (see this module's own doc comment).
  // The hovered one additionally gets `MoveIndicator`'s own brighter
  // 'target' ring on top (rendered separately below), which is the
  // "hover can add a little more" Kirk asked for — no extra state needed
  // here, the two simply layer.
  // The mover being asked about, resolved through the same roster the
  // in-reach rings use — a remembered (last-known-position) sighting is not
  // ringed, because the question is about where the mover IS.
  const reactionMoverMember = useMemo(
    () =>
      reactionMover
        ? (otherMembers ?? []).find(
            (m) => !m.remembered && m.subject === reactionMover
          )
        : undefined,
    [otherMembers, reactionMover]
  );

  const attackableRingPositions = useMemo(
    () =>
      (otherMembers ?? []).filter(
        (m) => !m.remembered && attackableSet.has(m.subject)
      ),
    [otherMembers, attackableSet]
  );

  // Benchmark harness (rpg-project#750): ?perfProbe samples frame time and
  // draw calls in current play; read once, development-like builds only.
  const perfProbe = useMemo(() => readPerfProbeQuery(), []);
  const figure = useRef<THREE.Group>(null);
  const [clearance] = useState(() => new PlayerClearance());

  return (
    <>
      {perfProbe && (
        <DevPerfProbe windowMs={perfProbe.windowMs} label={perfProbe.label} />
      )}
      <PerfMarkFirstFrame name="play:first-frame" />
      <ClearanceView.Provider value={clearance}>
        <RoomCutawayView scene={scene} seat={myPosition} size={hexSize}>
          <DungeonEnvironment
            scene={scene}
            focus={{ x: target.x, z: target.z }}
            hexSize={hexSize}
            doors={doors}
            onDoorClick={onDoorClick}
            dungeonKey={dungeonKey}
            compositionSource={compositionSource}
          />
        </RoomCutawayView>
      </ClearanceView.Provider>
      {/* THE WAYS OUT, MARKED FROM THE START (Kirk's walk, 2026-09-04:
          he dropped the heirloom leaving from the wrong cell because the
          map never said where the exit was). Drawing only — Leave stays
          offered wherever the member stands. */}
      <SessionExitMarkers exits={scene.exits} hexSize={hexSize} />
      {/* Invisible input plane follows the actual known floor bounds. */}
      <mesh
        position={pickingBounds.position}
        rotation={[-Math.PI / 2, 0, 0]}
        {...groundPlaneProps}
      >
        <planeGeometry args={pickingBounds.size} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <LocalWorldDieWarmup />
      <SightAreaOverlay areas={sightAreas} hexSize={hexSize} />
      {presentationLayer}
      {voices?.map((voice) => (
        <VoiceCue
          key={voice.id}
          x={voice.x}
          y={voice.y}
          line={voice.line}
          hexSize={hexSize}
        />
      ))}
      <AreaFootprintPreview
        footprint={areaFootprint}
        caster={myPosition}
        aimed={displayedAim}
        hexSize={hexSize}
      />
      {cellAimEnabled &&
        (otherMembers ?? [])
          .filter(
            (member) =>
              !member.remembered && areaTargets?.includes(member.subject)
          )
          .map((member) => (
            <AreaTargetOutline
              key={`area-target-${member.subject}`}
              position={member.position}
              hexSize={hexSize}
            />
          ))}
      {!memberTargeting &&
        attackableRingPositions.map((member) => (
          <PathPreview
            key={`attackable-ring-${member.subject}`}
            path={[member.position]}
            hexSize={hexSize}
            color={ATTACKABLE_RING_COLOR}
            opacity={ATTACKABLE_RING_OPACITY}
          />
        ))}
      {reactionMoverMember && (
        <PathPreview
          key={`reaction-mover-ring-${reactionMoverMember.subject}`}
          path={[reactionMoverMember.position]}
          hexSize={hexSize}
          color={REACTION_MOVER_RING_COLOR}
          opacity={REACTION_MOVER_RING_OPACITY}
        />
      )}
      <MoveIndicator
        selection={moveIndicatorSelection}
        hexSize={hexSize}
        hovered={moveIndicatorHovered}
        bumpHint={
          hoveredMember ? `Walk up to ${hoveredMember.name}` : undefined
        }
      />
      {verbMenu && verbMenuMember && verbMenuVerbs.length > 0 && (
        <CreatureVerbMenu
          subject={verbMenu}
          name={verbMenuMember.name}
          position={verbMenuMember.position}
          hexSize={hexSize}
          verbs={verbMenuVerbs}
          onChoose={actOnVerb}
          onClose={() => setVerbMenu(null)}
        />
      )}
      <HexEntity
        clearanceAnchor={figure}
        entityId={characterId}
        targetMarker={targetMarkerFor(characterId)}
        speech={speech?.get(characterId)}
        // YOUR OWN FIGURE NEVER HIDES WHAT YOU STAND ON (rpg-project#959):
        // the figure's mesh takes every click on it (and stops it reaching
        // the floor), so off targeting, a click on it is a click on the prop
        // under it, if any.
        onClick={
          memberTargeting
            ? handleTargetClick
            : onPropUnderFigure
              ? () => onPropUnderFigure(myPosition)
              : undefined
        }
        onPointerOver={memberTargeting ? setMeshHoveredSubject : undefined}
        onPointerOut={
          memberTargeting ? () => setMeshHoveredSubject(null) : undefined
        }
        name={characterName}
        position={myPosition}
        presentationDrift={selfDrift}
        type="player"
        hexSize={hexSize}
        classRefId={classRefId}
        raceRefId={raceRefId}
        customization={
          localCustomization ?? (localHair ? { hair: localHair } : undefined)
        }
        isDowned={localIsDowned}
        mainHandPresentation={mainHandPresentation}
        offHandPresentation={offHandPresentation}
        movePath={selfMovement?.route}
        moveSeq={selfMovement?.seq}
        moveKind={selfMovement?.kind}
        moveContinuesFrom={selfMovement?.continuedFrom}
        onMovementLanding={onLocalLanding}
        deferPositionReconciliation={
          heldMovementMembers?.has(characterId) ?? false
        }
        onMovementPresentationComplete={(entityId, completedMoveSeq) =>
          onMovementPainted?.(
            entityId,
            completedMoveSeq,
            selfMovement?.route.length ?? 0
          )
        }
      />
      {otherMembers?.map((member) => (
        // rpg-dnd5e-web#792: a PLAYER-kind sighting routes to HexEntity's
        // player path — same path the local player renders through below,
        // just with no `character`/`classRefId` of its own (sighted
        // players carry neither; GetCharacterData is owner-gated per
        // rpg-api#814, so this component never fetches another player's
        // sheet). HexEntity's own class-model resolution already treats a
        // missing classRefId as "no class GLB mapped" and falls back to
        // its MediumHumanoid placeholder in the NEUTRAL 'human' variant —
        // the same degrade-to-known-placeholder rule #479 already
        // established for an unmapped class, reused here for a genuinely
        // absent one. Everything else (MONSTER, and UNSPECIFIED per
        // `SightedMember.kind`'s own doc comment) keeps the monster path,
        // `monsterRefId` included — `sightingEntities.ts` already leaves
        // that field undefined for a PLAYER subject, so passing it through
        // unconditionally is safe for both branches.
        <HexEntity
          key={member.subject}
          entityId={member.subject}
          targetMarker={targetMarkerFor(member.subject, member.remembered)}
          speech={speech?.get(member.subject)}
          name={member.name}
          position={member.position}
          movePath={movements?.get(member.subject)?.route}
          moveSeq={movements?.get(member.subject)?.seq}
          moveKind={movements?.get(member.subject)?.kind}
          moveContinuesFrom={movements?.get(member.subject)?.continuedFrom}
          deferPositionReconciliation={
            !member.remembered &&
            (heldMovementMembers?.has(member.subject) ?? false)
          }
          seenFacingDegrees={facingWhileWalking(
            member.facingDegrees,
            movements?.get(member.subject)
          )}
          onMovementPresentationComplete={(entityId, completedMoveSeq) =>
            onMovementPainted?.(
              entityId,
              completedMoveSeq,
              movements?.get(entityId)?.route.length ?? 0
            )
          }
          type={
            member.kind === MemberKind.PLAYER
              ? 'player'
              : member.kind === MemberKind.WORLD
                ? 'npc'
                : 'monster'
          }
          hexSize={hexSize}
          classRefId={
            member.kind === MemberKind.PLAYER
              ? roster?.get(member.subject)?.classRef
              : undefined
          }
          raceRefId={
            member.kind === MemberKind.PLAYER
              ? roster?.get(member.subject)?.raceRef || undefined
              : undefined
          }
          customization={
            member.kind === MemberKind.PLAYER
              ? roster?.get(member.subject)?.customization
              : undefined
          }
          monsterRefId={
            monsterRefIdFrom(roster?.get(member.subject)?.monsterRef) ??
            member.monsterRefId
          }
          appearanceRef={
            member.kind === MemberKind.MONSTER
              ? roster?.get(member.subject)?.appearanceRef || undefined
              : undefined
          }
          materialChannels={
            member.kind === MemberKind.MONSTER
              ? materialChannelsFromProto(
                  roster?.get(member.subject)?.materialChannels,
                  `member ${member.subject}.materialChannels`
                )
              : undefined
          }
          activityCue={activityCues?.get(member.subject)}
          onActivityCueConsumed={(target, id) =>
            onActivityCueConsumed?.({ member: target, id })
          }
          defaultActivityRef={
            member.kind === MemberKind.MONSTER
              ? roster?.get(member.subject)?.defaultActivityRef || undefined
              : undefined
          }
          // What a status the creature holds gives it, beside the authored
          // default; a player's body has no activity profile, so none is handed.
          statusActivityRef={
            member.kind === MemberKind.MONSTER
              ? roster?.get(member.subject)?.statusActivityRef || undefined
              : undefined
          }
          // THE RING IS WHAT THIS PLAYER BELIEVES, falling back to what the
          // roster knows (rpg-project#458). The sighting's own stance is
          // per-observer testimony and wins when it has a word; an empty one
          // means this observer holds no belief, which is a different claim
          // from "neutral" and resolves to the faction colour the ring has
          // always been.
          //
          // BOTH BRANCHES RUN. A creature in a faction answers hostile,
          // neutral or allied and gets a stance colour; one the run cannot
          // place — in NO FACTION at all, which a world NPC is — answers empty
          // and takes the roster fallback. Empty is the wire's own "no word for
          // it" and is NOT a synonym for neutral: resolving it into one would
          // draw a confident ring around a creature whose side is unknown.
          //
          // EVERY VIEWER STILL SEES THE SAME COLOURS, and will until `pretend`
          // lands: with no deception in play a believed stance equals the
          // derived one. It is read per viewer anyway, because a stance taken
          // live off the graph could only ever be true.
          factionColor={
            stanceRingColor(member.stance) ??
            factionPalette.get(roster?.get(member.subject)?.faction ?? '')
          }
          knowledgeState={member.remembered ? 'remembered' : undefined}
          // Observed hands, not the peer's sheet — this component never
          // fetches another player's sheet, and could not honestly draw from
          // one anyway: what a viewer is entitled to see is what their own
          // sighting recorded (rpg-toolkit#1615). Undefined equipment means
          // no sheet/presentation answer was observed, and it
          // stays undefined rather than resolving to "unarmed" — a peer whose
          // observation has not arrived must not be drawn empty-handed.
          observedMainHandRef={
            member.kind === MemberKind.MONSTER
              ? member.equipment?.mainHand
              : undefined
          }
          mainHandPresentation={
            member.kind === MemberKind.PLAYER && member.equipment
              ? resolveMainHandPresentationByRefKey(member.equipment.mainHand)
                  .presentation
              : undefined
          }
          offHandPresentation={
            member.equipment
              ? resolveOffHandPresentationByRefKey(member.equipment.offHand)
                  .presentation
              : undefined
          }
          isDowned={
            member.kind === MemberKind.PLAYER &&
            isSightedDowned(member.standing)
          }
          isDead={
            member.kind === MemberKind.MONSTER &&
            isSightedDowned(member.standing)
          }
          onClick={handleTargetClick}
          onPointerOver={setMeshHoveredSubject}
          onPointerOut={() => setMeshHoveredSubject(null)}
        />
      ))}
      <ClearanceFrames view={clearance} figure={figure} />
    </>
  );
}

/**
 * The Canvas wrapper. Orthographic isometric camera at the same
 * `CAMERA_OFFSET` and shared zoom/pitch treatment as `HexGrid`, so the session
 * route keeps the approved tabletop planning view when pulled out and flattens
 * toward the minis when zoomed in. `useCameraControls`
 * (WASD/Q-E/wheel/right-drag) takes over placement from there.
 */
export function SessionCanvas(props: SessionCanvasProps) {
  // Mount-time Canvas config only — see HexGrid.tsx's own `canvasDials` doc
  // comment: a drawer edit to zoomStart/fovDeg takes effect at the next
  // remount (the `key` below only follows `perspective`, which is
  // URL-only and never changes live).
  const cameraDials = useCameraDials();
  return (
    <Canvas
      key={cameraDials.perspective ? 'persp' : 'ortho'}
      orthographic={!cameraDials.perspective}
      frameloop="demand"
      camera={{
        // NOT WHERE THE AIMING HAPPENS. `useCameraControls`' mount effect
        // computes the seat from its own azimuth and distance and calls
        // `camera.position.set(...)`, so this prop is overwritten before
        // the first frame — the start's facing seeds the hook instead
        // (`startAzimuth.ts`). Left as the historical constant because it
        // is still the position the camera holds for the instant before
        // that effect runs.
        position: CAMERA_OFFSET,
        near: 0.1,
        far: 1000,
        ...(cameraDials.perspective
          ? { fov: cameraDials.fovDeg }
          : { zoom: cameraDials.zoomStart }),
      }}
      style={sessionCanvasStyle(props)}
    >
      <SessionScene {...props} />
    </Canvas>
  );
}

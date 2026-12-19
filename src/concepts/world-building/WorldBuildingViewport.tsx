import { paletteNameForRef } from '@/author/paletteData';
import {
  cubeToWorld,
  HEX_SIZE,
  hexCorners,
} from '@/components/hex-grid/hexMath';
import type { PropModelBounds } from '@/components/hex-grid/PropModel';
import { useRememberedModelTint } from '@/components/hex-grid/useRememberedModelTint';
import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import { projectCompositionPointLights } from '@/compositions/compositionLightSources';
import { DevPerfProbe } from '@/dev/DevPerfProbe';
import { readPerfProbeQuery } from '@/dev/perfProbeQuery';
import { DUNGEON_POINT_LIGHT_BUDGET } from '@/rendering/dungeonLighting';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import type {
  RegionLightingDiagnostic,
  RegionLightingMaterialBinding,
} from '@/rendering/regionLightingMaterials';
import { RegionLightingSurfaceProvider } from '@/rendering/RegionLightingSurfaceProvider';
import { VisualPointLights } from '@/rendering/visualPointLights';
import { selectBoundedVisualPointLights } from '@/rendering/visualPointLightSelection';
import { OrbitControls } from '@react-three/drei';
import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from '@react-three/fiber';
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import type {
  OrbitControls as OrbitControlsImpl,
  TransformControls as TransformControlsImpl,
} from 'three-stdlib';
import type { StudioWallEditing } from '../encounter-studio/studioSession';
import { WORLD_BUILDING_CATALOG_BY_REF } from './catalog';
import { authoredActorName } from './creaturePalette';
import { FurnitureBatches } from './furnitureBatches';
import { createGroundBoundaryGeometry } from './groundBoundaryGeometry';
import {
  compositionGuideBounds,
  type MeasuredWorldPropBounds,
} from './placementGuides';
import { hasGroundAppearance } from './regionGroundTiles';
import { RegionLabels3D, type RegionLabel3D } from './RegionLabels3D';
import type { RegionLightingProjection } from './regionLighting';
import { layoutRepeatedProps, type RepeatLayoutInput } from './repeatPlacement';
import { RepeatPlacementPreview } from './RepeatPlacementPreview';
import {
  ROOM_MONSTER_COLOR,
  ROOM_START_COLOR,
  RoomActorMarkers,
  RoomActorPreview,
} from './RoomActorMarkers';
import {
  type RoomDoorBinding,
  type RoomHexCell,
  type RoomMonsterBinding,
  type RoomMonsterPlacement,
  type RoomPropDeclaration,
  type RoomRegion,
} from './roomDraft';
import { createWalkableHexFillGeometry } from './roomHexGeometry';
import { selectionClosure } from './sceneState';
import type { SiteConcealments } from './siteScope';
import { StructuralConcealmentGuides } from './StructuralConcealmentGuides';
import { snapWallPoint } from './structuralWallEditing';
import type { StructuralWall } from './structuralWalls';
import { StructuralWallVisual } from './StructuralWallVisual';
import type { StudioArrangeTarget } from './studioArrange';
import { bindStudioCameraFocus } from './studioCameraFocus';
import type { StudioDoorEditing } from './studioDoorEditing';
import type { WorldPoint, WorldScene, WorldTransform } from './types';
import { usePresentationWorkspace } from './usePresentationWorkspace';
import { constrainWallPoint, wallAngleReference } from './wallAngleConstraint';
import {
  snapPerpendicularCorner,
  type WallCornerJoin,
} from './wallCornerJoins';
import { snapEndpoint, type WallConstraint } from './wallDrawConstraint';
import type { SectionPlacement } from './WallSectionPlacement';
import { WorkspaceCellOverlay } from './WorkspaceCellOverlay';
import {
  createWorkspaceFloorGeometry,
  workspaceFloorRaycast,
} from './workspaceFloorGeometry';
import { WorkspaceFloorUnderlay } from './WorkspaceFloorUnderlay';
import type { RoomWorkspace, WorkspaceBounds } from './workspaceGeometry';
import {
  rectangleOf,
  workspaceBounds,
  workspaceCellAtPoint,
  workspaceCells,
} from './workspaceGeometry';
import { createWorkspaceRectangleSelection } from './workspaceRectangleSelection';
import { MAX_WORLD_COORD } from './worldBounds';
import type { WorldBuildingDragPayload } from './worldBuildingDrag';
import {
  WorldBuildingDropInteraction,
  WorldBuildingTransformGizmo,
  type WorldBuildingTool,
} from './WorldBuildingInteraction';
import {
  resolveWorldSelectionId,
  type WorldBuildingDropTarget,
} from './worldBuildingPointer';
import {
  WorldPlacementGuideControl,
  WorldPlacementGuides,
} from './WorldPlacementGuides';
import { WorldPropModel } from './WorldPropModel';

export interface WorldBuildingViewportProps {
  /** New identity requests one camera fit. Never limits picking or scene content. */
  cameraFrame?: { bounds: WorkspaceBounds };
  /** Last committed scene. Transform previews never replace this value. */
  scene: WorldScene;
  /** The studio's resolved regions, named in their derived colours
   * (rpg-project#577 S3-T7). Display-only; absent draws none. */
  regionLabels?: readonly RegionLabel3D[];
  previewScene: WorldScene | null;
  selectedIds: readonly string[];
  tool: WorldBuildingTool;
  activeDrag: WorldBuildingDragPayload | null;
  placementDegrees?: number;
  brushRef?: string | null;
  brushOverrides?: WorldScene['items'][number]['materialOverrides'];
  onSelect: (ids: string[]) => void;
  onDrop: (
    payload: WorldBuildingDragPayload,
    target: WorldBuildingDropTarget
  ) => void;
  onDragFinished: () => void;
  onTransformPreview: (scene: WorldScene | null) => void;
  onTransformCommit: (scene: WorldScene) => void;
  onTransformReject: (message: string) => void;
  onAssetState: (id: string, state: 'loaded' | 'error') => void;
  /** Every placed prop's measured world bounds, reported as each one loads.
   * The composition guide aggregates these; the builder also seeds an authored
   * movement/sight footprint from them (`declarationFootprint.ts`), so an
   * author's blocker starts the size of the mesh instead of 1×1. Reported in
   * world units by both model loaders. */
  onMeasuredBounds?: (id: string, measurement: MeasuredWorldPropBounds) => void;
  roomAuthoring?: {
    /** Committed Studio-only configured/resolved areas; no preview acquisition. */
    regionLighting?: RegionLightingProjection;
    roomFinishes?: import('./wallFinishProjection').WallFinishProjection;
    patternRegionId?: string;
    tool:
      | 'select'
      | 'move'
      | 'rotate'
      | 'paint'
      | 'erase'
      | 'rectangle'
      | 'repeat'
      | 'monster'
      | 'start'
      | 'wall'
      | 'door';
    doorEditing?: StudioDoorEditing;
    /** Studio only: a select-tool click on a workspace floor cell selects
     * that hex. Absent keeps the legacy clear-the-scene-selection click. */
    onSelectHex?(cell: RoomHexCell): void;
    intentEpoch?: number;
    /** The floor: the union of the authored regions (rpg-project#725). */
    floorCells: readonly RoomHexCell[];
    /** Appearance only; these regions do not supply a second floor universe. */
    groundRegions?: readonly RoomRegion[];
    concealments?: SiteConcealments;
    activeConcealmentId?: string | null;
    onConcealmentCellPick?: (cell: RoomHexCell) => void;
    onConcealmentPropPick?: (id: string) => void;
    /** The grid to draw, derived from the content bounds; never stored
     * (rpg-project#725 R3). */
    workspace: RoomWorkspace;
    propDeclarations: Readonly<Record<string, RoomPropDeclaration>>;
    onWalkableGesture: (
      cells: readonly RoomHexCell[],
      mode: 'paint' | 'erase'
    ) => void;
    repeat?: Omit<RepeatLayoutInput, 'start' | 'end'> & { assetRef: string };
    repeatOverrides?: WorldScene['items'][number]['materialOverrides'];
    repeatProbe?: {
      assetRef: string;
      onBounds: (bounds: PropModelBounds) => void;
    };
    onRepeatGesture?: (
      assetRef: string,
      transforms: readonly WorldTransform[]
    ) => void;
    /** Room-only actor authoring: the placed monsters, the optional party
     * start, and their controls. These are authoring metadata only — never
     * scene props, and never a game-legality gate. */
    monsters?: readonly RoomMonsterPlacement[];
    monsterBindings?: Readonly<Record<string, RoomMonsterBinding>>;
    partyStart?: RoomHexCell | null;
    armedMonsterRef?: string | null;
    armedMonsterName?: string;
    /** Typed Studio identity. Explicit null masks legacy remembered IDs; only
     * an absent contract uses the old string consumer boundary. */
    selectedActorTarget?: Extract<
      StudioArrangeTarget,
      { kind: 'actor' | 'start' }
    > | null;
    onSelectActorTarget?: (
      target: Extract<StudioArrangeTarget, { kind: 'actor' | 'start' }> | null
    ) => void;
    selectedActorId?: string | null;
    /** A selected cast member's placements (rpg-project#575, R11). */
    highlightedActorIds?: ReadonlySet<string>;
    onSelectActor?: (actorId: string | null) => void;
    onPlaceMonster?: (cell: RoomHexCell) => void;
    onMoveMonster?: (id: string, cell: RoomHexCell) => void;
    onStartGesture?: (cell: RoomHexCell) => void;
    /** Authored structural walls, their selection, the optional snap flag and
     * the draw callback. The viewport reports a finished line; the editor
     * creates and commits the wall through the existing room history. */
    walls?: readonly StructuralWall[];
    /** Attached-door state, keyed by bound door id. Presentation preview of
     * the authored INITIAL state only; never a live engine operation. */
    doorBindings?: Readonly<Record<string, RoomDoorBinding>>;
    selectedWallId?: string | null;
    previewWall?: StructuralWall | null;
    onWallTransformPreview?: (wall: StructuralWall | null) => void;
    onWallTransformCommit?: (wall: StructuralWall) => void;
    wallSnapEnabled?: boolean;
    wallDraw?: {
      body: { height: number; thickness: number } | null;
      editing: Pick<
        StudioWallEditing,
        | 'snapEnabled'
        | 'endpointSnapEnabled'
        | 'rightAngleEnabled'
        | 'reportRefusal'
      >;
    };
    sectionPlacement?: SectionPlacement;
    onWallGesture?: (
      line: { start: WorldPoint; end: WorldPoint },
      join?: WallCornerJoin,
      joinedHeight?: number
    ) => void;
    onSelectWall?: (id: string | null) => void;
  };
}

function makeHexLines(workspace: RoomWorkspace | number): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  for (const { q, r } of workspaceCells(workspace)) {
    const center = cubeToWorld({ x: q, y: -q - r, z: r }, HEX_SIZE);
    const corners = hexCorners(center, HEX_SIZE);
    corners.forEach((corner, index) => {
      const next = corners[(index + 1) % corners.length]!;
      points.push(
        new THREE.Vector3(corner.x, DUNGEON_SURFACE_Y + 0.012, corner.z),
        new THREE.Vector3(next.x, DUNGEON_SURFACE_Y + 0.012, next.z)
      );
    });
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

function ModelFallback({ tone }: { tone: 'loading' | 'error' }) {
  return (
    <mesh position={[0, 0.3, 0]} name={`world-building-model-${tone}`}>
      <boxGeometry args={[0.5, 0.6, 0.5]} />
      <meshStandardMaterial
        color={tone === 'loading' ? '#eab308' : '#ef4444'}
        wireframe
      />
    </mesh>
  );
}

interface WorldPropVisualProps {
  furniture?: FurnitureBatches;
  item: WorldScene['items'][number];
  selected: boolean;
  onSelect: (ids: string[]) => void;
  selectedIds: readonly string[];
  isGizmoPointer: () => boolean;
  resolveSelectionId: (
    intersections: readonly THREE.Intersection[]
  ) => string | null;
  onAssetState: WorldBuildingViewportProps['onAssetState'];
  onBoundsMeasured?: (id: string, measurement: MeasuredWorldPropBounds) => void;
  onMemberPick?: (id: string) => void;
  memberColor?: string;
  visualLighting?: RegionLightingMaterialBinding;
}

export function WorldPropVisual({
  furniture,
  item,
  selected,
  onSelect,
  selectedIds,
  isGizmoPointer,
  resolveSelectionId,
  onAssetState,
  onBoundsMeasured,
  onMemberPick,
  memberColor,
  visualLighting,
}: WorldPropVisualProps) {
  const entry = WORLD_BUILDING_CATALOG_BY_REF.get(item.assetRef);
  const [measurement, setMeasurement] =
    useState<MeasuredWorldPropBounds | null>(null);
  const bounds =
    measurement?.assetRef === item.assetRef ? measurement.bounds : null;
  const { x, y, z, rotationY } = item.transform;
  const position: [number, number, number] = [x, y, z];
  // Register only the resolved model, never the fallback, proxy or overlay.
  // A ref inside Suspense retires its draw on hide and reattaches on reveal.
  const eligible =
    furniture &&
    !selected &&
    !item.materialOverrides?.length &&
    !item.materialChannels?.length &&
    (entry?.source === 'generated'
      ? entry.category === 'props' && !entry.asset.roles?.length
      : entry?.source === 'legacy' && !entry.variant.companions?.length);
  const [surface, setSurface] = useState<THREE.Group | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  // Wait for the model's passive lighting and material effects. On a large
  // import a frame can run between the host ref attaching and those effects.
  useEffect(() => {
    if (!surface || !eligible || !furniture) return;
    const retire = furniture.register(
      surface,
      item.assetRef,
      x,
      z,
      visualLighting
    );
    invalidate();
    return () => {
      retire();
      invalidate();
    };
  }, [
    surface,
    eligible,
    furniture,
    item.assetRef,
    x,
    y,
    z,
    rotationY,
    item.heightScale,
    visualLighting,
    invalidate,
  ]);
  if (!entry) return null;

  const recordBounds = (measured: PropModelBounds) => {
    setMeasurement((current) =>
      current?.assetRef === item.assetRef &&
      current.bounds.minY === measured.minY &&
      current.bounds.maxY === measured.maxY &&
      current.bounds.width === measured.width &&
      current.bounds.height === measured.height &&
      current.bounds.depth === measured.depth
        ? current
        : { assetRef: item.assetRef, bounds: measured }
    );
    onBoundsMeasured?.(item.id, {
      assetRef: item.assetRef,
      bounds: measured,
    });
    onAssetState(item.id, 'loaded');
  };

  const select = (event: ThreeEvent<PointerEvent>) => {
    if (event.button !== 0 || isGizmoPointer()) return;
    event.stopPropagation();
    const selectionId = resolveSelectionId(event.intersections) ?? item.id;
    if (onMemberPick) {
      onMemberPick(selectionId);
      return;
    }
    const nextSelection = event.shiftKey
      ? selectedIds.includes(selectionId)
        ? [...selectedIds]
        : [...selectedIds, selectionId]
      : [selectionId];
    onSelect(nextSelection);
  };

  return (
    <group
      name={`world-prop-${item.id}`}
      userData={{ worldItemId: item.id, assetRef: item.assetRef }}
    >
      <Suspense fallback={<ModelFallback tone="loading" />}>
        <ErrorBoundary
          fallback={<ModelFallback tone="error" />}
          onError={() => onAssetState(item.id, 'error')}
        >
          <group
            ref={eligible ? setSurface : undefined}
            name={`world-building-loaded-surface-${item.id}`}
            userData={
              entry.supportsDecoration
                ? { worldBuildingSupportId: item.id }
                : undefined
            }
          >
            <WorldPropModel
              entry={entry}
              materialOverrides={item.materialOverrides}
              materialChannels={item.materialChannels}
              visualLighting={visualLighting}
              position={position}
              rotationY={item.transform.rotationY}
              heightScale={item.heightScale}
              onGeneratedDiagnostic={() => onAssetState(item.id, 'error')}
              onBoundsMeasured={recordBounds}
            />
          </group>
        </ErrorBoundary>
      </Suspense>
      {bounds && (
        <mesh
          name={`world-building-interaction-${item.id}`}
          position={[
            position[0],
            position[1] + DUNGEON_SURFACE_Y + bounds.height / 2,
            position[2],
          ]}
          rotation={[0, item.transform.rotationY, 0]}
          userData={{ worldBuildingInteractionId: item.id }}
          onPointerDown={select}
        >
          <boxGeometry
            args={[
              Math.max(0.08, bounds.width),
              Math.max(0.08, bounds.height),
              Math.max(0.08, bounds.depth),
            ]}
          />
          {/* Three still raycasts the box, but skips its draw entirely. */}
          <meshBasicMaterial visible={false} />
        </mesh>
      )}
      {(selected || memberColor) && bounds && (
        <mesh
          name={`world-building-selection-${item.id}`}
          position={[
            position[0],
            position[1] + DUNGEON_SURFACE_Y + bounds.height / 2,
            position[2],
          ]}
          rotation={[0, item.transform.rotationY, 0]}
          raycast={() => null}
        >
          <boxGeometry
            args={[
              Math.max(0.1, bounds.width + 0.06),
              Math.max(0.1, bounds.height + 0.06),
              Math.max(0.1, bounds.depth + 0.06),
            ]}
          />
          <meshBasicMaterial
            color={memberColor ?? '#67e8f9'}
            wireframe
            depthTest={false}
            toneMapped={false}
          />
        </mesh>
      )}
    </group>
  );
}

/** Fit all four floor corners in the current orbit, not a sphere around
 * the site origin. A corner toward the camera needs its depth added back. */
function roomDistance(
  bounds: WorkspaceBounds,
  target: THREE.Vector3,
  direction: THREE.Vector3,
  camera: THREE.PerspectiveCamera
): number {
  const right = new THREE.Vector3(direction.z, 0, -direction.x);
  if (right.lengthSq() === 0) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(direction, right);
  const vertical = Math.tan(
    THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2)
  );
  let distance = 4; // OrbitControls minimum
  for (const x of [bounds.minX, bounds.maxX])
    for (const z of [bounds.minZ, bounds.maxZ]) {
      const corner = new THREE.Vector3(x, 0, z).sub(target);
      const fit =
        Math.max(
          Math.abs(corner.dot(right)) / camera.aspect,
          Math.abs(corner.dot(up))
        ) / vertical;
      distance = Math.max(
        distance,
        corner.dot(direction) + fit * 1.12 + camera.near
      );
    }
  return distance;
}

function WorldBuildingCameraControls({
  cameraFrame,
  enabled,
  studioCanvas = false,
  maxDistance = 26,
  workspace,
}: {
  enabled: boolean;
  studioCanvas?: boolean;
  maxDistance?: number;
  workspace?: RoomWorkspace;
  cameraFrame?: WorldBuildingViewportProps['cameraFrame'];
}) {
  const { camera, gl, scene } = useThree();
  const focusRef = useRef<ReturnType<typeof bindStudioCameraFocus> | null>(
    null
  );
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const recordCamera = useCallback(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    gl.domElement.dataset.worldBuildingCamera = JSON.stringify({
      position: camera.position.toArray(),
      target: controls.target.toArray(),
    });
  }, [camera.position, gl.domElement]);
  useEffect(recordCamera, [recordCamera]);
  const extent = useMemo(
    () =>
      workspace && rectangleOf(workspace) ? workspaceBounds(workspace) : null,
    [workspace]
  );
  const fittedRectangle = useRef(false);
  const appliedFrame =
    useRef<WorldBuildingViewportProps['cameraFrame']>(undefined);
  const perspectiveCamera = camera as THREE.PerspectiveCamera;
  useEffect(() => {
    const controls = controlsRef.current;
    if (!studioCanvas || !controls || !perspectiveCamera.isPerspectiveCamera)
      return;
    const focus = bindStudioCameraFocus(
      controls,
      perspectiveCamera,
      gl.domElement,
      scene,
      recordCamera
    );
    focusRef.current = focus;
    return () => {
      focus.dispose();
      focusRef.current = null;
    };
  }, [studioCanvas, perspectiveCamera, gl.domElement, scene, recordCamera]);
  useEffect(() => {
    if (!perspectiveCamera.isPerspectiveCamera) return;
    if (cameraFrame && appliedFrame.current === cameraFrame) return;
    appliedFrame.current = cameraFrame;
    focusRef.current?.reset();
    if (!extent && !cameraFrame) {
      if (fittedRectangle.current) {
        camera.position.set(8, 9, 8);
        perspectiveCamera.far = 100;
        perspectiveCamera.updateProjectionMatrix();
        controlsRef.current?.target.set(0, 0.6, 0);
        controlsRef.current?.update();
        fittedRectangle.current = false;
      }
      return;
    }
    fittedRectangle.current = true;
    // Fit at the existing orientation; no gameplay preset or mouse changes.
    const site = extent ?? cameraFrame!.bounds;
    const radius = Math.hypot(
      Math.max(Math.abs(site.minX), Math.abs(site.maxX)),
      Math.max(Math.abs(site.minZ), Math.abs(site.maxZ))
    );
    // Read aspect when fitting a new workspace. A dock/resize changes the
    // projection, not the author's orbit distance or panned target.
    const aspect = perspectiveCamera.aspect;
    const halfFov = Math.min(
      THREE.MathUtils.degToRad(perspectiveCamera.fov / 2),
      Math.atan(
        Math.tan(THREE.MathUtils.degToRad(perspectiveCamera.fov / 2)) * aspect
      )
    );
    const siteDistance = (radius / Math.sin(halfFov)) * 1.08;
    const target = new THREE.Vector3(0, 0.6, 0);
    const direction = camera.position
      .clone()
      .sub(controlsRef.current?.target ?? target);
    if (direction.lengthSq() === 0) direction.set(8, 8.4, 8);
    direction.normalize();
    let distance = siteDistance;
    if (cameraFrame) {
      const { bounds } = cameraFrame;
      target.set(
        (bounds.minX + bounds.maxX) / 2,
        0.6,
        (bounds.minZ + bounds.maxZ) / 2
      );
      distance = roomDistance(bounds, target, direction, perspectiveCamera);
    }
    camera.position.copy(direction.multiplyScalar(distance).add(target));
    const reach = Math.max(maxDistance, siteDistance * 2, distance * 2);
    perspectiveCamera.far = Math.max(100, distance + reach + radius * 4);
    if (controlsRef.current) controlsRef.current.maxDistance = reach;
    perspectiveCamera.updateProjectionMatrix();
    controlsRef.current?.target.copy(target);
    controlsRef.current?.update();
    recordCamera();
  }, [
    camera,
    perspectiveCamera,
    extent,
    maxDistance,
    recordCamera,
    cameraFrame,
  ]);
  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={enabled}
      target={[0, 0.6, 0]}
      minDistance={studioCanvas ? 0.75 : 4}
      zoomToCursor={studioCanvas}
      maxDistance={maxDistance}
      maxPolarAngle={Math.PI / 2.05}
      mouseButtons={{
        LEFT: -1 as THREE.MOUSE,
        MIDDLE: THREE.MOUSE.ROTATE,
        RIGHT: -1 as THREE.MOUSE,
      }}
      enablePan
      enableRotate
      enableZoom
      enableDamping
      onChange={recordCamera}
    />
  );
}

function RoomAuthoringDeclarations({
  scene,
  authoring,
  rectanglePreview,
}: {
  scene: WorldScene;
  authoring: NonNullable<WorldBuildingViewportProps['roomAuthoring']>;
  rectanglePreview: readonly RoomHexCell[];
}) {
  const fillGeometry = useMemo(() => createWalkableHexFillGeometry(), []);
  useEffect(() => () => fillGeometry.dispose(), [fillGeometry]);
  const rectangular = rectangleOf(authoring.workspace) !== null;
  const showWalkableFill = !hasGroundAppearance(authoring.groundRegions ?? []);
  return (
    <group name="room-authored-declarations">
      {showWalkableFill &&
        (rectangular ? (
          <WorkspaceCellOverlay
            name="room-walkable-cells"
            cells={authoring.floorCells}
            geometry={fillGeometry}
            y={DUNGEON_SURFACE_Y + 0.018}
            color="#34d399"
            opacity={0.34}
          />
        ) : (
          authoring.floorCells.map((cell) => {
            const center = cubeToWorld(
              { x: cell.q, y: -cell.q - cell.r, z: cell.r },
              HEX_SIZE
            );
            return (
              <mesh
                key={`${cell.q},${cell.r}`}
                name={`room-walkable-${cell.q}-${cell.r}`}
                position={[center.x, DUNGEON_SURFACE_Y + 0.018, center.z]}
                geometry={fillGeometry}
                raycast={() => null}
              >
                <meshBasicMaterial
                  color="#34d399"
                  transparent
                  opacity={0.34}
                  depthWrite={false}
                />
              </mesh>
            );
          })
        ))}
      {rectangular
        ? Object.entries(authoring.concealments ?? {}).map(([id, spec]) => (
            <WorkspaceCellOverlay
              key={id}
              name={`room-concealment-${id}-cells`}
              cells={spec.cells ?? []}
              geometry={fillGeometry}
              y={DUNGEON_SURFACE_Y + 0.021}
              color={
                id === authoring.activeConcealmentId ? '#fbbf24' : '#c084fc'
              }
              opacity={0.6}
            />
          ))
        : Object.entries(authoring.concealments ?? {}).flatMap(([id, spec]) =>
            (spec.cells ?? []).map((cell) => {
              const center = cubeToWorld(
                { x: cell.q, y: -cell.q - cell.r, z: cell.r },
                HEX_SIZE
              );
              return (
                <mesh
                  key={`${id}-${cell.q},${cell.r}`}
                  name={`room-concealment-${id}-${cell.q}-${cell.r}`}
                  position={[center.x, DUNGEON_SURFACE_Y + 0.021, center.z]}
                  geometry={fillGeometry}
                  raycast={() => null}
                >
                  <meshBasicMaterial
                    color={
                      id === authoring.activeConcealmentId
                        ? '#fbbf24'
                        : '#c084fc'
                    }
                    transparent
                    opacity={0.6}
                    depthWrite={false}
                  />
                </mesh>
              );
            })
          )}
      {rectangular ? (
        <WorkspaceCellOverlay
          name="room-rectangle-preview-cells"
          cells={rectanglePreview}
          geometry={fillGeometry}
          y={DUNGEON_SURFACE_Y + 0.022}
          color="#67e8f9"
          opacity={0.48}
        />
      ) : (
        rectanglePreview.map((cell) => {
          const center = cubeToWorld(
            { x: cell.q, y: -cell.q - cell.r, z: cell.r },
            HEX_SIZE
          );
          return (
            <mesh
              key={`preview-${cell.q},${cell.r}`}
              name={`room-rectangle-preview-${cell.q}-${cell.r}`}
              position={[center.x, DUNGEON_SURFACE_Y + 0.022, center.z]}
              geometry={fillGeometry}
              raycast={() => null}
            >
              <meshBasicMaterial
                color="#67e8f9"
                transparent
                opacity={0.48}
                depthWrite={false}
              />
            </mesh>
          );
        })
      )}
      {scene.items.flatMap((item) => {
        const declaration = authoring.propDeclarations[item.id];
        if (!declaration) return [];
        const footprint = declaration.footprint;
        return [
          <group
            key={item.id}
            position={[
              item.transform.x,
              DUNGEON_SURFACE_Y + 0.035,
              item.transform.z,
            ]}
            rotation={[0, item.transform.rotationY, 0]}
          >
            <mesh
              name={`room-footprint-${item.id}`}
              position={[footprint.offsetX, 0, footprint.offsetZ]}
              rotation={[-Math.PI / 2, 0, 0]}
              raycast={() => null}
            >
              <planeGeometry args={[footprint.width, footprint.depth]} />
              <meshBasicMaterial
                color={declaration.blocksMovement ? '#fb7185' : '#fbbf24'}
                wireframe
                transparent
                opacity={0.95}
                depthTest={false}
              />
            </mesh>
          </group>,
        ];
      })}
    </group>
  );
}

function GroundLightingTreatment({
  mesh,
  visualLighting,
}: {
  mesh: React.RefObject<THREE.Mesh | null>;
  visualLighting?: RegionLightingMaterialBinding;
}): null {
  useRememberedModelTint(
    mesh,
    false,
    undefined,
    visualLighting,
    'workspace-ground'
  );
  return null;
}
const EMPTY_REGION_LIGHTING: RegionLightingProjection = { areas: [] };
const IGNORE_LIGHTING_DIAGNOSTIC = (): void => {};

export function WorldSceneContents(
  props: WorldBuildingViewportProps & {
    showCompositionBounds: boolean;
    studioCanvas?: boolean;
    onLightingDiagnostic?: (diagnostic: RegionLightingDiagnostic) => void;
    onLightingDiagnosticsChange?: (
      diagnostics: readonly RegionLightingDiagnostic[]
    ) => void;
  }
) {
  const {
    scene,
    previewScene,
    selectedIds,
    tool,
    activeDrag,
    onSelect,
    onMeasuredBounds,
  } = props;
  const { gl, camera, viewport: cameraViewport, size, invalidate } = useThree();
  // A room edit can change only imperative materials, batches or camera
  // projection. Present the committed result even without a pointer event.
  useEffect(() => {
    invalidate();
  });
  const wallScale = (p: WorldPoint) =>
    size.width /
    cameraViewport.getCurrentViewport(camera, new THREE.Vector3(p.x, 0, p.z))
      .width;
  const groundRef = useRef<THREE.Mesh>(null);
  // Ground and actor overlays pick the same authored cell. Markers intercept
  // pointer events, so their occupied floor must use this path too.
  const pickConcealmentCell = (cell: RoomHexCell | null | undefined): void => {
    const authoring = props.roomAuthoring;
    if (!cell || !authoring?.activeConcealmentId) return;
    if (
      authoring.floorCells.some(
        (value) => value.q === cell.q && value.r === cell.r
      )
    ) {
      authoring.onConcealmentCellPick?.(cell);
    }
  };
  const displayScene = previewScene ?? scene;
  const furniture = useMemo(
    () => (props.studioCanvas ? new FurnitureBatches() : undefined),
    [props.studioCanvas]
  );
  useFrame(() => furniture?.flush());
  const isRoomAuthoring = Boolean(props.roomAuthoring);
  const workspace = usePresentationWorkspace(props.roomAuthoring?.workspace);
  const rectangular = !!workspace && rectangleOf(workspace) !== null;
  const rectangleCells = useMemo(
    () => createWorkspaceRectangleSelection(workspace ?? 6),
    [workspace]
  );
  const workspaceGroundRadius =
    props.roomAuthoring?.workspace.horizontalLimit !== undefined
      ? props.roomAuthoring.workspace.horizontalLimit + 1
      : 11.5;
  const hexGeometry = useMemo(() => makeHexLines(workspace ?? 6), [workspace]);
  const boundaryGeometry = useMemo(
    () =>
      createGroundBoundaryGeometry(
        workspace ?? workspaceGroundRadius,
        isRoomAuthoring
      ),
    [isRoomAuthoring, workspace, workspaceGroundRadius]
  );
  const groundRaycast = useMemo(
    () => workspaceFloorRaycast(workspace),
    [workspace]
  );
  const groundGeometry = useMemo(
    () => createWorkspaceFloorGeometry(workspace ?? workspaceGroundRadius, 6),
    [workspace, workspaceGroundRadius]
  );
  useEffect(() => () => boundaryGeometry.dispose(), [boundaryGeometry]);
  useEffect(() => () => hexGeometry.dispose(), [hexGeometry]);
  useEffect(() => () => groundGeometry.dispose(), [groundGeometry]);
  const pickGroundCell = (point: {
    x: number;
    z: number;
  }): RoomHexCell | null =>
    workspaceCellAtPoint(
      workspace ?? { hexRadius: 6, horizontalLimit: 12 },
      point
    );
  const controlsRef = useRef<TransformControlsImpl>(null);
  type CapturedFloorPointer = {
    pointerId: number;
    target: Element;
  };
  const floorGesture = useRef<
    | ({
        kind: 'brush';
        mode: 'paint' | 'erase';
        cells: Map<string, RoomHexCell>;
      } & CapturedFloorPointer)
    | ({
        kind: 'rectangle';
        start: { x: number; z: number };
        cells: RoomHexCell[];
      } & CapturedFloorPointer)
    | ({
        kind: 'repeat';
        start: { x: number; z: number };
        descriptor: NonNullable<
          NonNullable<WorldBuildingViewportProps['roomAuthoring']>['repeat']
        >;
        transforms: WorldTransform[];
      } & CapturedFloorPointer)
    | ({
        kind: 'wall';
        joinedHeight?: number;
        constraint?: WallConstraint;
        corner?: ReturnType<typeof snapPerpendicularCorner>;
        start: WorldPoint;
        end: WorldPoint;
      } & CapturedFloorPointer)
    | null
  >(null);
  const [rectanglePreview, setRectanglePreview] = useState<RoomHexCell[]>([]);
  const [wallPreview, setWallPreview] = useState<{
    joinedHeight?: number;
    corner?: ReturnType<typeof snapPerpendicularCorner>;
    start: WorldPoint;
    end: WorldPoint;
  } | null>(null);
  /** Hover/placement preview cell for the armed monster and party-start
   * tools. Purely authoring: never authored, never a legality gate. */
  const movingActorId =
    props.roomAuthoring?.tool === 'move' &&
    props.roomAuthoring.selectedActorTarget?.kind === 'actor'
      ? props.roomAuthoring.selectedActorTarget.id
      : null;
  const movingActor = props.roomAuthoring?.monsters?.find(
    (actor) => actor.id === movingActorId
  );
  const [actorHoverCell, setActorHoverCell] = useState<RoomHexCell | null>(
    null
  );
  const [repeatPreview, setRepeatPreview] = useState<{
    assetRef: string;
    transforms: WorldTransform[];
  } | null>(null);
  const [transforming, setTransforming] = useState(false);
  const [measuredById, setMeasuredById] = useState<
    ReadonlyMap<string, MeasuredWorldPropBounds>
  >(() => new Map());
  const recordMeasuredBounds = useCallback(
    (id: string, measurement: MeasuredWorldPropBounds) => {
      setMeasuredById((current) => {
        const previous = current.get(id);
        if (
          previous?.assetRef === measurement.assetRef &&
          previous.bounds.minY === measurement.bounds.minY &&
          previous.bounds.maxY === measurement.bounds.maxY &&
          previous.bounds.width === measurement.bounds.width &&
          previous.bounds.height === measurement.bounds.height &&
          previous.bounds.depth === measurement.bounds.depth
        ) {
          return current;
        }
        const next = new Map(current);
        next.set(id, measurement);
        return next;
      });
      // Reported upward as well as kept locally: the guide needs the
      // aggregate, and the declaration editor needs one prop's own size.
      onMeasuredBounds?.(id, measurement);
    },
    [onMeasuredBounds]
  );
  const guideBounds = useMemo(
    () => compositionGuideBounds(displayScene, measuredById),
    [displayScene, measuredById]
  );
  const selectedClosure = useMemo(
    () => selectionClosure(displayScene, selectedIds),
    [displayScene, selectedIds]
  );
  const pointLights = useMemo(
    () =>
      selectBoundedVisualPointLights(
        projectCompositionPointLights(displayScene, {
          compositionId: displayScene.id,
          placementId: 'composer',
          transform: { x: 0, y: 0, z: 0, rotationY: 0 },
        }),
        { x: 0, z: 0 },
        DUNGEON_POINT_LIGHT_BUDGET
      ),
    [displayScene]
  );
  const isGizmoPointer = () => {
    const controls = controlsRef.current as unknown as {
      axis: string | null;
      dragging: boolean;
    } | null;
    return !!controls?.axis || !!controls?.dragging;
  };
  const resolveSelectionId = (intersections: readonly THREE.Intersection[]) =>
    resolveWorldSelectionId(displayScene, intersections);
  const releaseFloorPointer = useCallback((gesture: CapturedFloorPointer) => {
    try {
      gesture.target.releasePointerCapture?.(gesture.pointerId);
    } catch {
      // Capture may already be released by pointercancel/lostpointercapture.
    }
  }, []);
  const cancelFloorGesture = useCallback(() => {
    const gesture = floorGesture.current;
    floorGesture.current = null;
    if (gesture) releaseFloorPointer(gesture);
    setRectanglePreview([]);
    setRepeatPreview(null);
    setWallPreview(null);
  }, [releaseFloorPointer]);
  const cancelOwnedFloorGesture = useCallback(
    (pointerId: number) => {
      if (floorGesture.current?.pointerId === pointerId) cancelFloorGesture();
    },
    [cancelFloorGesture]
  );
  useEffect(() => {
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelFloorGesture();
    };
    const cancelOnRightClick = (event: PointerEvent) => {
      if (event.button === 2) cancelFloorGesture();
    };
    const cancelOnContextMenu = () => cancelFloorGesture();
    const cancelOnLostCapture = (event: PointerEvent) =>
      cancelOwnedFloorGesture(event.pointerId);
    window.addEventListener('keydown', cancelOnEscape);
    gl.domElement.addEventListener('pointerdown', cancelOnRightClick);
    gl.domElement.addEventListener('contextmenu', cancelOnContextMenu);
    gl.domElement.addEventListener('lostpointercapture', cancelOnLostCapture);
    return () => {
      window.removeEventListener('keydown', cancelOnEscape);
      gl.domElement.removeEventListener('pointerdown', cancelOnRightClick);
      gl.domElement.removeEventListener('contextmenu', cancelOnContextMenu);
      gl.domElement.removeEventListener(
        'lostpointercapture',
        cancelOnLostCapture
      );
    };
  }, [cancelFloorGesture, cancelOwnedFloorGesture, gl.domElement]);
  useEffect(cancelFloorGesture, [
    cancelFloorGesture,
    props.roomAuthoring?.tool,
    props.roomAuthoring?.intentEpoch,
    props.roomAuthoring?.repeat?.step,
    props.roomAuthoring?.repeat?.edge?.gap,
    props.roomAuthoring?.repeat?.rotationY,
    props.roomAuthoring?.repeat?.centerHex,
    props.roomAuthoring?.repeat?.includeStart,
    props.roomAuthoring?.activeConcealmentId,
    scene,
    props.roomAuthoring?.workspace,
    props.roomAuthoring?.floorCells,
    props.roomAuthoring?.walls,
  ]);
  useEffect(() => {
    // The hover preview belongs to the armed actor tools alone.
    if (
      props.roomAuthoring?.tool !== 'monster' &&
      props.roomAuthoring?.tool !== 'start' &&
      !movingActorId
    )
      setActorHoverCell(null);
  }, [props.roomAuthoring?.tool, movingActorId]);
  useEffect(() => cancelFloorGesture, [cancelFloorGesture]);

  const renderSurfaces = (
    visualLighting: RegionLightingMaterialBinding | undefined
  ): React.JSX.Element => (
    <>
      <GroundLightingTreatment
        mesh={groundRef}
        visualLighting={visualLighting}
      />
      <color attach="background" args={['#071113']} />
      <WorldBuildingFog roomAuthoring={Boolean(props.roomAuthoring)} />
      <ambientLight intensity={1.2} />
      <directionalLight position={[7, 12, 6]} intensity={1.35} castShadow />
      <hemisphereLight args={['#a5f3fc', '#172026', 0.55]} />
      <VisualPointLights lights={pointLights} />
      {props.roomAuthoring?.repeatProbe &&
        (() => {
          const probe = props.roomAuthoring.repeatProbe;
          const entry = WORLD_BUILDING_CATALOG_BY_REF.get(probe.assetRef);
          return entry ? (
            <group visible={false} key={probe.assetRef}>
              <Suspense fallback={null}>
                <ErrorBoundary fallback={null}>
                  <WorldPropModel
                    entry={entry}
                    position={[0, 0, 0]}
                    rotationY={0}
                    onBoundsMeasured={probe.onBounds}
                  />
                </ErrorBoundary>
              </Suspense>
            </group>
          ) : null;
        })()}
      {repeatPreview &&
        (() => {
          const entry = WORLD_BUILDING_CATALOG_BY_REF.get(
            repeatPreview.assetRef
          );
          return entry ? (
            <RepeatPlacementPreview
              entry={entry}
              transforms={repeatPreview.transforms}
              materialOverrides={props.roomAuthoring?.repeatOverrides}
            />
          ) : null;
        })()}
      {wallPreview &&
        (() => {
          const dx = wallPreview.end.x - wallPreview.start.x;
          const dz = wallPreview.end.z - wallPreview.start.z;
          const length = Math.hypot(dx, dz);
          const rotationY = length === 0 ? 0 : Math.atan2(-dz, dx);
          const { height: bodyHeight, thickness } = props.roomAuthoring
            ?.wallDraw?.body ?? {
            height: 0.02,
            thickness: 0.1,
          };
          const height = wallPreview.joinedHeight ?? bodyHeight;
          return (
            <mesh
              name="structural-wall-draw-preview"
              userData={{ length }}
              position={[
                (wallPreview.start.x + wallPreview.end.x) / 2,
                DUNGEON_SURFACE_Y + height / 2,
                (wallPreview.start.z + wallPreview.end.z) / 2,
              ]}
              rotation={[0, rotationY, 0]}
              raycast={() => null}
            >
              <boxGeometry
                args={[Math.max(length, 0.0001), height, thickness]}
              />
              <meshBasicMaterial
                color="#67e8f9"
                transparent
                opacity={0.55}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          );
        })()}
      {props.roomAuthoring && (props.roomAuthoring.walls?.length ?? 0) > 0 && (
        <StructuralWallVisual
          walls={(props.roomAuthoring.walls ?? []).map((wall) =>
            wallPreview?.corner?.wall.id === wall.id
              ? wallPreview.corner.wall
              : props.roomAuthoring?.previewWall?.id === wall.id
                ? props.roomAuthoring.previewWall
                : wall
          )}
          finishProjection={props.roomAuthoring.roomFinishes}
          patternRegionId={props.roomAuthoring.patternRegionId}
          selectedWallId={props.roomAuthoring.selectedWallId ?? null}
          visualLighting={visualLighting}
          doorBindings={props.roomAuthoring.doorBindings}
          doorEditing={props.roomAuthoring.doorEditing}
          sectionPlacement={props.roomAuthoring.sectionPlacement}
          intentEpoch={props.roomAuthoring.intentEpoch}
          selectable={
            ['select', 'move', 'rotate', 'door'].includes(
              props.roomAuthoring.tool
            ) && !props.roomAuthoring.activeConcealmentId
          }
          onSelectWall={(id) => {
            if (!isGizmoPointer()) props.roomAuthoring?.onSelectWall?.(id);
          }}
        />
      )}
      {props.roomAuthoring && (
        <StructuralConcealmentGuides
          walls={props.roomAuthoring.walls ?? []}
          concealments={props.roomAuthoring.concealments}
          activeId={props.roomAuthoring.activeConcealmentId}
          onPick={props.roomAuthoring.onConcealmentPropPick}
        />
      )}
      <mesh
        ref={groundRef}
        name="world-building-finite-ground"
        userData={{ worldBuildingGround: true }}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, DUNGEON_SURFACE_Y - 0.012, 0]}
        receiveShadow
        geometry={groundGeometry}
        raycast={groundRaycast}
        onPointerDown={(event) => {
          if (event.button !== 0 || isGizmoPointer()) return;
          if (floorGesture.current) return;
          const cell = pickGroundCell(event.point);
          const selectingHex =
            !!props.roomAuthoring?.onSelectHex &&
            (props.roomAuthoring.tool ?? 'select') === 'select' &&
            !props.roomAuthoring.activeConcealmentId;
          if (rectangular && !cell) {
            // Studio: a click off the workspace floor selects nothing.
            if (selectingHex && !event.shiftKey) {
              event.stopPropagation();
              onSelect([]);
            }
            return;
          }
          event.stopPropagation();
          const roomTool = props.roomAuthoring?.tool;
          if (roomTool === 'door') {
            props.roomAuthoring?.doorEditing?.cancelPreview();
            return;
          }
          const authoring = props.roomAuthoring;
          const actor =
            authoring?.selectedActorTarget !== undefined
              ? authoring.selectedActorTarget
              : authoring?.selectedActorId
                ? authoring.selectedActorId === 'start'
                  ? { kind: 'start' as const }
                  : {
                      kind: 'actor' as const,
                      id: authoring.selectedActorId,
                    }
                : null;
          if (props.roomAuthoring?.activeConcealmentId) {
            // Pick authored floor, not empty workspace; never game legality.
            pickConcealmentCell(cell);
            return;
          }
          // Room actor authoring: one click is one whole-room history
          // transaction committed by the editor, on the snapped cell. This
          // is placement selection, not game legality.
          //
          // PLACING AND MOVING ARE BOTH ARMED, AND `select` IS NEITHER. An
          // actor being selected must never mean the next floor click moves it,
          // or an author cannot select a creature to edit it and then go on to
          // click a prop — or empty ground — without relocating the creature
          // (Kirk, 2026-09-19). Moving is armed from the actor list and spends
          // itself on the click that performs it.
          if (
            roomTool === 'monster' ||
            roomTool === 'start' ||
            roomTool === 'move'
          ) {
            if (!cell) return;
            if (roomTool === 'monster') {
              props.roomAuthoring?.onPlaceMonster?.(cell);
              return;
            }
            if (roomTool === 'start') {
              props.roomAuthoring?.onStartGesture?.(cell);
              return;
            }
            if (actor) {
              // Preserve the old string consumer's routing when the typed
              // contract is absent; Studio never takes that ambiguous path.
              if (authoring?.selectedActorTarget === undefined)
                authoring?.onMoveMonster?.(authoring.selectedActorId!, cell);
              else if (actor.kind === 'start') authoring.onStartGesture?.(cell);
              else authoring.onMoveMonster?.(actor.id, cell);
              return;
            }
          }
          // A floor click in `select` DROPS the actor selection, then falls
          // through to the ordinary scenery path below, so one click both
          // clears the actor and selects whatever is under the cursor — which,
          // on bare ground, is nothing.
          if (roomTool === 'select' && actor) {
            if (authoring?.onSelectActorTarget)
              authoring.onSelectActorTarget(null);
            else authoring?.onSelectActor?.(null);
          }
          if (roomTool === 'repeat') {
            const descriptor = props.roomAuthoring?.repeat;
            if (!descriptor) return;
            const start = { x: event.point.x, z: event.point.z };
            try {
              const layout = layoutRepeatedProps({
                start,
                end: start,
                ...descriptor,
              });
              if (
                rectangular &&
                layout.transforms.some(
                  (transform) => !pickGroundCell(transform)
                )
              )
                throw new Error('Repeat anchor is outside the drawn grid.');
              const target = event.target as Element;
              target.setPointerCapture?.(event.pointerId);
              floorGesture.current = {
                kind: 'repeat',
                start,
                descriptor: { ...descriptor },
                transforms: layout.transforms,
                pointerId: event.pointerId,
                target,
              };
              setRepeatPreview({
                assetRef: descriptor.assetRef,
                transforms: layout.transforms,
              });
            } catch (error) {
              cancelFloorGesture();
              props.onTransformReject(
                error instanceof Error ? error.message : String(error)
              );
            }
            return;
          }
          if (roomTool === 'rectangle') {
            const start = { x: event.point.x, z: event.point.z };
            const cells = rectangleCells(start, start);
            const target = event.target as Element;
            target.setPointerCapture?.(event.pointerId);
            floorGesture.current = {
              kind: 'rectangle',
              start,
              cells,
              pointerId: event.pointerId,
              target,
            };
            setRectanglePreview(cells);
            return;
          }
          if (roomTool === 'paint' || roomTool === 'erase') {
            if (!cell) return;
            const target = event.target as Element;
            target.setPointerCapture?.(event.pointerId);
            floorGesture.current = {
              kind: 'brush',
              mode: roomTool,
              cells: new Map([[`${cell.q},${cell.r}`, cell]]),
              pointerId: event.pointerId,
              target,
            };
            return;
          }
          // Wall drawing: preview-only during the drag, one line reported on
          // release, zero length a no-op. Snapping is optional and uses the
          // one shared pure helper for both the preview and the commit.
          if (roomTool === 'wall') {
            const draw = authoring?.wallDraw;
            if (draw && !draw.body) {
              if (!authoring?.sectionPlacement)
                draw.editing.reportRefusal(
                  'Choose a wall piece before drawing.'
                );
              return;
            }
            const point = { x: event.point.x, z: event.point.z };
            const walls = authoring?.walls ?? [];
            const snapped = draw
              ? snapEndpoint(point, draw.editing, walls, wallScale(point))
              : undefined;
            const joinedHeight = snapped?.joinedWallId
              ? walls.find((w) => w.id === snapped.joinedWallId)?.appearance
                  .height
              : undefined;
            const start =
              snapped?.point ??
              snapWallPoint({
                point,
                enabled: authoring?.wallSnapEnabled ?? false,
              }).point;
            let constraint: WallConstraint | undefined;
            try {
              if (draw?.editing.rightAngleEnabled) {
                constraint = {
                  anchor: start,
                  reference: wallAngleReference({ anchor: start, walls }),
                };
                constrainWallPoint({ ...constraint, point: start });
              }
            } catch (e) {
              draw?.editing.reportRefusal(
                e instanceof Error ? e.message : String(e)
              );
              return;
            }
            if (rectangular && !pickGroundCell(start)) return;
            const target = event.target as Element;
            target.setPointerCapture?.(event.pointerId);
            floorGesture.current = {
              kind: 'wall',
              joinedHeight,
              constraint,
              start,
              end: start,
              pointerId: event.pointerId,
              target,
            };
            setWallPreview({ start, end: start, joinedHeight });
            return;
          }
          // Shift extends the scene pick (it feeds Group selection) and
          // leaves the current selection alone.
          if (event.shiftKey) return;
          if (selectingHex && cell) props.roomAuthoring!.onSelectHex!(cell);
          else onSelect([]);
        }}
        onPointerMove={(event) => {
          const roomTool = props.roomAuthoring?.tool;
          // Outside the finite mesh R3F reuses the captured down intersection.
          // Use the live ray so leaving the grid retains the last valid row.
          const point =
            roomTool === 'repeat' && event.ray
              ? event.ray.intersectPlane(
                  new THREE.Plane(new THREE.Vector3(0, 1, 0), -event.point.y),
                  new THREE.Vector3()
                )
              : event.point;
          if (!point) return;
          const cell = pickGroundCell(point);
          if (rectangular && !cell) {
            setActorHoverCell(null);
            return;
          }
          // Snapped hover/placement preview for the armed actor tools. The
          // shared worldToCube already rounds to the nearest hex.
          if (roomTool === 'monster' || roomTool === 'start' || movingActorId) {
            setActorHoverCell(cell);
          } else if (actorHoverCell) setActorHoverCell(null);
          if (event.buttons !== 1) return;
          const gesture = floorGesture.current;
          if (!gesture || event.pointerId !== gesture.pointerId) return;
          event.stopPropagation();
          if (roomTool === 'repeat' && gesture.kind === 'repeat') {
            try {
              const layout = layoutRepeatedProps({
                start: gesture.start,
                end: { x: point.x, z: point.z },
                ...gesture.descriptor,
              });
              if (
                rectangular &&
                layout.transforms.some(
                  (transform) => !pickGroundCell(transform)
                )
              )
                throw new Error('Repeat anchor is outside the drawn grid.');
              gesture.transforms = layout.transforms;
              setRepeatPreview({
                assetRef: gesture.descriptor.assetRef,
                transforms: layout.transforms,
              });
            } catch (error) {
              gesture.transforms = [];
              setRepeatPreview(null);
              props.onTransformReject(
                error instanceof Error ? error.message : String(error)
              );
            }
            return;
          }
          if (roomTool === 'rectangle' && gesture.kind === 'rectangle') {
            const cells = rectangleCells(gesture.start, event.point);
            gesture.cells = cells;
            setRectanglePreview(cells);
            return;
          }
          if (roomTool === 'wall' && gesture.kind === 'wall') {
            const room = props.roomAuthoring;
            const draw = room?.wallDraw;
            const point = { x: event.point.x, z: event.point.z };
            const walls = room?.walls ?? [];
            try {
              const target = draw
                ? snapEndpoint(
                    point,
                    draw.editing,
                    walls,
                    wallScale(point),
                    undefined,
                    gesture.constraint
                  )
                : snapWallPoint({
                    point,
                    enabled: room?.wallSnapEnabled ?? false,
                  });
              const desired = gesture.constraint
                ? constrainWallPoint({ ...gesture.constraint, point }).point
                : point;
              const corner = draw?.editing.endpointSnapEnabled
                ? snapPerpendicularCorner({
                    line: { start: gesture.start, end: desired },
                    endpoint: 'end',
                    point: desired,
                    walls,
                    radius: 12 / wallScale(point),
                  })
                : undefined;
              const end = corner?.join.point ?? target.point;
              if (rectangular && !pickGroundCell(end)) return;
              gesture.end = end;
              gesture.corner = corner;
              setWallPreview({
                start: gesture.start,
                end,
                corner,
                joinedHeight: gesture.joinedHeight,
              });
            } catch (e) {
              cancelFloorGesture();
              draw?.editing.reportRefusal(
                e instanceof Error ? e.message : String(e)
              );
            }
            return;
          }
          if (
            (roomTool !== 'paint' && roomTool !== 'erase') ||
            gesture.kind !== 'brush'
          )
            return;
          if (cell) gesture.cells.set(`${cell.q},${cell.r}`, cell);
        }}
        onPointerUp={(event) => {
          const gesture = floorGesture.current;
          if (!gesture || event.pointerId !== gesture.pointerId) return;
          event.stopPropagation();
          // Capture release may be off-ground; only the already-contained
          // samples are committed. The release point never adds a cell/pose.
          floorGesture.current = null;
          releaseFloorPointer(gesture);
          setRectanglePreview([]);
          setRepeatPreview(null);
          setWallPreview(null);
          if (gesture.kind === 'repeat') {
            if (gesture.transforms.length > 0) {
              props.roomAuthoring?.onRepeatGesture?.(
                gesture.descriptor.assetRef,
                gesture.transforms
              );
            }
          } else if (gesture.kind === 'rectangle') {
            if (gesture.cells.length > 0)
              props.roomAuthoring?.onWalkableGesture(gesture.cells, 'paint');
          } else if (gesture.kind === 'wall') {
            const length = Math.hypot(
              gesture.end.x - gesture.start.x,
              gesture.end.z - gesture.start.z
            );
            if (length > 0) {
              props.roomAuthoring?.onWallGesture?.(
                {
                  start: { ...gesture.start },
                  end: { ...gesture.end },
                },
                gesture.corner?.join,
                gesture.joinedHeight
              );
            }
          } else {
            props.roomAuthoring?.onWalkableGesture(
              [...gesture.cells.values()],
              gesture.mode
            );
          }
        }}
        onPointerCancel={(event) => cancelOwnedFloorGesture(event.pointerId)}
      >
        <meshStandardMaterial
          color="#182a2a"
          roughness={0.96}
          metalness={0.02}
        />
      </mesh>
      {props.roomAuthoring && (
        <WorkspaceFloorUnderlay
          workspace={workspace!}
          regions={props.roomAuthoring.groundRegions}
          visualLighting={visualLighting}
        />
      )}
      <lineSegments
        name="world-building-real-hex-basis"
        geometry={hexGeometry}
        raycast={() => null}
      >
        <lineBasicMaterial color="#47726e" transparent opacity={0.72} />
      </lineSegments>
      {rectangular ? (
        <lineSegments
          name="world-building-ground-boundary"
          geometry={boundaryGeometry}
          raycast={() => null}
        >
          <lineBasicMaterial color="#5eead4" transparent opacity={0.55} />
        </lineSegments>
      ) : (
        <lineLoop
          name="world-building-ground-boundary"
          geometry={boundaryGeometry}
          raycast={() => null}
        >
          <lineBasicMaterial color="#5eead4" transparent opacity={0.55} />
        </lineLoop>
      )}
      {/* The composition origin and its bounds are prop-composition
      vocabulary (design §UI surfaces, violation 3). While a room is being
      built they mean nothing, so they are not drawn at all. */}
      {!isRoomAuthoring && (
        <WorldPlacementGuides
          bounds={guideBounds}
          showCompositionBounds={props.showCompositionBounds}
        />
      )}
      {props.roomAuthoring && (
        <RoomAuthoringDeclarations
          scene={displayScene}
          authoring={props.roomAuthoring}
          rectanglePreview={rectanglePreview}
        />
      )}
      {props.regionLabels && <RegionLabels3D labels={props.regionLabels} />}
      {props.roomAuthoring && (
        <RoomActorMarkers
          actorNames={scene.actorNames}
          monsters={props.roomAuthoring.monsters ?? []}
          monsterBindings={props.roomAuthoring.monsterBindings}
          partyStart={props.roomAuthoring.partyStart ?? null}
          selectedActorId={props.roomAuthoring.selectedActorId ?? null}
          selectedActorTarget={props.roomAuthoring.selectedActorTarget}
          highlightedActorIds={props.roomAuthoring.highlightedActorIds}
          onSelectActorTarget={
            props.roomAuthoring.onSelectActorTarget
              ? (target) => {
                  const authoring = props.roomAuthoring;
                  if (authoring?.activeConcealmentId) {
                    pickConcealmentCell(
                      target?.kind === 'start'
                        ? authoring.partyStart
                        : target?.kind === 'actor'
                          ? authoring.monsters?.find(
                              (monster) => monster.id === target.id
                            )?.startingCell.location
                          : null
                    );
                    return;
                  }
                  authoring?.onSelectActorTarget?.(target);
                }
              : undefined
          }
          onSelectActor={(actor) => {
            const authoring = props.roomAuthoring;
            if (authoring?.activeConcealmentId) {
              pickConcealmentCell(
                actor === 'start'
                  ? authoring.partyStart
                  : authoring.monsters?.find((monster) => monster.id === actor)
                      ?.startingCell.location
              );
              return;
            }
            authoring?.onSelectActor?.(actor);
          }}
        />
      )}
      {props.roomAuthoring &&
        actorHoverCell &&
        (props.roomAuthoring.tool === 'monster' ||
          props.roomAuthoring.tool === 'start' ||
          movingActorId) && (
          <RoomActorPreview
            hoverCell={actorHoverCell}
            label={
              props.roomAuthoring.tool === 'start'
                ? 'Party start'
                : movingActor
                  ? `Move ${authoredActorName(scene.actorNames, movingActor.id) ?? paletteNameForRef(movingActor.ref)}`
                  : (props.roomAuthoring.armedMonsterName ??
                    paletteNameForRef(
                      props.roomAuthoring.armedMonsterRef ?? ''
                    ))
            }
            color={
              props.roomAuthoring.tool === 'start'
                ? ROOM_START_COLOR
                : ROOM_MONSTER_COLOR
            }
          />
        )}
      {furniture && <primitive object={furniture.group} />}
      {displayScene.items.map((item) => (
        <WorldPropVisual
          key={item.id}
          furniture={furniture}
          item={item}
          visualLighting={visualLighting}
          selected={selectedClosure.has(item.id)}
          selectedIds={selectedIds}
          onSelect={onSelect}
          isGizmoPointer={isGizmoPointer}
          resolveSelectionId={resolveSelectionId}
          onAssetState={props.onAssetState}
          onBoundsMeasured={recordMeasuredBounds}
          onMemberPick={
            props.roomAuthoring?.activeConcealmentId
              ? props.roomAuthoring.onConcealmentPropPick
              : undefined
          }
          memberColor={
            Object.entries(props.roomAuthoring?.concealments ?? {}).some(
              ([id, spec]) =>
                id === props.roomAuthoring?.activeConcealmentId &&
                spec.props?.includes(item.id)
            )
              ? '#fbbf24'
              : Object.values(props.roomAuthoring?.concealments ?? {}).some(
                    (spec) => spec.props?.includes(item.id)
                  )
                ? '#c084fc'
                : undefined
          }
        />
      ))}
      <WorldBuildingCameraControls
        studioCanvas={props.studioCanvas}
        cameraFrame={props.cameraFrame}
        enabled={!transforming}
        maxDistance={Math.max(
          26,
          workspaceGroundRadius * (rectangular ? 8 : 2.2)
        )}
        workspace={workspace}
      />
      <WorldBuildingTransformGizmo
        controlsRef={controlsRef}
        scene={scene}
        selectedIds={
          props.roomAuthoring?.activeConcealmentId ? [] : selectedIds
        }
        tool={tool}
        onPreview={props.onTransformPreview}
        onCommit={props.onTransformCommit}
        onReject={props.onTransformReject}
        onTransformingChange={setTransforming}
        sceneHorizontalLimit={props.roomAuthoring ? MAX_WORLD_COORD : undefined}
        wallTarget={(() => {
          const room = props.roomAuthoring;
          const wall = room?.walls?.find(
            (entry) => entry.id === room.selectedWallId
          );
          if (
            !room ||
            !wall ||
            room.activeConcealmentId ||
            (room.tool !== 'move' && room.tool !== 'rotate') ||
            !room.onWallTransformPreview ||
            !room.onWallTransformCommit
          )
            return undefined;
          return {
            wall,
            horizontalLimit: MAX_WORLD_COORD,
            onPreview: room.onWallTransformPreview,
            onCommit: room.onWallTransformCommit,
          };
        })()}
      />
      <WorldBuildingDropInteraction
        activeDrag={
          props.roomAuthoring?.activeConcealmentId ? null : activeDrag
        }
        placementDegrees={props.placementDegrees}
        brushRef={props.brushRef}
        brushOverrides={props.brushOverrides}
        floorY={DUNGEON_SURFACE_Y}
        onDrop={props.onDrop}
        onDragFinished={props.onDragFinished}
      />
    </>
  );
  return (
    <RegionLightingSurfaceProvider
      projection={props.roomAuthoring?.regionLighting ?? EMPTY_REGION_LIGHTING}
      pointLights={pointLights}
      onDiagnostic={props.onLightingDiagnostic ?? IGNORE_LIGHTING_DIAGNOSTIC}
      onDiagnosticsChange={props.onLightingDiagnosticsChange}
    >
      {renderSurfaces}
    </RegionLightingSurfaceProvider>
  );
}

/** Expanded room authoring stays legible; the prop composer keeps its atmosphere. */
export function WorldBuildingFog({
  roomAuthoring,
}: {
  roomAuthoring: boolean;
}) {
  return roomAuthoring ? null : <fog attach="fog" args={['#071113', 15, 31]} />;
}

/** Presentation-only mount options. Absent keeps the legacy builder exactly
 * as it was. */
export interface WorldBuildingCanvasOptions {
  /** False while the viewport is mounted but hidden: the render loop stops,
   * so a hidden canvas costs nothing. Default true. */
  active?: boolean;
  /** The Encounter Studio's canvas: a lower pixel-ratio ceiling, no shadow
   * pass (no authoring mesh casts a shadow), and a visible restore action if
   * the browser loses the WebGL context. */
  studioCanvas?: boolean;
}

/** Studio pixel-ratio ceiling. The legacy builder keeps 1.6. */
const STUDIO_CANVAS_DPR: [number, number] = [1, 1.25];

export function WorldBuildingViewport({
  active = true,
  studioCanvas = false,
  ...props
}: WorldBuildingViewportProps & WorldBuildingCanvasOptions) {
  const [showCompositionBounds, setShowCompositionBounds] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  // A restore remounts the Canvas: a fresh renderer and context.
  const [canvasGeneration, setCanvasGeneration] = useState(0);
  const detachContextWatch = useRef<(() => void) | null>(null);
  useEffect(() => () => detachContextWatch.current?.(), []);
  const watchContext = (element: HTMLCanvasElement): void => {
    detachContextWatch.current?.();
    const lost = (event: Event): void => {
      // Keep the page eligible for restoration instead of a dead canvas.
      event.preventDefault();
      setContextLost(true);
    };
    const restored = (): void => setContextLost(false);
    element.addEventListener('webglcontextlost', lost);
    element.addEventListener('webglcontextrestored', restored);
    detachContextWatch.current = () => {
      element.removeEventListener('webglcontextlost', lost);
      element.removeEventListener('webglcontextrestored', restored);
    };
  };
  const [lightingDiagnostics, setLightingDiagnostics] = useState<
    readonly RegionLightingDiagnostic[]
  >([]);
  /** The placement anchor and the composition-bounds guide are the prop
   * composer's vocabulary. In room authoring they are a leak, so the legend,
   * the toggle and the meshes are all absent (rpg-dnd5e-web#1152). */
  const compositionGuides = !props.roomAuthoring;
  // Benchmark harness (rpg-project#750): ?perfProbe samples the studio 3D
  // view's frame time and draw calls; read once, development-like builds only.
  const perfProbe = useMemo(() => readPerfProbeQuery(), []);

  return (
    <>
      <Canvas
        key={canvasGeneration}
        camera={{ position: [8, 9, 8], fov: 48, near: 0.1, far: 100 }}
        dpr={studioCanvas ? STUDIO_CANVAS_DPR : [1, 1.6]}
        shadows={!studioCanvas}
        frameloop={!active ? 'never' : studioCanvas ? 'demand' : 'always'}
        onCreated={
          studioCanvas ? ({ gl }) => watchContext(gl.domElement) : undefined
        }
        data-testid="world-building-canvas"
        aria-label={
          compositionGuides
            ? 'World building 3D canvas. The gold X0/Z0 hex is the placement anchor; the optional orange box is the visual composition bounds, not a mechanical footprint. Left click selects; Shift-left adds selection; middle drag orbits; Shift-middle drag pans; wheel zooms; right click cancels a transform.'
            : 'Room authoring 3D canvas. Hexes are slots for the room grid, not free world space. Left click selects; Shift-left adds selection; middle drag orbits; Shift-middle drag pans; wheel zooms; right click cancels a transform.'
        }
      >
        <WorldSceneContents
          {...props}
          showCompositionBounds={showCompositionBounds}
          studioCanvas={studioCanvas}
          onLightingDiagnosticsChange={setLightingDiagnostics}
        />
        {perfProbe && (
          <DevPerfProbe windowMs={perfProbe.windowMs} label={perfProbe.label} />
        )}
      </Canvas>
      {studioCanvas && contextLost && (
        <div role="alert" className="wb-context-lost">
          <button
            type="button"
            onClick={() => {
              setContextLost(false);
              setCanvasGeneration((generation) => generation + 1);
            }}
          >
            3D view lost its graphics context, click to restore
          </button>
        </div>
      )}
      {lightingDiagnostics.length > 0 && (
        <div role="status" aria-label="Region lighting diagnostics">
          {lightingDiagnostics.map((diagnostic, index) => (
            <p key={index}>
              Region lighting not applied
              {diagnostic.assetRef ? ` · ${diagnostic.assetRef}` : ''}:{' '}
              {diagnostic.message}
            </p>
          ))}
        </div>
      )}
      {compositionGuides && (
        <>
          <div className="wb-placement-guide-legend" aria-hidden="true">
            <span>
              <i className="wb-placement-guide-swatch wb-placement-guide-swatch--anchor" />
              Placement anchor · X0 / Z0
            </span>
          </div>
          <WorldPlacementGuideControl
            showCompositionBounds={showCompositionBounds}
            onShowCompositionBoundsChange={setShowCompositionBounds}
          />
        </>
      )}
    </>
  );
}

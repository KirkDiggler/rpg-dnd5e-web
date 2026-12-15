import type { RegionLightingMaterialBinding } from '@/rendering/regionLightingMaterials';
/**
 * Shared real-asset surfaces for authored structural walls.
 *
 * Repeated wall pieces fill the visible cut spans, with one fitted, swinging
 * door per attached opening. These leaves consume caller-supplied visual data;
 * the editor supplies authored starting-state previews. They own no player
 * visibility, session delivery or gameplay state.
 *
 * These leaves render NO guides and NO hit targets: wall hit boxes and the
 * selected-blocker wireframe are editor-only and stay in `StructuralWallVisual`.
 *
 * All surfaces pass an absolute target height to the shared asset fitter.
 * Parent groups position/turn pieces and may fit their horizontal dimensions,
 * but never scale the vertical axis or stretch a protected opening. The shared
 * model applies its single `DUNGEON_SURFACE_Y` floor lift.
 *
 * Enrolled plain-wall surfaces instead pass effective world dimensions/end
 * slopes to the shared leaf, which fits the declared body planes. Their parent
 * scale is identity; the normal shared scale/floor lift still applies once.
 *
 * Every derived wall mesh never raycasts. A door leaf raycasts ONLY when the
 * caller supplies a click. The editor supplies none, so its preview cannot
 * steal a floor gesture. Loading, error and refusal markers
 * are explicit, named, non-raycasting, and anchored at the wall/opening they
 * describe rather than at the world origin.
 */
import { REMEMBERED_SURFACE_TINT } from '@/components/hex-grid/sceneKnowledge';
import { planAssetHeight } from '@/rendering/assetHeightLayout';
import {
  copyDoorFramePresentation,
  type DoorFramePresentation,
} from '@/rendering/doorFramePresentation';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import { useWorldMaterialCatalog } from '@/rendering/useWorldMaterialCatalog';
import { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { WORLD_BUILDING_CATALOG_BY_REF } from './catalog';
import { projectDoorFrameFinishes } from './doorFrameFinishes';
import {
  doorwayVisualWall,
  wallWithCapturedFrameSpans,
} from './doorwayPlacement';
import {
  partitionFinishInterval,
  type WallFinishSpan,
} from './roomWallFinishes';
import {
  isAttachableDoorAsset,
  type FittedDoorPose,
} from './structuralDoorEditing';
import {
  isRepeatableWallAsset,
  layoutWallPieces,
  wallDirectionYaw,
  wallLength,
  wallMidpoint,
} from './structuralWallEditing';
import type { StructuralWallSurface } from './structuralWalls';
import { StructuralWallSections } from './StructuralWallSections';
import { batchWallBodies } from './wallBatches';
import type { WallEndFits } from './wallCornerFits';
import { staticWallFit } from './wallSectionAssets';
import { wallSectionSolidIntervals } from './wallSections';
import { WorldPropModel } from './WorldPropModel';

/** Where a wall's named marker belongs: at the wall itself, not the origin. A
 * wall too malformed to place one falls back to the origin only as a last
 * resort. */
function wallAnchor(wall: StructuralWallSurface): {
  position: [number, number, number];
  rotationY: number;
} {
  try {
    const midpoint = wallMidpoint(wall);
    return {
      position: [
        midpoint.x,
        DUNGEON_SURFACE_Y + wall.appearance.elevation + 0.35,
        midpoint.z,
      ],
      rotationY: wallDirectionYaw(wall),
    };
  } catch {
    return { position: [0, DUNGEON_SURFACE_Y + 0.35, 0], rotationY: 0 };
  }
}

/** Named, non-raycasting marker for a wall/opening's loading, error or refusal
 * state. It is never dressed up as the selected asset. */
export function WallMarker({
  wallId,
  tone,
  reason,
  position,
  rotationY = 0,
}: {
  wallId: string;
  tone: 'loading' | 'error' | 'refusal';
  reason?: string;
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <mesh
      name={`structural-wall-${tone}-${wallId}`}
      userData={{ wallId, reason }}
      position={position}
      rotation={[0, rotationY, 0]}
      raycast={() => null}
    >
      <boxGeometry args={[0.6, 0.8, 0.6]} />
      <meshBasicMaterial
        color={
          tone === 'loading'
            ? '#eab308'
            : tone === 'error'
              ? '#ef4444'
              : '#f97316'
        }
        wireframe
        depthTest={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/** A named loading/error marker for a WHOLE wall, anchored at the wall itself
 * rather than the origin. The caller owns the tone; the position is this
 * module's. Exported as a component (not a bare anchor helper) so the file
 * stays fast-refresh-safe and both callers share one anchor rule. */
export function StructuralWallFallbackMarker({
  wall,
  tone,
}: {
  wall: StructuralWallSurface;
  tone: 'loading' | 'error';
}) {
  const anchor = wallAnchor(wall);
  return (
    <WallMarker
      wallId={wall.id}
      tone={tone}
      position={anchor.position}
      rotationY={anchor.rotationY}
    />
  );
}

/** A wall stretch's fog-of-war state: lit, remembered, or not drawn. */
export type WallFogState = 'seen' | 'remembered' | 'absent';
export interface WallFogStretch {
  readonly from: number;
  readonly to: number;
  readonly state: WallFogState;
}
const FOG_RANK: Record<WallFogState, number> = {
  absent: 0,
  remembered: 1,
  seen: 2,
};

/**
 * The repeated real-asset wall surface. It derives its spans from the wall's
 * visible line via the shared cut helper and fills each one by repeating the
 * selected catalog asset. The derivation is capped and refuses by name instead
 * of allocating unboundedly. It renders no guide and no hit target, and every
 * mesh it owns is made non-raycasting.
 */
export function StructuralWallSurfacePieces({
  wall,
  endFits,
  maxPieces,
  onMeasured,
  visualLighting,
  finishSpans = [],
  remembered = false,
  fogStretches = [],
  replaceDoorFrames = false,
  batchBodies = false,
}: {
  wall: StructuralWallSurface;
  /** Opt-in for Studio only. Captured surfaces keep their individual draws. */
  batchBodies?: boolean;
  /** Fog of war (rpg-project#586): draw every piece in the remembered
   * treatment. The editor never sets it. */
  remembered?: boolean;
  /** Fog of war (rpg-project#586): the wall line split into stretches
   * (fractions, 0 at its start) by the state of the cells beside them. A
   * fittable piece is cut at every stretch boundary and each cut draws its
   * stretch's state; an `absent` cut is not drawn at all. A piece that cannot
   * be cut takes the brightest state it overlaps. Empty draws everything
   * seen. The editor never sets it. */
  fogStretches?: readonly WallFogStretch[];
  /** Editor-only until captured door-frame envelopes are delivered explicitly. */
  replaceDoorFrames?: boolean;
  endFits?: WallEndFits;
  finishSpans?: readonly WallFinishSpan[];
  maxPieces?: number;
  visualLighting?: RegionLightingMaterialBinding;
  onMeasured?: () => void;
}) {
  const piecesRef = useRef<THREE.Group>(null);
  // Run on EVERY render: the derived pieces must be non-raycasting even after
  // an asset or loading/error state changes, and the markers are already
  // non-raycasting on their own. Scoped to this wall's own pieces, so a runtime
  // door rendered as a sibling keeps its click.
  useLayoutEffect(() => {
    const root = piecesRef.current;
    if (!root) return;
    root.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) {
        (object as THREE.Mesh).raycast = () => null;
      }
    });
  });
  // Wall records and end fits can be freshly projected on unrelated edits.
  // Only rebuild when this wall's render inputs change. Individual finishes
  // and channel treatments retain their own material lifecycles.
  const batchKey =
    batchBodies &&
    !remembered &&
    !fogStretches.length &&
    !finishSpans.length &&
    !wall.appearance.materialChannels?.length &&
    !wall.appearance.materialOverrides?.length
      ? JSON.stringify([
          wall.id,
          wall.line,
          wall.openings,
          wall.appearance,
          endFits,
          maxPieces,
          replaceDoorFrames,
        ])
      : null;
  useEffect(() => {
    // Child material treatments run in passive effects before this owner.
    const root = piecesRef.current;
    if (root && batchKey) return batchWallBodies(root, visualLighting);
  }, [batchKey, visualLighting]);
  const anchor = wallAnchor(wall);
  const entry = WORLD_BUILDING_CATALOG_BY_REF.get(wall.appearance.assetRef);
  if (!entry || entry.source !== 'generated' || !isRepeatableWallAsset(entry)) {
    return (
      <WallMarker
        wallId={wall.id}
        tone="error"
        reason={`no repeatable appearance asset ${wall.appearance.assetRef}`}
        position={anchor.position}
        rotationY={anchor.rotationY}
      />
    );
  }
  const [widthMeters, heightMeters, depthMeters] = entry.asset.boundsMeters;
  const staticFit = staticWallFit(entry);
  const capable = !!staticFit;
  const fixedFeature =
    staticFit?.kind === 'opening' || entry.asset.tags.includes('wall-section');
  let layouts;
  try {
    if (entry.asset.heightFit)
      planAssetHeight({
        nativeHeight: heightMeters,
        targetHeight: wall.appearance.height,
        profile: entry.asset.heightFit,
      });
    for (const section of wall.appearance.sections ?? []) {
      const feature = WORLD_BUILDING_CATALOG_BY_REF.get(section.assetRef);
      if (feature?.source !== 'generated' || !staticWallFit(feature))
        throw Error(
          `Section ${section.id} has no configured static wall fit: ${section.assetRef}.`
        );
      if (feature.asset.heightFit)
        planAssetHeight({
          nativeHeight: feature.asset.boundsMeters[1],
          targetHeight: wall.appearance.height,
          profile: feature.asset.heightFit,
        });
      for (const finish of finishSpans.filter(
        (span) =>
          span.end > section.position - section.width / 2 &&
          span.start < section.position + section.width / 2
      ))
        if (
          !feature.asset.surfaces?.some(
            (binding) =>
              binding.side === finish.side &&
              binding.family === finish.material.family
          )
        )
          throw Error(
            `Section ${section.id} has no compatible surface for the wall finish.`
          );
    }
    const visualWall = replaceDoorFrames
      ? doorwayVisualWall(wall)
      : wallWithCapturedFrameSpans(wall);
    layouts = layoutWallPieces({
      wall: visualWall,
      visualSpans: wall.appearance.sections?.length
        ? wallSectionSolidIntervals({
            ...visualWall,
            openings: visualWall.openings.map(({ id, position, width }) => ({
              id,
              position,
              width,
            })),
          })
        : undefined,
      sourceWidthMeters: staticFit?.width ?? widthMeters,
      sourceHeightMeters: heightMeters,
      sourceDepthMeters: depthMeters,
      maxPieces,
    });
  } catch (error) {
    return (
      <WallMarker
        wallId={wall.id}
        tone="refusal"
        reason={error instanceof Error ? error.message : String(error)}
        position={anchor.position}
        rotationY={anchor.rotationY}
      />
    );
  }
  return (
    <group
      ref={piecesRef}
      name={`structural-wall-pieces-${wall.id}`}
      userData={{ knowledge: remembered ? 'remembered' : 'seen' }}
    >
      <StructuralWallSections
        wall={wall}
        finishSpans={finishSpans}
        fogStretches={fogStretches}
        remembered={remembered}
        visualLighting={visualLighting}
        onMeasured={onMeasured}
      />
      {layouts.flatMap((layout, spanIndex) =>
        layout.pieces.flatMap((piece, pieceIndex) => {
          const length =
            (layout.span.end - layout.span.start) / layout.pieces.length;
          const start = layout.span.start + pieceIndex * length;
          const end =
            pieceIndex === layout.pieces.length - 1
              ? layout.span.end
              : start + length;
          const total = wallLength(wall);
          const fog = fogStretches.map((stretch) => ({
            start: stretch.from * total,
            end: stretch.to * total,
            state: stretch.state,
          }));
          const stateOver = (a: number, b: number): WallFogState => {
            if (fog.length === 0) return 'seen';
            let best: WallFogState = 'absent';
            for (const f of fog) {
              if (
                f.end > a &&
                f.start < b &&
                FOG_RANK[f.state] > FOG_RANK[best]
              )
                best = f.state;
            }
            return best;
          };
          const cutByFog = (segment: {
            start: number;
            end: number;
            finishes: WallFinishSpan[];
          }) => {
            if (!capable || fog.length === 0) return [segment];
            const cuts = [
              ...new Set([
                segment.start,
                segment.end,
                ...fog
                  .flatMap((f) => [f.start, f.end])
                  .filter((n) => n > segment.start && n < segment.end),
              ]),
            ].sort((x, y) => x - y);
            return cuts
              .slice(0, -1)
              .map((a, i) => ({ ...segment, start: a, end: cuts[i + 1]! }));
          };
          return partitionFinishInterval(start, end, finishSpans)
            .flatMap(cutByFog)
            .flatMap((segment, segmentIndex) => {
              const middle = (segment.start + segment.end) / 2;
              const fogState = stateOver(segment.start, segment.end);
              // Unseen is absent: a stretch beside only unknown cells draws
              // nothing, not even a grey wall.
              if (fogState === 'absent') return [];
              const pieceRemembered = remembered || fogState === 'remembered';
              const cutWithin =
                segment.start > start + 1e-9 || segment.end < end - 1e-9;
              const point =
                !fixedFeature && (finishSpans.length || cutWithin)
                  ? {
                      x:
                        wall.line.start.x +
                        ((wall.line.end.x - wall.line.start.x) * middle) /
                          total,
                      z:
                        wall.line.start.z +
                        ((wall.line.end.z - wall.line.start.z) * middle) /
                          total,
                    }
                  : piece.point;
              // The shared asset fitter owns height and the single floor lift.
              // Parents position/turn the run; they never scale its vertical axis.
              const baseY = piece.y;
              const fitting = capable
                ? {
                    width: fixedFeature
                      ? end - start
                      : segment.end - segment.start,
                    offset: fixedFeature ? start : segment.start,
                    height: wall.appearance.height,
                    depth: wall.appearance.thickness,
                    ...(fixedFeature
                      ? {
                          clipStart: Math.max(0, segment.start - start),
                          clipEnd: Math.min(end - start, segment.end - start),
                        }
                      : {}),
                    start:
                      !fixedFeature && segment.start === 0
                        ? endFits?.start
                        : undefined,
                    end:
                      !fixedFeature && segment.end === total
                        ? endFits?.end
                        : undefined,
                  }
                : undefined;
              return [
                <group
                  key={`${spanIndex}-${pieceIndex}-${segmentIndex}`}
                  name={`structural-wall-piece-${wall.id}-${spanIndex}-${pieceIndex}${segmentIndex ? `-${segmentIndex}` : ''}`}
                  userData={{
                    wallId: wall.id,
                    wallBody: !fixedFeature,
                    knowledge: pieceRemembered ? 'remembered' : 'seen',
                    span: layout.span,
                    baseY,
                    heightScale: piece.heightScale,
                  }}
                  position={[point.x, baseY, point.z]}
                  rotation={[0, piece.rotationY, 0]}
                  scale={
                    capable
                      ? [1, 1, 1]
                      : [piece.widthScale, 1, piece.depthScale]
                  }
                >
                  <WorldPropModel
                    entry={entry}
                    materialOverrides={wall.appearance.materialOverrides}
                    materialChannels={wall.appearance.materialChannels}
                    targetHeight={wall.appearance.height}
                    plainWallFit={
                      staticFit?.kind === 'body' ? fitting : undefined
                    }
                    wallOpeningFit={
                      staticFit?.kind === 'opening' && fitting
                        ? { ...fitting, anchor: 'body' }
                        : undefined
                    }
                    surfaceProvider={segment.finishes[0]?.provider}
                    surfacePlans={segment.finishes.flatMap(
                      ({ material, chart, provider, side }) =>
                        provider.bindings
                          .filter(
                            (binding) =>
                              binding.side === side &&
                              binding.family === material.family
                          )
                          .map((binding) => ({
                            material,
                            chart: { ...chart, surfaceId: binding.id },
                          }))
                    )}
                    visualLighting={visualLighting}
                    position={[0, 0, 0]}
                    rotationY={0}
                    heightScale={1}
                    remembered={pieceRemembered}
                    rememberedTint={REMEMBERED_SURFACE_TINT}
                    onBoundsMeasured={onMeasured}
                  />
                </group>,
              ];
            });
        })
      )}
    </group>
  );
}

/** A door's mutable state, as the caller resolved it. `unknown` is a real
 * answer, not a synonym for closed: the leaf draws an explicit neutral
 * representation for it and never invents open/closed or substitutes an
 * opaque wall. */
export type FittedDoorState = 'open' | 'closed' | 'unknown';

/** A named, non-raycasting, neutral marker signalling that a door's mutable
 * state has not been observed. It is deliberately NOT the asset's own leaf
 * pose: an unknown doorway must not read as an invented open or closed door. */
function StructuralDoorUnknownMarker({
  doorId,
  position,
  rotationY,
  width,
  height,
  thickness,
}: {
  doorId: string;
  position: [number, number, number];
  rotationY: number;
  width: number;
  height: number;
  thickness: number;
}) {
  return (
    <mesh
      name={`structural-door-unknown-${doorId}`}
      userData={{ doorId, status: 'unknown' }}
      position={position}
      rotation={[0, rotationY, 0]}
      raycast={() => null}
    >
      <boxGeometry
        args={[
          Math.max(width, 0.05),
          Math.max(height, 0.05),
          Math.max(thickness, 0.02),
        ]}
      />
      <meshBasicMaterial
        color="#94a3b8"
        wireframe
        depthTest={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/**
 * One attached door, fitted to its opening and the wall's appearance through
 * the shared structural-parent technique. The caller supplies a RESOLVED
 * VISUAL POSE — the editor derives it from the owning opening
 * (`attachedDoorVisualPose`), the runtime derives it from the supplied door
 * endpoints (`structuralLayout.structuralDoorPose`). The caller also owns the
 * state ADAPTER (`state`) and click callback (`onClick`): the editor passes
 * the authored initial preview with no click, while the runtime passes the
 * observed state (or `unknown`) and a click only for a supplied known state.
 * This leaf neither queries nor interprets gameplay state. A
 * missing/ungenerated/non-leaf asset or unmeasured asset is a named marker at
 * the pose, never a substitute model.
 */
export function FittedDoorSurface({
  doorId,
  assetRef,
  pose,
  state,
  onMeasured,
  onClick,
  visualLighting,
  remembered = false,
  finishSpans = [],
  wallOffset = 0,
  framePresentation,
  requireFramePresentation = false,
}: {
  framePresentation?: DoorFramePresentation;
  requireFramePresentation?: boolean;
  finishSpans?: readonly WallFinishSpan[];
  /** Opening-center distance on the supplied owner wall, never inferred in play. */
  wallOffset?: number;
  /** Fog of war (rpg-project#586): draw the door in the remembered
   * treatment. The editor never sets it. */
  remembered?: boolean;
  /** The door's canonical identity — the runtime joins observed state by it
   * and the editor carries the authored opening's door id. */
  doorId: string;
  visualLighting?: RegionLightingMaterialBinding;
  /** The door's opaque appearance content ref (`AtlasStructuralDoor.ref`, or
   * an opening's authored `assetRef`). */
  assetRef: string;
  /** The resolved visual pose, scene units. */
  pose: FittedDoorPose;
  /** The authored/observed state. `unknown` draws an explicit neutral
   * representation; it is never an invented open/closed pose. */
  state: FittedDoorState;
  onMeasured?: () => void;
  onClick?: () => void;
}) {
  const materials = useWorldMaterialCatalog();
  const entry = WORLD_BUILDING_CATALOG_BY_REF.get(assetRef);
  const knownFrame =
    framePresentation &&
    entry?.source === 'generated' &&
    entry.asset.wallOpening;
  if (state === 'unknown' && !knownFrame) {
    // The model's absent `open` prop is a closed rest pose, not an unknown
    // state. Render only the neutral supplied-layout marker until observed.
    return (
      <StructuralDoorUnknownMarker
        doorId={doorId}
        position={[
          pose.point.x,
          DUNGEON_SURFACE_Y + pose.y + pose.height / 2,
          pose.point.z,
        ]}
        rotationY={pose.rotationY}
        width={pose.width}
        height={pose.height}
        thickness={pose.thickness}
      />
    );
  }
  const anchor = {
    position: [
      pose.point.x,
      DUNGEON_SURFACE_Y + pose.y + 0.35,
      pose.point.z,
    ] as [number, number, number],
    rotationY: pose.rotationY,
  };
  if (
    !entry ||
    entry.source !== 'generated' ||
    !isAttachableDoorAsset(assetRef)
  ) {
    return (
      <WallMarker
        wallId={doorId}
        tone="error"
        reason={`no door asset ${assetRef}`}
        position={anchor.position}
        rotationY={anchor.rotationY}
      />
    );
  }
  const [widthMeters, heightMeters, depthMeters] = entry.asset.boundsMeters;
  if (
    ![widthMeters, heightMeters, depthMeters].every(
      (value) => Number.isFinite(value) && value > 0
    )
  ) {
    return (
      <WallMarker
        wallId={doorId}
        tone="error"
        reason={`door asset ${assetRef} has no measured dimensions`}
        position={anchor.position}
        rotationY={anchor.rotationY}
      />
    );
  }
  try {
    if (entry.asset.heightFit)
      planAssetHeight({
        nativeHeight: heightMeters,
        targetHeight: pose.height,
        profile: entry.asset.heightFit,
      });
  } catch (error) {
    return (
      <WallMarker
        wallId={doorId}
        tone="error"
        reason={error instanceof Error ? error.message : String(error)}
        position={anchor.position}
        rotationY={anchor.rotationY}
      />
    );
  }
  const openingFit = entry.asset.wallOpening;
  const frame = copyDoorFramePresentation(
    framePresentation,
    `door ${doorId}.framePresentation`
  );
  if (
    (openingFit && requireFramePresentation && !frame) ||
    (frame && !openingFit)
  )
    return (
      <WallMarker
        wallId={doorId}
        tone="error"
        reason="Doorway frame capture is missing or incompatible with its provider."
        position={anchor.position}
        rotationY={anchor.rotationY}
      />
    );
  if (openingFit) {
    if (frame?.faceFinishes.length && materials.status === 'loading')
      return (
        <WallMarker
          wallId={doorId}
          tone="loading"
          position={anchor.position}
          rotationY={anchor.rotationY}
        />
      );
    const ratio = pose.width / openingFit.widthMeters;
    const bindings = entry.asset.surfaces ?? [];
    if (
      frame &&
      (Math.abs(frame.span.before - openingFit.leftExtentMeters * ratio) >
        1e-5 * Math.max(1, ratio) ||
        Math.abs(
          frame.span.after -
            (openingFit.frameWidthMeters - openingFit.leftExtentMeters) * ratio
        ) >
          1e-5 * Math.max(1, ratio))
    )
      return (
        <WallMarker
          wallId={doorId}
          tone="error"
          reason="Captured frame span disagrees with the provider aperture fit."
          position={anchor.position}
          rotationY={anchor.rotationY}
        />
      );
    const start =
      (frame ? 0 : wallOffset) - openingFit.leftExtentMeters * ratio;
    const end = start + openingFit.frameWidthMeters * ratio;
    const inherited = finishSpans.filter(
      (span) => span.start <= start + 1e-6 && span.end >= end - 1e-6
    );
    const plans = frame
      ? projectDoorFrameFinishes({
          asset: entry.asset,
          frame,
          catalog: materials.catalog,
          elevation: pose.y,
        })
      : inherited.flatMap((span) => {
          const targets = bindings.filter(
            (binding) =>
              binding.side === span.side &&
              binding.family === span.material.family
          );
          if (!targets.length)
            throw new Error(
              'Doorway has no compatible fixed masonry target for the inherited face.'
            );
          return targets.map((target) => ({
            material: span.material,
            chart: { ...span.chart, surfaceId: target.id },
          }));
        });
    if (
      !frame &&
      finishSpans.some(
        (span) =>
          span.end > start && span.start < end && !inherited.includes(span)
      )
    )
      throw new Error(
        'Door frame crosses a material boundary; split finishes are not supported by this checkpoint.'
      );
    return (
      <group
        name={`structural-wall-door-${doorId}`}
        position={[pose.point.x, pose.y, pose.point.z]}
        rotation={[0, pose.rotationY, 0]}
        userData={{
          doorId,
          assetRef,
          state,
          openingWidth: pose.width,
          frameWidth: openingFit.frameWidthMeters * ratio,
        }}
      >
        <WorldPropModel
          entry={entry}
          materialChannels={frame?.materialChannels}
          position={[0, 0, 0]}
          rotationY={0}
          heightScale={1}
          wallOpeningFit={{
            width: openingFit.frameWidthMeters * ratio,
            height: pose.height,
            depth: pose.thickness,
            offset: start,
          }}
          surfacePlans={plans}
          surfaceProvider={
            plans.length
              ? { assetRef, glbSha256: entry.asset.glbSha256, bindings }
              : undefined
          }
          visualLighting={visualLighting}
          open={state === 'open'}
          hideDoorLeaves={state === 'unknown'}
          remembered={remembered}
          rememberedTint={REMEMBERED_SURFACE_TINT}
          onBoundsMeasured={onMeasured}
          onDoorClick={onClick}
        />
        {state === 'unknown' && (
          <StructuralDoorUnknownMarker
            doorId={doorId}
            position={[0, DUNGEON_SURFACE_Y + pose.height / 2, 0]}
            rotationY={0}
            width={pose.width}
            height={pose.height}
            thickness={pose.thickness}
          />
        )}
      </group>
    );
  }
  // Catalog bounds already include the shared model scale; fit against the
  // rendered dimensions. Geometry does not depend on `state`.
  const widthScale = pose.width / widthMeters;
  const heightScale = 1;
  const depthScale = pose.thickness / depthMeters;
  const open = state === 'open';
  // The shared asset fitter owns the exact height and protects fixed parts.
  const baseY = pose.y;
  return (
    <group
      name={`structural-wall-door-${doorId}`}
      userData={{
        doorId,
        assetRef,
        state,
        open,
        baseY,
        heightScale,
        knowledge: remembered ? 'remembered' : 'seen',
      }}
      position={[pose.point.x, baseY, pose.point.z]}
      rotation={[0, pose.rotationY, 0]}
      scale={[widthScale, heightScale, depthScale]}
    >
      <WorldPropModel
        entry={entry}
        visualLighting={visualLighting}
        position={[0, 0, 0]}
        rotationY={0}
        heightScale={1}
        targetHeight={pose.height}
        open={open}
        remembered={remembered}
        rememberedTint={REMEMBERED_SURFACE_TINT}
        onBoundsMeasured={onMeasured}
        onDoorClick={onClick}
      />
    </group>
  );
}

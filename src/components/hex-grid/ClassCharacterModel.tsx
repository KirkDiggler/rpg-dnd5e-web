/**
 * ClassCharacterModel — renders a class-named Synty GLB for a player entity
 * (rpg-dnd5e-web#501), animated on loop with its baked idle clip
 * (rpg-dnd5e-web#506). Sibling alternative to MediumHumanoid inside
 * HexEntity's existing position/rotation wrapper — HexEntity decides which
 * of the two to mount per entity (resolveClassCharacterModelUrl's
 * undefined-for-unmapped return is the fallback signal), not this
 * component; this one only knows how to render+animate a GIVEN GLB url.
 *
 * Selection/ghost treatment is a simple material tint (emissive glow /
 * opacity), not MediumHumanoid's cel-shaded outline shader
 * (AdvancedCharacterShader/OutlineShader) — those are built for the OBJ
 * marker-color pipeline these Synty GLBs don't use. Matching that shader
 * exactly is future visual-polish scope, not this slice's ask (render the
 * class model, honestly, with the same interaction affordances).
 *
 * Cloning: every class GLB is a skinned/rigged mesh (a THREE.SkinnedMesh
 * driven by a THREE.Skeleton of bones). Plain `Object3D.clone()` does NOT
 * correctly re-parent a SkinnedMesh's skeleton onto the cloned bone
 * hierarchy — it's a well-known Three.js gotcha, and it is NOT limited to
 * animated rendering: a SkinnedMesh's vertex positions are always computed
 * via GPU skinning against its skeleton, even for an unanimated bind pose,
 * so a broken clone can fail to render at all rather than just glitching
 * once something moves the bones (rpg-dnd5e-web#510 — confirmed live on
 * the real game screen: correct classRefId/position/isGhost, the GLB
 * fetched 200 OK, nothing rendered). `SkeletonUtils.clone()` fixed this
 * and shipped separately via #517; this file wires up the animation
 * playback on top of that already-landed fix, not the clone itself.
 * Merged Townfolk contract (provider PR #61, merge commit 4fac080): every
 * standing Fighter/Monk/Rogue/Barbarian class alias ships exactly two baked
 * clips, in order: `Idle_Relaxed`, then `Walk_Forward`. Every downed variant
 * is static and ships zero animation clips. `SkeletonUtils.clone()` works
 * for both animated and static meshes, so one clone path covers both cases.
 *
 * `isMoving` (rpg-dnd5e-web#542): HexEntity computes this from whether it's
 * currently stepping the entity's rendered position through a real
 * `EntityMoved.actualPath` (see `useHexMovePath.ts`) and passes it straight
 * through. When true, `resolveWalkClipName` is preferred over
 * `resolveIdleClipName` (falling back to idle if this model has no
 * `Walk_*` clip yet — the same clip-less-model degrade-gracefully rule as
 * everything else in this file). All 4 class GLBs ship a `Walk_Forward`
 * clip as of rpg-game-assets#20.
 */

import type { OutfitPresentation } from '@/character/customization/outfitCustomization';
import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import { VILLAGE } from '@/generated/npcAppearanceCatalog';
import {
  createActivityPlayback,
  type WalkingReadiness,
} from '@/npc-activities/activityPlayback';
import type {
  ActivityCueRequest,
  NpcActivityProfile,
} from '@/npc-activities/activityTypes';
import { zombieWalkClips } from '@/npc-activities/zombieWalk';
import { VillageSource } from '@/npc-appearances/villageModel';
import { SYNTY_SCALE } from '@/rendering/calibrationConstants';
import {
  materialChannelSource,
  planMaterialChannelWrites,
  resolveMaterialChannelTargets,
  type MaterialChannelTreatment,
} from '@/rendering/materialChannelMaterials';
import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import {
  resolveIdleClipName,
  resolveWalkClipName,
} from './classCharacterModels';
import { MainHandAttachmentSlot } from './MainHandAttachment';
import {
  type MainHandAttachmentStatus,
  type MainHandPresentation,
  type MainHandSocket,
} from './mainHandPresentation';
import { OffHandAttachmentSlot } from './OffHandAttachment';
import type {
  OffHandAttachmentStatus,
  OffHandPresentation,
} from './offHandEquipment';
import {
  prepareOutfitMaterial,
  updateOutfitMaterial,
  type PreparedOutfitMaterial,
} from './outfitMaterialTreatment';
import { OutfitTreatmentSlot } from './OutfitTreatmentSlot';
import { playerDownedPose } from './playerDownedPose';
import { applyRuntimeEntityMaterialOverlay } from './runtimeSurfaceTreatment';
import {
  SkinnedAccessoryAttachment,
  type SkinnedAccessoryPresentation,
  type SkinnedAccessoryStatus,
} from './SkinnedAccessoryAttachment';

export interface ClassCharacterModelProps {
  npcAppearanceRef?: string;
  url: string;
  /** Authoring preview only. A culled body need not drive the entire view. */
  sustainOnDraw?: boolean;
  /** Verified body identity and captured intent; never equipment/customization. */
  materialChannelTreatment?: MaterialChannelTreatment;
  isSelected?: boolean;
  isGhost?: boolean;
  /** Render as the viewer's frozen last observation (rpg-dnd5e-web#604):
   * central crypt-memory treatment, no animation. Memory wins over selection
   * and ghosting. */
  remembered?: boolean;
  /** Matches MediumHumanoid's facingRotation convention — players face the
   * camera (PI), monsters/other uses face forward (0). */
  facingRotation?: number;
  /** True while HexEntity is stepping this entity's rendered position
   * through a real move (rpg-dnd5e-web#542) — plays the resolved walk clip
   * instead of idle. Defaults false (idle), matching every pre-#542 caller
   * unchanged. */
  isMoving?: boolean;
  /** Hold the first native idle sample for the thumbnail camera. */
  thumbnailPose?: boolean;
  /** External displacement holds the current pose; it is never a walk. */
  isDisplaced?: boolean;
  presentationSpeed?: number;
  transitionSpeed?: number;
  activity?: {
    readonly profile: NpcActivityProfile;
    readonly clips: readonly THREE.AnimationClip[];
    readonly defaultActivityRef?: string;
    readonly cue?: ActivityCueRequest;
    readonly consumed?: (id: string) => void;
    readonly moveSeq?: number;
    readonly ready: (value: WalkingReadiness) => void;
  };
  /** True when `url` resolves a downed/dead-pose GLB (rpg-dnd5e-web#501/
   * #559) — those ship with 0 baked clips BY DESIGN (a static collapsed
   * pose, not an animated one), so the dev-mode zero-clip warning below
   * doesn't fire for them. Defaults false, matching every pre-existing
   * standing-model caller. */
  isDownedVariant?: boolean;
  /** Modular players retain an animated source, unlike baked NPC variants. */
  poseModularPlayer?: boolean;
  mainHandPresentation?: MainHandPresentation;
  mainHandSocketOverride?: MainHandSocket;
  onMainHandStatus?: (status: MainHandAttachmentStatus) => void;
  offHandPresentation?: OffHandPresentation;
  offHandSocketOverride?: OffHandPresentation['socket'];
  onOffHandStatus?: (status: OffHandAttachmentStatus) => void;
  accessories?: readonly SkinnedAccessoryPresentation[];
  onAccessoryStatus?: (status: SkinnedAccessoryStatus) => void;
  /** Stable, provider-authoritative class outfit profile and optional dyes. */
  outfit?: OutfitPresentation;
  onOutfitStatus?: (status: OutfitTreatmentStatus) => void;
}

export type OutfitTreatmentStatus =
  | { readonly code: 'attached'; readonly profileKey: string }
  | {
      readonly code: 'rejected';
      readonly profileKey: string;
      readonly message: string;
    };

interface MaterialSnapshot {
  readonly normalScale?: THREE.Vector2;
  readonly color?: THREE.Color;
  readonly emissive?: THREE.Color;
  readonly emissiveIntensity?: number;
  readonly transparent: boolean;
  readonly opacity: number;
  readonly depthWrite: boolean;
}

function snapshotMaterial(material: THREE.Material): MaterialSnapshot {
  return {
    normalScale:
      material instanceof THREE.MeshStandardMaterial
        ? material.normalScale.clone()
        : undefined,
    color:
      'color' in material && material.color instanceof THREE.Color
        ? material.color.clone()
        : undefined,
    emissive:
      material instanceof THREE.MeshStandardMaterial
        ? material.emissive.clone()
        : undefined,
    emissiveIntensity:
      material instanceof THREE.MeshStandardMaterial
        ? material.emissiveIntensity
        : undefined,
    transparent: material.transparent,
    opacity: material.opacity,
    depthWrite: material.depthWrite,
  };
}

function restoreMaterial(
  material: THREE.Material,
  snapshot: MaterialSnapshot
): void {
  if (
    snapshot.color &&
    'color' in material &&
    material.color instanceof THREE.Color
  ) {
    material.color.copy(snapshot.color);
  }
  if (material instanceof THREE.MeshStandardMaterial) {
    if (snapshot.normalScale) material.normalScale.copy(snapshot.normalScale);
    if (snapshot.emissive) material.emissive.copy(snapshot.emissive);
    if (snapshot.emissiveIntensity !== undefined) {
      material.emissiveIntensity = snapshot.emissiveIntensity;
    }
  }
  material.transparent = snapshot.transparent;
  material.opacity = snapshot.opacity;
  material.depthWrite = snapshot.depthWrite;
  material.needsUpdate = true;
}

export function ClassCharacterModel(props: ClassCharacterModelProps) {
  if (
    props.url.startsWith('/models/synty/npcs/looks/') &&
    !VILLAGE.embedded.has(props.npcAppearanceRef ?? '')
  ) {
    return (
      <VillageSource
        key={props.npcAppearanceRef}
        url={props.url}
        appearanceRef={props.npcAppearanceRef ?? ''}
      >
        {(scene) => <CharacterInstance {...props} preparedScene={scene} />}
      </VillageSource>
    );
  }
  return <CharacterInstance {...props} />;
}

function CharacterInstance({
  preparedScene,
  url,
  materialChannelTreatment,
  isSelected = false,
  isGhost = false,
  remembered = false,
  facingRotation = 0,
  isMoving = false,
  thumbnailPose = false,
  isDisplaced = false,
  sustainOnDraw = false,
  presentationSpeed = 1,
  transitionSpeed = 1.5,
  activity,
  isDownedVariant = false,
  poseModularPlayer = false,
  mainHandPresentation,
  mainHandSocketOverride,
  onMainHandStatus,
  offHandPresentation,
  offHandSocketOverride,
  onOffHandStatus,
  accessories,
  onAccessoryStatus,
  outfit,
  onOutfitStatus,
}: ClassCharacterModelProps & { preparedScene?: THREE.Object3D }) {
  // useGLTF returns drei's shared, URL-keyed cache — mutating it directly
  // during render is a render-phase side effect on shared state (same
  // rule SyntyHexFloor.tsx/SyntyHexWall.tsx already follow for this exact
  // reason). Clone per-instance and tint/animate the clone instead.
  const { scene: cachedScene, animations: sourceClips } = useGLTF(url);
  const animations = useMemo(() => zombieWalkClips(sourceClips), [sourceClips]);
  const scene = preparedScene ?? cachedScene;

  const poseClips = poseModularPlayer ? sourceClips : undefined;
  // Cloned ONCE per scene/posture (never on
  // isSelected/isGhost) — this object's identity must stay stable across
  // selection/ghost toggles. drei's useAnimations lazily caches each clip
  // Action bound to whatever root object was current the first time it's
  // read; if this clone were recreated on every tint change (as #502's
  // single combined useMemo did), the mixer would keep animating a stale,
  // now-invisible clone while the rendered <primitive> pointed at a new
  // one — the model would silently stop animating the moment a player was
  // first selected. Tinting is applied as a separate effect below instead
  // of folding into this clone step.
  //
  // Every mesh opts OUT of raycasting here too (rpg-dnd5e-web
  // unit/game-fidelity, Bug A): a THREE.SkinnedMesh raycasts against its
  // BIND-POSE geometry, never the pose the idle/walk clip actually renders,
  // so a click on the visible (animated) body hits or misses depending on
  // which frame is showing — with no console signal on a miss. HexEntity
  // now mounts a static capsule raycast proxy alongside this model (see its
  // own doc comment) that is unaffected by any animation; this model's own
  // meshes have no business being raycast targets at all once that proxy
  // exists, so disabling it here is both the actual bug fix and a perf win
  // (R3F's raycaster no longer has to walk this whole skinned mesh tree on
  // every pointer move). A no-op function, not `null`/`undefined` — three.js
  // calls `object.raycast(raycaster, intersects)` unconditionally, so the
  // override must stay callable.
  const cloned = useMemo(() => {
    const clone = cloneSkeleton(scene);
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) child.raycast = () => {};
    });
    return poseClips ? playerDownedPose(clone, poseClips) : clone;
  }, [scene, poseClips]);

  // Each rendered character owns material clones from mount onward. This keeps
  // cached GLTF atlas materials immutable and lets overlays/dyes mutate one
  // stable instance rather than swapping materials on every state transition.
  const materialOwnership = useMemo(() => {
    const baseByMesh = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const snapshots = new Map<THREE.Material, MaterialSnapshot>();
    const sourceMeshes: THREE.Mesh[] = [],
      ownedMeshes: THREE.Mesh[] = [];
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh) sourceMeshes.push(child);
    });
    cloned.traverse((child) => {
      if (child instanceof THREE.Mesh) ownedMeshes.push(child);
    });
    if (sourceMeshes.length !== ownedMeshes.length)
      throw Error(
        'Material owner: cloned body topology differs from its source.'
      );
    const meshBySource = new Map<THREE.Mesh, THREE.Mesh>();
    ownedMeshes.forEach((child, index) => {
      meshBySource.set(sourceMeshes[index], child);
      const source = Array.isArray(child.material)
        ? child.material
        : [child.material];
      const owned = source.map((material) => material.clone());
      owned.forEach((material) =>
        snapshots.set(material, snapshotMaterial(material))
      );
      const assignment = Array.isArray(child.material) ? owned : owned[0]!;
      baseByMesh.set(child, assignment);
    });
    return { baseByMesh, snapshots, meshBySource };
  }, [cloned, scene]);
  const channelTargets = useMemo(
    () =>
      materialChannelTreatment
        ? resolveMaterialChannelTargets({
            root: scene,
            treatment: materialChannelTreatment,
            meshBySource: materialOwnership.meshBySource,
          })
        : [],
    [scene, materialOwnership, materialChannelTreatment]
  );

  // Publish the retained ownership plan only at commit. StrictMode probes
  // useMemo initializers twice; assigning there can bind a discarded plan's
  // materials, leaving the displayed body outside the snapshot/reset owner.
  // Bind before passive outfit/overlay effects, without replacing the model
  // or reassigning its materials on ordinary treatment changes.
  useLayoutEffect(() => {
    materialOwnership.baseByMesh.forEach((assignment, mesh) => {
      mesh.material = assignment;
    });
  }, [materialOwnership]);

  const outfitRef = useRef(outfit);
  outfitRef.current = outfit;
  const overlayRef = useRef({ isSelected, isGhost, remembered });
  overlayRef.current = { isSelected, isGhost, remembered };
  const preparedOutfitsRef = useRef<
    Array<{
      readonly mesh: THREE.Mesh;
      readonly base: THREE.Material | THREE.Material[];
      readonly prepared: readonly PreparedOutfitMaterial[];
    }>
  >([]);

  const resetAndApplyOverlay = useCallback(() => {
    const preparedSources = new Map<THREE.Material, THREE.Material>();
    for (const entry of preparedOutfitsRef.current) {
      entry.prepared.forEach((prepared, index) => {
        const base = Array.isArray(entry.base) ? entry.base[index] : entry.base;
        if (base) preparedSources.set(prepared.material, base);
      });
    }
    const snapshotFor = (material: THREE.Material) =>
      materialOwnership.snapshots.get(
        preparedSources.get(material) ?? material
      );
    const channelWrites = planMaterialChannelWrites({
      targets: channelTargets,
      sourceForMaterial: (material) => {
        const snapshot = snapshotFor(material);
        if (
          !snapshot?.normalScale ||
          !snapshot.emissive ||
          snapshot.emissiveIntensity === undefined
        )
          throw Error('Material channels: missing owned body baseline.');
        return {
          ...materialChannelSource(material),
          normalScale: [snapshot.normalScale.x, snapshot.normalScale.y],
          emissive: [
            snapshot.emissive.r,
            snapshot.emissive.g,
            snapshot.emissive.b,
          ],
          emissiveIntensity: snapshot.emissiveIntensity,
        };
      },
    });
    const active = new Set<THREE.Material>();
    materialOwnership.baseByMesh.forEach((_base, mesh) => {
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      materials.forEach((material) => {
        const snapshot = snapshotFor(material);
        if (snapshot) restoreMaterial(material, snapshot);
        active.add(material);
      });
    });
    for (const { material, values } of channelWrites) {
      material.normalScale.set(...values.normalScale);
      material.emissiveIntensity = values.emissiveIntensity;
    }
    applyRuntimeEntityMaterialOverlay([...active], overlayRef.current);
  }, [materialOwnership, channelTargets]);

  const releaseOutfitMaterials = useCallback(() => {
    for (const entry of preparedOutfitsRef.current) {
      entry.mesh.material = entry.base;
      entry.prepared.forEach(({ material }) => material.dispose());
    }
    preparedOutfitsRef.current = [];
  }, []);

  const prepareOutfit = useCallback(
    (mask: THREE.Texture) => {
      const presentation = outfitRef.current;
      if (!presentation) return;
      releaseOutfitMaterials();
      const declaredMeshes = new Set(presentation.meshNames);
      const preparedEntries: typeof preparedOutfitsRef.current = [];
      materialOwnership.baseByMesh.forEach((base, mesh) => {
        if (!declaredMeshes.has(mesh.name)) return;
        const sources = Array.isArray(base) ? base : [base];
        if (
          sources.some(
            (material) => !(material instanceof THREE.MeshStandardMaterial)
          )
        ) {
          return;
        }
        const prepared = sources.map((source) =>
          prepareOutfitMaterial(
            source as THREE.MeshStandardMaterial,
            mask,
            presentation
          )
        );
        mesh.material = Array.isArray(base)
          ? prepared.map((entry) => entry.material)
          : prepared[0]!.material;
        preparedEntries.push({ mesh, base, prepared });
      });
      preparedOutfitsRef.current = preparedEntries;
      if (preparedEntries.length === 0) {
        onOutfitStatus?.({
          code: 'rejected',
          profileKey: presentation.profileKey,
          message: 'No provider-declared outfit mesh accepted this treatment.',
        });
        return;
      }
      resetAndApplyOverlay();
      onOutfitStatus?.({
        code: 'attached',
        profileKey: presentation.profileKey,
      });
    },
    [
      materialOwnership,
      onOutfitStatus,
      releaseOutfitMaterials,
      resetAndApplyOverlay,
    ]
  );

  useEffect(() => {
    resetAndApplyOverlay();
  }, [isSelected, isGhost, remembered, resetAndApplyOverlay]);

  useEffect(() => {
    if (!outfit || preparedOutfitsRef.current.length === 0) return;
    preparedOutfitsRef.current.forEach((entry) =>
      entry.prepared.forEach((prepared) =>
        updateOutfitMaterial(prepared, outfit)
      )
    );
    resetAndApplyOverlay();
  }, [
    outfit,
    outfit?.primaryColor,
    outfit?.secondaryColor,
    outfit?.usePrimary,
    outfit?.useSecondary,
    resetAndApplyOverlay,
  ]);

  useEffect(
    () => () => {
      releaseOutfitMaterials();
      materialOwnership.snapshots.forEach((_snapshot, material) =>
        material.dispose()
      );
    },
    [materialOwnership, releaseOutfitMaterials]
  );

  // Play the resolved clip on loop. While `isMoving` (rpg-dnd5e-web#542),
  // prefer a `Walk_*` clip (resolveWalkClipName), falling back to idle if
  // this model has no walk clip yet; stationary always plays idle
  // (resolveIdleClipName — prefers an "idle"-named clip, falls back to the
  // first available). The merged standing Townfolk files all ship exactly
  // `Idle_Relaxed`, then `Walk_Forward`; downed variants ship 0 clips, so
  // `names` is empty and `resolvedClipName` is undefined — this effect
  // no-ops cleanly for those, same as before #542.
  const activityClips = activity?.clips;
  const combinedClips = useMemo(
    () => (activityClips ? [...animations, ...activityClips] : animations),
    [animations, activityClips]
  );
  const { actions, names, mixer } = useAnimations(combinedClips, cloned);
  const playbackRef = useRef<
    ReturnType<typeof createActivityPlayback> | undefined
  >(undefined);
  const readinessRef = useRef(activity?.ready);
  readinessRef.current = activity?.ready;
  const consumedRef = useRef(activity?.consumed);
  consumedRef.current = activity?.consumed;
  const profile = activity?.profile;
  useLayoutEffect(() => {
    if (!profile) return;
    const playback = createActivityPlayback({
      mixer,
      clips: combinedClips,
      profile,
      ready: (value) => readinessRef.current?.(value),
      consumed: (id) => consumedRef.current?.(id),
    });
    playbackRef.current = playback;
    return () => {
      playback.dispose();
      playbackRef.current = undefined;
    };
  }, [mixer, combinedClips, profile]);
  useLayoutEffect(() => {
    playbackRef.current?.update({
      defaultActivityRef: activity?.defaultActivityRef,
      cue: activity?.cue,
      moveSeq: activity?.moveSeq,
      wantsWalk: isMoving,
      displaced: isDisplaced,
      active: !remembered && !isDownedVariant,
      speed: presentationSpeed,
      transitionSpeed,
    });
  }, [
    profile,
    combinedClips,
    activity?.defaultActivityRef,
    activity?.cue,
    activity?.moveSeq,
    isMoving,
    isDisplaced,
    remembered,
    isDownedVariant,
    presentationSpeed,
    transitionSpeed,
  ]);
  const previousClip = useRef<string | undefined>(undefined);
  const displacedRef = useRef(isDisplaced);
  displacedRef.current = isDisplaced;
  const requestedClipName =
    remembered || profile
      ? undefined
      : isMoving
        ? (resolveWalkClipName(names) ?? resolveIdleClipName(names))
        : resolveIdleClipName(names);
  const heldClip = previousClip.current;
  const resolvedClipName =
    remembered || profile || isDownedVariant
      ? undefined
      : isDisplaced && heldClip && names.includes(heldClip)
        ? heldClip
        : requestedClipName;
  useLayoutEffect(() => {
    previousClip.current = resolvedClipName;
  }, [resolvedClipName]);
  // Other live entities can still drive Canvas frames. Freeze this mixer's
  // clock too, preserving the last evaluated pose and any pending fade rather
  // than allowing a remembered body to animate or fade back to its bind pose.
  useLayoutEffect(() => {
    if (!profile)
      mixer.timeScale = remembered || isDisplaced ? 0 : presentationSpeed;
  }, [mixer, remembered, isDisplaced, profile, presentationSpeed]);
  useLayoutEffect(() => {
    if (!thumbnailPose || !resolvedClipName) return;
    const action = actions[resolvedClipName];
    if (!action) return;
    // Capture runs after a few frames, not after the live model's 200ms fade.
    action.reset().setEffectiveWeight(1).play();
    action.paused = true;
    mixer.update(0);
    return () => {
      action.stop();
    };
  }, [thumbnailPose, actions, resolvedClipName, mixer]);
  useEffect(() => {
    if (thumbnailPose || !resolvedClipName) return;
    const action = actions[resolvedClipName];
    if (displacedRef.current) {
      // A body first loaded mid-push has no evaluated pose to hold yet.
      action?.reset().setEffectiveWeight(1).play();
      mixer.update(0);
    } else action?.reset().fadeIn(0.2).play();
    return () => {
      action?.fadeOut(0.2);
    };
  }, [actions, resolvedClipName, mixer, thumbnailPose]);

  // Dev-mode-only zero-clip warning (rpg-dnd5e-web#559 review). A standing
  // model with NO baked clip at all renders at its raw bind pose, which
  // reads fine ONLY if the rig's rest pose was itself authored to be
  // presentable (Kirk: Auto-Rig Pro "made it much easier to get the default
  // non t pose" — the fix belongs on the asset side, in the rig's rest
  // pose, not by refusing to mount a perfectly good model here). When it
  // wasn't, this is silent and looks like a bug rather than reading as an
  // intentional pose — the exact hazard classCharacterModels.ts's
  // `_animFixComment`/`_idleClipsComment` already documents for a DIFFERENT
  // Synty pack ("Stance clips bake their held pose into the FBX's own rest
  // matrices... silently reproduces the target's T-pose bind"). Warn loudly
  // in dev instead of suppressing the model — never fires for downed
  // variants, which ship 0 clips by design (a static collapsed pose).
  useEffect(() => {
    if (isDownedVariant) return;
    if (names.length > 0) return;
    if (import.meta.env.MODE !== 'development') return;
    console.warn(
      `[ClassCharacterModel] ${url} mounted with zero animation clips — ` +
        'it will render at its raw bind pose. If that pose was not authored ' +
        "to stand presentably (see this effect's doc comment), it will " +
        'read as a broken/T-posed model rather than an intentional static ' +
        'look.'
    );
  }, [isDownedVariant, names, url]);

  // HexGrid's Canvas runs frameloop="demand" (only re-renders on explicit
  // invalidate() calls, not every rAF tick — see HexEntity.tsx's identical
  // note on its isGhost transition). useAnimations' internal mixer.update()
  // only advances on frames that actually get rendered; without forcing a
  // steady stream of them here, a playing clip would stutter/freeze rather
  // than loop smoothly, only nudging forward whenever some unrelated prop
  // change or user interaction happened to trigger a frame. Each rendered
  // frame requests the next one, self-sustaining for as long as this
  // component has a clip playing. Provider playback intentionally bypasses
  // resolvedClipName, so its active phase owns the same demand-frame request.
  // Memory, downed and stopped playback must not sustain a render loop.
  // Studio can have actors in dozens of other rooms. Let Three decide which
  // bodies actually draw, rather than maintaining a second visibility test.
  // A camera or scene change supplies the first frame back in view.
  const continueClip = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (!sustainOnDraw) return;
    const originals = new Map<THREE.Mesh, THREE.Mesh['onAfterRender']>();
    for (const mesh of materialOwnership.baseByMesh.keys()) {
      const previous = mesh.onAfterRender;
      originals.set(mesh, previous);
      mesh.onAfterRender = function (...args) {
        previous.apply(this, args);
        const request = continueClip.current;
        continueClip.current = null;
        request?.();
      };
    }
    return () => {
      continueClip.current = null;
      for (const [mesh, previous] of originals) mesh.onAfterRender = previous;
    };
  }, [materialOwnership, sustainOnDraw]);
  useFrame((state) => {
    continueClip.current = null;
    if (thumbnailPose || remembered || isDownedVariant || isDisplaced) return;
    const providerPlaying =
      playbackRef.current && playbackRef.current.state.phase !== 'stopped';
    if (!resolvedClipName && !providerPlaying) return;
    if (sustainOnDraw) continueClip.current = state.invalidate;
    else state.invalidate();
  });

  const effectiveOffHandPresentation = useMemo(
    () =>
      offHandPresentation && offHandSocketOverride
        ? { ...offHandPresentation, socket: offHandSocketOverride }
        : offHandPresentation,
    [offHandPresentation, offHandSocketOverride]
  );

  const effectiveMainHandPresentation = useMemo(
    () =>
      mainHandPresentation && mainHandSocketOverride
        ? { ...mainHandPresentation, socket: mainHandSocketOverride }
        : mainHandPresentation,
    [mainHandPresentation, mainHandSocketOverride]
  );

  return (
    <>
      <primitive
        object={cloned}
        scale={SYNTY_SCALE}
        rotation={[0, facingRotation, 0]}
      />
      {outfit && (
        <ErrorBoundary
          key={outfit.profileKey}
          fallback={null}
          onError={() =>
            onOutfitStatus?.({
              code: 'rejected',
              profileKey: outfit.profileKey,
              message:
                'The provider outfit mask could not be loaded or compiled.',
            })
          }
        >
          <Suspense fallback={null}>
            <OutfitTreatmentSlot
              presentation={outfit}
              onMaskReady={prepareOutfit}
              onMaskDetached={releaseOutfitMaterials}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      <MainHandAttachmentSlot
        key={
          effectiveMainHandPresentation
            ? `main-hand|${effectiveMainHandPresentation.ref}|${effectiveMainHandPresentation.weaponUrl}`
            : 'main-hand|unarmed'
        }
        characterRoot={cloned}
        presentation={effectiveMainHandPresentation}
        onStatus={onMainHandStatus}
      />
      <OffHandAttachmentSlot
        key={
          effectiveOffHandPresentation
            ? `off-hand|${effectiveOffHandPresentation.ref}|${effectiveOffHandPresentation.assetUrl}`
            : 'off-hand|empty'
        }
        characterRoot={cloned}
        presentation={effectiveOffHandPresentation}
        onStatus={onOffHandStatus}
      />
      {accessories?.map((accessory) => (
        <SkinnedAccessoryAttachment
          key={accessory.slot}
          characterRoot={cloned}
          presentation={accessory}
          isSelected={isSelected}
          isGhost={isGhost}
          remembered={remembered}
          onStatus={onAccessoryStatus}
        />
      ))}
    </>
  );
}

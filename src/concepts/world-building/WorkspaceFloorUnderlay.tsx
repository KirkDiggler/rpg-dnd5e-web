import { GroundFloor } from '@/components/hex-grid/GroundFloor';
import { HEX_SIZE } from '@/components/hex-grid/hexMath';
import { useRememberedModelTint } from '@/components/hex-grid/useRememberedModelTint';
import { useDungeonShellCatalog } from '@/components/session/useDungeonShellCatalog';
import { useGroundCatalog } from '@/components/session/useGroundCatalog';
import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import type { DungeonShellFloorProfile } from '@/rendering/dungeonShellManifest';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import type { RegionLightingMaterialBinding } from '@/rendering/regionLightingMaterials';
import { useTexture } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  groundTilesFromRegions,
  hasGroundAppearance,
} from './regionGroundTiles';
import type { RoomRegion } from './roomDraft';
import { usePresentationWorkspace } from './usePresentationWorkspace';
import { createWorkspaceFloorGeometry } from './workspaceFloorGeometry';
import type { RoomWorkspace } from './workspaceGeometry';

type WorkspaceFloorExtent =
  | { workspace: RoomWorkspace; radius?: number }
  | { radius: number; workspace?: RoomWorkspace };

export function WorkspaceFloorSurface({
  radius,
  workspace,
  profile,
  visualLighting,
}: WorkspaceFloorExtent & {
  profile: DungeonShellFloorProfile;
  visualLighting?: RegionLightingMaterialBinding;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const presentationWorkspace = usePresentationWorkspace(workspace);
  const sharedTexture = useTexture(`/models/synty/${profile.diffuse}`);
  const texture = useMemo(() => {
    const owned = sharedTexture.clone();
    owned.wrapS = THREE.RepeatWrapping;
    owned.wrapT = THREE.RepeatWrapping;
    owned.repeat.set(1, 1);
    owned.needsUpdate = true;
    return owned;
  }, [sharedTexture]);
  const geometry = useMemo(() => {
    const extent = presentationWorkspace ?? radius;
    if (extent === undefined)
      throw new Error('Workspace floor requires a workspace or legacy radius.');
    return createWorkspaceFloorGeometry(extent, profile.worldUnitsPerRepeat);
  }, [profile.worldUnitsPerRepeat, radius, presentationWorkspace]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => texture.dispose(), [texture]);

  useRememberedModelTint(
    meshRef,
    false,
    texture.id,
    visualLighting,
    'workspace-floor',
    'workspace-basic'
  );

  return (
    <mesh
      ref={meshRef}
      name="workspace-floor-underlay"
      geometry={geometry}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, DUNGEON_SURFACE_Y - 0.006, 0]}
      raycast={() => null}
      receiveShadow
    >
      <meshBasicMaterial map={texture} color="#8f8b82" toneMapped={false} />
    </mesh>
  );
}

/**
 * Optional room-authoring visual. Catalog and texture loading stay inside this
 * boundary so the plain, interactive ground remains mounted at every state.
 */
// Only the current compact floor runs and paint assignments own these tiles.
// History clones every region on unrelated edits; catalog and lighting changes
// still flow to GroundFloor independently of the geometry input.
function createTileSelector() {
  let previous:
    | { key: string; tiles: ReturnType<typeof groundTilesFromRegions> }
    | undefined;
  return (regions: readonly RoomRegion[]) => {
    const key = JSON.stringify(
      regions.map(({ cells, ground }) => [
        cells,
        ground?.baseRef,
        ground?.paint?.map(({ ref, cells }) => [ref, cells]),
      ])
    );
    if (previous?.key !== key)
      previous = { key, tiles: groundTilesFromRegions(regions) };
    return previous.tiles;
  };
}

function AuthoredRegionFloor({
  regions,
  profile,
  visualLighting,
}: {
  regions: readonly RoomRegion[];
  profile?: DungeonShellFloorProfile;
  visualLighting?: RegionLightingMaterialBinding;
}) {
  const catalog = useGroundCatalog();
  const selectTiles = useMemo(createTileSelector, []);
  const tiles = useMemo(() => selectTiles(regions), [selectTiles, regions]);
  return (
    <GroundFloor
      tiles={tiles}
      hexSize={HEX_SIZE}
      catalog={catalog}
      defaultProfile={profile}
      visualLighting={visualLighting}
    />
  );
}

export function WorkspaceFloorUnderlay({
  radius,
  workspace,
  visualLighting,
  regions,
}: WorkspaceFloorExtent & {
  visualLighting?: RegionLightingMaterialBinding;
  regions?: readonly RoomRegion[];
}) {
  const shellCatalog = useDungeonShellCatalog();
  if (regions && hasGroundAppearance(regions))
    return (
      <AuthoredRegionFloor
        regions={regions}
        profile={
          shellCatalog.status === 'ready'
            ? shellCatalog.catalog.profiles.crypt.floor
            : undefined
        }
        visualLighting={visualLighting}
      />
    );
  if (shellCatalog.status !== 'ready') return null;

  return (
    <Suspense fallback={null}>
      <ErrorBoundary fallback={<group name="workspace-floor-underlay-error" />}>
        {workspace ? (
          <WorkspaceFloorSurface
            workspace={workspace}
            profile={shellCatalog.catalog.profiles.crypt.floor}
            visualLighting={visualLighting}
          />
        ) : (
          <WorkspaceFloorSurface
            radius={radius!}
            profile={shellCatalog.catalog.profiles.crypt.floor}
            visualLighting={visualLighting}
          />
        )}
      </ErrorBoundary>
    </Suspense>
  );
}

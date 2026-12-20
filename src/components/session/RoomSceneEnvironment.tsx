import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import { WORLD_BUILDING_CATALOG_BY_REF } from '@/concepts/world-building/catalog';
import type { RoomScenePresentation } from '@/concepts/world-building/roomDraft';
import type { WorldProp } from '@/concepts/world-building/types';
import { useContentWorkspace } from '@/concepts/world-building/usePresentationWorkspace';
import { WorkspaceFloorSurface } from '@/concepts/world-building/WorkspaceFloorUnderlay';
import { WorldPropModel } from '@/concepts/world-building/WorldPropModel';
import { PlacedProp } from '@/rendering/ClearanceBinding';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import {
  DoorState,
  type DoorInfo,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { Suspense } from 'react';
import { useDungeonShellCatalog } from './useDungeonShellCatalog';

export interface RoomSceneEnvironmentProps {
  readonly presentation: RoomScenePresentation;
  /** The dungeon key this presentation was fetched by. A door's live id is
   * `<key>/<itemId>` — the engine's own minting — so the join needs the key
   * rather than a second identity stored beside the item. */
  readonly dungeonKey?: string;
  /** Live door state keyed by that id (`useSessionDoors`). An item with no
   * entry is either not a door or is a concealed door nobody has found; both
   * render the asset's own rest pose, closed and unclickable — the same
   * absence the legacy renderer shows. */
  readonly doors?: ReadonlyMap<string, DoorInfo>;
  /** Fires with the clicked door's id. The affordance lives in the caller,
   * which knows who acts and what the door's state is. */
  readonly onDoorClick?: (door: string) => void;
  /** Placed-prop ids this viewer's atlas does NOT list (rpg-dnd5e-web#1182):
   * placements in reserve, held by somebody, or concealed from this viewer.
   * A scene item whose id is here is suppressed — the scene bytes are the
   * author's truth, the atlas is the player's, and a placement the player
   * cannot see must not be drawn. Undefined/empty hides nothing (the author
   * preview's case: the author sees every placement). */
  readonly hiddenPlacedIds?: ReadonlySet<string>;
  /** Fog of war (rpg-project#586): items standing on a remembered cell draw
   * in the remembered treatment. Undefined draws every item lit. */
  readonly rememberedItemIds?: ReadonlySet<string>;
  /** Editor previews may show the full workspace. Play supplies its floor
   * separately from the observer atlas, never from this presentation. */
  readonly renderWorkspaceFloor?: boolean;
}

/**
 * RoomSceneEnvironment — the one visual body of a canonical room
 * presentation. Every piece renders through the shared World Building
 * leaves the authoring editor itself uses (`WorldPropModel`, the
 * workspace Crypt floor), at the presentation's own already-world-posed
 * coordinates and continuous yaw — `HEX_SIZE 1` game units in, game
 * units out, no feet conversion and no second group transform.
 *
 * What is deliberately NOT here:
 * - the atlas's duplicated legacy cell props and authoring guides
 *   (composition bounds, anchor ring, paint tint) stay suppressed;
 * - in play, per-cell floor and shell walls come from the caller's
 *   observer-atlas DungeonShell, not the authored workspace floor;
 * - actors: monster/start markers do not belong in a presentation, and
 *   real actors are member-scoped session state rendered above this
 *   component (`SessionCanvas`'s roster/sightings path);
 * - lights: `DungeonEnvironment` projects the canonical scene's own
 *   point lights exactly once; nothing here resolves them again.
 *
 * Loading and failure are always NAMED. A catalog entry or asset that
 * has not loaded yet shows a named loading marker; a failed one shows a
 * named error marker. No failure ever swaps in a substitute model, and
 * the workspace floor is never silently lost — its load/error states are
 * explicit meshes.
 */

/** A named, obviously-not-an-asset placeholder for one item's load/error
 * state, sitting where the item itself would stand. */
function RoomSceneAssetMarker({
  itemId,
  assetRef,
  tone,
  position,
}: {
  itemId: string;
  assetRef: string;
  tone: 'loading' | 'error';
  position: [number, number, number];
}) {
  return (
    <mesh
      name={`room-scene-item-${tone}-${itemId}`}
      userData={{ itemId, assetRef, status: tone }}
      position={[
        position[0],
        position[1] + DUNGEON_SURFACE_Y + 0.3,
        position[2],
      ]}
      raycast={() => null}
    >
      <boxGeometry args={[0.5, 0.6, 0.5]} />
      <meshStandardMaterial
        color={tone === 'loading' ? '#eab308' : '#ef4444'}
        wireframe
      />
    </mesh>
  );
}

export function RoomSceneItem({
  item,
  dungeonKey,
  doors,
  onDoorClick,
  suppliedDoorId,
  remembered = false,
}: {
  item: WorldProp;
  suppliedDoorId?: string;
  remembered?: boolean;
  dungeonKey?: string;
  doors?: ReadonlyMap<string, DoorInfo>;
  onDoorClick?: (door: string) => void;
}) {
  const entry = WORLD_BUILDING_CATALOG_BY_REF.get(item.assetRef);
  // The decoder's scene validation refuses refs outside the catalog, so
  // a miss here is defensive only — and it stays a named error, never a
  // substitute model.
  if (
    !entry ||
    (item.heightScale !== undefined &&
      (!Number.isFinite(item.heightScale) || item.heightScale <= 0))
  ) {
    return (
      <RoomSceneAssetMarker
        itemId={item.id}
        assetRef={item.assetRef}
        tone="error"
        position={[item.transform.x, item.transform.y, item.transform.z]}
      />
    );
  }
  // THE SOURCE POSE, VERBATIM. Same convention as WorldPropVisual: the
  // shared leaves add the one rendered-prop surface lift internally;
  // heightScale stays a visual-only Y scale. `parentId`/`supportId` are
  // authoring relations — group and support poses are already baked into
  // these already-world-posed transforms and are NOT applied again.
  const position: [number, number, number] = [
    item.transform.x,
    item.transform.y,
    item.transform.z,
  ];
  // THE JOIN. A door's live id is the engine's minting, `<key>/<itemId>`, so
  // an entry under exactly that id IS this item's door state. Everything else
  // — no key, no entry — is not a door as far as the live field is concerned.
  const doorId =
    suppliedDoorId ?? (dungeonKey ? `${dungeonKey}/${item.id}` : undefined);
  const doorInfo = doorId ? doors?.get(doorId) : undefined;
  return (
    <group
      name={`room-scene-item-${item.id}`}
      userData={{ worldItemId: item.id, assetRef: item.assetRef }}
    >
      <Suspense
        fallback={
          <RoomSceneAssetMarker
            itemId={item.id}
            assetRef={item.assetRef}
            tone="loading"
            position={position}
          />
        }
      >
        <ErrorBoundary
          fallback={
            <RoomSceneAssetMarker
              itemId={item.id}
              assetRef={item.assetRef}
              tone="error"
              position={position}
            />
          }
        >
          <PlacedProp
            asset={item.assetRef}
            remembered={remembered}
            door={
              !!suppliedDoorId ||
              !!doorInfo ||
              (entry.source === 'generated' && !!entry.asset.roles?.length)
            }
            x={item.transform.x}
            y={item.transform.y}
            z={item.transform.z}
            rotation={item.transform.rotationY}
          >
            <WorldPropModel
              entry={entry}
              materialOverrides={item.materialOverrides}
              materialChannels={item.materialChannels}
              position={position}
              rotationY={item.transform.rotationY}
              heightScale={item.heightScale}
              remembered={remembered}
              open={doorInfo ? doorInfo.state === DoorState.OPEN : undefined}
              onDoorClick={
                doorInfo && doorId && onDoorClick
                  ? () => onDoorClick(doorId)
                  : undefined
              }
            />
          </PlacedProp>
        </ErrorBoundary>
      </Suspense>
    </group>
  );
}

/** Named stand-in while the Crypt floor texture loads or has failed, in
 * the exact geometry position the real surface would occupy. */
function RoomSceneFloorMarker({
  tone,
  radius,
}: {
  tone: 'loading' | 'error';
  radius: number;
}) {
  return (
    <mesh
      name={`room-scene-floor-${tone}`}
      userData={{ status: tone }}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, DUNGEON_SURFACE_Y - 0.006, 0]}
      raycast={() => null}
    >
      <circleGeometry args={[radius, 6]} />
      <meshBasicMaterial color={tone === 'loading' ? '#2b3238' : '#5f1d1d'} />
    </mesh>
  );
}

/** The authored floor surface — the same Crypt geometry/UV contract the
 * editor presents (`WorkspaceFloorSurface`), over the grid derived from the
 * room's content bounds (rpg-project#725 R3: no workspace is stored).
 * Catalog or texture trouble is reported by name, never by quietly dropping
 * the floor. */
function RoomSceneFloor({
  presentation,
}: {
  presentation: RoomScenePresentation;
}) {
  const workspace = useContentWorkspace(presentation);
  const radius = workspace.horizontalLimit + 1;
  const shellCatalog = useDungeonShellCatalog();
  if (shellCatalog.status !== 'ready') {
    return (
      <RoomSceneFloorMarker
        tone={shellCatalog.status === 'failed' ? 'error' : 'loading'}
        radius={radius}
      />
    );
  }
  return (
    <Suspense
      fallback={<RoomSceneFloorMarker tone="loading" radius={radius} />}
    >
      <ErrorBoundary
        fallback={<RoomSceneFloorMarker tone="error" radius={radius} />}
      >
        <WorkspaceFloorSurface
          workspace={workspace}
          radius={radius}
          profile={shellCatalog.catalog.profiles.crypt.floor}
        />
      </ErrorBoundary>
    </Suspense>
  );
}

export function RoomSceneEnvironment({
  presentation,
  dungeonKey,
  doors,
  onDoorClick,
  hiddenPlacedIds,
  rememberedItemIds,
  renderWorkspaceFloor = true,
}: RoomSceneEnvironmentProps) {
  // THE HIDE RULE (rpg-dnd5e-web#1182). The authored scene is the author's
  // truth and the atlas is the player's: a scene item whose id is a placed
  // prop absent from THIS viewer's atlas — reserve, held, or concealed — is
  // withheld, and reappears when the atlas lists it again. Scenery (an item
  // that is not a placement at all) is never in `hiddenPlacedIds` and always
  // draws. No `hiddenPlacedIds` is the author preview's case: hide nothing.
  const items = hiddenPlacedIds
    ? presentation.scene.items.filter((item) => !hiddenPlacedIds.has(item.id))
    : presentation.scene.items;
  return (
    <>
      {renderWorkspaceFloor && <RoomSceneFloor presentation={presentation} />}
      {items.map((item) => (
        <RoomSceneItem
          key={item.id}
          item={item}
          dungeonKey={dungeonKey}
          doors={doors}
          onDoorClick={
            rememberedItemIds?.has(item.id) ? undefined : onDoorClick
          }
          remembered={rememberedItemIds?.has(item.id) ?? false}
        />
      ))}
    </>
  );
}

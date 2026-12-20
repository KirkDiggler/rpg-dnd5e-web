---
name: hex-grid components and utils
description: HexGrid, HexTile, HexEntity, MediumHumanoid, hexUtils, hexMath — well-tested geometry, no rendering tests
updated: 2026-07-23
confidence: high — verified by reading hexUtils.ts, hexMath.ts, useMovementRange.ts, useHexInteraction.ts, and their test files
---

# hex-grid components and utils

## Geometry and math

`src/components/hex-grid/hexMath.ts` — cube coordinate system (q, r, s). Distance, neighbor enumeration, and axial-to-world conversion.

`src/utils/hexUtils.ts` — BFS reachability (`getReachableHexes`), A\* pathfinding (`findPath`), and the `wallKey` canonicalization function that also lives in `useDungeonMap.ts`. Two copies of `wallKey` exist — they should be consolidated to one.

`src/components/hex-grid/hexGeometry.ts` — vertex positions, edge midpoints for Three.js mesh construction.

## useMovementRange

`src/components/hex-grid/useMovementRange.ts` — converts movement speed (in feet) to hex steps (`Math.floor(feet / 5)`), runs BFS to get reachable hexes, calculates boundary edges for the movement range border visualization.

**Tests:** `useMovementRange.test.ts` — 22 tests covering feet-to-steps conversion, BFS reachability, A\* pathfinding integration, boundary edge calculation, and edge cases (zero movement, very large movement, null position). The test for "very large movement values" takes 343ms — a canary for BFS performance regressions.

## useHexInteraction

`src/components/hex-grid/useHexInteraction.ts` — pointer event handling on the hex grid. Converts 3D ray-cast hits to cube coordinates, manages hover and selection state.

**Tests:** `useHexInteraction.test.ts` — covers the coordinate conversion logic.

## Visual components

| Component                                     | Purpose                                                                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `HexTile.tsx` / `InstancedHexTiles.tsx`       | Floor tile geometry (instanced for performance)                                                                            |
| `HexWall.tsx` / `ShadedHexWall.tsx`           | Wall geometry with cel-shading                                                                                             |
| `HexDoor.tsx`                                 | Door geometry, open/closed state visual                                                                                    |
| `HexEntity.tsx`                               | Positions the resolved body; threads player hand presentations and resolves observed monster hands against that exact body |
| `ClassCharacterModel.tsx`                     | Animated Synty class/monster GLB clone; independently mounts normalized `Hand_R` and `Hand_L` assets                       |
| `mainHandWeapons.ts`                          | Exact 30-ref player main-hand presentation catalog and rig-family sockets; no equipment rules                              |
| `npcMainHandPresentation.ts`                  | Exact-body NPC weapon fits from the pinned generated catalog; observed item refs and authored weapon refs share one lookup |
| `offHandEquipment.ts`                         | Exact reviewed six-ref off-hand presentation catalog and rig-family `Hand_L` sockets; no legality inference                |
| `boneAttachment.ts`, `BoneAttachmentSlot.tsx` | Shared rigid bone-parenting, clone, lifecycle, and attachment-local failure boundary used by both semantic hand slots      |
| `MediumHumanoid.tsx`                          | 12-part OBJ voxel character fallback assembly                                                                              |
| `CharacterHair.tsx`, `CharacterWeapon.tsx`    | Legacy OBJ hair/weapon attachments used by the fallback renderer                                                           |
| `MovementRangeBorder.tsx`                     | BFS range visualization outline                                                                                            |
| `PathPreview.tsx`                             | A\* path line preview                                                                                                      |
| `TurnOrderOverlay.tsx`                        | Initiative order numbers on entities                                                                                       |
| `ShadedHexFloor.tsx`                          | Floor with shader-based shading                                                                                            |

## Gameplay room cutaway

`SessionCanvas` supplies the local seat and its observer scene to `RoomCutawayView`.
`roomCutaway` follows connected **seen** floor cells and stops at structural
wall lines, including open doorways. A shared wall is eligible only where
that component touches its seen stretches. Remembered or absent stretches
never gain an outline. Without observer knowledge or a qualifying structural
wall there is no cutaway. The legacy atlas shell and Studio do not participate.

`RoomWall` scopes the material treatment to the captured wall surface, not
its door or any input target. `useRememberedModelTint` owns the derived
material after lighting. Only the camera-facing sections recede. The line
and foundation indicate an obstruction; neither changes movement, sight,
fog, selection or lighting. The Feel Dials **Room cutaway** group controls
treatment, foundation height, outline and wall opacity, and transition time.

## Player clearance

Only the local moving figure inside `SessionCanvas` anchors prop clearance.
`PlacedProp` registers current, non-door room models through their material
owner. Remembered props, missing markers, the legacy atlas shell, and Studio
stay outside the treatment. The camera samples the figure through the actual
mesh, independently of pointer hit areas and without changing game sight,
movement, targeting or disclosure. A selected unit or ghost is never a target
for clearance.

`PlayerClearance` tests again on a changed view, moving figure, registration
or static placement change. Local mode feathers a window over the figure;
whole fades each intervening model. The heraldic pillar's banner and crossbar
withdraw together. Feel Dials → Player clearance controls treatment, radius,
transparency, edge softness and the two transition times. Settled transitions
request no additional frames.

## Door wall contract

`DOOR_CLOSED`, `DOOR_OPEN`, and `DOOR_LOCKED` are all door geometry, not
solid walls. Each uses the wire-designated `Wall.from -> Wall.to` edge and
retains `Wall.id` for the existing click -> `Interact(id)` intent path. The
client only renders the state: the server owns lock checks, prompts, retries,
and unlock outcomes. Locked doors use a distinct material state in both the
Synty and fallback renderers; only `DOOR_OPEN` is walkable.

## Class GLB owner hand boundary

`SessionEncounterView` resolves only the acting owner's authoritative
`equipped.main_hand` and the reviewed subset of `equipped.off_hand`.
`SessionCanvas` applies those presentations only to the local `HexEntity`;
`otherMembers` never inherit them. `ClassCharacterModel` keeps the class GLB
unarmed on disk, clones standalone assets, disables their raycasts, and attaches
them independently beneath cloned `Hand_R` and `Hand_L` bones. Missing/unknown
refs, invalid sockets, missing bones, and attachment-local GLB load failures
preserve the character and the other hand.

Fighter, barbarian, monk, and rogue share the Townfolk profiles; current
non-Human race models share the modular profiles. The eight complete Bard race
models use that modular rig without becoming customization profiles. The browser
contains neither item-specific transforms nor a class × weapon correction
matrix. Provider bytes own Shield/Handaxe/Sickle left-hand normalization. Finger
contact, straps, and two-hand posing are not implied by rigid hand presentation.
The guessed legacy OBJ Shield path is not an authoritative fallback for class
GLBs.

See the [Bard appearance integration worked example](../../how-to/integrate-provider-character-appearances.md).

## MediumHumanoid: no error boundary

`MediumHumanoid.tsx` loads 12 OBJ parts with `useLoader(OBJLoader, path)`. If any file is missing from `public/models/characters/`, Three.js throws an unhandled error. There is no `ErrorBoundary` wrapping the 3D canvas. Missing model files will crash `BattleMapPanel`.

## Shader system

`src/shaders/AdvancedCharacterShader.ts` — detects 5 marker colors in textures (`#FFFFFF` skin, `#F704FF` armor primary, `#E5FF02` accent, `#1EDFFF` tertiary, `#2BFF06` decorative) and replaces them at runtime with class-specific colors. Textures use `NearestFilter` + `NoColorSpace` for pixel-accurate detection.

`src/shaders/OutlineShader.ts` — cel-shading outline effect.

## Visual tests

React Three Fiber test-renderer suites exercise the component and attachment
chain with network asset fetching doubled. `SessionCanvas.test.tsx` covers
observed monster weapons, exact fitted sockets, remembered testimony,
replacement/downed detach and attachment-local failure. `RoomActorMarkers.test.tsx`
covers binding/order plumbing with the model renderer doubled. These tests do
not prove the appearance of licensed assets; real model loading, animation and
fit still require browser verification.

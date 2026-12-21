/**
 * Concept-local authoring types for web#935. These intentionally carry
 * continuous transforms and stable author identities that today's dungeon
 * wire does not. See CONTRACT.md before treating this as a server contract.
 */
import type { RegionPresentations } from './authoringRegions';
import type { CreaturePaletteEntry } from './creaturePalette';

export interface WorldTransform {
  x: number;
  /** Height above the shared dungeon floor surface. */
  y: number;
  z: number;
  rotationY: number;
}

/**
 * An explicitly authored visual point light on one prop. Offset and range use
 * the scene-coordinate units used by WorldTransform. Intensity is a renderer
 * control only, not physical illumination or a D&D bright/dim distance.
 */
export interface WorldPointLight {
  enabled: boolean;
  /** Position relative to the prop, rotated by the prop's authored yaw. */
  offset: { x: number; y: number; z: number };
  /** Six-digit CSS hex color. */
  color: string;
  intensity: number;
  range: number;
}

export interface WorldProp {
  /** Captured visual choices for exact provider-declared material scopes. */
  materialOverrides?: import('@/rendering/worldMaterialTypes').MaterialOverride[];
  materialChannels?: import('@/rendering/materialChannelTypes').MaterialChannelAdjustment[];
  id: string;
  kind: 'prop';
  assetRef: string;
  label: string;
  transform: WorldTransform;
  /** Visual-only Y scale, grounded at the prop's authored base. */
  heightScale?: number;
  /** Optional author grouping; it never replaces or flattens this prop. */
  parentId?: string;
  /** Optional surface attachment. Moving/rotating the support carries this prop. */
  supportId?: string;
  /** Optional, explicitly authored visual emission; never inferred from assetRef. */
  pointLight?: WorldPointLight;
}

export interface WorldGroup {
  id: string;
  kind: 'group';
  label: string;
  transform: WorldTransform;
  parentId?: string;
}

export interface MapLabel {
  id: string;
  text: string;
  location: WorldPoint;
}

export interface WorldScene {
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** Scene7 editor-only face choices, linked to room wall identities. */
  wallFinishes?: import('./wallFinishTypes').WallFinishes;
  /** Saved editor recipes; never placed or used to enrich runtime actors. */
  creaturePalette?: CreaturePaletteEntry[];
  /** Site-wide look lists, independent of region and creature recipes. */
  castRoles?: import('./castRoles').CastRole[];
  castIdleSources?: Record<string, import('./castIdle').CastIdleSource>;
  /** Per-placement labels for the authoring map, independent of rules names. */
  actorNames?: Record<string, string>;
  /** Notes: presentation-only annotations linked to no region (a region's
   * label is its name, rpg-project#725); version 1 refuses this metadata. */
  mapLabels?: MapLabel[];
  /** Region id -> the region's look and the author's construction
   * (rpg-project#725 G4). Never gameplay. */
  regionPresentation?: RegionPresentations;
  id: string;
  name: string;
  items: WorldProp[];
  groups: WorldGroup[];
}

export interface Arrangement {
  version: 1;
  id: string;
  name: string;
  createdAt: string;
  /** X/Z pivot-local, Y floor-relative copies. Template IDs remap on stamp. */
  items: WorldProp[];
  groups: WorldGroup[];
}

export interface ArrangementLibrary {
  version: 1;
  arrangements: Arrangement[];
}

export interface SceneHistory {
  past: WorldScene[];
  present: WorldScene;
  future: WorldScene[];
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type IdFactory = () => string;

export interface WorldPoint {
  x: number;
  z: number;
}

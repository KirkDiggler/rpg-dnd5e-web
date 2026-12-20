import { validateRegionPresentation } from './authoringRegions';
import { validateCastIdleSources } from './castIdle';
import { validateCastRoles } from './castRoles';
import { WORLD_BUILDING_CATALOG_BY_REF } from './catalog';
import { validateActorNames, validateCreaturePalette } from './creaturePalette';
import { validateMaterialChannels } from './materialChannels';
import { validateMaterialOverrides } from './materialOverrides';
import { carryUnknownKeys } from './strictShape';
import type {
  Arrangement,
  ArrangementLibrary,
  KeyValueStorage,
  MapLabel,
  WorldGroup,
  WorldPointLight,
  WorldProp,
  WorldScene,
  WorldTransform,
} from './types';
import { validateWallFinishes } from './wallFinishTypes';

/** The scene keys this codec reads; any other is carried (rpg-project#857). */
const SCENE_KEYS = [
  'version',
  'id',
  'name',
  'items',
  'groups',
  'mapLabels',
  'regionPresentation',
  'creaturePalette',
  'castRoles',
  'castIdleSources',
  'actorNames',
  'wallFinishes',
];

export const SCENE_STORAGE_KEY = 'rpg.concepts.world-building.scene.v1';
export const LIBRARY_STORAGE_KEY = 'rpg.concepts.world-building.library.v1';
/** The supported envelope's character bound (rpg-project ideas/benchmark-keep/design.md, R4). */
export const MAX_JSON_LENGTH = 2_500_000;
/** The supported envelope's scene-item bound (rpg-project ideas/benchmark-keep/design.md, R4). */
export const MAX_ITEMS = 4000;
export const MAX_GROUPS = 80;
export const MAX_ARRANGEMENTS = 40;
export const WORLD_LIMIT = 12;

interface SceneEnvelope {
  kind: 'rpg-world-building-scene';
  version: 1;
  scene: WorldScene;
}

interface LibraryEnvelope {
  kind: 'rpg-world-building-library';
  version: 1;
  library: ArrangementLibrary;
}

const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected an object.');
  }
  return value as Record<string, unknown>;
};

const string = (value: unknown, field: string, max = 120): string => {
  if (typeof value !== 'string' || value.length < 1 || value.length > max) {
    throw new Error(
      `${field} must be a non-empty string up to ${max} characters.`
    );
  }
  return value;
};

const optionalId = (value: unknown, field: string): string | undefined =>
  value === undefined ? undefined : string(value, field, 120);

function finiteNumber(
  value: unknown,
  field: string,
  min: number,
  max: number
): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  ) {
    throw new Error(
      `${field} must be a finite number between ${min} and ${max}.`
    );
  }
  return value;
}

interface SceneValidationOptions {
  /** Room-editor X/Z capacity; standalone composer defaults remain WORLD_LIMIT. */
  horizontalLimit?: number;
}

export const MAX_MAP_LABELS = 256;
export function validateMapLabels(
  value: unknown,
  options: SceneValidationOptions = {}
): MapLabel[] {
  if (!Array.isArray(value) || value.length > MAX_MAP_LABELS)
    throw new Error(
      `scene.mapLabels must be an array of at most ${MAX_MAP_LABELS} labels.`
    );
  const ids = new Set<string>();
  return value.map((value, index) => {
    const path = `scene.mapLabels[${index}]`;
    const input = object(value);
    const id = string(input.id, `${path}.id`);
    if (ids.has(id))
      throw new Error(`${path}.id: duplicate label identity ${id}.`);
    ids.add(id);
    const text = string(input.text, `${path}.text`).trim();
    if (!text) throw new Error(`${path}.text must be nonblank after trimming.`);
    const location = object(input.location);
    const limit = options.horizontalLimit ?? WORLD_LIMIT;
    const point = carryUnknownKeys(location, ['x', 'z'], {
      x: finiteNumber(location.x, `${path}.location.x`, -limit, limit),
      z: finiteNumber(location.z, `${path}.location.z`, -limit, limit),
    });
    return carryUnknownKeys(input, ['id', 'text', 'location'], {
      id,
      text,
      location: point,
    });
  });
}

function transform(
  value: unknown,
  field: string,
  horizontalLimit = WORLD_LIMIT
): WorldTransform {
  const input = object(value);
  return {
    x: finiteNumber(input.x, `${field}.x`, -horizontalLimit, horizontalLimit),
    y: finiteNumber(input.y, `${field}.y`, 0, 8),
    z: finiteNumber(input.z, `${field}.z`, -horizontalLimit, horizontalLimit),
    rotationY: finiteNumber(
      input.rotationY,
      `${field}.rotationY`,
      -Math.PI * 100,
      Math.PI * 100
    ),
  };
}

function pointLight(value: unknown, field: string): WorldPointLight {
  const input = object(value);
  if (typeof input.enabled !== 'boolean') {
    throw new Error(`${field}.enabled must be a boolean.`);
  }
  const offset = object(input.offset);
  if (
    typeof input.color !== 'string' ||
    !/^#[0-9a-fA-F]{6}$/.test(input.color)
  ) {
    throw new Error(`${field}.color must be a six-digit hex color.`);
  }
  return {
    enabled: input.enabled,
    offset: {
      x: finiteNumber(offset.x, `${field}.offset.x`, -WORLD_LIMIT, WORLD_LIMIT),
      y: finiteNumber(offset.y, `${field}.offset.y`, -WORLD_LIMIT, WORLD_LIMIT),
      z: finiteNumber(offset.z, `${field}.offset.z`, -WORLD_LIMIT, WORLD_LIMIT),
    },
    color: input.color,
    intensity: finiteNumber(input.intensity, `${field}.intensity`, 0, 20),
    range: finiteNumber(input.range, `${field}.range`, 0.01, WORLD_LIMIT * 2),
  };
}

function prop(
  value: unknown,
  field: string,
  horizontalLimit = WORLD_LIMIT
): WorldProp {
  const input = object(value);
  if (input.kind !== 'prop') throw new Error(`${field}.kind must be prop.`);
  const assetRef = string(input.assetRef, `${field}.assetRef`, 160);
  if (!WORLD_BUILDING_CATALOG_BY_REF.has(assetRef)) {
    throw new Error(
      `${field}.assetRef ${JSON.stringify(assetRef)} is not in the local prop catalog.`
    );
  }
  return carryUnknownKeys(input, PROP_KEYS, {
    id: string(input.id, `${field}.id`, 120),
    kind: 'prop',
    assetRef,
    ...(input.materialOverrides === undefined
      ? {}
      : {
          materialOverrides: validateMaterialOverrides(
            input.materialOverrides,
            `${field}.materialOverrides`
          ),
        }),
    ...(input.materialChannels === undefined
      ? {}
      : {
          materialChannels: validateMaterialChannels(
            input.materialChannels,
            `${field}.materialChannels`
          ),
        }),
    label: string(input.label, `${field}.label`, 120),
    transform: transform(
      input.transform,
      `${field}.transform`,
      horizontalLimit
    ),
    ...(input.heightScale === undefined
      ? {}
      : {
          heightScale: finiteNumber(
            input.heightScale,
            `${field}.heightScale`,
            0.25,
            4
          ),
        }),
    parentId: optionalId(input.parentId, `${field}.parentId`),
    supportId: optionalId(input.supportId, `${field}.supportId`),
    pointLight:
      input.pointLight === undefined
        ? undefined
        : pointLight(input.pointLight, `${field}.pointLight`),
  });
}

const PROP_KEYS = [
  'id',
  'kind',
  'assetRef',
  'label',
  'transform',
  'heightScale',
  'parentId',
  'supportId',
  'pointLight',
  'materialOverrides',
  'materialChannels',
];
const GROUP_KEYS = ['id', 'kind', 'label', 'transform', 'parentId'];

function group(
  value: unknown,
  field: string,
  horizontalLimit = WORLD_LIMIT
): WorldGroup {
  const input = object(value);
  if (input.kind !== 'group') throw new Error(`${field}.kind must be group.`);
  return carryUnknownKeys(input, GROUP_KEYS, {
    id: string(input.id, `${field}.id`, 120),
    kind: 'group',
    label: string(input.label, `${field}.label`, 120),
    transform: transform(
      input.transform,
      `${field}.transform`,
      horizontalLimit
    ),
    parentId: optionalId(input.parentId, `${field}.parentId`),
  });
}

function entityArrays(
  input: Record<string, unknown>,
  field: string,
  horizontalLimit = WORLD_LIMIT
): { items: WorldProp[]; groups: WorldGroup[] } {
  if (!Array.isArray(input.items) || input.items.length > MAX_ITEMS) {
    throw new Error(`${field}.items must contain at most ${MAX_ITEMS} props.`);
  }
  if (!Array.isArray(input.groups) || input.groups.length > MAX_GROUPS) {
    throw new Error(
      `${field}.groups must contain at most ${MAX_GROUPS} groups.`
    );
  }
  const items = input.items.map((value, index) =>
    prop(value, `${field}.items[${index}]`, horizontalLimit)
  );
  const groups = input.groups.map((value, index) =>
    group(value, `${field}.groups[${index}]`, horizontalLimit)
  );
  validateRelationships(items, groups, field);
  return { items, groups };
}

function validateRelationships(
  items: readonly WorldProp[],
  groups: readonly WorldGroup[],
  field: string
): void {
  const allIds = [
    ...items.map((item) => item.id),
    ...groups.map((group) => group.id),
  ];
  if (new Set(allIds).size !== allIds.length) {
    throw new Error(`${field} contains duplicate identities.`);
  }
  const itemIds = new Set(items.map((item) => item.id));
  const groupIds = new Set(groups.map((entry) => entry.id));
  const dependencies = new Map<string, string[]>();
  for (const entry of groups) {
    if (entry.parentId && !groupIds.has(entry.parentId)) {
      throw new Error(`${field} group ${entry.id} has an invalid parent.`);
    }
    dependencies.set(entry.id, entry.parentId ? [entry.parentId] : []);
  }
  for (const item of items) {
    if (item.parentId && !groupIds.has(item.parentId)) {
      throw new Error(`${field} prop ${item.id} has an invalid group parent.`);
    }
    if (item.supportId && !itemIds.has(item.supportId)) {
      throw new Error(`${field} prop ${item.id} has an invalid support.`);
    }
    dependencies.set(
      item.id,
      [item.parentId, item.supportId].filter((id): id is string => !!id)
    );
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string) => {
    if (visiting.has(id))
      throw new Error(`${field} relationships must be acyclic.`);
    if (visited.has(id)) return;
    visiting.add(id);
    dependencies.get(id)?.forEach(visit);
    visiting.delete(id);
    visited.add(id);
  };
  allIds.forEach(visit);
}

export function validateScene(
  value: unknown,
  options: SceneValidationOptions = {}
): WorldScene {
  const input = object(value);
  if (
    input.version !== 1 &&
    input.version !== 2 &&
    input.version !== 3 &&
    input.version !== 4 &&
    input.version !== 5 &&
    input.version !== 6 &&
    input.version !== 7
  )
    throw new Error('Scene version must be 1, 2, 3, 4, 5, 6 or 7.');
  if (input.version < 7 && Object.hasOwn(input, 'wallFinishes'))
    throw new Error('wallFinishes requires scene version 7.');
  const wallFinishes = Object.hasOwn(input, 'wallFinishes')
    ? validateWallFinishes(input.wallFinishes)
    : {};
  if (input.version < 5 && Object.hasOwn(input, 'actorNames'))
    throw new Error('actorNames requires scene version 5 or later.');
  const actorNames = Object.hasOwn(input, 'actorNames')
    ? validateActorNames(input.actorNames)
    : {};
  if (input.version < 5 && Object.hasOwn(input, 'creaturePalette'))
    throw new Error('creaturePalette requires scene version 5 or later.');
  const creaturePalette = Object.hasOwn(input, 'creaturePalette')
    ? validateCreaturePalette(input.creaturePalette)
    : [];
  // RETIRED BY NAME (rpg-project#725): a region is gameplay now, listed in
  // `room.room.regions` with its own cells, and its look lives under
  // `scene.regionPresentation`.
  if (Object.hasOwn(input, 'authoringRegions'))
    throw new Error(
      'scene.authoringRegions is retired: regions are the floor (rpg-project#725), listed in room.room.regions'
    );
  if (input.version < 3 && Object.hasOwn(input, 'regionPresentation'))
    throw new Error('regionPresentation requires scene version 3 or later.');
  if (input.version === 1 && Object.hasOwn(input, 'mapLabels'))
    throw new Error(
      'Scene version 1 cannot carry mapLabels; promote to version 2.'
    );
  const mapLabels = Object.hasOwn(input, 'mapLabels')
    ? validateMapLabels(input.mapLabels, options)
    : [];
  const horizontalLimit = options.horizontalLimit ?? WORLD_LIMIT;
  if (!Number.isFinite(horizontalLimit) || horizontalLimit < WORLD_LIMIT) {
    throw new Error(`Scene horizontal limit must be at least ${WORLD_LIMIT}.`);
  }
  const entities = entityArrays(input, 'scene', horizontalLimit);
  const sceneId = string(input.id, 'scene.id', 120);
  const regionPresentation = Object.hasOwn(input, 'regionPresentation')
    ? validateRegionPresentation(input.regionPresentation, {
        allowWallFinish: input.version >= 6,
      })
    : {};
  return carryUnknownKeys(input, SCENE_KEYS, {
    version: input.version,
    id: sceneId,
    name: string(input.name, 'scene.name', 120),
    ...entities,
    ...(mapLabels.length > 0 ? { mapLabels } : {}),
    ...(Object.keys(regionPresentation).length > 0
      ? { regionPresentation }
      : {}),
    ...(creaturePalette.length > 0 ? { creaturePalette } : {}),
    ...(Object.hasOwn(input, 'castIdleSources')
      ? { castIdleSources: validateCastIdleSources(input.castIdleSources) }
      : {}),
    ...(Object.hasOwn(input, 'castRoles')
      ? { castRoles: validateCastRoles(input.castRoles) }
      : {}),
    ...(Object.keys(actorNames).length ? { actorNames } : {}),
    ...(Object.keys(wallFinishes).length ? { wallFinishes } : {}),
  });
}

function validateArrangement(value: unknown, index: number): Arrangement {
  const input = object(value);
  if (input.version !== 1)
    throw new Error(`arrangements[${index}].version must be 1.`);
  const createdAt = string(
    input.createdAt,
    `arrangements[${index}].createdAt`,
    40
  );
  if (!Number.isFinite(Date.parse(createdAt))) {
    throw new Error(
      `arrangements[${index}].createdAt must be an ISO timestamp.`
    );
  }
  return {
    version: 1,
    id: string(input.id, `arrangements[${index}].id`, 120),
    name: string(input.name, `arrangements[${index}].name`, 120),
    createdAt,
    ...entityArrays(input, `arrangements[${index}]`),
  };
}

export function validateLibrary(value: unknown): ArrangementLibrary {
  const input = object(value);
  if (input.version !== 1) throw new Error('Library version must be 1.');
  if (
    !Array.isArray(input.arrangements) ||
    input.arrangements.length > MAX_ARRANGEMENTS
  ) {
    throw new Error(
      `Library must contain at most ${MAX_ARRANGEMENTS} arrangements.`
    );
  }
  const arrangements = input.arrangements.map(validateArrangement);
  if (
    new Set(arrangements.map((entry) => entry.id)).size !== arrangements.length
  ) {
    throw new Error('Arrangement identities must be unique.');
  }
  return { version: 1, arrangements };
}

function parseJson(json: string): unknown {
  if (json.length > MAX_JSON_LENGTH) {
    throw new Error(
      `JSON is too large (maximum ${MAX_JSON_LENGTH} characters).`
    );
  }
  try {
    return JSON.parse(json);
  } catch {
    throw new Error('JSON could not be parsed.');
  }
}

export function stringifyScene(scene: WorldScene): string {
  const valid = validateScene(scene);
  const json = JSON.stringify(
    {
      kind: 'rpg-world-building-scene',
      version: 1,
      scene: valid,
    } satisfies SceneEnvelope,
    null,
    2
  );
  if (json.length > MAX_JSON_LENGTH)
    throw new Error(
      `JSON is too large (maximum ${MAX_JSON_LENGTH} characters).`
    );
  return json;
}

export function parseSceneJson(json: string): WorldScene {
  const envelope = object(parseJson(json));
  if (envelope.kind !== 'rpg-world-building-scene' || envelope.version !== 1) {
    throw new Error('This is not a version 1 World Building scene.');
  }
  return validateScene(envelope.scene);
}

export function stringifyLibrary(library: ArrangementLibrary): string {
  const valid = validateLibrary(library);
  return JSON.stringify(
    {
      kind: 'rpg-world-building-library',
      version: 1,
      library: valid,
    } satisfies LibraryEnvelope,
    null,
    2
  );
}

export function parseLibraryJson(json: string): ArrangementLibrary {
  const envelope = object(parseJson(json));
  if (
    envelope.kind !== 'rpg-world-building-library' ||
    envelope.version !== 1
  ) {
    throw new Error(
      'This is not a version 1 World Building arrangement library.'
    );
  }
  return validateLibrary(envelope.library);
}

export interface PersistenceResult<T> {
  value: T;
  error: string | null;
}

export function loadScene(
  storage: KeyValueStorage,
  fallback: WorldScene
): PersistenceResult<WorldScene> {
  try {
    const stored = storage.getItem(SCENE_STORAGE_KEY);
    if (!stored) return { value: fallback, error: null };
    return { value: parseSceneJson(stored), error: null };
  } catch (error) {
    return {
      value: fallback,
      error: `Could not reopen the saved scene; the current scene was kept. ${messageOf(error)}`,
    };
  }
}

export function loadLibrary(
  storage: KeyValueStorage,
  fallback: ArrangementLibrary
): PersistenceResult<ArrangementLibrary> {
  try {
    const stored = storage.getItem(LIBRARY_STORAGE_KEY);
    if (!stored) return { value: fallback, error: null };
    return { value: parseLibraryJson(stored), error: null };
  } catch (error) {
    return {
      value: fallback,
      error: `Could not reopen the arrangement library; the current library was kept. ${messageOf(error)}`,
    };
  }
}

export function saveSceneToStorage(
  storage: KeyValueStorage,
  scene: WorldScene
): PersistenceResult<WorldScene> {
  try {
    storage.setItem(SCENE_STORAGE_KEY, stringifyScene(scene));
    return { value: scene, error: null };
  } catch (error) {
    return {
      value: scene,
      error: `The scene is still open, but local save failed. ${messageOf(error)}`,
    };
  }
}

export function saveLibraryToStorage(
  storage: KeyValueStorage,
  library: ArrangementLibrary
): PersistenceResult<ArrangementLibrary> {
  try {
    storage.setItem(LIBRARY_STORAGE_KEY, stringifyLibrary(library));
    return { value: library, error: null };
  } catch (error) {
    return {
      value: library,
      error: `The arrangement library is still open, but local save failed. ${messageOf(error)}`,
    };
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

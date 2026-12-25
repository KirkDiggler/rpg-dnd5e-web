import { ANSWER_TEMPER, unknownTemperRefusal } from '@/author/answerVocabulary';
import type { PredicateDoc } from '@/author/factionVocabulary';
import { FACING_NAMES, isValidFacing } from '@/components/hex-grid/facingYaw';
import {
  cubeToWorld,
  HEX_SIZE,
  type WorldPos,
} from '@/components/hex-grid/hexMath';
import { DND5E_WEAPON_REF_RE, parseRef } from '@/utils/refs';
import {
  isOptionUse,
  optionCarriesRefusal,
  validateAnswerTable,
  validateOptions,
  type AnswerTableShape,
  type OptionEntry,
} from './answerTableShape';
import { setCastIdleSource } from './castIdle';
import { setActorName } from './creaturePalette';
import {
  documentStatePicks,
  requireCreatureStateKeys,
  validateStates,
  type CreatureStates,
} from './creatureStates';
import { loadDungeonSource, saveDungeonSource } from './dungeonSources';
import { validateMaterialChannels } from './materialChannels';
import { refuseRetiredCreatureWeapons } from './monsterTemplates';
import { requirementPath, requirementsOf, requiresRead } from './predicateNot';
import {
  pruneRegionGround,
  validateRegionGround,
  type RegionGround,
} from './regionGround';
import { fromRows, rowCellCount, toRows, type RoomCellRow } from './regionRuns';
import { MAX_JSON_LENGTH, validateScene } from './serialization';
import {
  validatePredicate,
  validateSiteScope,
  type SiteScope,
} from './siteScope';
import { carryUnknownKeys, objectShape } from './strictShape';
import {
  validateStructuralWalls,
  type StructuralWall,
} from './structuralWalls';
import type { KeyValueStorage, WorldScene } from './types';
import { pruneWallFinishes } from './wallFinishEdits';
import { type RoomHexCell } from './workspaceGeometry';
import { MAX_WORLD_COORD } from './worldBounds';

// Re-exported so every sibling strict decoder keeps importing them from here
// (rpg-dnd5e-web#1136 moved the definitions to `strictShape.ts` so the
// answer-table adapter is not an import cycle; the words are unchanged).
export { type RoomCellRow } from './regionRuns';
export { objectShape, rejectUnknownKeys } from './strictShape';
export { type RoomHexCell } from './workspaceGeometry';

export const ROOM_DRAFT_STORAGE_KEY =
  'rpg.concepts.world-building.room-draft.v3';
export const ROOM_DRAFT_KIND = 'rpg-room-authoring-draft' as const;
export interface RoomFootprint {
  /** Rectangle dimensions in WorldScene coordinate units, local to owner. */
  width: number;
  depth: number;
  offsetX: number;
  offsetZ: number;
}
/** The authored footprint's limits, in owner-local scene units. ONE home: the
 * validator below and the seeded default (`declarationFootprint.ts`) both read
 * these, so a footprint the builder seeds for an author can never be refused
 * by the rule it was built against. */
export const FOOTPRINT_MINIMUM_EXTENT = 0.1;
export const FOOTPRINT_MAXIMUM_EXTENT = 12;
export const FOOTPRINT_MAXIMUM_OFFSET = 12;
export interface RoomPropDeclaration {
  blocksMovement: boolean;
  blocksLineOfSight: boolean;
  footprint: RoomFootprint;
}
/** One authored monster actor. `ref` uses the existing monster reference
 * grammar; an unknown-but-syntactically-valid monster id stays editable and
 * is reported as an unavailable model, never dropped or substituted.
 *
 * Identity and starting position are declarations. Faction membership and
 * authored overrides live in `monsterBindings`, keyed by this actor's id. */
export interface RoomMonsterPlacement {
  id: string;
  ref: string;
  /** Optional visual identity; never a rules/template ref or faction choice. */
  appearanceRef?: string;
  materialChannels?: import('@/rendering/materialChannelTypes').MaterialChannelAdjustment[];
  /** Optional authored presentation default, never a current phase or rule. */
  defaultActivityRef?: string;
  /** WHERE IT STARTS, and which way it is looking (rpg-project#501 §6.1).
   *
   * `startingCell` NAMES WHEN. The engine reads this once, at compile, into
   * `MonsterPlacement.At`, and NEVER writes a live position back into the
   * document — so a bare `cell` invited the reading that it tracked movement.
   * It does not: the file says where a creature begins, and the encounter owns
   * where it is now.
   *
   * A HEX WITH A LOCATION HAS AN ORIENTATION, which is why `facing` is nested
   * here rather than sitting beside the cell as a second field. `location` is
   * required and `facing` is optional — absence means the asset's own facing,
   * which is a default rather than a missing answer, because a model has no
   * "no orientation". */
  startingCell: RoomStartingCell;
}

/** A creature's authored start: the cell it stands on, and the direction it
 * faces (rpg-project#501 §6.1).
 *
 * `facing` takes the EIGHT TRUE-COMPASS NAMES (`n|ne|e|se|s|sw|w|nw`), which
 * live in world space and are therefore valid under both hex orientations
 * (rpg-project#272). The engine CARRIES it and never reads it — it decides
 * which way the model is turned when the door opens, and no rule branches on
 * it — so the builder validates the word and asks nothing else of it. */
export interface RoomStartingCell {
  location: RoomHexCell;
  facing?: string;
}
/** One placed prop's ORDERS — the FOURTH declaration kind, after
 * `propDeclarations`, `monsterBindings` and `doorBindings`, keyed by the same
 * law: the id of the placed item it is about (rpg-project#488 R1,
 * rpg-toolkit#1855).
 *
 * DEFINITION, STATE, ORDERS, and which is which: `propDeclarations` is the
 * item's definition (footprint, blocking), `doorBindings` is a door's state,
 * and this is what a PLACED PROP DOES.
 *
 * CARRIED, NOT GRADED, like `doorBindings`: the engine judges it at
 * `PutDungeon` and answers with a path and a sentence. It COMPILES since
 * rpg-toolkit#1854 — `PlacedPropInput` gained `Holdable`/`Holds`/`Arrives`, so
 * a placed footprint can be taken and can arrive — and the three ownership
 * refusals (no owning `propDeclarations` entry, an id also in `doorBindings`,
 * an arrangement member) are unchanged. */
export interface RoomPropBinding {
  /** Whether a member can pick this prop up. A PLAIN BOOL, unlike v2's pointer:
   * a thing nobody declared holdable stays scenery. */
  holdable?: boolean;
  /** The intel records this prop carries, by record id. */
  holds?: string[];
  /** The predicate that brings this prop into the run. */
  arrives?: PredicateDoc;
  /** The lines a character can say to this prop — "Examine the altar." —
   * each with its own check and what the prop answers on either verdict
   * (rpg-project#569, `RoomPropBinding.Options`). A prop answers with no
   * deed and never runs: a `flee` row is refused. Absent means nobody can
   * speak to it. */
  options?: RoomOption[];
}

/** One line a character can say to a creature or a prop (rpg-project#569):
 * the engine's `OptionSpec`, declared once in `answerTableShape.ts` beside the
 * answer rows it carries, because its verdict rows ARE answer rows judged by
 * the table's own grammar. */
/** One entry of a binding's `options`: a line, or a `use:` of a
 * conversation (rpg-project#1025). */
export type RoomOption = OptionEntry;

/** The orders block for one creature, under its stable id — the THIRD
 * declaration kind on a placed thing, after `propDeclarations` and the
 * `doorBindings` (rpg-project#477 Decision 4, rpg-project#485).
 *
 * It carries the authored facts the FACTION would otherwise supply, because
 * being supplied by the faction is exactly what makes them overridable:
 * `FactionSpec.On` is "LAYERED, NEAREST KEY WINS WHOLESALE" and `TemperSpec`
 * says "A PLACEMENT'S OWN WORD WINS". `faction` selects membership and
 * therefore the inherited defaults; it is optional and absent when unauthored.
 *
 * `on`, `temper` and `weapons` are all here, because the engine carries all
 * three on a binding (`RoomMonsterBinding`, `dungeonspec/single_room.go`).
 *
 * `temper` is ONE WORD here and a word or a MIX on a faction, and that
 * asymmetry is the engine's rather than a preference: `RoomMonsterBinding.Temper`
 * is a plain `string` where `FactionSpec.Temper` is a `TemperSpec` — "ONE WORD,
 * and it WINS over its faction's word or mix". A placement names one creature,
 * so dealing a spread for it would be an author rolling for a goblin they have
 * already described.
 *
 * `weapons` mirrors `dungeonspec.RoomMonsterBinding.Weapons`: full
 * `dnd5e:weapons:<id>` refs, monsters only, "CARRIED, NOT INTERPRETED", and
 * THE ORDER IS THE POINT — both drivers take the first action whose target is
 * in reach. */
/** One check row — `{ ability, dc, tool? }`, dungeonspec's own `ApproachSpec`
 * shape, carried by a door's lock, a concealment and an option's check.
 * `ability` is an opaque rulebook ref (`str`, `deception`, …) and `dc` the
 * number that route must beat. CARRIED, NEVER INTERPRETED — whether a ref
 * resolves and what an absent DC derives is the engine's judgement. */
export interface RoomCheckApproach {
  ability: string;
  dc: number;
  tool?: string;
}

/** A creature's interaction facts (rpg-dnd5e-web#1176). All are CARRIED, NOT
 * GRADED — the engine judges them at `PutDungeon` with a path and a sentence,
 * exactly as it judges `doorBindings` (rpg-project#481/#483,
 * rpg-dnd5e-web#1171). The web writes them out, reads them back, and never
 * decides what they mean.
 *
 * These are the per-creature declaration a faction never supplies, so nothing
 * is inherited and nothing is overridable — the whole authored fact block,
 * mirroring how a prop's `propDeclarations[itemId]` is the whole authored
 * fact block for a placed thing (site design Decision 4).
 *
 * `intimidate` AND `persuade` ARE GONE, AND SO IS THE CARRY (rpg-project#569
 * R2). They were read and never offered since rpg-dnd5e-web#1201, kept only
 * because the engine still read them. It no longer does: a priced check now
 * lives on the LINE that rolls it ([RoomMonsterInteraction.options]), and the
 * engine refuses the two keys by name — so the studio refuses them in the
 * engine's words rather than carry a file the server will not take. */
export interface RoomMonsterInteraction {
  /** The lines a character can say to this creature, each with its check
   * and what the creature answers on either verdict (rpg-project#569,
   * `RoomMonsterBinding.Options`). A creature with no options cannot be
   * spoken to. Absent means none — never an empty list. */
  options?: RoomOption[];

  /** The intel records this creature carries, by record id (`PlaceSpec.Holds`).
   * Absent means it carries none. These are the AUTHORED record ids; the
   * engine keys them into the composition at compile, not this module. */
  holds?: string[];
}

/** One creature's ORDERS plus its interaction facts (rpg-dnd5e-web#1176).
 * `on`, `temper` and `weapons` are what the faction would otherwise supply
 * (nearest layer wins wholesale); `options`/`arrives`/`holds`
 * are per-creature declarations a faction never supplies, so they live beside
 * them as this creature's own authored fact block. `arrives` is the predicate
 * that holds this creature in RESERVE until it holds — the same
 * `round | down | fact | stance` shape the shared `PredicateEditor` already
 * authors for a disposition's `until` (v2 `PlaceSpec.Arrives`). */
export interface RoomMonsterBinding extends RoomMonsterInteraction {
  states?: CreatureStates;
  /** Site faction reference. A faction-only binding is meaningful. */
  faction?: string;
  /** A root answer table this creature answers with, by id
   * (rpg-toolkit#1897). The referenced table is the BASE this binding's own
   * `on:` layers over — so a creature may share a table and override one
   * trigger without copying the rest. Absent means it names no shared table. */
  table?: string;
  on?: AnswerTableShape;
  temper?: string;
  weapons?: string[];
  /** Weapon refs added to or removed from the effective weapon list. The
   * toolkit applies these in authored order; the studio carries them unchanged. */
  addWeapons?: string[];
  removeWeapons?: string[];
  /** The predicate that brings this creature into the run: it is held out of
   * every fight until this holds. Absent means the creature stands there from
   * the first frame. */
  arrives?: PredicateDoc;
}
/** A region's lighting: the encounter's word, as the v2 dialect spells it. */
export interface RoomLighting {
  /** 0 (dark) .. 1 (bright). */
  intensity: number;
}

/**
 * ONE AUTHORED PLACE (rpg-project#725). A region is what it lists: an id, a
 * name (its label on the map), a lighting level, and the cells it owns as
 * canonical row runs. THE FLOOR IS THE UNION OF THE REGIONS: there is no
 * walkable list beside them, so there is one source of truth for where the
 * floor is. No cell belongs to two regions. A region may list no cells — a
 * place declared and not yet painted.
 *
 * Regions own PRESENTATION — name, lighting, label. Mechanics (hearing,
 * seats, arrival) are the wall partitions the engine derives; an authored
 * edge between two regions blocks, costs and counts nothing (R4).
 */
export interface RoomRegion {
  id: string;
  name: string;
  lighting: RoomLighting;
  /** Optional base and explicit paint; absence retains the existing floor. */
  ground?: RegionGround;
  /** Pointy-top axial cells as canonical row runs (`regionRuns.ts`). */
  cells: RoomCellRow[];
}

/** The most floor cells one draft may paint. A paint cap, not a map size:
 * the canvas is unbounded (R3). It already admits the supported envelope's
 * ceiling fixture, the 30,000-hex benchmark keep (rpg-project
 * ideas/benchmark-keep/design.md); `contentGrid`'s `MAX_GRID_*` bounds clamp
 * the drawn grid to a window rather than refuse. */
export const MAX_FLOOR_HEXES = 65536;

export interface RoomGameplayData {
  /** The region unassigned paint lands in. Every site has one; it names a
   * listed region, or none until the first cell is painted into it. */
  implicitRegionId: string;
  /** Authored wall geometry and appearance; generated pieces are never stored.
   * Absent on existing documents. Does not change floor membership. */
  walls?: StructuralWall[];
  /** The authored places; their union is the floor. */
  regions: RoomRegion[];
  /** Stable WorldProp id -> authored declaration. */
  propDeclarations: Record<string, RoomPropDeclaration>;
  /** Arrangement id -> template prop id declarations, remapped on each stamp. */
  arrangementDeclarations: Record<string, Record<string, RoomPropDeclaration>>;
  /** Optional authoring metadata; a missing start is never invented. */
  partyStart?: RoomHexCell;
  /** Authoring actor markers only; the encounter owns legality at Play. */
  monsterDeclarations: RoomMonsterPlacement[];
  /** Stable monster id -> membership, shared references and overrides.
   * Absent when no creature has authored bindings. */
  monsterBindings?: Record<string, RoomMonsterBinding>;
  /** Stable item id -> its door's resting state. CARRIED, NOT GRADED: the
   * keys are the engine's and the engine judges them at `PutDungeon`, which
   * returns the path and the sentence. The web writes this out and reads it
   * back, and never mirrors the grammar — one grammar, one owner
   * (rpg-project#481/#483, rpg-dnd5e-web#1171).
   *
   * ABSENT when nothing has any, so a room with no doors emits the bytes it
   * always did. */
  doorBindings?: Record<string, RoomDoorBinding>;
  /** Stable item id -> what a placed prop DOES: whether it can be taken, what
   * it carries, whether it arrives later. CARRIED, NOT GRADED, like
   * `doorBindings`: the engine judges it at `PutDungeon` and answers with a
   * path and a sentence.
   *
   * ABSENT, NOT EMPTY: a room that binds no prop emits exactly the bytes it
   * wrote before this key existed. */
  propBindings?: Record<string, RoomPropBinding>;
}

/** ONE way through a locked door: the check it names and the number it beats.
 *
 * These are the engine's own `ApproachSpec` fields, CARRIED AND NEVER
 * INTERPRETED. `ability` is an opaque rulebook ref ("str", "dex",
 * "perception"), `tool` names an item ref or nothing ("a lock the reference
 * tomb's lock does not"), and `dc` is what this route must beat. Whether a ref
 * RESOLVES is the server's judgement, not this module's. */
export interface RoomDoorApproach {
  ability: string;
  dc: number;
  tool?: string;
}

/** One door's authored resting state, keyed by the placed item's id.
 *
 * The shape is DECLARED so the builder can read and write it, and it is NOT
 * validated here. These are the engine's own `RoomDoorBinding` keys with
 * `concealed` left off — this dialect refuses that one by name — so a refusal
 * this module invented would be a second grammar. A document the engine
 * refuses arrives with the engine's own path and sentence, which is what the
 * builder shows.
 *
 * THE ABSENCE RULES ARE THE ENGINE'S, AND THEY ARE NOT SYMMETRIC. That is why
 * this is a shape with three authored states rather than a boolean:
 *
 *   binding absent        the item is not a door at all
 *   `{}`                  a door, resting OPEN — absence is an open doorway
 *   `{ closed: true }`    a door, resting shut
 *   `{ locked: [...] }`   a door, locked, and SHUT whatever `closed` says
 *
 * `locked` is a LIST of approaches (the engine's `CheckSpec`): ANY one of them
 * beats the lock, which is why the builder never sorts or dedupes the rows.
 * `locked: []` is an authored lock that forgot how it is beaten and the engine
 * refuses it, so no helper here ever writes one. */
export interface RoomDoorBinding {
  closed?: boolean;
  locked?: RoomDoorApproach[];
}
export interface RoomDraft {
  version: 3;
  id: string;
  name: string;
  coordinateFrame: {
    horizontalPlane: 'world-xz';
    verticalAxis: 'world-y-up';
    distanceUnit: 'world-scene-unit';
    hexRadius: 1;
    footprintFrame: 'owner-local-xz';
  };
  scene: WorldScene;
  room: RoomGameplayData;
  /** The file this draft was read from, as a token
   * (`singleRoomDungeon.ts`, rpg-project#857): its export splices the
   * studio's changes into that file, so what the studio does not author is
   * written back as read. Absent on a draft the studio made. Never written
   * into the dungeon file. */
  sourceRef?: string;
}
/**
 * What a renderer needs to draw an authored room, and nothing else: the
 * frame its transforms are expressed in, the scene graph, and the room whose
 * content bounds size the floor (the canvas is unbounded and no extent is
 * stored, rpg-project#725 R3).
 *
 * It is a `Pick` of `RoomDraft` deliberately — ONE type, never a second
 * copy of the shape. Both producers hand over a `RoomDraft`: the editor
 * its live draft, and the play view the draft `decodeSingleRoomDungeon`
 * read out of the authored file the session was launched from. A field
 * that moves here moves for both of them or for neither, so the picture
 * the author places and the picture the player sees cannot drift apart
 * through a hand-maintained mirror.
 */
export type RoomScenePresentation = Pick<
  RoomDraft,
  'coordinateFrame' | 'scene' | 'room'
>;

/** The local-storage envelope. `version` is the ENVELOPE version, separate
 * from the draft's own `version: 3`: v3 carries only the draft (the bytes
 * every document wrote before policies could be authored), and v4 carries the
 * site scope beside it (rpg-dnd5e-web#1160). A document with no scope keeps
 * emitting v3 byte-identically.
 *
 * **v5 IS THE `startingCell` SHAPE** (rpg-project#501 §6.1). A draft written
 * before that change stores `monsters[].cell`; the field is now
 * `startingCell: { location, facing }`, so the old bytes are not a draft this
 * build can read. The version is what TELLS THE TWO APART — a v3/v4 envelope is
 * refused BY NAME with a sentence saying to rebuild it, rather than failing
 * somewhere inside the shape with a message about a missing field.
 *
 * THE BUMP IS DELIBERATE AND KIRK'S CALL: *"migration is not important because
 * there is only 1 [custom dungeon] and if I have to rebuild that one it would
 * not be the end of the world."* So there is NO compatibility path here — the
 * old spelling is not read, not deprecated, not migrated. It is refused, once,
 * clearly. */
/** The envelope version THIS BUILD WRITES — one number, in one place, because
 * more than the writer needs it. `singleRoomDungeon`'s decoder mints an
 * envelope around the room it just parsed, and it must mint the CURRENT shape
 * rather than borrow `room.version` (which is the room draft's own axis and
 * stays 3). Two copies of this number would be two things to forget. */
/**
 * **v6 IS REGIONS AS THE FLOOR** (rpg-project#725). A v5 draft stores a
 * `walkableHexes` list and a `workspace`; v6 stores `room.regions` and no
 * workspace. The bump follows the v5 precedent exactly: the old bytes are
 * refused BY NAME with a sentence saying to rebuild, never migrated.
 */
export const ROOM_DRAFT_ENVELOPE_VERSION = 6;

interface RoomDraftEnvelope {
  kind: typeof ROOM_DRAFT_KIND;
  version: 6;
  draft: RoomDraft;
  scope?: SiteScope;
}

const cellKey = (cell: RoomHexCell) => `${cell.q},${cell.r}`;
/** The implicit region a new room starts with: listed, bright, unpainted. */
export function implicitRegionOf(id: string, name: string): RoomRegion {
  return { id, name, lighting: { intensity: 1 }, cells: [] };
}
const defaultRoom = (id: string, name: string): RoomGameplayData => ({
  implicitRegionId: `${id}-region`,
  regions: [implicitRegionOf(`${id}-region`, name)],
  propDeclarations: {},
  arrangementDeclarations: {},
  monsterDeclarations: [],
});

export function createRoomDraft(scene: WorldScene, id: string): RoomDraft {
  const name = 'Untitled room';
  return {
    version: 3,
    id,
    name,
    coordinateFrame: {
      horizontalPlane: 'world-xz',
      verticalAxis: 'world-y-up',
      distanceUnit: 'world-scene-unit',
      hexRadius: 1,
      footprintFrame: 'owner-local-xz',
    },
    scene: structuredClone(scene),
    room: defaultRoom(id, name),
  };
}

/** Select complete cells whose shared-hex world centres fall inside an X/Z
 * box. The canvas is unbounded (rpg-project#725 R3), so any box selects; the
 * rows the box spans are enumerated directly, never a stored grid. Refused
 * past the paint cap rather than allocating an unbounded list. */
export function cellsInWorldRectangle(
  start: WorldPos,
  end: WorldPos
): RoomHexCell[] {
  if (![start.x, start.z, end.x, end.z].every(Number.isFinite)) return [];
  // Absorb only screen/world roundtrip error at inclusive centre boundaries,
  // as the grid-bound selection always did.
  const epsilon =
    16 *
    Number.EPSILON *
    Math.max(
      1,
      Math.abs(start.x),
      Math.abs(start.z),
      Math.abs(end.x),
      Math.abs(end.z)
    );
  const minX = Math.min(start.x, end.x) - epsilon;
  const maxX = Math.max(start.x, end.x) + epsilon;
  const minZ = Math.min(start.z, end.z) - epsilon;
  const maxZ = Math.max(start.z, end.z) + epsilon;
  // Pointy-top axial: z = 1.5 r, x = sqrt3 (q + r/2) at HEX_SIZE.
  const rowStep = 1.5 * HEX_SIZE;
  const colStep = Math.sqrt(3) * HEX_SIZE;
  const cells: Array<RoomHexCell & { worldX: number; worldZ: number }> = [];
  for (let r = Math.ceil(minZ / rowStep); r * rowStep <= maxZ; r++) {
    const qFirst = Math.ceil(minX / colStep - r / 2);
    for (let q = qFirst; (q + r / 2) * colStep <= maxX; q++) {
      const center = cubeToWorld({ x: q, y: -q - r, z: r }, HEX_SIZE);
      if (
        center.x >= minX &&
        center.x <= maxX &&
        center.z >= minZ &&
        center.z <= maxZ
      )
        cells.push({
          q: q || 0,
          r: r || 0,
          worldX: center.x,
          worldZ: center.z,
        });
      if (cells.length > MAX_FLOOR_HEXES)
        throw new Error(
          `A rectangle selects at most ${MAX_FLOOR_HEXES} cells.`
        );
    }
  }
  return cells
    .sort((a, b) => a.worldZ - b.worldZ || a.worldX - b.worldX)
    .map(({ q, r }) => ({ q, r }));
}

/** One region's cells, in canonical order. Memoised on the rows array: a
 * committed document is immutable, so the same rows always list the same
 * cells. The rows are trusted — they passed `validateDraft`. */
const expanded = new WeakMap<readonly RoomCellRow[], RoomHexCell[]>();
export function regionCells(region: Pick<RoomRegion, 'cells'>): RoomHexCell[] {
  let cells = expanded.get(region.cells);
  if (!cells) {
    cells = fromRows(region.cells, 'region.cells');
    expanded.set(region.cells, cells);
  }
  return cells;
}

/** THE FLOOR: the union of every region's cells, rows ascending then q. */
export function floorCells(draft: Pick<RoomDraft, 'room'>): RoomHexCell[] {
  return draft.room.regions
    .flatMap((region) => regionCells(region))
    .sort((a, b) => a.r - b.r || a.q - b.q);
}

/** How many floor cells the draft has, without listing them. */
export function floorCellCount(draft: Pick<RoomDraft, 'room'>): number {
  return draft.room.regions.reduce(
    (count, region) => count + rowCellCount(region.cells),
    0
  );
}

/** Cell key `q,r` -> the id of the region that owns it. */
export function cellOwners(
  draft: Pick<RoomDraft, 'room'>
): Map<string, string> {
  const owners = new Map<string, string>();
  for (const region of draft.room.regions)
    for (const cell of regionCells(region))
      owners.set(cellKey(cell), region.id);
  return owners;
}

/** Whether a cell is floor: some region owns it. */
export function isFloorCell(
  draft: Pick<RoomDraft, 'room'>,
  cell: RoomHexCell
): boolean {
  return draft.room.regions.some((region) =>
    region.cells.some(
      (row) =>
        row.r === cell.r && row.q.some(([a, b]) => cell.q >= a && cell.q <= b)
    )
  );
}

/** Rebuild every region's rows from an owner map; regions keep their order,
 * identity and lighting, and a region that loses its last cell stays listed
 * (declared, unpainted). Returns the same draft when nothing moved. */
function withOwners(
  draft: RoomDraft,
  owners: ReadonlyMap<string, string>,
  regions: readonly RoomRegion[]
): RoomDraft {
  const byRegion = new Map<string, RoomHexCell[]>(
    regions.map((region) => [region.id, []])
  );
  for (const [key, id] of owners) {
    const [q, r] = key.split(',').map(Number);
    byRegion.get(id)!.push({ q, r });
  }
  if (owners.size > MAX_FLOOR_HEXES)
    throw new Error(
      `The floor holds at most ${MAX_FLOOR_HEXES} cells (rpg-project#725).`
    );
  let changed = regions.length !== draft.room.regions.length;
  const next = regions.map((region) => {
    const rows = toRows(byRegion.get(region.id)!);
    if (JSON.stringify(rows) === JSON.stringify(region.cells)) return region;
    changed = true;
    const ground = pruneRegionGround(region.ground, byRegion.get(region.id)!);
    const nextRegion: RoomRegion = { ...region, cells: rows };
    if (ground === undefined) delete nextRegion.ground;
    else nextRegion.ground = ground;
    return nextRegion;
  });
  if (!changed) return draft;
  return { ...draft, room: { ...draft.room, regions: next } };
}

/**
 * PAINT INTO A REGION (rpg-project#725 R5). Each cell joins `regionId` and
 * leaves whichever region held it — brushing with a region active
 * REASSIGNS. The default is the implicit region; painting into it when it is
 * not listed lists it (named after the room, bright). Any other id must name
 * a listed region. Returns the same draft when nothing changes.
 */
export function paintCells(
  draft: RoomDraft,
  cells: readonly RoomHexCell[],
  regionId: string = draft.room.implicitRegionId
): RoomDraft {
  let regions = draft.room.regions;
  if (!regions.some((region) => region.id === regionId)) {
    if (regionId !== draft.room.implicitRegionId)
      throw new Error(`Region does not exist: ${regionId}.`);
    if (cells.length === 0) return draft;
    regions = [implicitRegionOf(regionId, draft.name), ...regions];
  }
  const owners = cellOwners(draft);
  for (const cell of cells) {
    if (!Number.isSafeInteger(cell.q) || !Number.isSafeInteger(cell.r))
      throw new Error('Painted cells must be integral axial coordinates.');
    owners.set(cellKey(cell), regionId);
  }
  return withOwners(draft, owners, regions);
}

/** ERASE: the cells stop being floor, whichever region held them. */
export function eraseCells(
  draft: RoomDraft,
  cells: readonly RoomHexCell[]
): RoomDraft {
  const owners = cellOwners(draft);
  let removed = false;
  for (const cell of cells) removed = owners.delete(cellKey(cell)) || removed;
  if (!removed) return draft;
  return withOwners(draft, owners, draft.room.regions);
}

/** A placement names one whole hex; anywhere on the unbounded canvas. */
function requireWholeHex(cell: RoomHexCell, what: string): void {
  if (!Number.isSafeInteger(cell.q) || !Number.isSafeInteger(cell.r))
    throw new Error(`${what} must be a whole hex.`);
}

/** Actor placements, moves and removals are authoring metadata only: each
 * helper shapes data for one whole-room history transaction committed by the
 * editor, and none of them rejects a structurally valid cell as game-illegal.
 * The canvas is unbounded (rpg-project#725 R3), so no cell is out of bounds. */
export function placeRoomMonster(
  draft: RoomDraft,
  placement: RoomMonsterPlacement
): RoomDraft {
  if (!placement.id) throw new Error('Monster placement requires a stable id.');
  requireWholeHex(placement.startingCell.location, 'Monster placement');
  if (
    draft.room.monsterDeclarations.some(
      (monster) => monster.id === placement.id
    )
  )
    throw new Error(`Monster id is already placed: ${placement.id}.`);
  return {
    ...draft,
    room: {
      ...draft.room,
      monsterDeclarations: [
        ...draft.room.monsterDeclarations,
        structuredClone(placement),
      ],
    },
  };
}

/** Definition changes never rewrite identity, appearance, location or bindings. */
export function setRoomMonsterDefinition(
  draft: RoomDraft,
  id: string,
  ref: string
): RoomDraft {
  if (parseRef(ref)?.type !== 'monsters')
    throw new Error('Choose a monster reference.');
  const actor = draft.room.monsterDeclarations.find((entry) => entry.id === id);
  if (!actor) throw new Error('Creature no longer exists.');
  if (actor.ref === ref) return draft;
  return {
    ...draft,
    room: {
      ...draft.room,
      monsterDeclarations: draft.room.monsterDeclarations.map((entry) =>
        entry.id === id ? { ...entry, ref } : entry
      ),
    },
  };
}

export function moveRoomMonster(
  draft: RoomDraft,
  id: string,
  cell: RoomHexCell
): RoomDraft {
  requireWholeHex(cell, 'Monster placement');
  if (!draft.room.monsterDeclarations.some((monster) => monster.id === id))
    return draft;
  // MOVING KEEPS THE FACING. A creature moved to another hex is the same
  // creature — it still faces the way the author pointed it, and a move that
  // dropped `facing` would silently re-aim it at the asset's default
  // (rpg-project#501 §6.1: `startingCell` is one noun).
  const monsters = draft.room.monsterDeclarations.map((monster) =>
    monster.id === id
      ? {
          ...monster,
          startingCell: {
            ...monster.startingCell,
            location: { ...cell },
          },
        }
      : monster
  );
  return { ...draft, room: { ...draft.room, monsterDeclarations: monsters } };
}

/** Shape validation only; an unknown catalog member stays editable. */
function requireAppearanceRef(value: unknown, path: string): string {
  if (typeof value !== 'string' || !parseRef(value)) {
    throw new Error(
      `${path} must be a nonempty, structurally valid appearance reference.`
    );
  }
  return value;
}

/** Change only placement-owned visual intent, validating and detaching every row. */
export function setRoomMonsterMaterialChannels(
  draft: RoomDraft,
  id: string,
  values: readonly import('@/rendering/materialChannelTypes').MaterialChannelAdjustment[]
): RoomDraft {
  const monster = draft.room.monsterDeclarations.find((item) => item.id === id);
  if (!monster) throw Error('Material channel target no longer exists.');
  const materialChannels = validateMaterialChannels(
    values,
    `Monster ${id} materialChannels`
  );
  if (
    JSON.stringify(monster.materialChannels) ===
    JSON.stringify(materialChannels)
  )
    return draft;
  return {
    ...draft,
    room: {
      ...draft.room,
      monsterDeclarations: draft.room.monsterDeclarations.map((item) =>
        item.id === id ? { ...item, materialChannels } : item
      ),
    },
  };
}

/** Set or clear one actor's look without changing its rules, bindings or start. */
export function setRoomMonsterAppearance(
  draft: RoomDraft,
  id: string,
  appearanceRef: string | undefined
): RoomDraft {
  const monster = draft.room.monsterDeclarations.find((item) => item.id === id);
  if (!monster) throw new Error('Appearance target no longer exists.');
  if (appearanceRef !== undefined)
    requireAppearanceRef(appearanceRef, `Monster ${id} appearanceRef`);
  if (
    appearanceRef === undefined
      ? !Object.hasOwn(monster, 'appearanceRef')
      : monster.appearanceRef === appearanceRef
  )
    return draft;
  const next = { ...monster };
  if (appearanceRef === undefined) delete next.appearanceRef;
  else next.appearanceRef = appearanceRef;
  return {
    ...draft,
    scene: setCastIdleSource(draft.scene, id),
    room: {
      ...draft.room,
      monsterDeclarations: draft.room.monsterDeclarations.map((item) =>
        item.id === id ? next : item
      ),
    },
  };
}

function requireDefaultActivityRef(value: unknown, path: string): string {
  if (typeof value !== 'string' || !parseRef(value)) {
    throw new Error(
      `${path} must be a nonempty, structurally valid activity reference.`
    );
  }
  return value;
}

/** Set or clear the default without changing appearance, rules or orders. */
export function setRoomMonsterDefaultActivity(
  draft: RoomDraft,
  id: string,
  defaultActivityRef: string | undefined
): RoomDraft {
  const monster = draft.room.monsterDeclarations.find((item) => item.id === id);
  if (!monster) throw new Error('Default activity target no longer exists.');
  if (defaultActivityRef !== undefined)
    requireDefaultActivityRef(
      defaultActivityRef,
      `Monster ${id} defaultActivityRef`
    );
  if (
    defaultActivityRef === undefined
      ? !Object.hasOwn(monster, 'defaultActivityRef')
      : monster.defaultActivityRef === defaultActivityRef
  )
    return draft;
  const next = { ...monster };
  if (defaultActivityRef === undefined) delete next.defaultActivityRef;
  else next.defaultActivityRef = defaultActivityRef;
  return {
    ...draft,
    room: {
      ...draft.room,
      monsterDeclarations: draft.room.monsterDeclarations.map((item) =>
        item.id === id ? next : item
      ),
    },
  };
}

/** Set an explicit compass facing, or delete it to use the asset default.
 * Unknown identities and invalid words refuse; exact no-ops keep absence. */
export function setRoomMonsterFacing(
  draft: RoomDraft,
  id: string,
  facing: string | undefined
): RoomDraft {
  const target = draft.room.monsterDeclarations.find(
    (monster) => monster.id === id
  );
  if (!target) throw new Error(`Monster does not exist: ${id}.`);
  if (facing !== undefined && !isValidFacing(facing))
    throw new Error(
      `Monster facing must be one of ${FACING_NAMES.join(', ')}.`
    );
  if (
    facing === undefined
      ? !Object.hasOwn(target.startingCell, 'facing')
      : target.startingCell.facing === facing
  )
    return draft;
  const startingCell = { ...target.startingCell };
  if (facing === undefined) delete startingCell.facing;
  else startingCell.facing = facing;
  return {
    ...draft,
    room: {
      ...draft.room,
      monsterDeclarations: draft.room.monsterDeclarations.map((monster) =>
        monster.id === id ? { ...monster, startingCell } : monster
      ),
    },
  };
}

/** Removing the creature removes its orders. A binding can never outlive the
 * creature it names (rpg-project#477, "a declaration can never outlive the
 * creature it names") — the decoder refuses an orphan, and this helper must
 * not be the thing that creates one. */
export function removeRoomMonster(draft: RoomDraft, id: string): RoomDraft {
  const monsters = draft.room.monsterDeclarations.filter(
    (monster) => monster.id !== id
  );
  if (monsters.length === draft.room.monsterDeclarations.length) return draft;
  const room: RoomGameplayData = {
    ...draft.room,
    monsterDeclarations: monsters,
  };
  if (room.monsterBindings?.[id]) {
    const bindings = { ...room.monsterBindings };
    delete bindings[id];
    if (Object.keys(bindings).length === 0) delete room.monsterBindings;
    else room.monsterBindings = bindings;
  }
  return {
    ...draft,
    room,
    scene: setCastIdleSource(setActorName(draft.scene, id, null), id),
  };
}

export function setRoomPartyStart(
  draft: RoomDraft,
  cell: RoomHexCell
): RoomDraft {
  requireWholeHex(cell, 'Party start');
  if (
    draft.room.partyStart &&
    draft.room.partyStart.q === cell.q &&
    draft.room.partyStart.r === cell.r
  )
    return draft;
  return { ...draft, room: { ...draft.room, partyStart: { ...cell } } };
}

/** Absence is the authored state: clearing deletes the key instead of
 * leaving a null or origin placeholder behind. */
export function clearRoomPartyStart(draft: RoomDraft): RoomDraft {
  if (!draft.room.partyStart) return draft;
  const room = { ...draft.room };
  delete room.partyStart;
  return { ...draft, room };
}

export function reconcileRoomDraft(
  draft: RoomDraft,
  scene: WorldScene
): RoomDraft {
  const ids = new Set(scene.items.map((item) => item.id));
  // A BOUND DOOR'S STATE IS OWNED BY ITS OPENING, NOT BY A SCENE ITEM. The
  // door has no `scene.items` entry, so the state cleanup must keep an entry
  // whose owner is a wall opening — otherwise an unrelated prop edit would
  // silently delete an attached door's authored state. `propDeclarations` and
  // `propBindings` still follow scene items alone.
  const boundDoorIds = new Set(
    (draft.room.walls ?? []).flatMap((wall) =>
      wall.openings.flatMap((opening) =>
        opening.door ? [opening.door.id] : []
      )
    )
  );
  const doorOwners = new Set([...ids, ...boundDoorIds]);
  // BOTH DECLARATION KINDS FOLLOW THE ITEM THEY NAME. A door binding can no
  // more outlive its item than a creature's orders can outlive the creature
  // (`removeRoomMonster`), and here the cost of leaving one behind is higher
  // than staleness: the engine refuses a door whose item declares no footprint
  // ("a door needs a footprint"), so an orphan does not merely rot in the
  // file, it refuses the whole document at publish.
  const doorBindings = draft.room.doorBindings
    ? Object.fromEntries(
        Object.entries(draft.room.doorBindings).filter(([id]) =>
          doorOwners.has(id)
        )
      )
    : undefined;
  const room: RoomGameplayData = {
    ...draft.room,
    propDeclarations: Object.fromEntries(
      Object.entries(draft.room.propDeclarations).filter(([id]) => ids.has(id))
    ),
  };
  // ABSENT, NOT EMPTY, for the same reason as everywhere else: a room that has
  // lost its last door must emit the bytes it emitted before doors existed.
  if (doorBindings && Object.keys(doorBindings).length > 0)
    room.doorBindings = doorBindings;
  else delete room.doorBindings;
  // A prop binding whose item is gone is an orphan for the same reason a door
  // binding is: its refusals all begin "this names no placed prop", so leaving
  // it would refuse the whole document rather than rotting quietly.
  const propBindings = draft.room.propBindings
    ? Object.fromEntries(
        Object.entries(draft.room.propBindings).filter(([id]) => ids.has(id))
      )
    : undefined;
  if (propBindings && Object.keys(propBindings).length > 0)
    room.propBindings = propBindings;
  else delete room.propBindings;
  const nextScene = pruneWallFinishes(
    scene,
    new Set((room.walls ?? []).map((wall) => wall.id))
  );
  return { ...draft, scene: nextScene, room };
}

export function remapRoomDeclarations(
  room: RoomGameplayData,
  idMap: ReadonlyMap<string, string>
): RoomGameplayData {
  const mapped: Record<string, RoomPropDeclaration> = {};
  for (const [source, target] of idMap) {
    const declaration = room.propDeclarations[source];
    if (declaration) mapped[target] = structuredClone(declaration);
  }
  return { ...structuredClone(room), propDeclarations: mapped };
}

function validateCell(cell: unknown, field: string): RoomHexCell {
  if (
    !cell ||
    typeof cell !== 'object' ||
    Array.isArray(cell) ||
    !Number.isInteger((cell as RoomHexCell).q) ||
    !Number.isInteger((cell as RoomHexCell).r)
  )
    throw new Error(`${field} must contain integral axial coordinates.`);
  return { q: (cell as RoomHexCell).q, r: (cell as RoomHexCell).r };
}

/** A creature's authored start (`startingCell`): a required `location` and an
 * optional `facing` (rpg-project#501 §6.1).
 *
 * A HEX WITH A LOCATION HAS AN ORIENTATION, so the two are one noun and the
 * nesting says so. `location` is `validateCell`'s own shape; `facing` is the
 * EIGHT COMPASS NAMES the engine carries, read from `facingYaw`'s one set
 * rather than restated here (rpg-project#272: they live in world space and are
 * valid under both hex orientations).
 *
 * ABSENT IS A DEFAULT, NOT A GAP. Omitting `facing` means the asset's own
 * orientation, which is why the key is written only when an author chose one —
 * and why this is not the "absent means something the author did not mean"
 * case `holds` and `arrives` guard against. */
function validateStartingCell(value: unknown, field: string): RoomStartingCell {
  // A MISSING OR NON-OBJECT `startingCell` IS REPORTED BY ITS LOCATION
  // (rpg-project#501 §6.1). `objectShape` would say "must be an object", which
  // is true and less useful: the author who wrote `startingCell: null` or left
  // it out has a creature with nowhere to stand, and
  // "must contain integral axial coordinates" names the missing thing. So the
  // object check is folded into the location read rather than standing in
  // front of it.
  const source =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const start: RoomStartingCell = {
    location: validateCell(source.location, `${field} location`),
  };
  if (source.facing !== undefined && source.facing !== null) {
    if (typeof source.facing !== 'string' || !isValidFacing(source.facing))
      throw new Error(
        `${field} facing must be one of ${FACING_NAMES.join(', ')}.`
      );
    start.facing = source.facing;
  }
  return carryUnknownKeys(source, STARTING_CELL_KEYS, start);
}

// `rejectUnknownKeys` / `objectShape` live in `strictShape.ts` and are
// re-exported at the top of this module — one home, the same words.

const FOOTPRINT_KEYS = ['width', 'depth', 'offsetX', 'offsetZ'] as const;

function validateFootprint(value: unknown, owner: string): RoomFootprint {
  const source = objectShape(value, `${owner} footprint`);
  for (const field of FOOTPRINT_KEYS) {
    const n = source[field];
    if (n === undefined || n === null)
      throw new Error(`${owner} footprint is missing ${field}.`);
    if (
      typeof n !== 'number' ||
      !Number.isFinite(n) ||
      ((field === 'width' || field === 'depth') &&
        (n < FOOTPRINT_MINIMUM_EXTENT || n > FOOTPRINT_MAXIMUM_EXTENT)) ||
      ((field === 'offsetX' || field === 'offsetZ') &&
        Math.abs(n) > FOOTPRINT_MAXIMUM_OFFSET)
    )
      throw new Error(`Invalid footprint ${field}.`);
  }
  return carryUnknownKeys(source, FOOTPRINT_KEYS, {
    width: source.width as number,
    depth: source.depth as number,
    offsetX: source.offsetX as number,
    offsetZ: source.offsetZ as number,
  });
}

export function validateDeclaration(
  value: unknown,
  id: string
): RoomPropDeclaration {
  const source = objectShape(value, `Prop declaration for ${id}`);
  if (
    typeof source.blocksMovement !== 'boolean' ||
    typeof source.blocksLineOfSight !== 'boolean'
  )
    throw new Error('Prop flags must be boolean.');
  return carryUnknownKeys(
    source,
    ['blocksMovement', 'blocksLineOfSight', 'footprint'],
    {
      blocksMovement: source.blocksMovement,
      blocksLineOfSight: source.blocksLineOfSight,
      footprint: validateFootprint(source.footprint, `Prop ${id}`),
    }
  );
}

function validateDeclarationMap(
  value: unknown,
  label: string
): Record<string, RoomPropDeclaration> {
  const source = objectShape(value, label);
  const mapped: Record<string, RoomPropDeclaration> = {};
  for (const [id, declaration] of Object.entries(source)) {
    mapped[id] = validateDeclaration(declaration, id);
  }
  return mapped;
}

/** A faction id has the same grammar as the room key: lower-case, digits,
 * dashes. Membership itself is the engine's to confirm against the declared
 * factions — the room draft is decoded before the site root's `factions` are
 * known, and guessing here would refuse a file the server reads. */
const FACTION_ID_RE = /^[-a-z0-9]+$/;
/** `PlaceSpec.Actions` is "FULL REFS, like every other ref in this file:
 * `dnd5e:weapons:shortbow`, never `shortbow`." Weapons are the only action
 * type the engine accepts today, and refusing the rest here is what makes a
 * typo'd `dnd5e:weapon:shortbow` a field error rather than a boot surprise.
 *
 * EXPORTED so the creature's weapon editor (`monsterOrderEdits.ts`'s control)
 * checks the SAME grammar the encoder does. There is no weapons catalog on the
 * wire — the engine carries these refs and never interprets them — so this
 * shape check is the whole of what the builder may say about a weapon, and it
 * must not live in two places. */
export const WEAPON_REF_RE = DND5E_WEAPON_REF_RE;
const MONSTER_KEYS = [
  'id',
  'ref',
  'startingCell',
  'appearanceRef',
  'materialChannels',
  'defaultActivityRef',
] as const;
/** What `startingCell` may carry. `location` is required and `facing` is not —
 * a model has no "no orientation", so absence means the asset's own. */
const STARTING_CELL_KEYS = ['location', 'facing'] as const;
/** What a monster binding may carry. `options` replaced `intimidate` and
 * `persuade` (rpg-project#569 R2) — see `RoomMonsterInteraction`. */
export const BINDING_KEYS = [
  'states',
  'faction',
  'table',
  'on',
  'temper',
  'weapons',
  'addWeapons',
  'removeWeapons',
  'options',
  'arrives',
  'holds',
] as const;
/** The two binding keys that retired to options, refused BY NAME in the
 * engine's own sentence (`dungeonspec`'s retired-key refusal) rather than as
 * an unknown field: the author wrote something this build once understood. */
const RETIRED_BINDING_KEYS = ['intimidate', 'persuade'] as const;
function retiredBindingKeyRefusal(key: string): string {
  return `\`${key}\` is no longer a key: author an option whose check rolls it`;
}

function validateMonsters(value: unknown): RoomMonsterPlacement[] {
  if (!Array.isArray(value))
    throw new Error('Monster placements must be an array.');
  const monsters: RoomMonsterPlacement[] = [];
  const ids = new Set<string>();
  for (const [index, placement] of value.entries()) {
    const source = objectShape(
      placement,
      `Monster placement at index ${index}`
    );
    if (Object.hasOwn(source, 'faction'))
      throw new Error(
        `room.room.monsterDeclarations[${index}].faction: faction belongs in monsterBindings, keyed by this monster's id; move it there`
      );
    if (typeof source.id !== 'string' || !source.id || ids.has(source.id))
      throw new Error(
        `Invalid monster placement at index ${index}: stable nonempty unique ids are required.`
      );
    if (
      typeof source.ref !== 'string' ||
      parseRef(source.ref)?.type !== 'monsters'
    )
      throw new Error(
        `Monster ${source.id ?? ''} ref must be a monster reference such as dnd5e:monsters:skeleton.`
      );
    ids.add(source.id);
    const monster: RoomMonsterPlacement = {
      id: source.id,
      ref: source.ref,
      startingCell: validateStartingCell(
        source.startingCell,
        `Monster ${source.id} startingCell`
      ),
    };
    if (Object.hasOwn(source, 'appearanceRef')) {
      monster.appearanceRef = requireAppearanceRef(
        source.appearanceRef,
        `Monster ${source.id} appearanceRef`
      );
    }
    if (Object.hasOwn(source, 'defaultActivityRef')) {
      monster.defaultActivityRef = requireDefaultActivityRef(
        source.defaultActivityRef,
        `Monster ${source.id} defaultActivityRef`
      );
    }
    if (source.materialChannels !== undefined)
      monster.materialChannels = validateMaterialChannels(
        source.materialChannels,
        `Monster ${source.id} materialChannels`
      );
    monsters.push(carryUnknownKeys(source, MONSTER_KEYS, monster));
  }
  return monsters;
}

/** A binding's `temper:` — ONE SEALED WORD, never a mix.
 *
 * The declaration already carries both shapes (`ANSWER_TEMPER.placementShape`
 * is `'word'` and `.factionShape` is `'word-or-mix'`), so this asks the one
 * grammar instead of keeping a second copy of the rule. The sentence for a mix
 * matches `dungeonYaml.ts`'s v2 placement refusal, because it is the same
 * mistake in the same place. */
function validateBindingTemper(value: unknown, path: string): string {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    // A NON-STRING SCALAR reaches the engine as a scalar node, so it is read
    // as a word and refused BY NAME — `temper: 5` reports `"5" is not a
    // temperament this build ships`. Same value, same sentence.
    const word = String(value);
    if (!ANSWER_TEMPER.words.includes(word))
      throw new Error(`${path} ${unknownTemperRefusal(word)}`);
    return word;
  }
  throw new Error(
    `${path} is a placement, and a placement names one creature — a temper mix belongs on the faction`
  );
}

/** The orders blocks, keyed by the creature's stable id. A binding whose
 * creature is gone is REFUSED, not silently dropped — the same discipline
 * `propDeclarations` already keeps ("Declaration owner does not exist"). */
function validateMonsterBindings(
  value: unknown,
  monsters: readonly RoomMonsterPlacement[],
  picked: readonly string[]
): Record<string, RoomMonsterBinding> {
  const source = objectShape(value, 'Monster bindings');
  const ids = new Set(monsters.map((monster) => monster.id));
  const bindings: Record<string, RoomMonsterBinding> = {};
  for (const [id, binding] of Object.entries(source)) {
    if (!ids.has(id))
      throw new Error(`Monster binding owner does not exist: ${id}`);
    const block = objectShape(binding, `Monster binding for ${id}`);
    refuseRetiredCreatureWeapons(block, `room.room.monsterBindings.${id}`);
    for (const key of RETIRED_BINDING_KEYS) {
      if (Object.hasOwn(block, key))
        throw new Error(
          `Monster binding for ${id} ${key}: ${retiredBindingKeyRefusal(key)}`
        );
    }
    const parsed: RoomMonsterBinding = {};
    if (Object.hasOwn(block, 'faction')) {
      if (
        typeof block.faction !== 'string' ||
        !FACTION_ID_RE.test(block.faction)
      )
        throw new Error(
          `Monster binding for ${id} faction must be a faction id such as goblins.`
        );
      parsed.faction = block.faction;
    }
    // A TABLE NAME IS CARRIED, NOT RESOLVED (rpg-toolkit#1897). Whether the id
    // names a table the SITE declares is the site scope's question, and this
    // reader has no scope in hand — `decodeSingleRoomDungeon` checks it once,
    // where both halves are visible, exactly as it does for `holds` naming an
    // intel record.
    if (Object.hasOwn(block, 'table')) {
      const table = block.table;
      if (typeof table !== 'string' || !table)
        throw new Error(
          `Monster binding for ${id} table must name a declared table.`
        );
      parsed.table = table;
    }
    if (Object.hasOwn(block, 'states'))
      parsed.states = validateStates(
        block.states,
        `Monster binding for ${id}.states`
      );
    if (Object.hasOwn(block, 'on'))
      parsed.on = validateAnswerTable(
        block.on,
        `Monster binding for ${id} on`,
        picked
      );
    if (Object.hasOwn(block, 'temper'))
      parsed.temper = validateBindingTemper(
        block.temper,
        `Monster binding for ${id} temper`
      );
    if (Object.hasOwn(block, 'weapons')) {
      const weapons = block.weapons;
      if (!Array.isArray(weapons))
        throw new Error(`Monster binding for ${id} weapons must be a list.`);
      if (weapons.length === 0)
        throw new Error(
          `Monster binding for ${id} weapons is empty; omit the key instead.`
        );
      parsed.weapons = weapons.map((ref, index) => {
        if (typeof ref !== 'string' || !WEAPON_REF_RE.test(ref))
          throw new Error(
            `Monster binding for ${id} weapon ${index} must be a weapon reference such as dnd5e:weapons:shortbow.`
          );
        return ref;
      });
    }
    for (const key of ['addWeapons', 'removeWeapons'] as const) {
      if (!Object.hasOwn(block, key)) continue;
      const weapons = block[key];
      if (!Array.isArray(weapons))
        throw new Error(`Monster binding for ${id} ${key} must be a list.`);
      parsed[key] = weapons.map((ref, index) => {
        if (typeof ref !== 'string' || !WEAPON_REF_RE.test(ref))
          throw new Error(
            `Monster binding for ${id} ${key} ${index} must be a weapon reference such as dnd5e:weapons:shortbow.`
          );
        return ref;
      });
    }
    // Interaction + reserve facts are CARRIED, NOT GRADED (rpg-dnd5e-web#1176):
    // the web keeps the SHAPE so the file round-trips, and the engine judges
    // what a check ref resolves to and what an `arrives` or `holds` name at
    // PutDungeon — with its own path and sentence.
    //
    // OPTIONS ARE JUDGED HERE IN THE ENGINE'S WORDS (rpg-project#569): every
    // refusal an option can earn about itself is one `validateOptions` copies
    // from `dungeonspec`. Whether a `requires: { carries }` names a prop
    // somebody can pick up is asked once the room's props are in hand
    // (`requireOptionCarries`).
    if (Object.hasOwn(block, 'options'))
      parsed.options = validateOptions(
        block.options,
        `Monster binding for ${id} options`,
        false
      );
    if (Object.hasOwn(block, 'arrives'))
      // The SAME predicate grammar a disposition's `until` uses, validated by
      // the one function that owns it (`siteScope.ts`) rather than by a second
      // transcription (rpg-dnd5e-web#1176).
      parsed.arrives = validatePredicate(
        block.arrives,
        `Monster binding for ${id} arrives`
      );
    if (Object.hasOwn(block, 'holds')) {
      const holds = block.holds;
      if (!Array.isArray(holds))
        throw new Error(`Monster binding for ${id} holds must be a list.`);
      if (holds.length === 0)
        throw new Error(
          `Monster binding for ${id} holds is empty; omit the key instead.`
        );
      parsed.holds = holds.map((record, index) => {
        if (typeof record !== 'string' || !record)
          throw new Error(
            `Monster binding for ${id} holds ${index} must name an intel record.`
          );
        return record;
      });
    }
    // A block that says nothing is a key the file did not need: absence is
    // the authored state, exactly as it is for the faction it overrides.
    carryUnknownKeys(block, BINDING_KEYS, parsed);
    if (Object.keys(parsed).length === 0)
      throw new Error(
        `Monster binding for ${id} declares no bindings; omit the binding instead.`
      );
    bindings[id] = parsed;
  }
  return bindings;
}

/** A prop binding is CARRIED, NOT GRADED — except its `options`, which are
 * judged in the engine's words as a creature's are (rpg-project#569), with the
 * one difference a prop has: it cannot `flee`. Everything else in the block is
 * returned as it came. */
function validatePropBindingOptions(
  bindings: Record<string, RoomPropBinding>
): Record<string, RoomPropBinding> {
  const out: Record<string, RoomPropBinding> = {};
  for (const [id, binding] of Object.entries(bindings)) {
    const block = objectShape(binding, `Prop binding for ${id}`);
    if (!Object.hasOwn(block, 'options')) {
      out[id] = binding;
      continue;
    }
    out[id] = {
      ...(block as RoomPropBinding),
      options: validateOptions(
        block.options,
        `Prop binding for ${id} options`,
        true
      ),
    };
  }
  return out;
}

/** Every `requires: { carries }` on a creature's or a prop's lines names a
 * placed prop somebody can pick up — refused otherwise in the engine's own
 * sentences. The universe is the engine's `roomProps`: every declared prop,
 * holdable when its binding says so. */
function requireOptionCarries(
  propDeclarations: Record<string, RoomPropDeclaration>,
  monsterBindings: Record<string, RoomMonsterBinding> | undefined,
  propBindings: Record<string, RoomPropBinding> | undefined
): void {
  const props = new Map(
    Object.keys(propDeclarations).map((id) => [
      id,
      propBindings?.[id]?.holdable === true,
    ])
  );
  const check = (owner: string, options: RoomOption[] | undefined) => {
    for (const [index, option] of (options ?? []).entries()) {
      // A `use:` (rpg-project#1025) requires nothing itself: its lines'
      // requirements are the conversation's, judged by the engine there.
      if (isOptionUse(option) || option.requires === undefined) continue;
      const requires = option.requires;
      for (const [i, one] of requirementsOf(requires).entries()) {
        // A `not` of carrying names its prop one level down (rpg-project#719).
        const read = requiresRead(one);
        if (!('carries' in read)) continue;
        const refusal = optionCarriesRefusal(read.carries, props);
        const at = `${requirementPath(requires, i)}.${
          'not' in one ? 'not.carries' : 'carries'
        }`;
        if (refusal)
          throw new Error(`${owner} options[${index}].${at}: ${refusal}`);
      }
    }
  };
  for (const [id, binding] of Object.entries(monsterBindings ?? {}))
    check(`Monster binding for ${id}`, binding.options);
  for (const [id, binding] of Object.entries(propBindings ?? {}))
    check(`Prop binding for ${id}`, binding.options);
}

/** The one frame the studio draws in. Each word has exactly one value. */
const ROOM_COORDINATE_FRAME = Object.freeze({
  horizontalPlane: 'world-xz',
  verticalAxis: 'world-y-up',
  distanceUnit: 'world-scene-unit',
  hexRadius: 1,
  footprintFrame: 'owner-local-xz',
} as const);

/**
 * THE FRAME STATES ITS SCALE; THE WORDS ARE THE ONLY ONES THERE ARE
 * (rpg-dnd5e-web#1311). The engine reads one number from
 * `coordinateFrame` — `hexRadius`, which must be 1 — and nothing else
 * (`single_room_lowering.go`), so a file that writes only `{hexRadius: 1}`
 * is one it plays. The four vocabulary words each have exactly one value
 * the studio draws in, so an absent word is that value; a word that states
 * another frame is refused naming the word and what the file says. The
 * draft always carries the whole frame, so a save writes all five.
 */
function validateCoordinateFrame(frame: Record<string, unknown>): void {
  if (!Object.hasOwn(frame, 'hexRadius'))
    throw new Error(
      'Unsupported room coordinate frame: hexRadius is required, and it must be 1.'
    );
  for (const [key, expected] of Object.entries(ROOM_COORDINATE_FRAME)) {
    if (!Object.hasOwn(frame, key)) continue;
    if (frame[key] !== expected)
      throw new Error(
        `Unsupported room coordinate frame: ${key} must be ${JSON.stringify(expected)}, and this file says ${JSON.stringify(frame[key])}.`
      );
  }
}

const REGION_KEYS = ['id', 'name', 'lighting', 'cells', 'ground'] as const;
/** The coordinate frame and room keys this codec reads; any other is carried
 * (rpg-project#857). */
const FRAME_KEYS = [
  'horizontalPlane',
  'verticalAxis',
  'distanceUnit',
  'hexRadius',
  'footprintFrame',
];
const ROOM_KEYS = [
  'implicitRegionId',
  'walls',
  'regions',
  'propDeclarations',
  'arrangementDeclarations',
  'partyStart',
  'monsterDeclarations',
  'monsterBindings',
  'doorBindings',
  'propBindings',
];

/** Where in a region's rows a cell is listed: `cells[j].q[k]`. */
function spanPathOf(rows: readonly RoomCellRow[], cell: RoomHexCell): string {
  for (const [j, row] of rows.entries()) {
    if (row.r !== cell.r) continue;
    const k = row.q.findIndex(([a, b]) => cell.q >= a && cell.q <= b);
    if (k >= 0) return `[${j}].q[${k}]`;
  }
  return '';
}

/**
 * The authored regions, judged in the toolkit's words at the toolkit's paths
 * (`dungeonspec.regionValues`): a non-empty list; each region an id no other
 * region has, a name, a lighting intensity in [0, 1] and canonical rows; and
 * no cell in two regions — refused at the later listing, naming the region
 * that owns it first. "No region owns a cell" is the engine's to say at
 * PutDungeon: a new room is an unpainted implicit region, and it must save.
 */
function validateRegions(value: unknown): RoomRegion[] {
  if (!Array.isArray(value))
    throw new Error('room.room.regions: must be a list');
  if (value.length === 0)
    throw new Error('room.room.regions: must not be empty');
  const ids = new Set<string>();
  const owner = new Map<string, string>();
  let total = 0;
  return value.map((source, i): RoomRegion => {
    const path = `room.room.regions[${i}]`;
    const input = objectShape(source, path);
    if (typeof input.id !== 'string' || !input.id || input.id.length > 120)
      throw new Error(`${path}.id: is required`);
    if (ids.has(input.id))
      throw new Error(`${path}.id: duplicate identity ${input.id}.`);
    ids.add(input.id);
    if (typeof input.name !== 'string')
      throw new Error(`${path}.name: must be a string`);
    const lighting = objectShape(input.lighting, `${path}.lighting`);
    const intensity = lighting.intensity;
    if (
      typeof intensity !== 'number' ||
      !Number.isFinite(intensity) ||
      intensity < 0 ||
      intensity > 1
    )
      throw new Error(`${path}.lighting.intensity: must be between 0 and 1`);
    const cellsPath = `${path}.cells`;
    const cells = fromRows(input.cells, cellsPath);
    total += cells.length;
    if (total > MAX_FLOOR_HEXES)
      throw new Error(
        `${cellsPath}: the site lists more cells than the studio paints (at most ${MAX_FLOOR_HEXES})`
      );
    const rows = input.cells as RoomCellRow[];
    for (const cell of cells) {
      const key = cellKey(cell);
      const first = owner.get(key);
      if (first !== undefined)
        throw new Error(
          `${cellsPath}${spanPathOf(rows, cell)}: already belongs to region "${first}"`
        );
      owner.set(key, input.id);
    }
    return carryUnknownKeys(input, REGION_KEYS, {
      id: input.id,
      name: input.name,
      ...(Object.hasOwn(input, 'ground')
        ? {
            ground: validateRegionGround(input.ground, cells, `${path}.ground`),
          }
        : {}),
      lighting: carryUnknownKeys(lighting, ['intensity'], { intensity }),
      cells: rows.map((row) => ({
        r: row.r,
        q: row.q.map(([a, b]) => [a, b] as [number, number]),
      })),
    });
  });
}

function validateDraft(value: unknown, picked: readonly string[]): RoomDraft {
  if (!value || typeof value !== 'object')
    throw new Error('Room draft must be an object.');
  const input = value as Partial<RoomDraft>;
  if (
    input.version !== 3 ||
    typeof input.id !== 'string' ||
    typeof input.name !== 'string' ||
    !input.coordinateFrame ||
    !input.room
  )
    throw new Error('Unsupported room draft.');
  // THE CANVAS IS UNBOUNDED (rpg-project#725 R3): the document carries no
  // workspace dimensions, only content and its frame. Refused by name, so a
  // pre-#725 room says what changed rather than "unsupported field".
  if (Object.hasOwn(input, 'workspace'))
    throw new Error(
      'room.workspace: the canvas is unbounded and the file carries no workspace (rpg-project#725); remove the key'
    );
  // A draft field this codec does not read rides on the `...input` spread
  // below (rpg-project#857).
  if (input.sourceRef !== undefined && typeof input.sourceRef !== 'string')
    throw new Error('Room draft sourceRef must be text.');
  const frame = objectShape(input.coordinateFrame, 'Room coordinate frame');
  validateCoordinateFrame(frame);
  const room = objectShape(input.room, 'Room gameplay data');
  if (Object.hasOwn(room, 'monsters'))
    throw new Error(
      'room.room.monsters: monsters has been renamed to monsterDeclarations; rename this key'
    );
  if (Object.hasOwn(room, 'walkableHexes'))
    throw new Error(
      'room.room.walkableHexes: regions are the floor (rpg-project#725); a cell is floor when a region lists it'
    );
  if (
    typeof room.implicitRegionId !== 'string' ||
    !room.implicitRegionId ||
    !room.propDeclarations ||
    typeof room.propDeclarations !== 'object' ||
    Array.isArray(room.propDeclarations) ||
    !room.arrangementDeclarations ||
    typeof room.arrangementDeclarations !== 'object' ||
    Array.isArray(room.arrangementDeclarations)
  )
    throw new Error('Invalid room gameplay data.');
  const regions = validateRegions(room.regions);
  /** Presence must mean an actual integral-cell object; absence stays
   * absent, never an invented origin or a null placeholder. */
  let partyStart: RoomHexCell | undefined;
  if (Object.hasOwn(room, 'partyStart')) {
    partyStart = validateCell(room.partyStart, 'Party start');
  }
  const propDeclarations: Record<string, RoomPropDeclaration> = {};
  const itemIds = new Set((input.scene?.items ?? []).map((item) => item.id));
  const walls = Object.hasOwn(room, 'walls')
    ? validateStructuralWalls({
        value: room.walls,
        horizontalLimit: MAX_WORLD_COORD,
        itemIds,
      })
    : [];
  for (const [id, declaration] of Object.entries(room.propDeclarations)) {
    if (!itemIds.has(id))
      throw new Error(`Declaration owner does not exist: ${id}`);
    propDeclarations[id] = validateDeclaration(declaration, id);
  }
  const arrangements = objectShape(
    room.arrangementDeclarations,
    'Arrangement declarations'
  );
  const arrangementDeclarations: Record<
    string,
    Record<string, RoomPropDeclaration>
  > = {};
  for (const [arrangementId, declarations] of Object.entries(arrangements)) {
    arrangementDeclarations[arrangementId] = validateDeclarationMap(
      declarations,
      `Arrangement declarations for ${arrangementId}`
    );
  }
  const monsters = validateMonsters(room.monsterDeclarations);
  // The bindings are validated AFTER the monsters, because a binding names a
  // creature: an orphan can only be detected once the roster is known.
  const monsterBindings = Object.hasOwn(room, 'monsterBindings')
    ? validateMonsterBindings(room.monsterBindings, monsters, picked)
    : undefined;
  // CARRIED, NOT GRADED. The engine judges `doorBindings` at `PutDungeon` and
  // answers with a path and a sentence; the web's whole job is to not lose it.
  // Only the SHAPE is checked here — a door's state grammar has one owner.
  const doorBindings = Object.hasOwn(room, 'doorBindings')
    ? (objectShape(room.doorBindings, 'Door bindings') as Record<
        string,
        RoomDoorBinding
      >)
    : undefined;
  // CARRIED, NOT GRADED, for `doorBindings`' reason: this block's refusals
  // (an id no `propDeclarations` owns, an id that is also a door, an
  // arrangement template) are the engine's, each at its own path. Only the
  // SHAPE is checked here.
  const propBindings = Object.hasOwn(room, 'propBindings')
    ? validatePropBindingOptions(
        objectShape(room.propBindings, 'Prop bindings') as Record<
          string,
          RoomPropBinding
        >
      )
    : undefined;
  // A LINE GATED ON HOLDING A PROP needs the prop to be placed and holdable —
  // the engine's `optionRequires`, asked here because this is the first place
  // both the lines and the room's props are in hand.
  requireOptionCarries(propDeclarations, monsterBindings, propBindings);
  // A BOUND DOOR REQUIRES ITS STATE. An opening that carries a `door` owns a
  // `doorBindings` entry; absence is a bare opening, never a hidden or open
  // door. This is the ONE owner-specific shape rule, and it applies ONLY to
  // attachments: an ordinary standalone door's state grammar stays carried,
  // not graded, exactly as before.
  for (const [wallIndex, wall] of walls.entries()) {
    for (const [openingIndex, opening] of wall.openings.entries()) {
      if (!opening.door) continue;
      if (!doorBindings || !Object.hasOwn(doorBindings, opening.door.id))
        throw new Error(
          `room.room.walls[${wallIndex}].openings[${openingIndex}].door: ` +
            `door ${opening.door.id} has no doorBindings entry`
        );
    }
  }
  const draft: RoomDraft = {
    ...input,
    version: 3,
    id: input.id,
    name: input.name,
    coordinateFrame: carryUnknownKeys(frame, FRAME_KEYS, {
      horizontalPlane: 'world-xz',
      verticalAxis: 'world-y-up',
      distanceUnit: 'world-scene-unit',
      hexRadius: 1,
      footprintFrame: 'owner-local-xz',
    }),
    scene: validateScene(input.scene, {
      horizontalLimit: MAX_WORLD_COORD,
    }),
    room: carryUnknownKeys(room, ROOM_KEYS, {
      implicitRegionId: room.implicitRegionId,
      ...(walls.length > 0 ? { walls } : {}),
      regions,
      propDeclarations,
      arrangementDeclarations,
      monsterDeclarations: monsters,
      ...(partyStart ? { partyStart } : {}),
      // ABSENT, NOT EMPTY: a room with no orders must emit the bytes it
      // emitted before `monsterBindings` existed.
      ...(monsterBindings && Object.keys(monsterBindings).length > 0
        ? { monsterBindings }
        : {}),
      // ABSENT, NOT EMPTY, for the same reason: a room with no doors emits
      // the bytes it always did.
      ...(doorBindings && Object.keys(doorBindings).length > 0
        ? { doorBindings }
        : {}),
      // ABSENT, NOT EMPTY, for the same reason: a room that binds no prop
      // emits the bytes it always did.
      ...(propBindings && Object.keys(propBindings).length > 0
        ? { propBindings }
        : {}),
    }),
  } as RoomDraft;
  const wallIds = new Set(walls.map((wall) => wall.id));
  for (const id of Object.keys(draft.scene.wallFinishes ?? {}))
    if (!wallIds.has(id))
      throw new Error(`scene.wallFinishes.${id}: wall target does not exist.`);
  // Only the new region identities are globally reserved. Legacy labels retain
  // their existing local identity semantics; references are not new owners.
  const ownedIds = new Set([
    draft.id,
    draft.scene.id,
    draft.room.implicitRegionId,
    ...draft.scene.items.map((item) => item.id),
    ...draft.scene.groups.map((group) => group.id),
    ...(draft.scene.mapLabels ?? []).map((label) => label.id),
    ...draft.room.monsterDeclarations.map((monster) => monster.id),
    ...(draft.room.walls ?? []).flatMap((wall) => [
      wall.id,
      ...wall.openings.flatMap((opening) => [
        opening.id,
        ...(opening.door ? [opening.door.id] : []),
      ]),
    ]),
  ]);
  // A REGION ID IS A NEW OWNER like any other, except the implicit region,
  // whose id `implicitRegionId` already names.
  ownedIds.delete(draft.room.implicitRegionId);
  for (const [index, region] of draft.room.regions.entries()) {
    if (ownedIds.has(region.id))
      throw new Error(
        `room.room.regions[${index}].id: duplicate identity ${region.id}.`
      );
    ownedIds.add(region.id);
  }
  // A region's look follows the region: an entry naming no region is an
  // orphan, refused as `propDeclarations` refuses one.
  const regionIds = new Set(draft.room.regions.map((region) => region.id));
  for (const id of Object.keys(draft.scene.regionPresentation ?? {}))
    if (!regionIds.has(id))
      throw new Error(`scene.regionPresentation.${id}: names no region.`);
  return draft;
}

/** Normalize once: full shape, scope and rectangle content have one canonical gate. */
/** The editing gate, for reading a stored draft back (rpg-project#578):
 * an incomplete concealment opens to be finished; it still cannot be
 * saved. */
export interface RoomDocumentGate {
  requireMembers?: boolean;
}

function normalizeRoomDocument(
  document: RoomDraftDocument,
  gate: RoomDocumentGate = {}
): RoomDraftDocument {
  const picked = documentStatePicks(
    document.scope?.factions,
    document.draft?.room?.monsterBindings
  );
  const draft = validateDraft(document.draft, picked);
  const scope = validateSiteScope(document.scope, gate, picked);
  requireCreatureStateKeys(
    scope,
    draft.room.monsterBindings,
    draft.room.monsterDeclarations
  );
  return { draft, scope };
}

function serializeRoomDocument(document: RoomDraftDocument): string {
  const carriesScope = Object.keys(document.scope).length > 0;
  const json = JSON.stringify(
    {
      kind: ROOM_DRAFT_KIND,
      // Envelope 6 and embedded draft 3 remain separate axes; scope stays absent when empty.
      version: ROOM_DRAFT_ENVELOPE_VERSION,
      draft: document.draft,
      ...(carriesScope ? { scope: document.scope } : {}),
    } satisfies RoomDraftEnvelope,
    null,
    2
  );
  if (json.length > MAX_JSON_LENGTH)
    throw new Error(
      `Room draft is too large (maximum ${MAX_JSON_LENGTH} characters).`
    );
  return json;
}

export function stringifyRoomDraft(
  draft: RoomDraft,
  scope?: SiteScope
): string {
  return serializeRoomDocument(
    normalizeRoomDocument({ draft, scope: scope ?? {} })
  );
}

/**
 * The storage envelope's full contents: the room draft AND the site scope that
 * was saved beside it. The scope is absent from the returned object when the
 * envelope carried none, which is the same authored state the decoder keeps.
 */
export interface RoomDraftDocument {
  draft: RoomDraft;
  scope: SiteScope;
}

/** Enforce the actual envelope size budget without grading an editable draft.
 * Incomplete policy rows may remain in history while being authored; this does
 * not make them persistable. Saves/exports still use complete codec validation. */
export function assertRoomDocumentSize(document: RoomDraftDocument): void {
  serializeRoomDocument(document);
}

/** Complete normalized gate for explicit resize/label intents and persistence. */
export function validateRoomDocument(
  document: RoomDraftDocument,
  gate: RoomDocumentGate = {}
): RoomDraftDocument {
  const normalized = normalizeRoomDocument(document, gate);
  assertRoomDocumentSize(normalized);
  return normalized;
}

/**
 * Read the envelope, scope and all. The envelope VERSION decides whether a
 * scope is read (rpg-dnd5e-web#1160): v4 carries one, v3 and the legacy v1/v2
 * paths never do, and a scope key under a version that cannot mean it is
 * refused rather than silently dropped — losing authored policies on reload is
 * the trap this half of the slice exists to remove.
 */
export function parseRoomDocumentJson(
  json: string,
  gate: RoomDocumentGate = {}
): RoomDraftDocument {
  if (json.length > MAX_JSON_LENGTH)
    throw new Error(
      `Room draft is too large (maximum ${MAX_JSON_LENGTH} characters).`
    );
  const envelope = JSON.parse(json) as {
    kind?: unknown;
    version?: unknown;
    draft?: Record<string, unknown>;
    scope?: unknown;
  };
  if (envelope.kind !== ROOM_DRAFT_KIND)
    throw new Error('Expected a room authoring draft.');
  // EVERY EARLIER ENVELOPE IS REFUSED BY NAME (rpg-project#725). v6 is the
  // first that stores regions as the floor and no workspace; a v1..v5 draft
  // stores a walkable list this build no longer reads. Kirk ruled migration
  // out for the v5 bump and the same holds here: rebuild, once, clearly.
  if (
    typeof envelope.version === 'number' &&
    Number.isInteger(envelope.version) &&
    envelope.version >= 1 &&
    envelope.version < ROOM_DRAFT_ENVELOPE_VERSION
  )
    throw new Error(
      `This room authoring draft was saved before regions were the floor ` +
        `(it is a version ${envelope.version} envelope, and this build writes version ${ROOM_DRAFT_ENVELOPE_VERSION}), ` +
        'so it stores a walkable list this build no longer reads: rebuild, no migration (rpg-project#725).'
    );
  if (envelope.version !== ROOM_DRAFT_ENVELOPE_VERSION)
    throw new Error(
      `Expected a version ${ROOM_DRAFT_ENVELOPE_VERSION} room authoring draft.`
    );
  return validateRoomDocument(
    {
      draft: envelope.draft as unknown as RoomDraft,
      scope: (envelope.scope ?? {}) as SiteScope,
    },
    gate
  );
}

/** The room draft alone. A DRAFT-ONLY reader deliberately refuses an envelope
 * that carries a scope rather than dropping the author's policies on the
 * floor: callers that must keep the scope read `parseRoomDocumentJson`. */
export function parseRoomDraftJson(json: string): RoomDraft {
  const document = parseRoomDocumentJson(json);
  if (Object.keys(document.scope).length > 0)
    throw new Error(
      'This room authoring draft carries a site scope; read it with parseRoomDocumentJson.'
    );
  return document.draft;
}
export function saveRoomDraft(
  storage: KeyValueStorage,
  draft: RoomDraft,
  scope?: SiteScope
): string | null {
  try {
    storage.setItem(ROOM_DRAFT_STORAGE_KEY, stringifyRoomDraft(draft, scope));
    // The file the draft was read from, beside it, so a reload finds it
    // (rpg-project#857). A failure here leaves the draft saved and the
    // source announced as lost.
    return saveDungeonSource(storage, draft);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
/** THE `lifetime` LOAD MIGRATION (rpg-project#578, S4-Q1). The toolkit's
 * attempts read `max` and `reset_hexes` only, and the validator now refuses
 * `lifetime`, so a stored draft written before that would never open. Its
 * key is removed from each concealment before the envelope is parsed, and
 * the ids it was removed from are returned for one notice. It is a load
 * migration, not an undoable edit: a document carrying `lifetime` can pass
 * no commit or save gate, so there is no state to undo to. A string that is
 * not a JSON object is returned unchanged for the parser to refuse. */
export function stripLegacyLifetime(json: string): {
  json: string;
  strippedFrom: string[];
} {
  let envelope: unknown;
  try {
    envelope = JSON.parse(json);
  } catch {
    return { json, strippedFrom: [] };
  }
  const object = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
  const scope = object(envelope) ? envelope.scope : undefined;
  const concealments = object(scope) ? scope.concealments : undefined;
  if (!object(concealments)) return { json, strippedFrom: [] };
  const strippedFrom: string[] = [];
  for (const [id, spec] of Object.entries(concealments)) {
    const attempts = object(spec) ? spec.attempts : undefined;
    if (object(attempts) && Object.hasOwn(attempts, 'lifetime')) {
      delete attempts.lifetime;
      strippedFrom.push(id);
    }
  }
  return strippedFrom.length
    ? { json: JSON.stringify(envelope), strippedFrom }
    : { json, strippedFrom };
}

/** The one notice a stripped `lifetime` shows when the draft opens. */
export function lifetimeNotice(ids: readonly string[]): string {
  return `lifetime is not read by the engine; removed from ${ids.join(', ')}, attempts keep max and reset_hexes`;
}

export function loadRoomDraft(
  storage: KeyValueStorage,
  fallback: RoomDraft
): {
  value: RoomDraft;
  scope: SiteScope;
  error?: string;
  /** Concealments whose `lifetime` the load migration removed. */
  strippedLifetime?: string[];
} {
  try {
    const current = storage.getItem(ROOM_DRAFT_STORAGE_KEY);
    // A present-but-empty or malformed current draft is never "absent": it
    // must not recover older keys and must not be silently overwritten by
    // autosave. Recovery requires an explicit valid save/import action.
    if (current !== null) {
      const migrated = stripLegacyLifetime(current);
      // The editing gate: a concealment that hides nothing opens, flagged
      // on its form, and stays unsavable until it hides something.
      const document = parseRoomDocumentJson(migrated.json, {
        requireMembers: false,
      });
      loadDungeonSource(storage, document.draft);
      return {
        value: document.draft,
        scope: document.scope,
        ...(migrated.strippedFrom.length
          ? { strippedLifetime: migrated.strippedFrom }
          : {}),
      };
    }
    return { value: fallback, scope: {} };
  } catch (error) {
    return {
      value: fallback,
      scope: {},
      error: `Room draft load failed; prior data was kept. ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

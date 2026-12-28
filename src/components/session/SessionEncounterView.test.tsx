import type { RoomScenePresentation } from '@/concepts/world-building/roomDraft';
import { resetDial, setDial } from '@/feel/dialStore';
import type { PortraitProviderProps } from '@/portraits';
import { create } from '@bufbuild/protobuf';
import { Code, ConnectError } from '@connectrpc/connect';
import {
  HairCustomizationSchema,
  StyleSelectionSchema,
  type HairCustomization,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/customization/v1alpha1/types_pb';
import {
  DiceThrowPlanSchema,
  type DiceThrowPlan,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/presentation/v1alpha1/service_pb';
import {
  GetKnowledgeResponseSchema,
  GetLootResponseSchema,
  GetViewResponseSchema,
  LootResponseSchema,
  PartySharing,
  VendorStockMode,
  WatchZoneSchema,
  type GetAtlasResponse,
  type GetKnowledgeResponse,
  type GetViewResponse,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import {
  AbilityRefSchema,
  AttackRefSchema,
  ClockKind,
  DamageType,
  DeathSaveContinuation,
  DeathSaveOutcome,
  DeathSaveProgressSchema,
  DeathSaveRefSchema,
  DeclarationSchema,
  DoorState,
  EffectParticipation,
  EffectState,
  FootprintOrigin,
  FootprintSchema,
  FootprintShape,
  GridKind,
  HexLayout,
  InteractOptionSchema,
  LifeState,
  MemberKind,
  Passage,
  PositionSchema,
  PropSightingSchema,
  ReactChoice,
  ReactionRefSchema,
  ShortfallReason,
  ShortfallSchema,
  Slot,
  SpellRefSchema,
  Standing,
  TargetCandidateSchema,
  TargetKind,
  Verb,
  type Declaration,
  type Participant,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  ActSchema,
  AttackOutcome,
  ClockMark,
  Family,
  PartyKind,
  Sense,
  StateKind,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { StreamRecordResponseSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/record_service_pb';
import { StreamEventsResponseSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/story_service_pb';
import {
  GameTableSchema,
  TableMoveOfferSchema,
  TableMoveSend,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import {
  CharacterDataSchema,
  FeatureViewSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha2/encounter/types_pb';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  Children,
  isValidElement,
  StrictMode,
  type ReactElement,
  type ReactNode,
} from 'react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { buildLocalWorldDieColliders } from './local-world-die/localWorldDieColliders';
import type { LocalWorldDieCommand } from './local-world-die/localWorldDieCommand';
import {
  LocalWorldDieLayer,
  type LocalWorldDieLayerProps,
} from './local-world-die/LocalWorldDieLayer';
import * as localWorldDiePreSimulation from './local-world-die/localWorldDiePreSimulation';
import {
  fingerprintLocalWorldDieColliders,
  type LocalWorldDiePlanTerminal,
} from './local-world-die/localWorldDiePreSimulation';
import { localWorldDieDraft } from './local-world-die/localWorldDiePublish';
import type { SessionCanvasProps } from './SessionCanvas';

// Keep the public-roster/provider seam real; rasterization is browser-tested.
vi.mock('@/portraits/PortraitCapture', () => ({ PortraitCapture: () => null }));
const portraitInputs = vi.hoisted(() => vi.fn());
vi.mock('@/portraits', async () => {
  const actual =
    await vi.importActual<typeof import('@/portraits')>('@/portraits');
  return {
    ...actual,
    PortraitProvider: (props: PortraitProviderProps) => {
      portraitInputs(props);
      return <actual.PortraitProvider {...props} />;
    },
  };
});

const hoisted = vi.hoisted(() => ({
  lastCanvasProps: { current: null as SessionCanvasProps | null },
  atlasResult: {
    atlas: null as unknown,
    loading: true,
    error: null as Error | null,
    refetch: vi.fn(),
    applyReveal: vi.fn(),
  },
  dungeonSceneHookFn: vi.fn(),
  dungeonSceneResult: {
    presentation: null as unknown,
    placedPropIds: new Set<string>() as ReadonlySet<string>,
    loading: false,
    error: null as string | null,
  },
  whereResult: {
    position: null as unknown,
    loading: true,
    error: null as Error | null,
    refetch: vi.fn(),
    applyReveal: vi.fn(),
  },
  getCharacterFn: vi.fn(),
  getCharacterHookFn: vi.fn(),
  characterResult: {
    data: null as {
      appearance?: { hair?: HairCustomization };
      knownCantrips?: string[];
      knownSpells?: string[];
    } | null,
    loading: false,
    error: null as Error | null,
    refetch: vi.fn(),
    applyReveal: vi.fn(),
  },
  moveFn: vi.fn(),
  listTablesFn: vi.fn(),
  tableMoveFn: vi.fn(),
  // The v1 stream RPCs, mocked only so a test can prove they are never
  // called (rpg-dnd5e-web#1305).
  streamEventsFn: vi.fn(),
  getStoryFn: vi.fn(),
  streamRecordFn: vi.fn(),
  getRecordFn: vi.fn(),
  streamActsFn: vi.fn(),
  getStatusFn: vi.fn(),
  getStoryActsFn: vi.fn(),
  streamDiceThrowsFn: vi.fn(),
  publishDiceThrowFn: vi.fn(),
  getViewFn: vi.fn(),
  getKnowledgeFn: vi.fn(),
  getRosterFn: vi.fn(),
  getDoorsFn: vi.fn(),
  openDoorFn: vi.fn(),
  closeDoorFn: vi.fn(),
  unlockFn: vi.fn(),
  searchFn: vi.fn(),
  getLootFn: vi.fn(),
  lootFn: vi.fn(),
  setDiscoverySharingFn: vi.fn(),
  discoverySharing: undefined as boolean | undefined,
  setSneakingFn: vi.fn(),
  sneaking: false,
  knowledgeWithoutView: false,
  interactFn: vi.fn(),
  tradeFn: vi.fn(),
  unpackFn: vi.fn(),
  affordFn: vi.fn(),
  turnFn: vi.fn(),
  attackFn: vi.fn(),
  reactFn: vi.fn(),
  activateFn: vi.fn(),
  castFn: vi.fn(),
  deathSaveFn: vi.fn(),
  endTurnFn: vi.fn(),
  getCharacterDataFn: vi.fn(),
  equipItemFn: vi.fn(),
  unequipItemFn: vi.fn(),
}));

vi.mock('./SessionCanvas', () => ({
  SessionCanvas: (props: SessionCanvasProps) => {
    hoisted.lastCanvasProps.current = props;
    return <div data-testid="session-canvas" />;
  },
}));

vi.mock('../../api/useSessionAtlas', () => ({
  useSessionAtlas: () => hoisted.atlasResult,
}));

vi.mock('./useDungeonScene', () => ({
  useDungeonScene: (key: string) => {
    hoisted.dungeonSceneHookFn(key);
    return hoisted.dungeonSceneResult;
  },
}));

vi.mock('../../api/useSessionWhere', () => ({
  useSessionWhere: () => hoisted.whereResult,
}));

// This imperative legacy source remains unused by the production session route.
vi.mock('../../api/characterHooks', () => ({
  useGetCharacter: () => ({ getCharacter: hoisted.getCharacterFn }),
}));

vi.mock('../../api/hooks', () => ({
  useGetCharacter: (characterId: string) => {
    hoisted.getCharacterHookFn(characterId);
    return hoisted.characterResult;
  },
}));

vi.mock('@/api/client', () => ({
  recordClient: {
    streamRecord: hoisted.streamRecordFn,
    getRecord: hoisted.getRecordFn,
  },
  storyClient: {
    streamEvents: hoisted.streamActsFn,
    getStory: hoisted.getStoryActsFn,
  },
  sessionPresentationClient: {
    streamDiceThrows: hoisted.streamDiceThrowsFn,
    publishDiceThrow: hoisted.publishDiceThrowFn,
  },
  sessionClient: {
    getStatus: hoisted.getStatusFn,
    move: hoisted.moveFn,
    listTables: hoisted.listTablesFn,
    tableMove: hoisted.tableMoveFn,
    streamEvents: hoisted.streamEventsFn,
    getStory: hoisted.getStoryFn,
    getKnowledge: hoisted.getKnowledgeFn,
    getWhere: async () => {
      await hoisted.whereResult.refetch();
      if (hoisted.whereResult.error) throw hoisted.whereResult.error;
      return { position: hoisted.whereResult.position };
    },
    getView: async (...args: unknown[]) => {
      const view = await hoisted.getViewFn(...args);
      const doors = await hoisted.getDoorsFn(...args);
      return create(GetViewResponseSchema, {
        sneaking: hoisted.sneaking,
        ...view,
        doors:
          view.doors ??
          (doors?.doors ?? []).map((door: object) => ({
            door,
            currentVia: ['sight'],
            status: 'current',
          })),
      });
    },
    getRoster: hoisted.getRosterFn,
    getDoors: hoisted.getDoorsFn,
    openDoor: hoisted.openDoorFn,
    closeDoor: hoisted.closeDoorFn,
    unlock: hoisted.unlockFn,
    search: hoisted.searchFn,
    getLoot: hoisted.getLootFn,
    loot: hoisted.lootFn,
    setDiscoverySharing: hoisted.setDiscoverySharingFn,
    setSneaking: hoisted.setSneakingFn,
    interact: hoisted.interactFn,
    trade: hoisted.tradeFn,
    unpack: hoisted.unpackFn,
    afford: hoisted.affordFn,
    turn: hoisted.turnFn,
    attack: hoisted.attackFn,
    react: hoisted.reactFn,
    activate: hoisted.activateFn,
    cast: hoisted.castFn,
    deathSave: hoisted.deathSaveFn,
    endTurn: hoisted.endTurnFn,
  },
  characterV2Client: {
    getCharacterData: hoisted.getCharacterDataFn,
    equipItem: hoisted.equipItemFn,
    unequipItem: hoisted.unequipItemFn,
  },
}));

import type { LiveThrow } from '@/playback/liveDice';
import { GameView } from '../game/GameView';
import { LiveDiceDrawer } from '../ui/dice/LiveDiceDrawer';
import windowWire from './combat-experience/attackWindow.recorded.json';
import { SessionEncounterView } from './SessionEncounterView';

function pointyAtlas(overrides: Record<string, unknown> = {}) {
  return {
    grid: GridKind.HEX,
    layout: HexLayout.POINTY_TOP,
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
    boundaries: [],
    doorways: [],
    props: [],
    regions: [],
    ...overrides,
  };
}

/** The authored room `useDungeonScene` reads out of the file the
 * session's dungeon key names. */
function authoredRoom(): RoomScenePresentation {
  return {
    coordinateFrame: {
      horizontalPlane: 'world-xz',
      verticalAxis: 'world-y-up',
      distanceUnit: 'world-scene-unit',
      hexRadius: 1,
      footprintFrame: 'owner-local-xz',
    },
    // No stored workspace (rpg-project#725 R3): an unpainted room; the grid
    // is derived from the content.
    room: {
      implicitRegionId: 'room-1-region',
      regions: [],
      propDeclarations: {},
      arrangementDeclarations: {},
      monsterDeclarations: [],
    },
    scene: {
      version: 1,
      id: 'scene-1',
      name: 'Workshop',
      items: [
        {
          id: 'table',
          kind: 'prop',
          assetRef: 'dnd5e:props:torture-table',
          label: 'Table',
          transform: { x: -2.25, y: 0, z: 1.3, rotationY: 0.37 },
          heightScale: 1.5,
          parentId: 'furniture',
        },
        {
          id: 'candles',
          kind: 'prop',
          assetRef: 'dnd5e:props:candles',
          label: 'Candles',
          transform: { x: -2.1, y: 1.2, z: 1.25, rotationY: 0.37 },
          supportId: 'table',
          pointLight: {
            enabled: true,
            offset: { x: 0, y: 0.5, z: 0 },
            color: '#ff9d52',
            intensity: 1.1,
            range: 2.6,
          },
        },
      ],
      groups: [
        {
          id: 'furniture',
          kind: 'group',
          label: 'Furniture',
          transform: { x: -2.175, y: 0.6, z: 1.275, rotationY: 0.37 },
        },
      ],
    },
  };
}

function privateCharacterData(overrides: Record<string, unknown> = {}) {
  return {
    classRef: { module: 'dnd5e', type: 'class', id: 'fighter' },
    raceRef: { module: 'dnd5e', type: 'race', id: 'human' },
    playerId: 'player-1',
    equipped: {},
    inventory: [],
    slots: [],
    armorClassDetail: { total: 16, note: 'chain shirt + shield' },
    mainHandDamage: '1d8 slashing',
    level: 3,
    hitPoints: { current: 24, max: 28, temp: 0 },
    baseSpeedFeet: 30,
    features: [],
    conditions: [],
    resources: [],
    wallet: { copper: 4523 },
    ...overrides,
  };
}

function participant(
  member: string,
  overrides: Partial<Participant> = {}
): Participant {
  return {
    member,
    name: member === 'char-1' ? 'Aldric' : 'Skeleton',
    kind: member.startsWith('char-') ? MemberKind.PLAYER : MemberKind.MONSTER,
    standing: Standing.UP,
    active: false,
    ...overrides,
  } as Participant;
}

type DeclarationOverrides = Partial<
  Omit<Declaration, '$typeName' | '$unknown'>
>;

function attackDeclaration(overrides: DeclarationOverrides = {}): Declaration {
  return create(DeclarationSchema, {
    id: 'v1.attack.longsword',
    verb: Verb.ATTACK,
    slot: Slot.ACTION,
    available: true,
    attack: create(AttackRefSchema, {
      ref: 'dnd5e:weapons:longsword',
      name: 'Longsword',
      damageType: DamageType.SLASHING,
    }),
    targetKind: TargetKind.MEMBER,
    candidates: [
      create(TargetCandidateSchema, {
        member: 'skeleton-1',
        available: true,
      }),
    ],
    ...overrides,
  });
}

function moveDeclaration(id = 'v1.move'): Declaration {
  return create(DeclarationSchema, {
    id,
    verb: Verb.MOVE,
    slot: Slot.NONE,
    available: true,
    targetKind: TargetKind.PATH,
    candidates: [],
    remaining: 30,
  });
}

function endTurnDeclaration(id = 'v1.end'): Declaration {
  return create(DeclarationSchema, {
    id,
    verb: Verb.END_TURN,
    slot: Slot.NONE,
    available: true,
    targetKind: TargetKind.NONE,
    candidates: [],
  });
}

/**
 * Thunderwave: a cast the caster AIMS. No candidates, and still not an area
 * cast — the cube's direction is the one thing the player has left to say.
 */
function cellCastDeclaration(id = 'v1.cast.thunderwave'): Declaration {
  return create(DeclarationSchema, {
    id,
    verb: Verb.CAST,
    slot: Slot.ACTION,
    available: true,
    targetKind: TargetKind.CELL,
    candidates: [],
    spell: create(SpellRefSchema, {
      ref: 'dnd5e:spells:thunderwave',
      name: 'Thunderwave',
    }),
    footprint: create(FootprintSchema, {
      shape: FootprintShape.BOX,
      sizeFeet: 15,
      origin: FootprintOrigin.CASTER_EDGE,
    }),
  });
}

function deathSaveDeclaration(id = 'selector.death-save'): Declaration {
  return create(DeclarationSchema, {
    id,
    verb: Verb.DEATH_SAVE,
    slot: Slot.NONE,
    available: true,
    targetKind: TargetKind.NONE,
    candidates: [],
    deathSave: create(DeathSaveRefSchema, { name: 'Death Save' }),
  });
}

function readyDyingTurn() {
  readyTurn([deathSaveDeclaration(), endTurnDeclaration()]);
  hoisted.turnFn.mockResolvedValue({
    clock: ClockKind.TURN,
    active: 'char-1',
    round: 2,
    order: ['char-1', 'skeleton-1'],
    participants: [
      participant('char-1', {
        active: true,
        standing: Standing.DOWNED,
        lifeState: LifeState.DYING,
        deathSaves: create(DeathSaveProgressSchema, {
          successes: 1,
          failures: 2,
          successesNeeded: 2,
          failuresRemaining: 1,
        }),
      }),
      participant('skeleton-1'),
    ],
  });
}

function fakeStream<T>(events: T[]) {
  return {
    [Symbol.asyncIterator]: async function* () {
      for (const entry of events) yield entry;
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function deferredDiceStream(planCount = 1) {
  const gates = Array.from({ length: planCount }, () =>
    deferred<DiceThrowPlan>()
  );
  let publishIndex = 0;
  return {
    stream: {
      [Symbol.asyncIterator]: async function* () {
        for (const gate of gates) yield await gate.promise;
      },
    },
    publish: (plan: DiceThrowPlan) => {
      gates[publishIndex++]?.resolve(plan);
    },
  };
}

function currentLocalWorldDieLayer(): ReactElement<LocalWorldDieLayerProps> | null {
  const find = (
    node: ReactNode
  ): ReactElement<LocalWorldDieLayerProps> | null => {
    if (!isValidElement<{ children?: ReactNode }>(node)) return null;
    if (node.type === LocalWorldDieLayer)
      return node as ReactElement<LocalWorldDieLayerProps>;
    for (const child of Children.toArray(node.props.children)) {
      const found = find(child);
      if (found) return found;
    }
    return null;
  };
  return find(hoisted.lastCanvasProps.current?.presentationLayer);
}

function currentLocalWorldDieCommand(): LocalWorldDieCommand | undefined {
  const layer = currentLocalWorldDieLayer();
  return isValidElement<{ command: LocalWorldDieCommand }>(layer)
    ? layer.props.command
    : undefined;
}

// recordStream yields record messages, then stays open until aborted — the
// shape of a live StreamRecord.
function recordStream(messages: unknown[], signal?: AbortSignal) {
  return {
    [Symbol.asyncIterator]: async function* () {
      for (const message of messages) yield message;
      await new Promise<void>((resolve) => {
        if (!signal || signal.aborted) return resolve();
        signal.addEventListener('abort', () => resolve());
      });
    },
  };
}

function actStream() {
  const queue: unknown[] = [];
  let wake: (() => void) | null = null;
  return {
    impl: (_req: unknown, options?: { signal?: AbortSignal }) => ({
      [Symbol.asyncIterator]: async function* () {
        const signal = options?.signal;
        for (;;) {
          while (queue.length > 0) yield queue.shift();
          if (signal?.aborted) return;
          await new Promise<void>((resolve) => {
            wake = resolve;
            signal?.addEventListener('abort', () => resolve(), { once: true });
          });
          if (signal?.aborted) return;
        }
      },
    }),
    // As the server does: the last act of each same-id run in a push carries
    // run_end, so the feed closes the run there.
    push: (...acts: Act[]) => {
      acts.forEach((a, i) => {
        const runEnd = acts[i + 1]?.id !== a.id;
        queue.push(
          create(StreamEventsResponseSchema, {
            item: { case: 'act', value: create(ActSchema, { ...a, runEnd }) },
          })
        );
      });
      const w = wake;
      wake = null;
      w?.();
    },
  };
}

/** Installs a fresh act stream for the view about to render. */
function liveActs() {
  const stream = actStream();
  hoisted.streamActsFn.mockImplementation(stream.impl);
  return stream;
}

/** Acts held until `release`. */
function deferredActs(acts: Act[]) {
  const stream = liveActs();
  return { release: () => stream.push(...acts) };
}

/** A death save act; numbers as a v1 DeathSaveResponse would state them. */
function deathSaveAct(
  by: string,
  fields: {
    roll: number;
    successes: number;
    failures: number;
    successesNeeded: number;
    failuresRemaining: number;
    successesAdded?: number;
    presentationId: string;
  }
): Act {
  return makeAct(
    Family.ACT,
    {
      case: 'deathSave',
      value: {
        by: memberParty(by),
        roll: { dice: [fields.roll], total: fields.roll },
        outcome: 'success',
        successesAdded: fields.successesAdded ?? 1,
        successes: fields.successes,
        failures: fields.failures,
        successesNeeded: fields.successesNeeded,
        failuresRemaining: fields.failuresRemaining,
        continuation: 'end_turn',
        presentationId: fields.presentationId,
      },
    } as Act['body'],
    undefined,
    'death_save'
  );
}

/** A swing as the act stream carries it. */
function swingAct(fields: {
  by: string;
  to: string;
  roll: number;
  total: number;
  against: number;
  hit: boolean;
  damage: number;
  presentationId: string;
  attack?: { ref: string; name: string };
}): Act {
  return makeAct(
    Family.ACT,
    {
      case: 'attack',
      value: {
        by: memberParty(fields.by),
        to: memberParty(fields.to),
        outcome: fields.hit ? AttackOutcome.HIT : AttackOutcome.MISS,
        roll: {
          dice: [fields.roll],
          total: fields.total,
          against: fields.against,
          beaten: fields.hit,
        },
        damage: fields.damage,
        presentationId: fields.presentationId,
        attack: fields.attack,
      },
    } as Act['body'],
    undefined,
    'attack'
  );
}

let nextActId = 1;
function actId(): string {
  return `id-${String(nextActId++).padStart(6, '0')}`;
}

const memberParty = (id: string) => ({ kind: PartyKind.MEMBER, id });

function makeAct(
  family: Family,
  body: Act['body'],
  id: string = actId(),
  verb = ''
): Act {
  return create(ActSchema, {
    session: 'enc-1',
    id,
    act: verb ? `${verb}:${id}` : '',
    verb,
    family,
    body,
  });
}

function clockAct(
  mark: ClockMark,
  extra: Record<string, unknown> = {},
  id?: string
): Act {
  return makeAct(
    Family.CLOCK,
    { case: 'clock', value: { mark, ...extra } } as Act['body'],
    id
  );
}

function walkAct(mover: string, cells: { x: number; y: number }[]): Act {
  return makeAct(
    Family.ACT,
    {
      case: 'walk',
      value: {
        mover: memberParty(mover),
        path: cells.map((cell) => ({ cell })),
      },
    } as Act['body'],
    undefined,
    'move'
  );
}

function stateAct(change: StateKind, party: string): Act {
  return makeAct(Family.STATE, {
    case: 'state',
    value: { change, party: memberParty(party) },
  } as Act['body']);
}

function readyScene() {
  hoisted.atlasResult.atlas = pointyAtlas();
  hoisted.atlasResult.loading = false;
  hoisted.whereResult.position = { x: 0, y: 0 };
  hoisted.whereResult.loading = false;
}

function postRollWindowDeclaration(): Declaration {
  return create(DeclarationSchema, {
    id: 'selector.postroll.1',
    verb: Verb.REACT,
    slot: Slot.NONE,
    available: true,
    targetKind: TargetKind.NONE,
    reaction: create(ReactionRefSchema, {
      ref: 'dnd5e:conditions:inspired',
      name: 'Bardic Inspiration',
    }),
  });
}

function readyTurn(
  declarations: Declaration[] = [
    attackDeclaration(),
    moveDeclaration(),
    endTurnDeclaration(),
  ]
) {
  readyScene();
  hoisted.turnFn.mockResolvedValue({
    clock: ClockKind.TURN,
    active: 'char-1',
    round: 2,
    order: ['char-1', 'skeleton-1'],
    participants: [
      participant('char-1', { active: true }),
      participant('skeleton-1'),
    ],
  });
  hoisted.affordFn.mockResolvedValue({
    clock: ClockKind.TURN,
    declarations,
  });
}

function renderView(
  overrides: Partial<React.ComponentProps<typeof SessionEncounterView>> = {}
) {
  return render(
    <SessionEncounterView
      sessionId="enc-1"
      characterId="char-1"
      playerId="player-1"
      onBack={() => {}}
      {...overrides}
    />
  );
}

beforeEach(() => {
  nextActId = 1;
  hoisted.lastCanvasProps.current = null;
  Object.assign(hoisted.characterResult, {
    data: null,
    loading: false,
    error: null,
  });
  hoisted.characterResult.refetch.mockReset();
  Object.assign(hoisted.atlasResult, {
    atlas: null,
    loading: true,
    error: null,
  });
  hoisted.atlasResult.refetch.mockReset();
  Object.assign(hoisted.dungeonSceneResult, {
    presentation: null,
    placedPropIds: new Set<string>(),
    loading: false,
    error: null,
  });
  Object.assign(hoisted.whereResult, {
    position: null,
    loading: true,
    error: null,
  });
  hoisted.whereResult.refetch.mockReset();

  for (const mock of [
    hoisted.getCharacterFn,
    hoisted.getCharacterHookFn,
    hoisted.moveFn,
    hoisted.listTablesFn,
    hoisted.tableMoveFn,
    hoisted.streamDiceThrowsFn,
    hoisted.publishDiceThrowFn,
    hoisted.getViewFn,
    hoisted.getKnowledgeFn,
    hoisted.dungeonSceneHookFn,
    hoisted.getRosterFn,
    hoisted.getDoorsFn,
    hoisted.openDoorFn,
    hoisted.closeDoorFn,
    hoisted.unlockFn,
    hoisted.getLootFn,
    hoisted.lootFn,
    hoisted.affordFn,
    hoisted.turnFn,
    hoisted.attackFn,
    hoisted.activateFn,
    hoisted.castFn,
    hoisted.deathSaveFn,
    hoisted.endTurnFn,
    hoisted.getCharacterDataFn,
    hoisted.equipItemFn,
    hoisted.unequipItemFn,
  ]) {
    mock.mockReset();
  }

  hoisted.streamRecordFn.mockReset();
  hoisted.streamRecordFn.mockImplementation(
    (_req: unknown, options?: { signal?: AbortSignal }) =>
      recordStream([], options?.signal)
  );
  hoisted.getRecordFn.mockReset();
  hoisted.getRecordFn.mockResolvedValue({ events: [], restarted: false });
  // The act stream (rpg-project#630) holds open and pages nothing by default;
  // a test that drives the funnel scripts its own acts (see `actStream`).
  hoisted.streamActsFn.mockReset();
  hoisted.streamActsFn.mockImplementation(
    (_req: unknown, options?: { signal?: AbortSignal }) =>
      recordStream([], options?.signal)
  );
  hoisted.getStoryActsFn.mockReset();
  hoisted.getStoryActsFn.mockResolvedValue({
    acts: [],
    more: false,
    restarted: false,
  });
  hoisted.streamDiceThrowsFn.mockReturnValue(fakeStream([]));
  hoisted.getViewFn.mockResolvedValue({ sightings: [] });
  hoisted.getRosterFn.mockResolvedValue({
    members: [
      {
        id: 'char-1',
        kind: MemberKind.PLAYER,
        name: 'Aldric',
        classRef: 'fighter',
        raceRef: 'human',
        monsterRef: '',
      },
      {
        id: 'skeleton-1',
        kind: MemberKind.MONSTER,
        name: 'Skeleton',
        classRef: '',
        raceRef: '',
        monsterRef: 'dnd5e:monsters:skeleton',
      },
    ],
  });
  hoisted.getDoorsFn.mockResolvedValue({ doors: [] });
  hoisted.discoverySharing = undefined;
  hoisted.sneaking = false;
  hoisted.knowledgeWithoutView = false;
  hoisted.setSneakingFn.mockReset();
  hoisted.setSneakingFn.mockImplementation(
    async (input: { sneaking: boolean }) => {
      hoisted.sneaking = input.sneaking;
      return { sneaking: input.sneaking };
    }
  );
  hoisted.setDiscoverySharingFn.mockReset();
  hoisted.setDiscoverySharingFn.mockImplementation(
    async (input: { sharing: boolean }) => {
      hoisted.discoverySharing = input.sharing;
      return { sharing: input.sharing };
    }
  );
  // Supply the coherent snapshot from the existing fixture values. Exercise
  // the real knowledge hook rather than mocking its queue or event reducer.
  hoisted.getKnowledgeFn.mockImplementation(async (...args: unknown[]) => {
    await hoisted.atlasResult.refetch();
    if (hoisted.atlasResult.loading || hoisted.whereResult.loading)
      return new Promise(() => {});
    if (hoisted.atlasResult.error) throw hoisted.atlasResult.error;
    if (hoisted.whereResult.error) throw hoisted.whereResult.error;
    const roster = await hoisted.getRosterFn(...args);
    const doors = await hoisted.getDoorsFn(...args);
    return create(GetKnowledgeResponseSchema, {
      discoverySharing: hoisted.discoverySharing,
      atlas: hoisted.atlasResult.atlas as GetAtlasResponse,
      where: {
        position: hoisted.whereResult.position as { x: number; y: number },
      },
      roster,
      seq: 0n,
      view: hoisted.knowledgeWithoutView
        ? undefined
        : {
            sneaking: hoisted.sneaking,
            doors: (doors?.doors ?? []).map((door: object) => ({
              door,
              currentVia: ['sight'],
              status: 'current',
            })),
          },
    });
  });
  hoisted.affordFn.mockResolvedValue({
    clock: ClockKind.WORLD,
    declarations: [],
  });
  hoisted.turnFn.mockResolvedValue({
    clock: ClockKind.WORLD,
    active: '',
    round: 0,
    order: [],
    participants: [],
  });
  hoisted.getCharacterDataFn.mockResolvedValue({
    character: privateCharacterData(),
  });
});

describe('SessionEncounterView production combat integration', () => {
  it('joins responsive desktop categories, map picks and explicit CAST confirmation without remounting the map', async () => {
    let resizeEncounter: ((width: number, height: number) => void) | undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: ResizeObserverCallback) {}
        observe(target: HTMLElement) {
          if (target.dataset.testid !== 'session-encounter-content') return;
          resizeEncounter = (width, height) =>
            this.callback(
              [
                {
                  target,
                  contentRect: { width, height },
                } as unknown as ResizeObserverEntry,
              ],
              this as unknown as ResizeObserver
            );
          resizeEncounter(1280, 900);
        }
        disconnect() {}
      }
    );
    try {
      const spell = create(DeclarationSchema, {
        id: 'live-cast',
        information: {
          description: 'Provider explanation of this cast.',
          details: [{ label: 'Provider base fact', value: 'Verbatim fact' }],
        },
        // Contract-shape regression: multi-member plus provider-authored options.
        options: [
          {
            id: 'first',
            label: 'First mode',
            description: 'First provider mode explanation.',
          },
          {
            id: 'second',
            label: 'Second mode',
            description: 'Second provider mode explanation.',
          },
        ],
        verb: Verb.CAST,
        slot: Slot.ACTION,
        targetKind: TargetKind.MEMBER,
        available: true,
        minTargets: 1,
        maxTargets: 2,
        spell: { ref: 'dnd5e:spells:bless', name: 'Bless' },
        effects: [
          {
            id: 'provided-effect',
            name: 'Provider actor effect',
            description: 'Provider effect description.',
            state: EffectState.DEPENDS,
            participation: EffectParticipation.CONTRIBUTES_NOW,
            reason: 'Depends on target.',
          },
        ],
        candidates: ['char-1', 'skeleton-1'].map((member) => ({
          member,
          available: true,
          effects: [
            {
              id: 'provided-effect',
              state: EffectState.APPLIES,
              reason: `Provider answer for ${member}.`,
            },
          ],
          heldEffects: [
            {
              id: `held-${member}`,
              name: 'Provider target-held effect',
              description: 'Observed provider effect.',
              state: EffectState.APPLIES,
              participation: EffectParticipation.CONTRIBUTES_NOW,
              reason: 'Observed target answer.',
            },
          ],
        })),
      });
      readyTurn([spell, endTurnDeclaration()]);
      hoisted.characterResult.data = {
        knownSpells: ['dnd5e:spells:bless'],
        knownCantrips: [],
      };
      hoisted.castFn.mockResolvedValue({ caught: [], wardedTargets: [] });
      const view = renderView();
      await waitFor(() =>
        expect(screen.queryByTestId('desktop-action-surface')).not.toBeNull()
      );
      const canvas = screen.getByTestId('session-canvas');
      expect(
        screen.getByRole('button', { name: 'Just happened' })
      ).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Edit bar' })).toBeNull();
      expect(screen.getByText('Leveled spells')).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Items' })).toBeNull();
      fireEvent.focus(screen.getByRole('button', { name: 'Bless' }));
      expect(screen.getByRole('tooltip').textContent).toContain(
        'Provider explanation of this cast.'
      );
      expect(screen.getByRole('tooltip').textContent).toContain(
        'Verbatim fact'
      );
      expect(hoisted.castFn).not.toHaveBeenCalled();
      expect(screen.queryByTestId('cast-options')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Bless' }));
      expect(screen.getByText('First provider mode explanation.')).toBeTruthy();
      expect(
        screen
          .getByRole('button', { name: 'First mode' })
          .getAttribute('aria-description')
      ).toBe('First provider mode explanation.');
      expect(hoisted.castFn).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'First mode' }));
      act(() => hoisted.lastCanvasProps.current?.onHoverEntity?.('skeleton-1'));
      expect(screen.getByRole('tooltip').textContent).toContain(
        'Provider answer for skeleton-1.'
      );
      expect(screen.getByRole('tooltip').textContent).toContain(
        'Provider target-held effect'
      );
      expect(screen.getByRole('tooltip').getAttribute('data-preview')).toBe(
        'true'
      );
      expect(hoisted.lastCanvasProps.current?.selectedTargets).toEqual([]);
      expect(hoisted.castFn).not.toHaveBeenCalled();
      expect(screen.getByTestId('session-canvas')).toBe(canvas);
      act(() => hoisted.lastCanvasProps.current?.onHoverEntity?.('char-1'));
      expect(screen.getByRole('tooltip').textContent).toContain(
        'Provider answer for char-1.'
      );
      expect(screen.getByRole('tooltip').textContent).not.toContain(
        'Provider answer for skeleton-1.'
      );
      expect(hoisted.castFn).not.toHaveBeenCalled();
      act(() => {
        hoisted.lastCanvasProps.current?.onEntityClick?.('char-1');
      });
      act(() => {
        hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
      });
      expect(hoisted.lastCanvasProps.current?.selectedTargets).toEqual([
        'char-1',
        'skeleton-1',
      ]);
      act(() => {
        hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
      });
      expect(hoisted.lastCanvasProps.current?.selectedTargets).toEqual([
        'char-1',
      ]);
      expect(hoisted.castFn).not.toHaveBeenCalled();
      fireEvent.change(screen.getByRole('combobox', { name: 'Hotbar rows' }), {
        target: { value: '4' },
      });
      act(() => resizeEncounter!(393, 844));
      expect(screen.queryByTestId('desktop-action-surface')).toBeNull();
      expect(hoisted.lastCanvasProps.current?.selectedTargets).toBeUndefined();
      expect(screen.getByTestId('session-canvas')).toBe(canvas);
      act(() => resizeEncounter!(1280, 900));
      expect(
        (
          screen.getByRole('combobox', {
            name: 'Hotbar rows',
          }) as HTMLSelectElement
        ).value
      ).toBe('4');
      expect(hoisted.lastCanvasProps.current?.selectedTargets).toBeUndefined();
      fireEvent.click(screen.getByRole('button', { name: 'Bless' }));
      fireEvent.click(screen.getByRole('button', { name: 'First mode' }));
      act(() => {
        hoisted.lastCanvasProps.current?.onEntityClick?.('char-1');
      });
      fireEvent.click(screen.getByRole('button', { name: 'Bless' }));
      expect(hoisted.lastCanvasProps.current?.selectedTargets).toEqual([
        'char-1',
      ]);
      fireEvent.click(screen.getByRole('button', { name: 'Change choice' }));
      expect(screen.getByTestId('cast-options')).toBeTruthy();
      expect(hoisted.lastCanvasProps.current?.selectedTargets).toBeUndefined();
      expect(hoisted.castFn).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Second mode' }));
      act(() => hoisted.lastCanvasProps.current?.onEntityClick?.('char-1'));
      fireEvent.click(
        screen.getByRole('button', { name: 'Cast Bless · Second mode' })
      );
      await waitFor(() => expect(hoisted.castFn).toHaveBeenCalledTimes(1));
      expect(hoisted.castFn.mock.calls[0]?.[0]).toMatchObject({
        session: 'enc-1',
        member: 'char-1',
        declarationId: 'live-cast',
        targets: ['char-1'],
        option: 'second',
      });
      expect(screen.getByTestId('session-canvas')).toBe(canvas);
      view.unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not use the dungeon key to fetch authoring YAML during gameplay', async () => {
    readyScene();
    hoisted.atlasResult.atlas = pointyAtlas({ dungeonKey: 'authored-dungeon' });
    renderView();
    await screen.findByTestId('session-canvas');
    expect(hoisted.dungeonSceneHookFn).toHaveBeenCalledWith('');
    expect(
      hoisted.dungeonSceneHookFn.mock.calls.every(([key]) => key === '')
    ).toBe(true);
  });

  it('draws the session atlas’s supplied structural layout from the real knowledge hook, with no builder fetch', async () => {
    // The wall/door records arrive on the SESSION atlas (canonical feet) and
    // reach the real scene builder through the real `useSessionKnowledge`
    // hook — never a GetDungeon/authoring read. The numeric witness applies:
    // canonical 10k draws as 10 scene units at HEX_SIZE 1.
    const K = 5 / Math.sqrt(3);
    readyScene();
    hoisted.atlasResult.atlas = pointyAtlas({
      dungeonKey: 'authored-dungeon',
      structuralWalls: [
        {
          id: 'w',
          ref: 'dnd5e:env:dark-fortress:45_wall_01',
          from: { x: 0, y: 0 },
          to: { x: 10 * K, y: 0 },
          height: 3 * K,
          thickness: 0.3 * K,
          elevation: 0,
          openings: [{ id: 'cut', position: 7 * K, width: 2 * K }],
        },
      ],
      structuralDoors: [
        {
          id: 'dungeon/gate',
          ref: 'dnd5e:env:dark-fortress:wall_door_double_01',
          from: { x: 6 * K, y: 0 },
          to: { x: 8 * K, y: 0 },
          height: 3 * K,
          thickness: 0.3 * K,
          elevation: 0,
        },
      ],
    });
    renderView();
    await screen.findByTestId('session-canvas');
    const scene = hoisted.lastCanvasProps.current?.scene;
    expect(scene?.structuralWalls).toHaveLength(1);
    expect(scene?.structuralWalls?.[0]!.surface.line.end.x).toBeCloseTo(10, 8);
    expect(
      scene?.structuralWalls?.[0]!.surface.openings[0]!.position
    ).toBeCloseTo(7, 8);
    expect(scene?.structuralDoors?.[0]!.id).toBe('dungeon/gate');
    expect(scene?.structuralDoors?.[0]!.pose.point.x).toBeCloseTo(7, 8);
    expect(hoisted.dungeonSceneHookFn).toHaveBeenCalledWith('');
  });
  it('refuses a malformed structural snapshot before drawing a partial world', async () => {
    readyScene();
    hoisted.atlasResult.atlas = pointyAtlas({
      structuralWalls: [{ id: 'broken', ref: 'content:wall' }],
    });
    renderView();
    await screen.findByRole('heading', { name: "Couldn't load the session" });
    expect(screen.getByText(/wall broken.from/)).toBeTruthy();
    expect(screen.queryByTestId('session-canvas')).toBeNull();
    expect(hoisted.dungeonSceneHookFn).toHaveBeenCalledWith('');
  });

  it('shows a clear error when no character is bound', () => {
    renderView({ characterId: undefined });
    screen.getByText(/no character selected/i);
    expect(screen.queryByTestId('session-canvas')).toBeNull();
  });

  it('keeps loading only until the public atlas and position land', () => {
    renderView();
    screen.getByText(/loading the tomb/i);
  });

  it('keeps overflow measurement attached across unrelated parent renders', async () => {
    readyTurn();
    const view = renderView();
    await screen.findByRole('group', { name: 'Quick actions' });
    await screen.findByRole('button', { name: 'Equipment' });
    const listen = vi.spyOn(window, 'addEventListener');
    try {
      for (let i = 0; i < 2; i++) {
        view.rerender(
          <SessionEncounterView
            sessionId="enc-1"
            characterId="char-1"
            playerId="player-1"
            onBack={() => {}}
          />
        );
      }
      expect(
        listen.mock.calls.filter(([event]) => event === 'resize')
      ).toHaveLength(0);
    } finally {
      listen.mockRestore();
    }
  });

  it('organizes live declarations without turning fixture spell hints into rules', async () => {
    hoisted.characterResult.data = {
      knownCantrips: [],
      knownSpells: ['dnd5e:spells:thunderwave', 'cantrip-looking-ref'],
    };
    const spell = cellCastDeclaration('opaque.cast.1');
    const otherSpell = create(DeclarationSchema, {
      ...cellCastDeclaration('opaque.cast.2'),
      spell: create(SpellRefSchema, {
        ref: 'cantrip-looking-ref',
        name: 'Free-looking spell',
      }),
    });
    readyTurn([
      attackDeclaration(),
      moveDeclaration(),
      spell,
      otherSpell,
      endTurnDeclaration(),
    ]);
    renderView();
    const quick = await screen.findByRole('group', { name: 'Quick actions' });
    expect(
      within(quick).getByRole('button', { name: /longsword/i })
    ).toBeTruthy();
    expect(within(quick).getByRole('button', { name: /move/i })).toBeTruthy();
    expect(
      within(quick).queryByRole('button', { name: /thunderwave|free-looking/i })
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Spells 2/ }));
    const spells = screen.getByRole('group', { name: 'Spells offers' });
    fireEvent.click(
      within(spells).getByRole('button', { name: /thunderwave/i })
    );
    expect(screen.getByText('Pick a cell to aim toward')).toBeTruthy();
    expect(hoisted.castFn).not.toHaveBeenCalled();
    await act(async () =>
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 })
    );
    expect(hoisted.castFn).toHaveBeenCalledWith(
      expect.objectContaining({
        declarationId: 'opaque.cast.1',
        cell: { x: 1, y: 0 },
      })
    );
  });

  it('keeps owned cantrips and features visible when their current offers are unavailable', async () => {
    hoisted.characterResult.data = {
      knownCantrips: ['dnd5e:spells:vicious-mockery'],
      knownSpells: [],
    };
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({
        features: [
          create(FeatureViewSchema, {
            name: 'Bardic Inspiration',
            ref: {
              module: 'dnd5e',
              type: 'features',
              id: 'bardic_inspiration',
            },
          }),
        ],
      }),
    });
    readyTurn([
      attackDeclaration(),
      moveDeclaration(),
      endTurnDeclaration(),
      create(DeclarationSchema, {
        id: 'cantrip',
        verb: Verb.CAST,
        spell: { ref: 'dnd5e:spells:vicious-mockery', name: 'Vicious Mockery' },
        available: false,
        why: { text: 'no target in reach' },
      }),
      create(DeclarationSchema, {
        id: 'inspiration',
        verb: Verb.ACTIVATE,
        ability: {
          ref: 'dnd5e:features:bardic_inspiration',
          name: 'Bardic Inspiration',
        },
        available: false,
        why: { text: 'no ally within reach' },
      }),
    ]);
    renderView();
    const quick = await screen.findByRole('group', { name: 'Quick actions' });
    expect(
      within(quick)
        .getByRole('button', { name: /Vicious Mockery/ })
        .hasAttribute('disabled')
    ).toBe(true);
    const inspiration = within(quick).getByRole('button', {
      name: /Bardic Inspiration/,
    });
    expect(inspiration.hasAttribute('disabled')).toBe(true);
    expect(inspiration.getAttribute('aria-label')).toContain(
      'no ally within reach'
    );
    expect(hoisted.castFn).not.toHaveBeenCalled();
  });

  it('enables the accepted touch camera and centers without losing a live armed attack', async () => {
    readyTurn();
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /longsword/i }));
    const before = hoisted.lastCanvasProps.current?.focusRequest ?? 0;
    fireEvent.click(screen.getByRole('button', { name: 'Center on me' }));
    expect(hoisted.lastCanvasProps.current).toMatchObject({
      touchPanEnabled: true,
      touchPinchEnabled: true,
      touchRotateEnabled: true,
      focusRequest: before + 1,
      attackableTargets: ['skeleton-1'],
    });
    expect(hoisted.attackFn).not.toHaveBeenCalled();
    expect(hoisted.moveFn).not.toHaveBeenCalled();
    await act(async () =>
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1')
    );
    expect(hoisted.attackFn).toHaveBeenCalledWith(
      expect.objectContaining({
        declarationId: 'v1.attack.longsword',
        target: 'skeleton-1',
      })
    );
  });

  it('keeps navigation in the HUD and opens the real equipment surface', async () => {
    readyTurn();
    const onBack = vi.fn();
    renderView({ onBack });
    const navigation = await screen.findByRole('navigation', {
      name: 'Session navigation',
    });
    fireEvent.click(await screen.findByRole('button', { name: /^Equipment$/ }));
    const equipment = await screen.findByRole('region', {
      name: /^Equipment —/,
    });
    expect(within(equipment).getByText(/1d8 slashing/)).toBeTruthy();
    fireEvent.click(within(navigation).getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(hoisted.equipItemFn).not.toHaveBeenCalled();
  });

  it('explicitly opts the production portal into the fill-parent combat layout', async () => {
    readyScene();
    renderView();

    const shell = await screen.findByTestId('combat-experience-shell');
    expect(shell.parentElement?.dataset.layout).toBe('fill-parent');
    expect(shell.parentElement?.className).toContain(
      'combatExperienceFillParent'
    );
  });

  it('keeps map and declarations usable through an initial private failure and retries only the explicit dock status', async () => {
    readyTurn();
    hoisted.getCharacterDataFn
      .mockRejectedValueOnce(new Error('private status unavailable'))
      .mockResolvedValueOnce({ character: privateCharacterData() });
    hoisted.attackFn.mockReturnValue(new Promise(() => {}));
    renderView();

    await waitFor(() => screen.getByTestId('session-canvas'));
    await screen.findByText('Private status unavailable');
    expect(screen.queryByText('24/28')).toBeNull();
    expect(screen.queryByTestId('session-combat-equipment-button')).toBeNull();

    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: /longsword/i },
        { timeout: 5000 }
      )
    );
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });
    expect(hoisted.attackFn).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', { name: /retry private status/i })
    );
    await waitFor(() => screen.getByText('24/28'));
    expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(2);
  });

  it('uses public roster identity/body on the world clock and private CharacterData only for sheet status', async () => {
    readyScene();
    const rosterLoad = deferred<{
      members: Awaited<ReturnType<typeof hoisted.getRosterFn>>['members'];
    }>();
    hoisted.getRosterFn.mockReturnValueOnce(rosterLoad.promise);
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({
        classRef: { module: 'private', type: 'class', id: 'wizard' },
        raceRef: { module: 'private', type: 'race', id: 'human' },
      }),
    });
    hoisted.getRosterFn.mockResolvedValue({
      members: [
        {
          id: 'char-1',
          kind: MemberKind.PLAYER,
          name: 'Aldric',
          classRef: 'fighter',
          raceRef: 'elf',
          monsterRef: '',
        },
        {
          id: 'skeleton-1',
          kind: MemberKind.MONSTER,
          name: 'Skeleton',
          classRef: '',
          raceRef: '',
          monsterRef: 'dnd5e:monsters:skeleton',
        },
      ],
    });
    renderView();

    expect(screen.queryByTestId('session-canvas')).toBeNull();
    expect(hoisted.getCharacterFn).not.toHaveBeenCalled();
    // Initial geometry/position/identity arrive as one coherent snapshot;
    // private sheet identity must not fill the missing public response.

    await act(async () => {
      rosterLoad.resolve({
        members: [
          {
            id: 'char-1',
            kind: MemberKind.PLAYER,
            name: 'Aldric',
            classRef: 'fighter',
            raceRef: 'elf',
            monsterRef: '',
          },
          {
            id: 'skeleton-1',
            kind: MemberKind.MONSTER,
            name: 'Skeleton',
            classRef: '',
            raceRef: '',
            monsterRef: 'dnd5e:monsters:skeleton',
          },
        ],
      });
      await rosterLoad.promise;
    });
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current).toMatchObject({
        characterName: 'Aldric',
        classRefId: 'fighter',
        raceRefId: 'elf',
      })
    );
    expect(hoisted.getCharacterFn).not.toHaveBeenCalled();
    const dock = screen.getByTestId('session-combat-dock');
    within(dock).getByText('Aldric');
    within(dock).getByText(/level 3 fighter/i);
    expect(within(dock).queryByText(/wizard/i)).toBeNull();
    const portraitProps = portraitInputs.mock.calls.at(
      -1
    )![0] as PortraitProviderProps;
    expect(portraitProps.scopeKey).toBe(
      JSON.stringify(['player-1', 'enc-1', 'char-1'])
    );
    expect(
      portraitProps.members.find((entry) => entry.id === 'char-1')
    ).toMatchObject({ classRef: 'fighter', raceRef: 'elf' });
    expect(portraitProps.members.map((entry) => entry.id)).toEqual(['char-1']);
    screen.getByText('24/28');
  });

  it('passes complete owner Appearance to SessionCanvas while peers remain roster-only with no private sheet fetch', async () => {
    readyScene();
    const hair = create(HairCustomizationSchema, {
      scalp: create(StyleSelectionSchema, {
        selection: {
          case: 'styleRef',
          value: 'modular-fantasy-hero:hair:38',
        },
      }),
      facialHair: create(StyleSelectionSchema, {
        selection: {
          case: 'styleRef',
          value: 'modular-fantasy-hero:facial-hair:01',
        },
      }),
      colorSrgb: 0xd6b26e,
      roughness: 0.55,
    });
    hoisted.characterResult.data = { appearance: { hair } };
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData(),
    });
    hoisted.getRosterFn.mockResolvedValue({
      members: [
        {
          id: 'char-1',
          kind: MemberKind.PLAYER,
          name: 'Owner',
          classRef: 'barbarian',
          raceRef: 'dwarf',
          monsterRef: '',
        },
        {
          id: 'char-peer',
          kind: MemberKind.PLAYER,
          name: 'Peer',
          classRef: 'rogue',
          raceRef: 'dwarf',
          monsterRef: '',
          customization: { hair },
        },
      ],
    });
    renderView();

    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() => {
      const props = hoisted.lastCanvasProps
        .current as SessionCanvasProps | null;
      expect(props?.localCustomization?.hair).toEqual(hair);
      expect(props?.roster?.get('char-peer')?.customization?.hair).toEqual(
        hair
      );
    });
    expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(1);
    expect(hoisted.getCharacterDataFn).toHaveBeenCalledWith(
      expect.objectContaining({ characterId: 'char-1' }),
      expect.any(Object)
    );
    expect(hoisted.getCharacterHookFn).toHaveBeenCalled();
    expect(
      new Set(hoisted.getCharacterHookFn.mock.calls.map(([id]) => id))
    ).toEqual(new Set(['char-1']));
  });

  it('derives the local downed state from the public turn participant instead of private HP state', async () => {
    readyTurn();
    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'char-1',
      round: 2,
      order: ['char-1'],
      participants: [
        participant('char-1', {
          active: true,
          standing: Standing.DOWNED,
          name: 'Turn Snapshot Name',
        }),
      ],
    });
    hoisted.getRosterFn.mockResolvedValue({
      members: [
        {
          id: 'char-1',
          kind: MemberKind.PLAYER,
          name: 'Aldric',
          classRef: 'fighter',
          raceRef: 'elf',
          monsterRef: '',
        },
      ],
    });
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({
        hitPoints: { current: 24, max: 28, temp: 0 },
      }),
    });
    renderView();

    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() => {
      const currentCanvasProps = hoisted.lastCanvasProps.current as
        | (SessionCanvasProps & { localIsDowned?: boolean })
        | null;
      expect(currentCanvasProps).toMatchObject({
        characterName: 'Aldric',
        classRefId: 'fighter',
        raceRefId: 'elf',
        localIsDowned: true,
      });
    });
  });

  it('projects owner-authoritative main_hand into the local canvas presentation', async () => {
    readyScene();
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({
        equipped: {
          main_hand: { module: 'dnd5e', type: 'item', id: 'greatsword' },
        },
      }),
    });
    renderView();

    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.mainHandPresentation).toEqual({
        ref: 'dnd5e:item:greatsword',
        weaponUrl: '/models/synty/weapons/greatsword.glb',
        socket: {
          bone: 'Hand_R',
          boneUnitMeters: 0.01,
          positionMeters: [
            -0.11356871832209599, 0.0437807216160595, -0.0070717729664129085,
          ],
          rotationQuaternion: [
            -0.31717459916354807, -0.45555976264236875, 0.6828311428133312,
            0.47498148472569474,
          ],
          scale: 1,
        },
      })
    );
  });

  it('projects owner-authoritative off_hand into the local canvas presentation', async () => {
    readyScene();
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({
        equipped: {
          off_hand: { module: 'dnd5e', type: 'item', id: 'shield' },
        },
      }),
    });
    renderView();

    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.offHandPresentation).toEqual({
        ref: 'dnd5e:item:shield',
        assetUrl: '/models/synty/off-hand/shield.glb',
        assetKind: 'shield',
        socket: {
          bone: 'Hand_L',
          boneUnitMeters: 0.01,
          positionMeters: [
            0.08494041442871093, -0.02545013666152954, -0.06444666385650635,
          ],
          rotationQuaternion: [
            0.6342147588729858, 0.538684606552124, 0.31252291798591614,
            0.45817017555236816,
          ],
          scale: 1,
        },
      })
    );
  });

  it('keeps dock identity on the public roster during a turn instead of Turn participants or private CharacterData', async () => {
    readyTurn();
    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'char-1',
      round: 2,
      order: ['char-1'],
      participants: [
        participant('char-1', { name: 'Turn Snapshot Name', active: true }),
      ],
    });
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({
        classRef: { module: 'private', type: 'class', id: 'wizard' },
      }),
    });
    renderView();

    const dock = await screen.findByTestId('session-combat-dock');
    await waitFor(() => {
      within(dock).getByText('Aldric');
      within(dock).getByText(/level 3 fighter/i);
    });
    expect(within(dock).queryByText('Turn Snapshot Name')).toBeNull();
    expect(within(dock).queryByText(/wizard/i)).toBeNull();
  });

  it('uses honest neutral dock/body fallbacks when the viewer is absent from the public roster', async () => {
    readyTurn();
    hoisted.getRosterFn.mockResolvedValue({
      members: [
        {
          id: 'skeleton-1',
          kind: MemberKind.MONSTER,
          name: 'Skeleton',
          classRef: '',
          raceRef: '',
          monsterRef: 'dnd5e:monsters:skeleton',
        },
      ],
    });
    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'char-1',
      round: 2,
      order: ['char-1'],
      participants: [
        participant('char-1', { name: 'Private Turn Name', active: true }),
      ],
    });
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({
        classRef: { module: 'private', type: 'class', id: 'wizard' },
      }),
    });
    renderView();

    const dock = await screen.findByTestId('session-combat-dock');
    within(dock).getByText('You');
    await within(dock).findByText(/level 3 adventurer/i);
    expect(within(dock).queryByText('Private Turn Name')).toBeNull();
    expect(within(dock).queryByText(/wizard/i)).toBeNull();
    expect(hoisted.lastCanvasProps.current?.characterName).toBe('You');
    expect(hoisted.lastCanvasProps.current?.classRefId).toBeUndefined();
    expect(hoisted.lastCanvasProps.current?.raceRefId).toBeUndefined();
  });

  it('keeps an already-drawn canvas mounted through a failed background Where refresh', async () => {
    readyScene();
    const { rerender } = renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    const original = screen.getByTestId('session-canvas');

    hoisted.whereResult.position = null;
    hoisted.whereResult.error = new Error('transient where failure');
    rerender(
      <SessionEncounterView
        sessionId="enc-1"
        characterId="char-1"
        playerId="player-1"
        onBack={() => {}}
      />
    );

    expect(screen.getByTestId('session-canvas')).toBe(original);
    expect(hoisted.lastCanvasProps.current?.myPosition).toEqual({
      x: 0,
      y: -0,
      z: 0,
    });
  });

  /** THE ROOM ARRIVES BY KEY (rpg-project#479). The atlas names the
   * dungeon; `useDungeonScene` reads the authored file and hands back
   * the room, no room, or a named refusal. The view draws the room on
   * the shared scene path, waits rather than flashing the legacy one,
   * and never turns a refusal into a quietly legacy-looking room. */
  describe('the authored room at the caller boundary', () => {
    const rerenderView = (rerender: (ui: React.ReactNode) => void) =>
      rerender(
        <SessionEncounterView
          sessionId="enc-1"
          characterId="char-1"
          playerId="player-1"
          onBack={() => {}}
        />
      );

    it('draws the room the key named, and names the place after it', async () => {
      let finishInitialView!: (view: GetViewResponse) => void;
      hoisted.getViewFn.mockReturnValueOnce(
        new Promise<GetViewResponse>((resolve) => {
          finishInitialView = resolve;
        })
      );
      const room = authoredRoom();
      hoisted.atlasResult.atlas = pointyAtlas({ dungeonKey: 'room-workshop' });
      hoisted.atlasResult.loading = false;
      hoisted.dungeonSceneResult.presentation = room;
      hoisted.whereResult.position = { x: 0, y: 0 };
      hoisted.whereResult.loading = false;
      const { rerender } = renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      const first = hoisted.lastCanvasProps.current?.scene;
      expect(screen.getByText('Workshop', { exact: true })).toBeTruthy();
      expect(
        screen.queryByText('The Reference Tomb', { exact: true })
      ).toBeNull();
      expect(first?.roomScene).toBe(room);

      // Force the initial position-triggered view read to settle in the timing
      // window that CI exposed, rather than depending on a zero-delay timer.
      await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledOnce());
      await act(async () => finishInitialView(create(GetViewResponseSchema)));
      // That authoritative read can legitimately replace observation inputs.
      // Measure unrelated-render memoization only after it has settled.
      const settledScene = hoisted.lastCanvasProps.current?.scene;
      expect(settledScene?.roomScene).toBe(room);
      const viewReads = hoisted.getViewFn.mock.calls.length;
      rerenderView(rerender);
      expect(hoisted.lastCanvasProps.current?.scene).toBe(settledScene);
      expect(hoisted.getViewFn).toHaveBeenCalledTimes(viewReads);
    });

    it('draws the legacy atlas room when the dungeon has no authored room', async () => {
      readyScene();
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      expect(hoisted.lastCanvasProps.current?.scene?.roomScene).toBeUndefined();
      expect(screen.getByText('Dungeon', { exact: true })).toBeTruthy();
    });

    it('waits for the room rather than drawing the legacy one first', async () => {
      hoisted.atlasResult.atlas = pointyAtlas({ dungeonKey: 'room-workshop' });
      hoisted.atlasResult.loading = false;
      hoisted.dungeonSceneResult.loading = true;
      hoisted.whereResult.position = { x: 0, y: 0 };
      hoisted.whereResult.loading = false;
      const { rerender } = renderView();
      // No canvas yet: the atlas alone would have drawn the duplicated
      // legacy props for a frame, which is the wrong room.
      expect(screen.queryByTestId('session-canvas')).toBeNull();

      hoisted.dungeonSceneResult.loading = false;
      hoisted.dungeonSceneResult.presentation = authoredRoom();
      rerenderView(rerender);
      await waitFor(() => screen.getByTestId('session-canvas'));
      expect(
        hoisted.lastCanvasProps.current?.scene?.roomScene
      ).not.toBeUndefined();
    });

    it('refuses a room it could not read instead of redrawing the cached scene', async () => {
      readyScene();
      const { rerender } = renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      const propsBefore = hoisted.lastCanvasProps.current;

      hoisted.atlasResult.atlas = pointyAtlas({ dungeonKey: 'room-workshop' });
      hoisted.dungeonSceneResult.error =
        'Could not read the room authored under “room-workshop”: Unsupported single-room field: walls.';
      rerenderView(rerender);

      // The refusal is a visible, named scene-error outcome in the map
      // area — while the run's dock stays mounted (game-rule eligibility
      // untouched, only unusable scene interaction gone).
      expect(screen.getByTestId('scene-presentation-error')).toBeTruthy();
      expect(screen.getByText("Can't draw this room")).toBeTruthy();
      expect(screen.getByText(/Unsupported single-room field/i)).toBeTruthy();
      expect(screen.queryByTestId('session-canvas')).toBeNull();
      // The cached prior scene was never re-drawn as if the unreadable
      // room were the one on screen.
      expect(hoisted.lastCanvasProps.current).toBe(propsBefore);
    });

    it('refuses an unreadable room on first load, never falling back to legacy', async () => {
      hoisted.atlasResult.atlas = pointyAtlas({ dungeonKey: 'room-workshop' });
      hoisted.atlasResult.loading = false;
      hoisted.dungeonSceneResult.error =
        'Could not load the dungeon “room-workshop” this session is playing: Unavailable';
      hoisted.whereResult.position = { x: 0, y: 0 };
      hoisted.whereResult.loading = false;
      renderView();

      expect(await screen.findByText("Can't draw this room")).toBeTruthy();
      expect(screen.queryByTestId('session-canvas')).toBeNull();
      expect(screen.getByRole('button', { name: /back/i })).toBeTruthy();
    });

    it('keeps ordinary refresh behavior when a later read answers with a room', async () => {
      readyScene();
      const { rerender } = renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));

      hoisted.dungeonSceneResult.error = 'Could not read the room.';
      rerenderView(rerender);
      expect(screen.getByTestId('scene-presentation-error')).toBeTruthy();

      hoisted.dungeonSceneResult.error = null;
      hoisted.dungeonSceneResult.presentation = authoredRoom();
      rerenderView(rerender);
      await waitFor(() => screen.getByTestId('session-canvas'));
      expect(screen.queryByTestId('scene-presentation-error')).toBeNull();
      expect(
        hoisted.lastCanvasProps.current?.scene?.roomScene
      ).not.toBeUndefined();
    });
  });

  it('echoes the empty selector only when Turn and Afford coherently report world clock', async () => {
    readyScene();
    hoisted.moveFn.mockReturnValue(new Promise(() => {}));
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(false)
    );

    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).toHaveBeenCalledWith({
      session: 'enc-1',
      member: 'char-1',
      path: [{ x: 1, y: 0 }],
      declarationId: '',
    });
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(false);
  });

  it('requires the combat Move button before previewing or dispatching a walk', async () => {
    readyTurn();
    hoisted.moveFn.mockReturnValue(new Promise(() => {}));
    renderView();
    const move = await screen.findByRole('button', { name: /move/i });

    expect(move.getAttribute('aria-pressed')).toBe('false');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).not.toHaveBeenCalled();

    fireEvent.click(move);

    expect(move.getAttribute('aria-pressed')).toBe('true');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(true);
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).toHaveBeenCalledWith(
      expect.objectContaining({ declarationId: 'v1.move' })
    );
  });

  it('switches Move off when Attack is selected and an empty floor target misses', async () => {
    readyTurn();
    renderView();
    const move = await screen.findByRole('button', { name: /move/i });
    const attack = screen.getByRole('button', { name: /longsword/i });

    fireEvent.click(move);
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(true);

    fireEvent.click(attack);

    expect(move.getAttribute('aria-pressed')).toBe('false');
    expect(attack.getAttribute('aria-pressed')).toBe('true');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).not.toHaveBeenCalled();
    expect(hoisted.attackFn).not.toHaveBeenCalled();
  });

  it('arms the longsword on the world clock: the floor yields while armed, the skeleton is struck, cancel gives the floor back (rpg-project#785)', async () => {
    readyScene();
    hoisted.moveFn.mockReturnValue(new Promise(() => {}));
    hoisted.attackFn.mockReturnValue(new Promise(() => {}));
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.WORLD,
      declarations: [attackDeclaration()],
    });
    renderView();
    await screen.findByTestId('session-combat-free-roam');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(true);

    const attack = await screen.findByRole('button', { name: /longsword/i });
    fireEvent.click(attack);

    // Armed: the row's candidates are the highlighted targets, and the floor
    // click no longer walks.
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).not.toHaveBeenCalled();

    // Cancel: the floor click is the Move again.
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(true)
    );
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).toHaveBeenCalledWith(
      expect.objectContaining({ declarationId: '' })
    );

    // Armed again: the entity click declares against the armed selector.
    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });
    expect(hoisted.attackFn).toHaveBeenCalledWith(
      expect.objectContaining({
        session: 'enc-1',
        attacker: 'char-1',
        target: 'skeleton-1',
        declarationId: 'v1.attack.longsword',
      })
    );
  });

  it('declares Dodge from the dock on the world clock, with no target and no turn (rpg-project#785)', async () => {
    readyScene();
    hoisted.activateFn.mockReturnValue(new Promise(() => {}));
    const dodge = create(DeclarationSchema, {
      id: 'v1.activate.dodge',
      verb: Verb.ACTIVATE,
      slot: Slot.NONE,
      available: true,
      targetKind: TargetKind.NONE,
      ability: create(AbilityRefSchema, {
        ref: 'dnd5e:actions:dodge',
        name: 'Dodge',
      }),
    });
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.WORLD,
      declarations: [dodge, attackDeclaration()],
    });
    renderView();
    await screen.findByTestId('session-combat-free-roam');

    fireEvent.click(await screen.findByRole('button', { name: /dodge/i }));

    await waitFor(() =>
      expect(hoisted.activateFn).toHaveBeenCalledWith(
        expect.objectContaining({
          session: 'enc-1',
          member: 'char-1',
          declarationId: 'v1.activate.dodge',
          target: '',
        })
      )
    );
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
  });

  it('cancels explicit movement from the dock or Escape without dispatching', async () => {
    readyTurn();
    renderView();
    const move = await screen.findByRole('button', { name: /move/i });

    fireEvent.click(move);
    fireEvent.click(screen.getByRole('button', { name: /^cancel action$/i }));
    expect(move.getAttribute('aria-pressed')).toBe('false');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);

    fireEvent.click(move);
    expect(move.getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(move.getAttribute('aria-pressed')).toBe('false');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);

    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).not.toHaveBeenCalled();
  });

  it('carries free-roam movement into combat once, without re-arming after cancel', async () => {
    readyScene();
    const acts = liveActs();
    hoisted.turnFn
      .mockResolvedValueOnce({
        clock: ClockKind.WORLD,
        active: '',
        round: 0,
        order: [],
        participants: [],
      })
      .mockResolvedValue({
        clock: ClockKind.TURN,
        active: 'char-1',
        round: 1,
        order: ['char-1', 'skeleton-1'],
        participants: [
          participant('char-1', { active: true }),
          participant('skeleton-1'),
        ],
      });
    hoisted.affordFn
      .mockResolvedValueOnce({
        clock: ClockKind.WORLD,
        declarations: [],
      })
      .mockResolvedValue({
        clock: ClockKind.TURN,
        declarations: [
          attackDeclaration(),
          moveDeclaration(),
          endTurnDeclaration(),
        ],
      });
    renderView();
    await screen.findByTestId('session-combat-free-roam');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(true);

    act(() => {
      acts.push(clockAct(ClockMark.FIGHT_FORMED));
    });

    const move = await screen.findByRole('button', { name: /move/i });
    await waitFor(() => expect(move.getAttribute('aria-pressed')).toBe('true'));
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(true);
    expect(hoisted.moveFn).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^cancel action$/i }));
    expect(move.getAttribute('aria-pressed')).toBe('false');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);

    act(() => {
      acts.push(clockAct(ClockMark.FIGHT_FORMED));
    });
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(3));
    expect(move.getAttribute('aria-pressed')).toBe('false');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);
    expect(hoisted.moveFn).not.toHaveBeenCalled();
  });

  it('threads only the armed CELL declaration footprint to the canvas and clears it on cancel or switch', async () => {
    const cellCast = cellCastDeclaration();
    readyTurn([cellCast, attackDeclaration(), endTurnDeclaration()]);
    renderView();
    const spell = await screen.findByRole('button', { name: /thunderwave/i });
    const attack = screen.getByRole('button', { name: /longsword/i });

    expect(hoisted.lastCanvasProps.current?.areaFootprint).toBeUndefined();
    expect(hoisted.lastCanvasProps.current?.cellAimEnabled).toBe(false);
    fireEvent.click(spell);
    expect(hoisted.lastCanvasProps.current?.areaFootprint).toBe(
      cellCast.footprint
    );
    expect(hoisted.lastCanvasProps.current?.cellAimEnabled).toBe(true);

    act(() => hoisted.lastCanvasProps.current?.onCancelSelection?.());
    expect(hoisted.lastCanvasProps.current?.areaFootprint).toBeUndefined();
    expect(hoisted.lastCanvasProps.current?.cellAimEnabled).toBe(false);

    fireEvent.click(spell);
    fireEvent.click(attack);
    expect(hoisted.lastCanvasProps.current?.areaFootprint).toBeUndefined();
    expect(hoisted.lastCanvasProps.current?.cellAimEnabled).toBe(false);
  });

  it('map cancellation clears Move, Attack, and spell targeting without dispatching', async () => {
    readyTurn([
      attackDeclaration(),
      moveDeclaration(),
      cellCastDeclaration(),
      endTurnDeclaration(),
    ]);
    renderView();
    const move = await screen.findByRole('button', { name: /move/i });
    const attack = screen.getByRole('button', { name: /longsword/i });
    const spell = screen.getByRole('button', { name: /thunderwave/i });

    fireEvent.click(move);
    act(() => hoisted.lastCanvasProps.current?.onCancelSelection?.());
    expect(move.getAttribute('aria-pressed')).toBe('false');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);

    fireEvent.click(attack);
    expect(attack.getAttribute('aria-pressed')).toBe('true');
    act(() => hoisted.lastCanvasProps.current?.onCancelSelection?.());
    expect(attack.getAttribute('aria-pressed')).toBe('false');
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);

    fireEvent.click(spell);
    expect(spell.getAttribute('aria-pressed')).toBe('true');
    act(() => hoisted.lastCanvasProps.current?.onCancelSelection?.());
    expect(spell.getAttribute('aria-pressed')).toBe('false');
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).not.toHaveBeenCalled();
    expect(hoisted.attackFn).not.toHaveBeenCalled();
    expect(hoisted.castFn).not.toHaveBeenCalled();
  });

  it.each([
    'stream first',
    'response first',
    'continued stream first',
    'continued response first',
    'continued prefix painted',
  ])(
    'presents personal floor only at the matching landing (%s)',
    async (order) => {
      readyTurn();
      const stream = liveActs();
      const response = deferred<unknown>();
      hoisted.moveFn.mockReturnValue(response.promise);
      const cells = [0, 1, 2, 3].map((x) => ({ x, y: 0 }));
      hoisted.atlasResult.atlas = pointyAtlas({ cells });
      renderView();
      const canvas = () => hoisted.lastCanvasProps.current!;
      const floor = () =>
        [1, 2, 3].filter((x) =>
          canvas().scene?.floorTiles.has(`${x},${-x - 1},1`)
        );
      fireEvent.click(await screen.findByRole('button', { name: /move/i }));
      act(() => canvas().onHexClick?.({ x: 3, y: -3, z: 0 }));
      await waitFor(() => expect(hoisted.moveFn).toHaveBeenCalledOnce());
      const events = cells.slice(1).flatMap(({ x }) => {
        const walk = walkAct('char-1', cells.slice(Math.max(1, x - 1), x + 1));
        const learned = makeAct(Family.PERCEPTION, {
          case: 'perception',
          value: {
            observer: memberParty('char-1'),
            cells: { regions: [{ id: 'hall', cells: [{ x, y: 1 }] }] },
          },
        } as Act['body']);
        walk.act = learned.act = 'move:corner';
        learned.verb = 'move';
        return [walk, learned];
      });
      const continues = order.startsWith('continued');
      const answer = async () => {
        response.resolve({
          steps: cells
            .slice(1, continues ? 2 : 4)
            .map((position) => ({ position })),
          continues,
          through: continues ? events[0].id : '',
        });
        await waitFor(() =>
          expect(canvas().movements?.has('char-1')).toBe(true)
        );
      };
      if (order.endsWith('response first')) await answer();
      const prefix = order === 'continued prefix painted';
      if (prefix) {
        await answer();
        const seq = canvas().movements!.get('char-1')!.seq;
        const reads = hoisted.turnFn.mock.calls.length;
        act(() => stream.push(...events.slice(0, 2)));
        await waitFor(() =>
          expect(hoisted.turnFn.mock.calls.length).toBeGreaterThan(reads)
        );
        act(() => canvas().onLocalLanding?.(seq, { x: 1, y: -1, z: 0 }));
        act(() => canvas().onMovementPainted?.('char-1', seq, 1));
        expect(floor()).toEqual([1]);
      }
      const reads = hoisted.turnFn.mock.calls.length;
      act(() => stream.push(...events.slice(prefix ? 2 : 0)));
      await waitFor(() =>
        expect(hoisted.turnFn.mock.calls.length).toBeGreaterThan(reads)
      );
      expect(floor()).toEqual(prefix ? [1] : []);
      if (order.endsWith('stream first')) await answer();
      await waitFor(() =>
        expect(canvas().movements?.get('char-1')?.route).toHaveLength(
          prefix ? 2 : 3
        )
      );
      const seq = canvas().movements!.get('char-1')!.seq;
      for (const x of prefix ? [2, 3] : [1, 2, 3]) {
        act(() => canvas().onLocalLanding?.(seq, { x, y: -x, z: 0 }));
        expect(floor()).toEqual([1, 2, 3].slice(0, x));
        expect(canvas().movements!.get('char-1')!.reached).toBe(0);
      }
      act(() => canvas().onMovementPainted?.('char-1', seq, prefix ? 2 : 3));
      expect(floor()).toEqual([1, 2, 3]);
    }
  );

  it('keeps Move selected after walking and remaps it to refreshed declarations', async () => {
    readyTurn();
    hoisted.affordFn
      .mockResolvedValueOnce({
        clock: ClockKind.TURN,
        declarations: [
          attackDeclaration(),
          moveDeclaration('v1.move'),
          endTurnDeclaration(),
        ],
      })
      .mockResolvedValue({
        clock: ClockKind.TURN,
        declarations: [
          attackDeclaration(),
          create(DeclarationSchema, {
            ...moveDeclaration('v2.move'),
            remaining: 25,
          }),
          endTurnDeclaration(),
        ],
      });
    hoisted.moveFn.mockResolvedValue({
      steps: [{ position: { x: 1, y: 0 }, seq: 9n }],
    });
    renderView();
    const move = await screen.findByRole('button', { name: /move/i });

    fireEvent.click(move);
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    await waitFor(() => expect(hoisted.moveFn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(
        screen
          .getByRole('button', { name: /move/i })
          .getAttribute('aria-pressed')
      ).toBe('true')
    );
    const refreshedMove = screen.getByRole('button', { name: /move/i });
    // The organizer exposes the refreshed budget directly, not a legacy
    // tooltip DOM id. The still-pressed state above also pins selection remapping.
    expect(refreshedMove.textContent).toContain('25 ft');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(true);
    expect(
      hoisted.lastCanvasProps.current?.movements?.get('char-1')?.route
    ).toEqual([{ x: 1, y: -1, z: 0 }]);

    act(() => {
      hoisted.lastCanvasProps.current?.onMovementPainted?.('char-1', 1, 1);
    });
    await waitFor(() => expect(hoisted.whereResult.refetch).toHaveBeenCalled());
    expect(refreshedMove.getAttribute('aria-pressed')).toBe('true');
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(true);
  });

  it.each([
    ['missing', [attackDeclaration(), endTurnDeclaration()]],
    ['ambiguous', [moveDeclaration('v1.move-a'), moveDeclaration('v1.move-b')]],
  ])(
    'refuses turn movement when Move authority is %s',
    async (_case, declarations) => {
      readyTurn(declarations as Declaration[]);
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      act(() => {
        hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
      });
      expect(hoisted.moveFn).not.toHaveBeenCalled();
      expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true);
    }
  );

  it('clears the turn Move selector when authority transitions to world clock before the next free-roam request', async () => {
    readyScene();
    const turnParticipants = [participant('char-1', { active: true })];
    const postFightTurnRefresh = deferred<unknown>();
    const postFightAffordRefresh = deferred<unknown>();
    hoisted.turnFn
      .mockResolvedValueOnce({
        clock: ClockKind.TURN,
        active: 'char-1',
        round: 1,
        order: ['char-1'],
        participants: turnParticipants,
      })
      .mockResolvedValueOnce({
        clock: ClockKind.WORLD,
        active: '',
        round: 0,
        order: [],
        participants: [],
      })
      .mockReturnValue(postFightTurnRefresh.promise);
    hoisted.affordFn
      .mockResolvedValueOnce({
        clock: ClockKind.TURN,
        declarations: [moveDeclaration()],
      })
      .mockResolvedValueOnce({ clock: ClockKind.WORLD, declarations: [] })
      .mockReturnValue(postFightAffordRefresh.promise);
    hoisted.moveFn.mockResolvedValue({ steps: [] });
    const ended = deferredActs([clockAct(ClockMark.FIGHT_DISSOLVED)]);
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /move/i }));

    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    await waitFor(() =>
      expect(hoisted.moveFn).toHaveBeenLastCalledWith(
        expect.objectContaining({ declarationId: 'v1.move' })
      )
    );

    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
    await waitFor(() => screen.getByTestId('session-combat-free-roam'));

    ended.release();
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(3));
    await waitFor(() => screen.getByTestId('session-combat-free-roam'));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true)
    );

    await act(async () => {
      postFightTurnRefresh.resolve({
        clock: ClockKind.WORLD,
        active: '',
        round: 0,
        order: [],
        participants: [],
      });
      postFightAffordRefresh.resolve({
        clock: ClockKind.WORLD,
        declarations: [],
      });
      await Promise.all([
        postFightTurnRefresh.promise,
        postFightAffordRefresh.promise,
      ]);
    });
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(false)
    );
    expect(hoisted.moveFn).toHaveBeenCalledTimes(1);

    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    await waitFor(() => expect(hoisted.moveFn).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(hoisted.moveFn).toHaveBeenLastCalledWith(
        expect.objectContaining({ declarationId: '' })
      )
    );
  });

  it('revokes old authority and queues one Turn/Afford refresh as soon as Move succeeds, before animation or an event', async () => {
    readyTurn();
    const moveResponse = deferred<unknown>();
    hoisted.moveFn.mockReturnValue(moveResponse.promise);
    renderView();
    const attack = await screen.findByRole('button', { name: /longsword/i });
    const move = screen.getByRole('button', { name: /move/i });
    const endTurn = screen.getByRole('button', { name: /end turn/i });
    fireEvent.click(attack);
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    const oldTargetClick = hoisted.lastCanvasProps.current?.onEntityClick;
    fireEvent.click(move);

    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).toHaveBeenCalledTimes(1);

    const turnRefresh = deferred<unknown>();
    const affordRefresh = deferred<unknown>();
    hoisted.turnFn.mockReturnValue(turnRefresh.promise);
    hoisted.affordFn.mockReturnValue(affordRefresh.promise);
    await act(async () => {
      moveResponse.resolve({
        steps: [{ position: { x: 1, y: 0 }, seq: 9n }],
      });
      await moveResponse.promise;
    });

    await screen.findByText(/actions may be out of date/i);
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true);
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    expect(hoisted.lastCanvasProps.current?.movements?.get('char-1')?.seq).toBe(
      1
    );
    expect(hoisted.whereResult.refetch).not.toHaveBeenCalled();
    act(() => {
      oldTargetClick?.('skeleton-1');
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    fireEvent.click(endTurn);
    expect(hoisted.attackFn).not.toHaveBeenCalled();
    expect(hoisted.endTurnFn).not.toHaveBeenCalled();
    expect(hoisted.moveFn).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
    await act(async () => {
      turnRefresh.resolve({
        clock: ClockKind.TURN,
        active: 'char-1',
        round: 2,
        order: ['char-1', 'skeleton-1'],
        participants: [
          participant('char-1', { active: true }),
          participant('skeleton-1'),
        ],
      });
      affordRefresh.resolve({
        clock: ClockKind.TURN,
        declarations: [
          attackDeclaration(),
          moveDeclaration(),
          endTurnDeclaration(),
        ],
      });
      await Promise.all([turnRefresh.promise, affordRefresh.promise]);
    });
    await waitFor(() =>
      expect(screen.queryByText(/actions may be out of date/i)).toBeNull()
    );
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(hoisted.turnFn).toHaveBeenCalledTimes(2);
    expect(hoisted.affordFn).toHaveBeenCalledTimes(2);
    expect(hoisted.moveFn).toHaveBeenCalledTimes(1);
    expect(hoisted.whereResult.refetch).not.toHaveBeenCalled();
  });

  it('a completed move preserves server steps and reconciles after animation', async () => {
    readyScene();
    hoisted.moveFn.mockResolvedValue({
      steps: [{ position: { x: 1, y: 0 }, seq: 9n }],
    });
    hoisted.whereResult.refetch.mockResolvedValue(undefined);
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(false)
    );

    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.movements?.get('char-1')?.seq
      ).toBe(1)
    );
    expect(
      hoisted.lastCanvasProps.current?.movements?.get('char-1')?.route
    ).toEqual([{ x: 1, y: -1, z: 0 }]);
    act(() => {
      hoisted.lastCanvasProps.current?.onMovementPainted?.('char-1', 1, 1);
    });
    await waitFor(() => expect(hoisted.whereResult.refetch).toHaveBeenCalled());
  });

  it('renders mismatched Turn/Afford authority as not ready with no declarations or movement dispatch', async () => {
    readyScene();
    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'char-1',
      round: 1,
      order: ['char-1'],
      participants: [participant('char-1', { active: true })],
    });
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.WORLD,
      declarations: [],
    });
    renderView();

    await waitFor(() => screen.getByTestId('session-combat-synchronizing'));
    await waitFor(() => screen.getByText('Actions are not ready'));
    expect(screen.queryByText('Longsword')).toBeNull();
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    expect(hoisted.moveFn).not.toHaveBeenCalled();
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true);
  });

  it('renders no combat declaration row on world clock', async () => {
    readyScene();
    renderView();
    await waitFor(() =>
      within(screen.getByTestId('session-combat-dock')).getByText('Exploration')
    );
    const dock = screen.getByTestId('session-combat-dock');
    expect(within(dock).queryByText('Longsword')).toBeNull();
    expect(
      within(dock).queryByRole('button', { name: /end turn/i })
    ).toBeNull();
  });

  it('does not dispatch Attack or draw target rings before an authored Attack is armed', async () => {
    readyTurn();
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() => screen.getByRole('button', { name: /longsword/i }));

    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });
    expect(hoisted.attackFn).not.toHaveBeenCalled();
  });

  it('selecting Attack arms only its available candidates and echoes exact declaration id plus target', async () => {
    readyTurn();
    hoisted.attackFn.mockResolvedValue({
      seq: 7n,
      roll: 17,
      total: 20,
      against: 13,
      hit: true,
      critical: false,
      damage: 6,
      attack: attackDeclaration().attack,
      presentationId: 'presentation_declaration-echo',
    });
    renderView();
    await waitFor(() => screen.getByRole('button', { name: /longsword/i }));

    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });

    expect(hoisted.attackFn).toHaveBeenCalledWith({
      session: 'enc-1',
      attacker: 'char-1',
      target: 'skeleton-1',
      declarationId: 'v1.attack.longsword',
    });
  });

  it('dispatches one exact no-target Death Save command and fences a duplicate click in flight', async () => {
    readyDyingTurn();
    const pending = deferred<unknown>();
    hoisted.deathSaveFn.mockReturnValue(pending.promise);
    renderView();

    const button = await screen.findByRole('button', { name: /^death save/i });
    fireEvent.click(button);
    fireEvent.click(button);

    expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();
    expect(hoisted.deathSaveFn).toHaveBeenCalledWith({
      session: 'enc-1',
      member: 'char-1',
      declarationId: 'selector.death-save',
    });
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    expect(screen.queryByRole('list', { name: /targets/i })).toBeNull();
  });

  it.each([
    [
      'missing DeathSaveRef',
      () => {
        const malformed = deathSaveDeclaration();
        malformed.deathSave = undefined;
        return malformed;
      },
    ],
    [
      'nonempty candidates',
      () => {
        const malformed = deathSaveDeclaration();
        malformed.candidates = [
          create(TargetCandidateSchema, {
            member: 'skeleton-1',
            available: true,
          }),
        ];
        return malformed;
      },
    ],
  ] as const)(
    'never RPC-dispatches a Death Save with %s',
    async (_label, makeDeclaration) => {
      readyDyingTurn();
      hoisted.affordFn.mockResolvedValue({
        clock: ClockKind.TURN,
        declarations: [makeDeclaration(), endTurnDeclaration()],
      });
      renderView();

      await screen.findByRole('button', { name: /end turn/i });
      const malformedButton = screen.queryByRole('button', {
        name: /death save/i,
      });
      if (malformedButton) fireEvent.click(malformedButton);
      expect(hoisted.deathSaveFn).not.toHaveBeenCalled();
      expect(malformedButton).toBeNull();
    }
  );

  it('re-arms the same Death Save selector only after fresh authority observes it absent', async () => {
    readyDyingTurn();
    const acts = liveActs();
    const response = deferred<unknown>();
    const sameOfferTurnRefresh = deferred<unknown>();
    const sameOfferAffordRefresh = deferred<unknown>();
    hoisted.deathSaveFn
      .mockReturnValueOnce(response.promise)
      .mockReturnValueOnce(new Promise(() => {}));
    renderView();

    let button = await screen.findByRole('button', { name: /^death save/i });
    fireEvent.click(button);
    hoisted.turnFn.mockReturnValue(sameOfferTurnRefresh.promise);
    hoisted.affordFn.mockReturnValue(sameOfferAffordRefresh.promise);
    await act(async () => {
      response.resolve({
        seq: 41n,
        roll: 12,
        outcome: DeathSaveOutcome.SUCCESS,
        successesAdded: 1,
        successes: 1,
        failures: 0,
        successesNeeded: 2,
        failuresRemaining: 3,
        continuation: DeathSaveContinuation.END_TURN,
        presentationId: 'presentation_first-turn',
      });
      await response.promise;
    });

    await screen.findByText(/actions may be out of date/i);
    button = screen.getByRole('button', { name: /^death save/i });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      sameOfferTurnRefresh.resolve({
        clock: ClockKind.TURN,
        active: 'char-1',
        round: 2,
        order: ['char-1', 'skeleton-1'],
        participants: [
          participant('char-1', {
            active: true,
            standing: Standing.DOWNED,
            lifeState: LifeState.DYING,
          }),
          participant('skeleton-1'),
        ],
      });
      sameOfferAffordRefresh.resolve({
        clock: ClockKind.TURN,
        declarations: [deathSaveDeclaration(), endTurnDeclaration()],
      });
      await Promise.all([
        sameOfferTurnRefresh.promise,
        sameOfferAffordRefresh.promise,
      ]);
    });
    await waitFor(() =>
      expect(screen.queryByText(/actions may be out of date/i)).toBeNull()
    );
    button = screen.getByRole('button', { name: /^death save/i });
    fireEvent.click(button);
    expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();

    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'skeleton-1',
      round: 2,
      order: ['char-1', 'skeleton-1'],
      participants: [
        participant('char-1', {
          standing: Standing.DOWNED,
          lifeState: LifeState.DYING,
        }),
        participant('skeleton-1', { active: true }),
      ],
    });
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.TURN,
      declarations: [],
    });
    acts.push(clockAct(ClockMark.TURN_ENDED));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^death save/i })).toBeNull()
    );

    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'char-1',
      round: 3,
      order: ['char-1', 'skeleton-1'],
      participants: [
        participant('char-1', {
          active: true,
          standing: Standing.DOWNED,
          lifeState: LifeState.DYING,
        }),
        participant('skeleton-1'),
      ],
    });
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.TURN,
      declarations: [deathSaveDeclaration(), endTurnDeclaration()],
    });
    acts.push(clockAct(ClockMark.TURN_ENDED));
    button = await screen.findByRole('button', { name: /^death save/i });

    fireEvent.click(button);
    expect(hoisted.deathSaveFn).toHaveBeenCalledTimes(2);
    expect(hoisted.deathSaveFn).toHaveBeenLastCalledWith({
      session: 'enc-1',
      member: 'char-1',
      declarationId: 'selector.death-save',
    });
  });

  it('blocks manual End Turn and physical release for a live event-first actor until the response supplies authority sequence', async () => {
    readyDyingTurn();
    const response = deferred<unknown>();
    hoisted.deathSaveFn.mockReturnValue(response.promise);
    let publishedPlan: DiceThrowPlan | undefined;
    hoisted.publishDiceThrowFn.mockImplementation(async (input) => {
      const draft = input.draft!;
      publishedPlan = create(DiceThrowPlanSchema, {
        schemaVersion: draft.schemaVersion,
        session: input.session,
        presentationId: draft.presentationId,
        authoritySeq: draft.authoritySeq,
        roller: input.member,
        attempt: draft.attempt,
        physicsSchema: draft.physicsSchema,
        colliderFingerprint: draft.colliderFingerprint,
        bodies: draft.bodies,
        contacts: draft.contacts,
        terminal: draft.terminal,
      });
      return { plan: publishedPlan };
    });
    const eventFirst = deferredActs([
      deathSaveAct('char-1', {
        roll: 12,
        successes: 2,
        failures: 1,
        successesNeeded: 1,
        failuresRemaining: 2,
        presentationId: 'presentation_event-first-actor',
      }),
    ]);
    const actorView = renderView();

    fireEvent.click(
      await screen.findByRole('button', { name: /^death save/i })
    );
    eventFirst.release();
    await waitFor(() => {
      const endTurn = screen.getByRole('button', { name: /end turn/i });
      expect((endTurn as HTMLButtonElement).disabled).toBe(true);
      expect(screen.queryByTestId('local-world-die-tile')).toBeNull();
      expect(hoisted.publishDiceThrowFn).not.toHaveBeenCalled();
    });
    const endTurn = screen.getByRole('button', { name: /end turn/i });

    await act(async () => {
      response.resolve({
        seq: 27n,
        roll: 12,
        outcome: DeathSaveOutcome.SUCCESS,
        successesAdded: 1,
        failuresAdded: 0,
        successes: 2,
        failures: 1,
        successesNeeded: 1,
        failuresRemaining: 2,
        stabilized: false,
        dead: false,
        recovered: false,
        hpRestored: 0,
        continuation: DeathSaveContinuation.END_TURN,
        presentationId: 'presentation_event-first-actor',
      });
      await response.promise;
    });
    expect(await screen.findByText('Preparing shared d20')).toBeTruthy();
    expect((endTurn as HTMLButtonElement).disabled).toBe(true);
    let layer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(layer)) {
        layer.props.onReadyChange(true);
      }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Roll d20' }));
    await waitFor(() =>
      expect(hoisted.publishDiceThrowFn).toHaveBeenCalledOnce()
    );
    expect(hoisted.publishDiceThrowFn.mock.calls[0]?.[0]).toMatchObject({
      session: 'enc-1',
      member: 'char-1',
      draft: {
        presentationId: 'presentation_event-first-actor',
        authoritySeq: 27n,
        attempt: 1,
      },
    });
    await waitFor(() => expect(publishedPlan).toBeDefined());
    actorView.unmount();

    readyScene();
    hoisted.getRosterFn.mockResolvedValue({
      members: [
        {
          id: 'char-1',
          kind: MemberKind.PLAYER,
          name: 'Aldric',
          classRef: 'fighter',
          raceRef: 'human',
          monsterRef: '',
        },
        {
          id: 'char-2',
          kind: MemberKind.PLAYER,
          name: 'Lyra',
          classRef: 'wizard',
          raceRef: 'elf',
          monsterRef: '',
        },
      ],
    });
    const witnessEvent = deferredActs([
      deathSaveAct('char-1', {
        roll: 12,
        successes: 2,
        failures: 1,
        successesNeeded: 1,
        failuresRemaining: 2,
        presentationId: 'presentation_event-first-actor',
      }),
    ]);
    const witnessPlans = deferredDiceStream();
    hoisted.streamDiceThrowsFn.mockReturnValue(witnessPlans.stream);
    renderView({ characterId: 'char-2', playerId: 'player-2' });
    await waitFor(() => expect(hoisted.lastCanvasProps.current).not.toBeNull());

    await act(async () => witnessPlans.publish(publishedPlan!));
    witnessEvent.release();
    await waitFor(() =>
      expect(currentLocalWorldDieCommand()).toMatchObject({
        kind: 'witness',
        plan: {
          presentationId: 'presentation_event-first-actor',
          authoritySeq: 27n,
          roller: 'char-1',
        },
      })
    );
    layer = currentLocalWorldDieLayer();
    expect(
      isValidElement<LocalWorldDieLayerProps>(layer) &&
        layer.props.authoritativeFace
    ).toBe(12);
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(layer)) {
        layer.props.onTerminal('settled');
      }
    });
    await screen.findByText('Aldric rolls a death save');
  });

  it('renders no Death Save control when the exact declaration is absent even with Dying progress and zero HP', async () => {
    readyDyingTurn();
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.TURN,
      declarations: [endTurnDeclaration()],
    });
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({
        hitPoints: { current: 0, max: 28, temp: 0 },
        lifeState: LifeState.DYING,
        deathSaves: create(DeathSaveProgressSchema, {
          successes: 2,
          failures: 2,
          successesNeeded: 1,
          failuresRemaining: 1,
        }),
      }),
    });
    renderView();

    await screen.findByRole('button', { name: /end turn/i });
    expect(screen.queryByRole('button', { name: /death save/i })).toBeNull();
    expect(hoisted.deathSaveFn).not.toHaveBeenCalled();
  });

  it('invalidates command authority after a Death Save response and retains its provider continuation for dice release', async () => {
    readyDyingTurn();
    const response = deferred<unknown>();
    hoisted.deathSaveFn.mockReturnValue(response.promise);
    renderView();

    fireEvent.click(
      await screen.findByRole('button', { name: /^death save/i })
    );
    const turnRefresh = deferred<unknown>();
    const affordRefresh = deferred<unknown>();
    hoisted.turnFn.mockReturnValue(turnRefresh.promise);
    hoisted.affordFn.mockReturnValue(affordRefresh.promise);
    await act(async () => {
      response.resolve({
        seq: 27n,
        roll: 12,
        outcome: DeathSaveOutcome.SUCCESS,
        successesAdded: 1,
        failuresAdded: 0,
        successes: 2,
        failures: 2,
        successesNeeded: 1,
        failuresRemaining: 1,
        stabilized: false,
        dead: false,
        recovered: false,
        hpRestored: 0,
        continuation: DeathSaveContinuation.END_TURN,
        presentationId: 'presentation_opaque-token',
      });
      await response.promise;
    });

    await screen.findByText(/actions may be out of date/i);
    expect(
      (
        screen.getByRole('button', {
          name: /^death save/i,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();
  });

  it('never retries an ambiguous Death Save failure and reconciles authority instead', async () => {
    readyDyingTurn();
    hoisted.deathSaveFn.mockRejectedValue(
      new Error('transport status unknown')
    );
    renderView();

    fireEvent.click(
      await screen.findByRole('button', { name: /^death save/i })
    );

    await screen.findByText(/death save failed: transport status unknown/i);
    expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));

    const sameOffer = screen.getByRole('button', { name: /^death save/i });
    expect((sameOffer as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(sameOffer);
    expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();
  });

  it('retries an off-table Death Save presentation with the same result and token, then ends the turn exactly once after settlement', async () => {
    readyDyingTurn();
    hoisted.deathSaveFn.mockResolvedValue({
      seq: 27n,
      roll: 12,
      outcome: DeathSaveOutcome.SUCCESS,
      successesAdded: 1,
      failuresAdded: 0,
      successes: 2,
      failures: 2,
      successesNeeded: 1,
      failuresRemaining: 1,
      continuation: DeathSaveContinuation.END_TURN,
      presentationId: 'presentation_opaque-token',
    });
    hoisted.endTurnFn.mockResolvedValue({ next: 'skeleton-1', seq: 28n });
    renderView();

    fireEvent.click(
      await screen.findByRole('button', { name: /^death save/i })
    );
    await screen.findByText('Preparing shared d20');
    await waitFor(() =>
      expect(screen.queryByText(/actions may be out of date/i)).toBeNull()
    );
    const manualEndTurn = screen.getByRole('button', { name: /end turn/i });
    expect((manualEndTurn as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(manualEndTurn);
    expect(hoisted.endTurnFn).not.toHaveBeenCalled();

    let layer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(layer)) {
        layer.props.onReadyChange(true);
      }
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Roll d20' }));
    await waitFor(() =>
      expect(currentLocalWorldDieCommand()?.kind).toBe('released')
    );
    layer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(layer)) {
        layer.props.onTerminal('off-table');
      }
    });

    expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();
    expect(hoisted.endTurnFn).not.toHaveBeenCalled();
    expect(screen.queryByText(/Death save!/i)).toBeNull();
    expect((manualEndTurn as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(manualEndTurn);
    expect(hoisted.endTurnFn).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByRole('button', { name: 'Roll d20' }));
    await waitFor(() =>
      expect(currentLocalWorldDieCommand()?.kind).toBe('released')
    );
    layer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(layer)) {
        layer.props.onTerminal('settled');
      }
    });

    await waitFor(() => expect(hoisted.endTurnFn).toHaveBeenCalledOnce());
    expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();
    expect(hoisted.endTurnFn).toHaveBeenCalledWith({
      session: 'enc-1',
      member: 'char-1',
      declarationId: 'v1.end',
    });
  });

  it('keeps refreshed natural-20 HP/life/progress hidden until semantic settlement, then releases the latest snapshots', async () => {
    readyDyingTurn();
    hoisted.getCharacterDataFn.mockResolvedValueOnce({
      character: privateCharacterData({
        hitPoints: { current: 0, max: 28, temp: 0 },
        lifeState: LifeState.DYING,
        deathSaves: create(DeathSaveProgressSchema, {
          successes: 1,
          failures: 2,
          successesNeeded: 2,
          failuresRemaining: 1,
        }),
      }),
    });
    hoisted.deathSaveFn.mockResolvedValue({
      seq: 29n,
      roll: 20,
      outcome: DeathSaveOutcome.RECOVERED,
      successes: 0,
      failures: 0,
      successesNeeded: 3,
      failuresRemaining: 3,
      recovered: true,
      hpRestored: 1,
      continuation: DeathSaveContinuation.KEEP_TURN,
      presentationId: '',
    });
    renderView();

    fireEvent.click(
      await screen.findByRole('button', { name: /^death save/i })
    );
    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'char-1',
      round: 2,
      order: ['char-1', 'skeleton-1'],
      participants: [
        participant('char-1', {
          active: true,
          standing: Standing.UP,
          lifeState: LifeState.CONSCIOUS,
        }),
        participant('skeleton-1'),
      ],
    });
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.TURN,
      declarations: [endTurnDeclaration()],
    });
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({
        hitPoints: { current: 1, max: 28, temp: 0 },
        lifeState: LifeState.CONSCIOUS,
      }),
    });

    const reveal = await screen.findByRole('button', {
      name: 'Reveal result',
    });
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(2)
    );
    expect(screen.getByText('0/28')).toBeTruthy();
    expect(screen.getByText('1 successes · 2 to stabilize')).toBeTruthy();
    expect(hoisted.lastCanvasProps.current?.localIsDowned).toBe(true);

    fireEvent.click(reveal);

    await waitFor(() => expect(screen.getByText('1/28')).toBeTruthy());
    expect(screen.queryByTestId('death-save-progress')).toBeNull();
    expect(hoisted.lastCanvasProps.current?.localIsDowned).toBe(false);
  });

  it('preserves a failed automatic End Turn error, reconciles, and cannot reroll the accepted save', async () => {
    readyDyingTurn();
    hoisted.deathSaveFn.mockResolvedValue({
      seq: 29n,
      roll: 12,
      outcome: DeathSaveOutcome.SUCCESS,
      successesAdded: 1,
      successes: 2,
      failures: 1,
      successesNeeded: 1,
      failuresRemaining: 2,
      continuation: DeathSaveContinuation.END_TURN,
      presentationId: '',
    });
    hoisted.endTurnFn.mockRejectedValue(new Error('continuation unavailable'));
    renderView();

    fireEvent.click(
      await screen.findByRole('button', { name: /^death save/i })
    );
    const reveal = await screen.findByRole('button', {
      name: 'Reveal result',
    });
    await waitFor(() =>
      expect(screen.queryByText(/actions may be out of date/i)).toBeNull()
    );
    const before = {
      turn: hoisted.turnFn.mock.calls.length,
      afford: hoisted.affordFn.mock.calls.length,
    };

    fireEvent.click(reveal);

    await screen.findByText(/end turn failed: continuation unavailable/i);
    expect(hoisted.endTurnFn).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(hoisted.turnFn.mock.calls.length).toBeGreaterThan(before.turn)
    );
    await waitFor(() =>
      expect(hoisted.affordFn.mock.calls.length).toBeGreaterThan(before.afford)
    );
    const deathSave = await screen.findByRole('button', {
      name: /^death save/i,
    });
    fireEvent.click(deathSave);
    expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();
  });

  it('remounts from spent provider authority with End Turn and no second die or Death Save', async () => {
    readyDyingTurn();
    hoisted.deathSaveFn.mockResolvedValue({
      seq: 30n,
      roll: 12,
      outcome: DeathSaveOutcome.SUCCESS,
      successesAdded: 1,
      successes: 2,
      failures: 1,
      successesNeeded: 1,
      failuresRemaining: 2,
      continuation: DeathSaveContinuation.END_TURN,
      presentationId: 'presentation_remount',
    });
    const first = renderView();
    fireEvent.click(
      await screen.findByRole('button', { name: /^death save/i })
    );
    await screen.findByText('Preparing shared d20');
    first.unmount();

    readyScene();
    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'char-1',
      round: 2,
      order: ['char-1', 'skeleton-1'],
      participants: [
        participant('char-1', {
          active: true,
          standing: Standing.DOWNED,
          lifeState: LifeState.DYING,
        }),
        participant('skeleton-1'),
      ],
    });
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.TURN,
      declarations: [endTurnDeclaration()],
    });
    renderView();

    await screen.findByRole('button', { name: /end turn/i });
    expect(screen.queryByRole('button', { name: /^death save/i })).toBeNull();
    expect(screen.queryByTestId('local-world-die-tile')).toBeNull();
    expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();
  });

  it.each([
    ['KEEP_TURN', DeathSaveContinuation.KEEP_TURN],
    ['ALREADY_ADVANCED', DeathSaveContinuation.ALREADY_ADVANCED],
  ])(
    'settled %s sends no second mutation and refreshes CharacterData/Turn/Afford',
    async (_label, continuation) => {
      readyDyingTurn();
      hoisted.deathSaveFn.mockResolvedValue({
        seq: 31n,
        roll: 20,
        outcome: DeathSaveOutcome.RECOVERED,
        successes: 0,
        failures: 0,
        successesNeeded: 3,
        failuresRemaining: 3,
        recovered: true,
        hpRestored: 1,
        continuation,
        // Deliberately unsafe for decorative dice so the existing explicit
        // semantic fallback can settle without involving another game RPC.
        presentationId: '',
      });
      renderView();

      fireEvent.click(
        await screen.findByRole('button', { name: /^death save/i })
      );
      const reveal = await screen.findByRole('button', {
        name: 'Reveal result',
      });
      await waitFor(() =>
        expect(hoisted.turnFn.mock.calls.length).toBeGreaterThan(1)
      );
      await waitFor(() =>
        expect(hoisted.affordFn.mock.calls.length).toBeGreaterThan(1)
      );
      const before = {
        character: hoisted.getCharacterDataFn.mock.calls.length,
        turn: hoisted.turnFn.mock.calls.length,
        afford: hoisted.affordFn.mock.calls.length,
      };

      fireEvent.click(reveal);

      await waitFor(() =>
        expect(hoisted.getCharacterDataFn.mock.calls.length).toBeGreaterThan(
          before.character
        )
      );
      await waitFor(() =>
        expect(hoisted.turnFn.mock.calls.length).toBeGreaterThan(before.turn)
      );
      await waitFor(() =>
        expect(hoisted.affordFn.mock.calls.length).toBeGreaterThan(
          before.afford
        )
      );
      expect(hoisted.deathSaveFn).toHaveBeenCalledOnce();
      expect(hoisted.endTurnFn).not.toHaveBeenCalled();
    }
  );

  it('keeps panel-first actions live through the development StrictMode setup/cleanup probe', async () => {
    readyTurn();
    hoisted.attackFn.mockReturnValue(new Promise(() => {}));
    render(
      <StrictMode>
        <SessionEncounterView
          sessionId="enc-1"
          characterId="char-1"
          playerId="player-1"
          onBack={() => {}}
        />
      </StrictMode>
    );
    await screen.findByRole('button', { name: /longsword/i });

    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });
    expect(hoisted.attackFn).toHaveBeenCalledTimes(1);
  });

  it('shows the standalone saver in Recent Rolls and opens that exact save from Just Happened', async () => {
    readyTurn();
    const stream = liveActs();
    render(
      <GameView
        initialEncounterId="enc-1"
        characterId="char-1"
        playerId="player-1"
        onBack={() => {}}
      />
    );
    await screen.findByTestId('session-canvas');
    stream.push(
      makeAct(
        Family.ACT,
        {
          case: 'save',
          value: {
            saver: memberParty('char-1'),
            ability: 'Dexterity',
            source: { name: 'Flame' },
            roll: {
              total: 19,
              dice: [15],
              against: 16,
              beaten: true,
              terms: [{ count: 1, dieSize: 20, rolled: [15], faces: [15] }],
            },
          },
        } as Act['body'],
        actId(),
        'save'
      )
    );
    const drawer = await screen.findByRole('group', { name: 'Table rolls' });
    const link = await screen.findByRole(
      'button',
      { name: /Inspect dice for Save:/ },
      { timeout: 10000 }
    );
    expect(within(drawer).getByText('19')).toBeTruthy();
    expect(within(drawer).getByRole('img', { name: 'Success' })).toBeTruthy();
    fireEvent.click(link);
    expect(
      await within(drawer).findByRole('region', { name: /dice tray/ })
    ).toBeTruthy();
    expect(drawer.textContent).toContain('19 vs DC 16 · Success');
    expect(
      within(drawer).getByRole('button', { name: /Collapse .*Dexterity/ })
    ).toBeTruthy();
    expect(hoisted.attackFn).not.toHaveBeenCalled();
    expect(hoisted.publishDiceThrowFn).not.toHaveBeenCalled();
  }, 15000);

  it('mounts the live drawer on game resume and releases a delivered miss without a second click', async () => {
    readyTurn();
    const stream = liveActs();
    render(
      <GameView
        initialEncounterId="enc-1"
        characterId="char-1"
        playerId="player-1"
        onBack={() => {}}
      />
    );
    await screen.findByTestId('session-canvas');
    const miss = makeAct(
      Family.ACT,
      {
        case: 'attack',
        value: {
          by: memberParty('char-1'),
          to: memberParty('skeleton-1'),
          attack: { name: 'Longsword' },
          outcome: AttackOutcome.MISS,
          presentationId: 'live-miss',
          roll: {
            dice: [3],
            total: 8,
            against: 13,
            beaten: false,
            terms: [{ count: 1, dieSize: 20, faces: [3] }],
          },
        },
      } as Act['body'],
      actId(),
      'attack'
    );
    stream.push(miss);
    const drawer = await screen.findByRole('group', { name: 'Table rolls' });
    expect(screen.queryByText('Preparing shared d20')).toBeNull();
    await waitFor(() => expect(drawer.textContent).toContain('8'), {
      timeout: 10000,
    });
    expect(screen.getByTestId('session-combat-log').textContent).toMatch(
      /miss/i
    );
    const inspect = await screen.findByRole('button', {
      name: /Inspect dice for Miss:/,
    });
    fireEvent.click(inspect);
    expect(
      await within(drawer).findByRole('region', { name: /dice tray/ })
    ).toBeTruthy();
    expect(drawer.textContent).toContain('8 vs AC 13 · Miss');
    expect(within(drawer).getByRole('img', { name: 'Miss' })).toBeTruthy();
    expect(
      within(drawer).getByRole('button', { name: 'Recent rolls' })
    ).toBeTruthy();
    expect(hoisted.attackFn).not.toHaveBeenCalled();
  }, 15000);

  it.each(['char-1', 'char-2'])(
    'settles the released attack and damage before revealing a fall (roller %s)',
    async (by) => {
      readyTurn();
      const roster = await hoisted.getRosterFn();
      hoisted.getRosterFn.mockResolvedValue({
        members: [
          ...roster.members,
          { ...roster.members[0], id: 'char-2', name: 'Lyra' },
        ],
      });
      const view = (standing: Standing) => ({
        sightings: [
          {
            subject: 'skeleton-1',
            name: 'Skeleton',
            kind: MemberKind.MONSTER,
            seen: { position: { x: 1, y: 0 }, standing },
            currentVia: ['sight'],
          },
        ],
      });
      hoisted.getViewFn.mockResolvedValue(view(Standing.UP));
      const stream = liveActs();
      renderView({
        DiceRenderer: ({ active }) => (
          <>
            {active.map((t) => (
              <button
                key={t.id}
                onClick={() => t.finish('settled')}
              >{`Settle ${t.kind}`}</button>
            ))}
          </>
        ),
      });
      const standing = () =>
        hoisted.lastCanvasProps.current?.otherMembers?.find(
          (m) => m.subject === 'skeleton-1'
        )?.standing;
      await waitFor(() => expect(standing()).toBe(Standing.UP));
      const strike = makeAct(
        Family.ACT,
        {
          case: 'attack',
          value: {
            by: memberParty(by),
            to: memberParty('skeleton-1'),
            outcome: AttackOutcome.HIT,
            presentationId: 'swing',
            roll: {
              dice: [15],
              total: 20,
              against: 13,
              beaten: true,
              terms: [{ count: 1, dieSize: 20, faces: [15] }],
            },
            damage: 14,
            damageComponents: [
              {
                roll: {
                  dice: [6, 5],
                  total: 11,
                  terms: [{ count: 2, dieSize: 6, faces: [6, 5] }],
                },
              },
            ],
          },
        } as Act['body'],
        actId(),
        'attack'
      );
      const fall = stateAct(StateKind.DOWNED, 'skeleton-1');
      fall.act = strike.act;
      hoisted.getViewFn.mockResolvedValue(view(Standing.DOWNED));
      const dissolved = clockAct(ClockMark.FIGHT_DISSOLVED, {
        dissolved: {
          members: [memberParty('char-1'), memberParty('skeleton-1')],
          cause: 'defeat',
        },
      });
      dissolved.act = strike.act;
      hoisted.turnFn.mockResolvedValue({
        clock: ClockKind.WORLD,
        active: '',
        participants: [],
        order: [],
        round: 0,
      });
      hoisted.affordFn.mockResolvedValue({
        clock: ClockKind.WORLD,
        declarations: [],
      });
      stream.push(strike, fall, dissolved);
      const roll = await screen.findByRole('button', { name: 'Settle attack' });
      await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(2));
      const checkHidden = () => {
        expect(screen.queryByTestId('session-combat-free-roam')).toBeNull();
        expect(
          screen.getByTestId('session-combat-initiative').textContent
        ).toContain('Skeleton');
        expect(standing()).toBe(Standing.UP);
        expect(
          screen.queryByRole('button', { name: /loot skeleton/i })
        ).toBeNull();
        expect(
          screen.getByTestId('session-combat-log').textContent
        ).not.toMatch(/14|falls|strikes/i);
        expect(screen.queryByText('Preparing shared d20')).toBeNull();
      };
      checkHidden();
      fireEvent.click(roll);
      const damage = await screen.findByRole('button', {
        name: 'Settle damage',
      });
      screen.getByText(`${by === 'char-1' ? 'Aldric' : 'Lyra'} · Hit`);
      checkHidden();
      fireEvent.click(damage);
      await waitFor(() => expect(standing()).toBe(Standing.DOWNED));
      await screen.findByTestId('session-combat-free-roam');
      expect(screen.getByTestId('session-combat-log').textContent).toMatch(
        /14.*falls/i
      );
      expect(
        screen.getByRole('button', { name: /loot skeleton/i })
      ).toBeTruthy();
    }
  );

  it.each([false, true])(
    'holds refreshed personal HP and linked ending until damage (lethal %s)',
    async (lethal) => {
      readyTurn();
      const feed = liveActs();
      renderView({
        DiceRenderer: ({ active }) => (
          <>
            {active.map((t) => (
              <button key={t.id} onClick={() => t.finish('settled')}>
                Finish {t.kind}
              </button>
            ))}
          </>
        ),
      });
      await screen.findByText('24/28');
      const strike = makeAct(
        Family.ACT,
        {
          case: 'attack',
          value: {
            by: memberParty('skeleton-1'),
            to: memberParty('char-1'),
            outcome: AttackOutcome.HIT,
            roll: { dice: [18], total: 21, against: 16 },
            damage: lethal ? 30 : 7,
            damageComponents: [{ roll: { dice: [5], total: 5 } }],
          },
        } as Act['body'],
        actId(),
        'attack'
      );
      const down = stateAct(StateKind.DOWNED, 'char-1');
      const ending = clockAct(ClockMark.ENDED, { ending: 'party_defeated' });
      ending.act = down.act = strike.act;
      hoisted.getCharacterDataFn.mockResolvedValue({
        character: privateCharacterData({
          hitPoints: { current: lethal ? 0 : 17, max: 28, temp: 0 },
        }),
      });
      hoisted.turnFn.mockResolvedValue({
        clock: ClockKind.TURN,
        active: 'skeleton-1',
        round: 2,
        order: ['char-1', 'skeleton-1'],
        participants: [
          participant('char-1', {
            standing: lethal ? Standing.DOWNED : Standing.UP,
          }),
          participant('skeleton-1', { active: true }),
        ],
      });
      hoisted.affordFn.mockResolvedValue({
        clock: ClockKind.TURN,
        declarations: [],
      });
      feed.push(strike, ...(lethal ? [down, ending] : []));
      await waitFor(() =>
        expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(2)
      );
      const roll = await screen.findByText(
        'Finish attack',
        {},
        { timeout: 4000 }
      );
      const held = () => {
        expect.soft(screen.queryByTestId('run-ended-toast')).toBeNull();
        expect.soft(screen.queryByText('24/28')).toBeTruthy();
        expect.soft(hoisted.lastCanvasProps.current?.localIsDowned).toBe(false);
        expect.soft(screen.queryByTitle(/Aldric.*downed/)).toBeNull();
        expect(screen.queryByRole('button', { name: 'Longsword' })).toBeNull();
      };
      held();
      fireEvent.click(roll);
      held();
      fireEvent.click(await screen.findByText('Finish damage'));
      await screen.findByText(lethal ? '0/28' : '17/28');
      expect(hoisted.lastCanvasProps.current?.localIsDowned).toBe(lethal);
      if (lethal) await screen.findByTestId('run-ended-toast');
    }
  );

  it('keeps an already downed target and its loot visible through a witnessed miss', async () => {
    readyTurn();
    const roster = await hoisted.getRosterFn();
    hoisted.getRosterFn.mockResolvedValue({
      members: [
        ...roster.members,
        { ...roster.members[0], id: 'char-2', name: 'Lyra' },
      ],
    });
    hoisted.getViewFn.mockResolvedValue({
      sightings: [
        {
          subject: 'skeleton-1',
          name: 'Skeleton',
          kind: MemberKind.MONSTER,
          seen: { position: { x: 1, y: 0 }, standing: Standing.DOWNED },
          currentVia: ['sight'],
        },
      ],
    });
    const feed = liveActs();
    renderView({
      DiceRenderer: ({ active }) => (
        <>
          {active.map((t) => (
            <button key={t.id} onClick={() => t.finish('settled')}>
              Finish {t.kind}
            </button>
          ))}
        </>
      ),
    });
    const body = () =>
      hoisted.lastCanvasProps.current?.otherMembers?.find(
        (m) => m.subject === 'skeleton-1'
      );
    await screen.findByRole('button', { name: /loot skeleton/i });
    expect(body()?.standing).toBe(Standing.DOWNED);
    feed.push(
      swingAct({
        by: 'char-2',
        to: 'skeleton-1',
        roll: 3,
        total: 8,
        against: 13,
        hit: false,
        damage: 0,
        presentationId: 'miss-down',
      })
    );
    const finish = await screen.findByText('Finish attack');
    expect(body()?.standing).toBe(Standing.DOWNED);
    screen.getByRole('button', { name: /loot skeleton/i });
    fireEvent.click(finish);
    expect(body()?.standing).toBe(Standing.DOWNED);
    screen.getByRole('button', { name: /loot skeleton/i });
  });

  it('does not offer a body for loot while its fall is still concealed', async () => {
    readyTurn();
    const view = (standing: Standing) => ({
      sightings: [
        {
          subject: 'skeleton-1',
          name: 'Skeleton',
          kind: MemberKind.MONSTER,
          seen: { position: { x: 1, y: 0 }, standing },
          currentVia: ['sight'],
        },
      ],
    });
    hoisted.getViewFn.mockResolvedValue(view(Standing.UP));
    const stream = liveActs();
    renderView();
    const skeleton = () =>
      hoisted.lastCanvasProps.current?.otherMembers?.find(
        (m) => m.subject === 'skeleton-1'
      );
    await waitFor(() => expect(skeleton()?.standing).toBe(Standing.UP));
    hoisted.getViewFn.mockResolvedValue(view(Standing.DOWNED));
    stream.push(
      swingAct({
        by: 'char-1',
        to: 'skeleton-1',
        roll: 15,
        total: 20,
        against: 13,
        hit: true,
        damage: 14,
        presentationId: 'presentation_lethal',
      })
    );
    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(2));
    expect(skeleton()?.standing).toBe(Standing.UP);
    expect(screen.queryByRole('button', { name: /loot skeleton/i })).toBeNull();
  });

  it('ingests an actor Attack response immediately while Story stays concealed pending explicit dice release', async () => {
    readyTurn();
    hoisted.attackFn.mockResolvedValue({
      seq: 7n,
      roll: 17,
      total: 20,
      against: 13,
      hit: true,
      critical: false,
      damage: 6,
      attack: attackDeclaration().attack,
      presentationId: 'presentation_actor-strike',
    });
    renderView();
    await screen.findByRole('button', { name: /longsword/i });
    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });

    await waitFor(() => screen.getByText('Preparing shared d20'));
    expect(screen.queryByText(/Aldric strikes Skeleton/i)).toBeNull();
    // Compact live Story opens its Just happened reader before the Debug tab.
    fireEvent.click(screen.getByRole('button', { name: 'Just happened' }));
    // The Debug panel reads the record stream now (rpg-project#628), so it
    // is no probe of the v1 ingest; Story staying concealed is the claim.
    fireEvent.click(screen.getByRole('tab', { name: 'Debug' }));
    await waitFor(() => screen.getByText('The record'));
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(screen.queryByText(/Aldric strikes Skeleton/i)).toBeNull();
  });

  it('reads the record stream in Debug, from the oldest beat, and stops it in Story', async () => {
    readyTurn();
    const walk = 'move:01HF7YAT003RVQKEBZ99Y1AF3E';
    let signal: AbortSignal | undefined;
    hoisted.streamRecordFn.mockImplementation(
      (_req: unknown, options?: { signal?: AbortSignal }) => {
        signal = options?.signal;
        return recordStream(
          [
            create(StreamRecordResponseSchema, {
              item: {
                case: 'event',
                value: { id: '01HF7YAT01', beat: 'moved', act: walk },
              },
            }),
          ],
          signal
        );
      }
    );
    renderView();
    await screen.findByTestId('session-canvas');
    fireEvent.click(screen.getByRole('button', { name: 'Just happened' }));
    const debugButton = await screen.findByRole('tab', { name: 'Debug' });
    expect(hoisted.streamRecordFn).not.toHaveBeenCalled();
    fireEvent.click(debugButton);
    // The panel lists acts (rpg-dnd5e-web#1345): the walk's row, opened,
    // holds its beat.
    await waitFor(() => screen.getByRole('button', { name: `Act ${walk}` }));
    expect(hoisted.streamRecordFn).toHaveBeenCalledWith(
      expect.objectContaining({ afterId: '' }),
      expect.anything()
    );
    fireEvent.click(screen.getByRole('button', { name: `Act ${walk}` }));
    screen.getByText('moved');

    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    await waitFor(() => expect(signal?.aborted).toBe(true));
  });

  it('automatically plans and publishes the actor throw without a playback selector', async () => {
    readyTurn();
    hoisted.atlasResult.atlas = pointyAtlas({
      boundaries: [
        {
          from: { x: 0, y: 0 },
          to: { x: 1, y: 0 },
          blocksMovement: true,
          blocksLineOfSight: true,
        },
      ],
      doorways: [
        {
          connection: 'crypt-door',
          from: { x: 0, y: 0 },
          to: { x: 1, y: 0 },
        },
      ],
    });
    hoisted.getDoorsFn.mockResolvedValue({
      doors: [{ door: 'crypt-door', state: DoorState.CLOSED, dc: 0 }],
    });
    const doorUpdate = deferredActs([
      makeAct(Family.ACT, {
        case: 'door',
        value: { by: memberParty('char-1'), door: 'crypt-door', state: 'open' },
      } as Act['body']),
    ]);
    hoisted.attackFn.mockResolvedValue({
      seq: 7n,
      roll: 17,
      total: 20,
      against: 13,
      hit: true,
      critical: false,
      damage: 6,
      attack: attackDeclaration().attack,
      presentationId: 'presentation_actor-throw',
    });
    hoisted.publishDiceThrowFn.mockImplementation(async (input) => {
      const draft = input.draft!;
      return {
        plan: create(DiceThrowPlanSchema, {
          schemaVersion: draft.schemaVersion,
          session: input.session,
          presentationId: draft.presentationId,
          authoritySeq: draft.authoritySeq,
          roller: input.member,
          attempt: draft.attempt,
          physicsSchema: draft.physicsSchema,
          colliderFingerprint: draft.colliderFingerprint,
          bodies: draft.bodies,
          contacts: draft.contacts,
          terminal: draft.terminal,
        }),
      };
    });
    renderView();
    await screen.findByRole('button', { name: /longsword/i });
    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });

    await screen.findByText('Preparing shared d20');
    const preparingLayer = currentLocalWorldDieLayer();
    expect(
      isValidElement<LocalWorldDieLayerProps>(preparingLayer) &&
        preparingLayer.props.colliders.some(({ id }) => id === 'crypt-door')
    ).toBe(true);
    hoisted.getDoorsFn.mockResolvedValue({
      doors: [{ door: 'crypt-door', state: DoorState.OPEN, dc: 0 }],
    });
    doorUpdate.release();
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.doors?.get('crypt-door')?.state
      ).toBe(DoorState.OPEN)
    );
    const refreshedLayer = currentLocalWorldDieLayer();
    expect(
      isValidElement<LocalWorldDieLayerProps>(refreshedLayer) &&
        refreshedLayer.props.colliders.some(({ id }) => id === 'crypt-door')
    ).toBe(true);
    expect(
      isValidElement<LocalWorldDieLayerProps>(preparingLayer) &&
        isValidElement<LocalWorldDieLayerProps>(refreshedLayer) &&
        refreshedLayer.props.colliders
    ).toBe(
      isValidElement<LocalWorldDieLayerProps>(preparingLayer)
        ? preparingLayer.props.colliders
        : undefined
    );

    fireEvent.click(screen.getByRole('button', { name: 'Roll d20' }));
    expect(screen.queryByText('Shared d20 presentation')).toBeNull();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(preparingLayer)) {
        preparingLayer.props.onReadyChange(true);
      }
    });

    await screen.findByText('Shared d20 presentation');
    await waitFor(() =>
      expect(hoisted.publishDiceThrowFn).toHaveBeenCalledTimes(1)
    );
    expect(hoisted.publishDiceThrowFn.mock.calls[0]?.[0]).toMatchObject({
      session: 'enc-1',
      member: 'char-1',
      draft: {
        presentationId: 'presentation_actor-throw',
        authoritySeq: 7n,
        attempt: 1,
      },
    });
    await waitFor(() =>
      expect(currentLocalWorldDieCommand()).toMatchObject({
        kind: 'released',
        plannedTerminal: { step: expect.any(Number) },
      })
    );
    expect(screen.queryByRole('group', { name: /playback mode/i })).toBeNull();

    const firstAttemptLayer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(firstAttemptLayer)) {
        firstAttemptLayer.props.onTerminal('off-table');
      }
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Roll d20' }));
    await waitFor(() =>
      expect(hoisted.publishDiceThrowFn).toHaveBeenCalledTimes(2)
    );
    expect(hoisted.publishDiceThrowFn.mock.calls[1]?.[0]?.draft?.attempt).toBe(
      2
    );

    const failedLayer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(failedLayer)) {
        failedLayer.props.onTerminal('failure');
      }
    });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Reveal result' })
    );
    await waitFor(() =>
      expect(screen.queryByTestId('local-world-die-tile')).toBeNull()
    );
  });

  it.each(['spend', 'keep'] as const)(
    'settles the drawer d20 and waits for an explicit %s before resuming',
    async (answer) => {
      // jsdom has no motion preference API. Without it the tray exits as
      // unavailable, which must not pass for a settled animation here.
      vi.stubGlobal('matchMedia', () => ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }));
      onTestFinished(() => {
        vi.unstubAllGlobals();
      });
      hoisted.reactFn.mockReset().mockResolvedValue({});
      const declarations = [
        attackDeclaration(),
        moveDeclaration(),
        endTurnDeclaration(),
      ];
      readyTurn(declarations);
      hoisted.affordFn
        .mockResolvedValueOnce({ clock: ClockKind.TURN, declarations })
        .mockResolvedValue({
          clock: ClockKind.TURN,
          declarations: [postRollWindowDeclaration()],
        });
      const acts = liveActs();
      const presentationId = 'presentation_paused';
      hoisted.attackFn.mockResolvedValue({
        roll: 15,
        total: 20,
        against: 0,
        hit: false,
        damage: 0,
        critical: false,
        attack: attackDeclaration().attack,
        presentationId,
        paused: true,
      });
      const releases = new Map<string, LiveThrow>();
      const exits: string[] = [];
      renderView({
        DiceRenderer: (props) => {
          const active = props.active.map((t) => {
            if (!releases.has(t.id))
              releases.set(t.id, {
                ...t,
                finish(exit) {
                  exits.push(exit);
                  t.finish(exit);
                },
              });
            return releases.get(t.id)!;
          });
          return <LiveDiceDrawer {...props} active={active} />;
        },
      });
      fireEvent.click(
        await screen.findByRole('button', { name: /longsword/i })
      );
      await waitFor(() =>
        expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
          'skeleton-1',
        ])
      );
      await act(async () => {
        hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
      });
      expect(screen.queryByText('Preparing shared d20')).toBeNull();
      acts.push(
        clockAct(ClockMark.ROLL_WINDOW_OPENED, {
          rollWindow: {
            presentationId,
            audience: memberParty('char-1'),
            offer: {
              ref: 'dnd5e:conditions:inspired',
              name: 'Bardic Inspiration',
            },
            roll: windowWire.opening.roll,
          },
        })
      );
      await screen.findByTestId('roll-window-settling');
      expect(screen.queryByTestId('reaction-strike')).toBeNull();
      expect(screen.queryByTestId('reaction-hold')).toBeNull();
      await screen.findByTestId('reaction-window', {}, { timeout: 8000 });
      expect(hoisted.reactFn).not.toHaveBeenCalled();
      expect(exits).toEqual(['settled']);
      expect(
        within(screen.getByRole('group', { name: 'Table rolls' })).queryByRole(
          'img',
          { name: 'Hit' }
        )
      ).toBeNull();
      expect(screen.getByTestId('reaction-strike').textContent).toContain(
        'Spend'
      );
      expect(screen.getByTestId('reaction-hold').textContent).toContain('Keep');
      hoisted.affordFn.mockResolvedValue({
        clock: ClockKind.TURN,
        declarations,
      });
      fireEvent.click(
        screen.getByTestId(
          answer === 'spend' ? 'reaction-strike' : 'reaction-hold'
        )
      );
      await waitFor(() =>
        expect(hoisted.reactFn).toHaveBeenCalledWith(
          expect.objectContaining({
            member: 'char-1',
            declarationId: 'selector.postroll.1',
            choice: answer === 'spend' ? ReactChoice.STRIKE : ReactChoice.HOLD,
          })
        )
      );
      acts.push(
        makeAct(
          Family.ACT,
          {
            case: 'attack',
            value: {
              by: memberParty('char-1'),
              to: memberParty('skeleton-1'),
              attack: attackDeclaration().attack,
              presentationId,
              outcome: AttackOutcome.HIT,
              roll: windowWire[answer],
              damage: 11,
              damageComponents: [
                {
                  roll: {
                    dice: [8],
                    terms: [{ count: 1, dieSize: 8, faces: [8], rolled: [8] }],
                    total: 8,
                  },
                },
              ],
            },
          } as Act['body'],
          actId(),
          'attack'
        )
      );
      await waitFor(
        () =>
          expect(
            screen.getByTestId('session-combat-log').textContent
          ).toContain('11'),
        { timeout: 13000 }
      );
      const inspect = await screen.findByRole('button', {
        name: /Inspect dice for Attack:/,
      });
      fireEvent.click(inspect);
      const drawer = screen.getByRole('group', { name: 'Table rolls' });
      expect(
        await within(drawer).findByRole('region', { name: /dice tray/ })
      ).toBeTruthy();
      expect(
        within(drawer).getByRole('button', { name: /Collapse/ }).textContent
      ).toContain(answer === 'spend' ? '26' : '20');
      expect(drawer.textContent).toContain(
        `${answer === 'spend' ? 26 : 20} vs AC 13 · Hit`
      );
      expect(within(drawer).getAllByRole('img', { name: 'Hit' })).toHaveLength(
        1
      );
      expect(exits).toEqual(Array(releases.size).fill('settled'));
      expect(Array.from(releases.values(), (t) => t.kind)).toEqual(
        answer === 'spend'
          ? ['attack', 'contribution', 'damage']
          : ['attack', 'damage']
      );
      expect(hoisted.reactFn).toHaveBeenCalledTimes(1);
      expect(hoisted.publishDiceThrowFn).not.toHaveBeenCalled();
      expect(hoisted.attackFn).toHaveBeenCalledTimes(1);
    },
    25000
  );

  it('reveals a post-roll choice only after the matching actor d20 settles', async () => {
    const initialDeclarations = [
      attackDeclaration(),
      moveDeclaration(),
      endTurnDeclaration(),
    ];
    readyTurn(initialDeclarations);
    hoisted.affordFn
      .mockResolvedValueOnce({
        clock: ClockKind.TURN,
        declarations: initialDeclarations,
      })
      .mockResolvedValue({
        clock: ClockKind.TURN,
        declarations: [postRollWindowDeclaration()],
      });
    const acts = liveActs();
    hoisted.attackFn.mockResolvedValue({
      seq: 7n,
      roll: 9,
      total: 13,
      against: 0,
      hit: false,
      critical: false,
      damage: 0,
      attack: attackDeclaration().attack,
      presentationId: 'presentation_postroll-choice',
    });
    hoisted.publishDiceThrowFn.mockImplementation(async (input) => {
      const draft = input.draft!;
      return {
        plan: create(DiceThrowPlanSchema, {
          schemaVersion: draft.schemaVersion,
          session: input.session,
          presentationId: draft.presentationId,
          authoritySeq: draft.authoritySeq,
          roller: input.member,
          attempt: draft.attempt,
          physicsSchema: draft.physicsSchema,
          colliderFingerprint: draft.colliderFingerprint,
          bodies: draft.bodies,
          contacts: draft.contacts,
          terminal: draft.terminal,
        }),
      };
    });

    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });
    await screen.findByText('Preparing shared d20');

    await act(async () => {
      acts.push(
        clockAct(ClockMark.ROLL_WINDOW_OPENED, {
          rollWindow: {
            presentationId: 'presentation_postroll-choice',
            audience: memberParty('char-1'),
            offer: {
              ref: 'dnd5e:conditions:inspired',
              name: 'Bardic Inspiration',
            },
            roll: { dice: [9], total: 13 },
          },
        })
      );
    });
    expect(await screen.findByTestId('roll-window-settling')).toBeTruthy();
    expect(screen.queryByTestId('reaction-window')).toBeNull();
    expect(screen.queryByTestId('reaction-strike')).toBeNull();
    expect(screen.queryByTestId('reaction-hold')).toBeNull();

    const readyLayer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(readyLayer)) {
        readyLayer.props.onReadyChange(true);
      }
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Roll d20' }));
    await waitFor(() =>
      expect(currentLocalWorldDieCommand()).toMatchObject({ kind: 'released' })
    );
    const rollingLayer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(rollingLayer)) {
        rollingLayer.props.onTerminal('settled');
      }
    });

    const choice = await screen.findByTestId('reaction-window');
    expect(choice.textContent).toContain('You rolled d20 9 + 4 = 13');
    expect(screen.getByTestId('reaction-strike').textContent).toContain(
      'Spend'
    );
    expect(screen.getByTestId('reaction-hold').textContent).toContain('Keep');
  });

  it('offers explicit semantic completion when local planning fails', async () => {
    readyTurn();
    hoisted.attackFn.mockResolvedValue({
      seq: 8n,
      roll: 11,
      total: 14,
      against: 13,
      hit: true,
      critical: false,
      damage: 4,
      attack: attackDeclaration().attack,
      presentationId: 'presentation_planning-fails',
    });
    vi.spyOn(
      localWorldDiePreSimulation,
      'preSimulateLocalWorldDie'
    ).mockRejectedValueOnce(new Error('planner unavailable'));
    renderView();
    await screen.findByRole('button', { name: /longsword/i });
    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });
    await screen.findByText('Preparing shared d20');
    const layer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(layer)) {
        layer.props.onReadyChange(true);
      }
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Roll d20' }));

    expect(
      await screen.findByRole('button', { name: 'Reveal result' })
    ).toBeTruthy();
    expect(hoisted.publishDiceThrowFn).not.toHaveBeenCalled();
    expect(currentLocalWorldDieCommand()).toMatchObject({ kind: 'reset' });
  });

  it('mounts one noninteractive witness command for an admitted live player plan', async () => {
    readyScene();
    hoisted.getRosterFn.mockResolvedValue({
      members: [
        {
          id: 'char-1',
          kind: MemberKind.PLAYER,
          name: 'Aldric',
          classRef: 'fighter',
          raceRef: 'human',
          monsterRef: '',
        },
        {
          id: 'char-2',
          kind: MemberKind.PLAYER,
          name: 'Lyra',
          classRef: 'wizard',
          raceRef: 'elf',
          monsterRef: '',
        },
        {
          id: 'skeleton-1',
          kind: MemberKind.MONSTER,
          name: 'Skeleton',
          classRef: '',
          raceRef: '',
          monsterRef: 'dnd5e:monsters:skeleton',
        },
      ],
    });
    const authoritativeStrike = deferredActs([
      swingAct({
        by: 'char-2',
        to: 'skeleton-1',
        roll: 14,
        total: 18,
        against: 13,
        hit: true,
        damage: 5,
        presentationId: 'presentation_witness-strike',
        attack: { ref: 'dnd5e:weapons:longsword', name: 'Longsword' },
      }),
    ]);
    const livePlans = deferredDiceStream(2);
    hoisted.streamDiceThrowsFn.mockReturnValue(livePlans.stream);
    renderView();

    await waitFor(() => expect(hoisted.lastCanvasProps.current).not.toBeNull());
    const scene = hoisted.lastCanvasProps.current!.scene;
    const fingerprint = await fingerprintLocalWorldDieColliders(
      buildLocalWorldDieColliders(scene, new Set())
    );
    const initialState = {
      position: { x: 0, y: 1.25, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      linearVelocity: { x: 1, y: 0.8, z: 0 },
      angularVelocity: { x: 0, y: 0, z: -2 },
    };
    const terminalState = {
      position: { x: 0.5, y: 0.3, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      linearVelocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    };
    const planned: LocalWorldDiePlanTerminal = {
      kind: 'off-table',
      step: 42,
      elapsedMs: 4,
      fingerprint,
      initialState,
      terminalState,
    };
    const draft = localWorldDieDraft({
      presentationId: 'presentation_witness-strike',
      authoritySeq: 42n,
      attempt: 1,
      plan: planned,
    });
    const accepted = create(DiceThrowPlanSchema, {
      schemaVersion: draft.schemaVersion,
      session: 'enc-1',
      presentationId: draft.presentationId,
      authoritySeq: draft.authoritySeq,
      roller: 'char-2',
      attempt: draft.attempt,
      physicsSchema: draft.physicsSchema,
      colliderFingerprint: draft.colliderFingerprint,
      bodies: draft.bodies,
      contacts: draft.contacts,
      terminal: draft.terminal,
    });

    await act(async () => livePlans.publish(accepted));
    expect(currentLocalWorldDieCommand()?.kind).not.toBe('witness');

    authoritativeStrike.release();
    await screen.findByText(/Lyra strikes Skeleton/i);
    await waitFor(() =>
      expect(currentLocalWorldDieCommand()?.kind).toBe('witness')
    );
    const command = currentLocalWorldDieCommand();
    expect(command?.kind === 'witness' && command.plan).toMatchObject({
      presentationId: 'presentation_witness-strike',
      roller: 'char-2',
      attempt: 1,
    });
    expect(screen.queryByTestId('local-world-die-tile')).toBeNull();

    const firstLayer = currentLocalWorldDieLayer();
    expect(isValidElement<LocalWorldDieLayerProps>(firstLayer)).toBe(true);
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(firstLayer)) {
        firstLayer.props.onTerminal('off-table');
      }
    });
    await waitFor(() => expect(currentLocalWorldDieLayer()).toBeNull());

    const retryDraft = localWorldDieDraft({
      presentationId: 'presentation_witness-strike',
      authoritySeq: 42n,
      attempt: 2,
      plan: { ...planned, kind: 'settled' },
    });
    const retryAccepted = create(DiceThrowPlanSchema, {
      schemaVersion: retryDraft.schemaVersion,
      session: 'enc-1',
      presentationId: retryDraft.presentationId,
      authoritySeq: retryDraft.authoritySeq,
      roller: 'char-2',
      attempt: retryDraft.attempt,
      physicsSchema: retryDraft.physicsSchema,
      colliderFingerprint: retryDraft.colliderFingerprint,
      bodies: retryDraft.bodies,
      contacts: retryDraft.contacts,
      terminal: retryDraft.terminal,
    });
    await act(async () => livePlans.publish(retryAccepted));
    await waitFor(() =>
      expect(currentLocalWorldDieCommand()).toMatchObject({
        kind: 'witness',
        plan: { attempt: 2, terminal: { kind: 'settled' } },
      })
    );

    const retryLayer = currentLocalWorldDieLayer();
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(retryLayer)) {
        retryLayer.props.onTerminal('settled');
      }
    });
    await waitFor(() => expect(currentLocalWorldDieLayer()).toBeNull());
    expect(screen.getByText(/Lyra strikes Skeleton/i)).toBeTruthy();
  });

  it('plays a Death Save witness plan with the provider result/token despite differing recipient-local sequence', async () => {
    readyScene();
    hoisted.getRosterFn.mockResolvedValue({
      members: [
        {
          id: 'char-1',
          kind: MemberKind.PLAYER,
          name: 'Aldric',
          classRef: 'fighter',
          raceRef: 'human',
          monsterRef: '',
        },
        {
          id: 'char-2',
          kind: MemberKind.PLAYER,
          name: 'Lyra',
          classRef: 'wizard',
          raceRef: 'elf',
          monsterRef: '',
        },
      ],
    });
    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'char-2',
      round: 2,
      order: ['char-2', 'char-1'],
      participants: [
        participant('char-2', {
          active: true,
          standing: Standing.DOWNED,
          lifeState: LifeState.DYING,
          deathSaves: create(DeathSaveProgressSchema, {
            successes: 1,
            failures: 1,
            successesNeeded: 2,
            failuresRemaining: 2,
          }),
        }),
        participant('char-1'),
      ],
    });
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.TURN,
      declarations: [],
    });
    const deathSaveEvent = deferredActs([
      deathSaveAct('char-2', {
        roll: 12,
        successes: 2,
        failures: 1,
        successesNeeded: 1,
        failuresRemaining: 2,
        presentationId: 'presentation_witness-death-save',
      }),
    ]);
    const livePlans = deferredDiceStream();
    hoisted.streamDiceThrowsFn.mockReturnValue(livePlans.stream);
    renderView();

    await screen.findByText('1 successes · 2 to stabilize');
    await waitFor(() => expect(hoisted.lastCanvasProps.current).not.toBeNull());
    const scene = hoisted.lastCanvasProps.current!.scene;
    const fingerprint = await fingerprintLocalWorldDieColliders(
      buildLocalWorldDieColliders(scene, new Set())
    );
    const initialState = {
      position: { x: 0, y: 1.25, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      linearVelocity: { x: 1, y: 0.8, z: 0 },
      angularVelocity: { x: 0, y: 0, z: -2 },
    };
    const terminalState = {
      position: { x: 0.5, y: 0.3, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      linearVelocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    };
    const draft = localWorldDieDraft({
      presentationId: 'presentation_witness-death-save',
      authoritySeq: 27n,
      attempt: 1,
      plan: {
        kind: 'settled',
        step: 42,
        elapsedMs: 4,
        fingerprint,
        initialState,
        terminalState,
      },
    });
    const accepted = create(DiceThrowPlanSchema, {
      schemaVersion: draft.schemaVersion,
      session: 'enc-1',
      presentationId: draft.presentationId,
      authoritySeq: draft.authoritySeq,
      roller: 'char-2',
      attempt: draft.attempt,
      physicsSchema: draft.physicsSchema,
      colliderFingerprint: draft.colliderFingerprint,
      bodies: draft.bodies,
      contacts: draft.contacts,
      terminal: draft.terminal,
    });

    await act(async () => livePlans.publish(accepted));
    expect(currentLocalWorldDieCommand()?.kind).not.toBe('witness');
    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'char-2',
      round: 2,
      order: ['char-2', 'char-1'],
      participants: [
        participant('char-2', {
          active: true,
          standing: Standing.DOWNED,
          lifeState: LifeState.DYING,
          deathSaves: create(DeathSaveProgressSchema, {
            successes: 2,
            failures: 1,
            successesNeeded: 1,
            failuresRemaining: 2,
          }),
        }),
        participant('char-1'),
      ],
    });
    deathSaveEvent.release();
    expect(screen.queryByText(/Death save!/i)).toBeNull();
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    expect(screen.getByText('1 successes · 2 to stabilize')).toBeTruthy();
    expect(screen.queryByText('2 successes · 1 to stabilize')).toBeNull();
    await waitFor(() =>
      expect(currentLocalWorldDieCommand()).toMatchObject({
        kind: 'witness',
        plan: {
          presentationId: 'presentation_witness-death-save',
          authoritySeq: 27n,
          roller: 'char-2',
        },
      })
    );
    const layer = currentLocalWorldDieLayer();
    expect(
      isValidElement<LocalWorldDieLayerProps>(layer) &&
        layer.props.authoritativeFace
    ).toBe(12);
    act(() => {
      if (isValidElement<LocalWorldDieLayerProps>(layer)) {
        layer.props.onTerminal('settled');
      }
    });
    await screen.findByText('Lyra rolls a death save');
    expect(screen.getByText('2 successes · 1 to stabilize')).toBeTruthy();
    expect(hoisted.deathSaveFn).not.toHaveBeenCalled();
  });

  it('shows an unavailable candidate provider reason and never dispatches it', async () => {
    const unavailable = attackDeclaration({
      candidates: [
        create(TargetCandidateSchema, {
          member: 'skeleton-1',
          available: false,
          why: create(ShortfallSchema, {
            reason: ShortfallReason.TARGET_OUT_OF_REACH,
            text: 'Target is beyond the Longsword reach.',
          }),
        }),
      ],
    });
    readyTurn([unavailable, moveDeclaration(), endTurnDeclaration()]);
    renderView();
    await waitFor(() => screen.getByRole('button', { name: /longsword/i }));

    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      screen.getByRole('button', {
        name: 'Skeleton: Unavailable: Target is beyond the Longsword reach.',
      })
    );
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });
    expect(hoisted.attackFn).not.toHaveBeenCalled();
  });

  it('never auto-chooses between multiple Attack offers on a direct map click', async () => {
    const unarmed = attackDeclaration({
      id: 'v1.attack.unarmed',
      attack: create(AttackRefSchema, {
        ref: 'dnd5e:attacks:unarmed-strike',
        name: 'Unarmed Strike',
        damageType: DamageType.BLUDGEONING,
      }),
    });
    readyTurn([
      attackDeclaration(),
      unarmed,
      moveDeclaration(),
      endTurnDeclaration(),
    ]);
    renderView();
    await waitFor(() => screen.getByRole('button', { name: /longsword/i }));

    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });
    expect(hoisted.attackFn).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
  });

  it('End Turn echoes its own exact declaration selector', async () => {
    readyTurn();
    hoisted.endTurnFn.mockResolvedValue({ next: 'skeleton-1', seq: 8n });
    renderView();
    const button = await screen.findByRole('button', { name: /end turn/i });
    fireEvent.click(button);

    expect(hoisted.endTurnFn).toHaveBeenCalledWith({
      session: 'enc-1',
      member: 'char-1',
      declarationId: 'v1.end',
    });
  });

  it('coalesces a stream burst into one CharacterData/Turn/Afford/View refresh', async () => {
    readyTurn();
    const burstActs = deferredActs([
      clockAct(ClockMark.FIGHT_FORMED),
      stateAct(StateKind.DOWNED, 'skeleton-1'),
      clockAct(ClockMark.TURN_ENDED),
    ]);
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(1)
    );

    const privateRefresh = new Promise(() => {});
    hoisted.getCharacterDataFn.mockReturnValue(privateRefresh);
    burstActs.release();

    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(2));
    expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(2);
  });

  it('uses only the unconditional Turn/Afford refresh for Activated', async () => {
    readyTurn();
    const liveAct = deferredActs([
      makeAct(Family.ACT, {
        case: 'activate',
        value: {
          by: memberParty('char-1'),
          ability: { name: 'Second Wind' },
        },
      } as Act['body']),
    ]);
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(1)
    );

    liveAct.release();

    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    expect(hoisted.getViewFn).toHaveBeenCalledTimes(1);
    expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      within(screen.getByTestId('session-combat-log')).getByText(
        'Aldric uses Second Wind'
      )
    );
  });

  it.each([false, true])(
    'refreshes stabilization and restores normal actions after healing=%s',
    async (healAfter) => {
      readyDyingTurn();
      const acts = liveActs();
      renderView();
      await screen.findByRole('button', { name: /^death save/i });
      expect(screen.getAllByTestId('death-save-failure-pip')).toHaveLength(2);
      hoisted.affordFn.mockResolvedValue({
        clock: ClockKind.TURN,
        declarations: [],
      });
      hoisted.turnFn.mockResolvedValue({
        clock: ClockKind.TURN,
        active: 'skeleton-1',
        round: 2,
        participants: [
          participant('char-1', {
            standing: Standing.DOWNED,
            lifeState: LifeState.STABILIZED,
            deathSaves: create(DeathSaveProgressSchema, {
              successes: 0,
              failures: 0,
              successesNeeded: 3,
              failuresRemaining: 3,
              stabilized: true,
              dead: false,
            }),
          }),
          participant('skeleton-1', { active: true }),
        ],
      });
      hoisted.getCharacterDataFn.mockResolvedValue({
        character: create(CharacterDataSchema, {
          lifeState: LifeState.STABILIZED,
          hitPoints: { current: 0, max: 10 },
          deathSaves: {
            successes: 0,
            failures: 0,
            successesNeeded: 3,
            failuresRemaining: 3,
            stabilized: true,
            dead: false,
          },
        }),
      });
      acts.push(
        makeAct(Family.ACT, {
          case: 'activate',
          value: {
            by: memberParty('cleric'),
            ability: { name: 'Spare the Dying' },
            results: [
              {
                kind: 'stabilized',
                target: memberParty('char-1'),
                stabilization: { stabilized: true },
              },
            ],
          },
        } as Act['body'])
      );
      await within(screen.getByTestId('session-combat-log')).findByText(
        'cleric uses Spare the Dying'
      );
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: /^death save/i })
        ).toBeNull()
      );
      await waitFor(() =>
        expect(screen.getAllByText('Stable')).toHaveLength(2)
      );
      expect(screen.queryByTestId('death-save-failure-pip')).toBeNull();
      expect(screen.queryByTestId('death-save-success-pip')).toBeNull();
      expect(screen.getByText('0/10')).toBeTruthy();
      expect(hoisted.deathSaveFn).not.toHaveBeenCalled();

      if (healAfter) {
        // Healing changes the provider life state; HP alone must never drive it.
        hoisted.getCharacterDataFn.mockResolvedValue({
          character: create(CharacterDataSchema, {
            lifeState: LifeState.CONSCIOUS,
            hitPoints: { current: 10, max: 10 },
          }),
        });
        hoisted.turnFn.mockResolvedValue({
          clock: ClockKind.TURN,
          active: 'skeleton-1',
          round: 2,
          participants: [
            participant('char-1', {
              standing: Standing.UP,
              lifeState: LifeState.CONSCIOUS,
            }),
            participant('skeleton-1', { active: true }),
          ],
        });
        acts.push(
          makeAct(Family.ACT, {
            case: 'activate',
            value: {
              by: memberParty('cleric'),
              ability: { name: 'Healing Word' },
              results: [
                { kind: 'healed', target: memberParty('char-1'), amount: 10 },
              ],
            },
          } as Act['body'])
        );
        await within(screen.getByTestId('session-combat-log')).findByText(
          'cleric uses Healing Word'
        );
        await waitFor(() => expect(screen.queryByText('Stable')).toBeNull());
        expect(screen.getByText('10/10')).toBeTruthy();
        expect(
          screen.queryByText('You are stable. Waiting for recovery.')
        ).toBeNull();
        expect(screen.queryByTestId('death-save-progress')).toBeNull();
        const headlines =
          screen.getByTestId('session-combat-log').textContent ?? '';
        expect(headlines.indexOf('cleric uses Spare the Dying')).toBeLessThan(
          headlines.indexOf('cleric uses Healing Word')
        );
        readyTurn();
        acts.push(clockAct(ClockMark.TURN_ENDED));
        await waitFor(() =>
          expect(
            (
              screen.getByRole('button', {
                name: /^Longsword/,
              }) as HTMLButtonElement
            ).disabled
          ).toBe(false)
        );
        expect(
          screen.queryByRole('button', { name: /^death save/i })
        ).toBeNull();
        expect(hoisted.deathSaveFn).not.toHaveBeenCalled();
      }
    }
  );

  it('refreshes CharacterData, Afford, and View for ActivationResult through the unconditional funnel', async () => {
    readyTurn();
    const liveAct = deferredActs([
      makeAct(Family.ACT, {
        case: 'activate',
        value: {
          by: memberParty('char-1'),
          ability: { name: 'Second Wind' },
          results: [
            { kind: 'healed', target: memberParty('char-1'), amount: 2 },
          ],
        },
      } as Act['body']),
    ]);
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(1)
    );

    liveAct.release();

    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(2)
    );
    await waitFor(() =>
      within(screen.getByTestId('session-combat-log')).getByText(
        'Aldric uses Second Wind'
      )
    );
    // The amount healed is the act's own, shown on the row.
    expect(
      within(screen.getByTestId('session-combat-log')).getAllByText(
        'healed on Aldric (2)'
      ).length
    ).toBeGreaterThan(0);
  });

  it('paces another member Story with monsterBeatQueue semantics without delaying query reconciliation', async () => {
    readyTurn();
    hoisted.getViewFn.mockResolvedValue({
      sightings: [
        {
          subject: 'skeleton-1',
          name: 'Skeleton',
          kind: MemberKind.MONSTER,
          seen: { position: { x: 1, y: 0 }, standing: Standing.UP },
          currentVia: ['sight'],
        },
      ],
    });
    hoisted.turnFn.mockResolvedValue({
      clock: ClockKind.TURN,
      active: 'skeleton-1',
      round: 2,
      order: ['skeleton-1', 'char-1'],
      participants: [
        participant('skeleton-1', { active: true }),
        participant('char-1'),
      ],
    });
    const burstActs = deferredActs([
      makeAct(Family.ACT, {
        case: 'attack',
        value: {
          by: memberParty('skeleton-1'),
          to: memberParty('char-1'),
          outcome: AttackOutcome.HIT,
        },
      } as Act['body']),
      clockAct(ClockMark.TURN_ENDED),
    ]);
    const { unmount } = renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(1));

    vi.useFakeTimers();
    try {
      await act(async () => {
        burstActs.release();
        // The act stream delivers what it received on its next macrotask,
        // and the refreshes it schedules follow; 50ms is well inside the
        // 300ms Story cursor this test separates reconciliation from.
        await vi.advanceTimersByTimeAsync(50);
      });

      screen.getByText("Skeleton's turn.");
      expect(
        hoisted.lastCanvasProps.current?.monsterTurnFocus?.position
      ).toEqual({ x: 1, y: -1, z: 0 });
      act(() => setDial('followMonsterTurns', 'off'));
      expect(hoisted.lastCanvasProps.current?.monsterTurnFocus).toBeNull();
      act(() => resetDial('followMonsterTurns'));
      // Authority reconciliation is immediate, before the 300ms Story cursor.
      expect(hoisted.getViewFn).toHaveBeenCalledTimes(2);

      expect(screen.queryByText(/Skeleton strikes Aldric/i)).toBeNull();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });
      within(screen.getByTestId('story-notices')).getByText(
        /Skeleton strikes Aldric/i
      );
    } finally {
      unmount();
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('renders catch-up Story immediately instead of replaying retained history slowly', async () => {
    readyTurn();
    hoisted.getStoryActsFn.mockResolvedValue({
      acts: [
        swingAct({
          by: 'skeleton-1',
          to: 'char-1',
          roll: 16,
          total: 20,
          against: 16,
          hit: true,
          damage: 7,
          presentationId: 'presentation_skeleton-strike',
        }),
      ],
      more: false,
      restarted: false,
    });
    renderView();

    await waitFor(() => screen.getByText(/Skeleton strikes Aldric/i));
  });

  it('discards a queued response when its visible body goes down before a later revival', async () => {
    readyScene();
    hoisted.getRosterFn.mockResolvedValue({
      members: [
        { id: 'char-1', kind: MemberKind.PLAYER, name: 'Aldric' },
        {
          id: 'pedlar',
          kind: MemberKind.MONSTER,
          name: 'Pedlar',
          monsterRef: 'dnd5e:monsters:goblin',
          appearanceRef: 'dnd5e:npcs:goblin:knight-01',
        },
      ],
    });
    let standing = Standing.UP;
    const sightings = () =>
      ['commoner', 'pedlar'].map((subject, index) => ({
        subject,
        name: subject,
        kind: MemberKind.MONSTER,
        seen: {
          position: { x: index * 3, y: 0 },
          standing: subject === 'pedlar' ? standing : Standing.UP,
        },
        passage: Passage.PASS_THROUGH,
        currentVia: ['sight'],
      }));
    const originalKnowledge = hoisted.getKnowledgeFn.getMockImplementation()!;
    hoisted.getKnowledgeFn.mockImplementation(async (...args: unknown[]) => {
      const snapshot = (await originalKnowledge(
        ...args
      )) as GetKnowledgeResponse;
      snapshot.view ??= create(GetViewResponseSchema);
      snapshot.view.sightings =
        sightings() as unknown as typeof snapshot.view.sightings;
      return snapshot;
    });
    hoisted.getViewFn.mockImplementation(async () => ({
      sightings: sightings(),
    }));
    const stream = liveActs();
    const { unmount } = renderView();
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.otherMembers).toHaveLength(2)
    );
    stream.push(
      walkAct('commoner', [{ x: 1, y: 0 }]),
      // The pedlar's pick as the server sends it now (rpg-project#934): a
      // table answer with its activity; its words are a Speech of their own.
      makeAct(
        Family.TABLE_ANSWER,
        {
          case: 'tableAnswer',
          value: {
            who: { kind: PartyKind.MEMBER, id: 'pedlar' },
            word: 'think',
            activity: { ref: 'dnd5e:activities:thoughtful', cycles: 2 },
          },
        } as Act['body'],
        undefined,
        'speak'
      )
    );
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.movements?.has('commoner')).toBe(
        true
      )
    );
    expect(hoisted.lastCanvasProps.current?.activityCues?.size).toBe(0);
    standing = Standing.DOWNED;
    stream.push(stateAct(StateKind.DOWNED, 'pedlar'));
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.otherMembers?.find(
          (m) => m.subject === 'pedlar'
        )?.standing
      ).toBe(Standing.DOWNED)
    );
    standing = Standing.UP;
    stream.push(stateAct(StateKind.STANCE, 'pedlar'));
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.otherMembers?.find(
          (m) => m.subject === 'pedlar'
        )?.standing
      ).toBe(Standing.UP)
    );
    const seq =
      hoisted.lastCanvasProps.current!.movements!.get('commoner')!.seq;
    vi.useFakeTimers();
    try {
      act(() =>
        hoisted.lastCanvasProps.current?.onMovementPainted?.('commoner', seq, 1)
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(600);
      });
      expect(
        hoisted.lastCanvasProps.current?.activityCues?.get('pedlar')
      ).toBeUndefined();
    } finally {
      unmount();
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('refreshes Where for self-MOVED and View for another member MOVED', async () => {
    readyScene();
    const burst = deferredActs([
      walkAct('char-1', [{ x: 1, y: 0 }]),
      walkAct('skeleton-1', [{ x: 0, y: 1 }]),
    ]);
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(1));

    burst.release();
    await waitFor(() =>
      expect(hoisted.whereResult.refetch).toHaveBeenCalledTimes(1)
    );
    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalledTimes(2));
  });

  it('pulls the public roster on JOINED', async () => {
    readyScene();
    const joined = deferredActs([
      clockAct(ClockMark.JOINED, { member: memberParty('char-2') }),
    ]);
    renderView();
    await waitFor(() => expect(hoisted.getRosterFn).toHaveBeenCalledTimes(1));
    joined.release();
    await waitFor(() => expect(hoisted.getRosterFn).toHaveBeenCalledTimes(2));
  });

  it('updates the confirmed door/path snapshot after a transient private background error', async () => {
    readyScene();
    hoisted.atlasResult.atlas = pointyAtlas({
      boundaries: [
        {
          from: { x: 0, y: 0 },
          to: { x: 1, y: 0 },
          blocksMovement: true,
          blocksLineOfSight: true,
        },
      ],
      doorways: [
        {
          connection: 'crypt-door',
          from: { x: 0, y: 0 },
          to: { x: 1, y: 0 },
        },
      ],
    });
    hoisted.getDoorsFn.mockResolvedValue({
      doors: [{ door: 'crypt-door', state: DoorState.CLOSED, dc: 0 }],
    });
    hoisted.getCharacterDataFn
      .mockResolvedValueOnce({ character: privateCharacterData() })
      .mockRejectedValueOnce(new Error('private refresh failed'));
    const updates = deferredActs([
      makeAct(Family.ACT, {
        case: 'attack',
        value: {
          by: memberParty('skeleton-1'),
          to: memberParty('char-1'),
          outcome: AttackOutcome.HIT,
        },
      } as Act['body']),
      makeAct(Family.ACT, {
        case: 'door',
        value: { by: memberParty('char-1'), door: 'crypt-door', state: 'open' },
      } as Act['body']),
    ]);
    renderView();

    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.pathIndex?.shutDoorEdges.size
      ).toBe(1)
    );
    hoisted.getDoorsFn.mockResolvedValue({
      doors: [{ door: 'crypt-door', state: DoorState.OPEN, dc: 0 }],
    });
    updates.release();

    await waitFor(() =>
      expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(2)
    );
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.pathIndex?.shutDoorEdges.size
      ).toBe(0)
    );
    expect(
      hoisted.lastCanvasProps.current?.doors?.get('crypt-door')?.state
    ).toBe(DoorState.OPEN);
  });

  it('a live other member occupies its cell in pathIndex — the path preview must route around it, same as a wall (PR #920 follow-up)', async () => {
    readyScene();
    hoisted.getViewFn.mockResolvedValue({
      sightings: [
        {
          subject: 'demo-merchant-1',
          name: 'Demo Merchant',
          kind: MemberKind.WORLD,
          seen: { position: { x: 1, y: 0 }, standing: Standing.UP },
          currentVia: ['sight'],
          passage: Passage.BLOCKED,
        },
      ],
    });
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));

    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.pathIndex?.occupiedCells.size
      ).toBe(1)
    );
    expect(
      hoisted.lastCanvasProps.current?.pathIndex?.occupiedCells.has('1,-1,0')
    ).toBe(true);
  });

  it('a remembered (stale-memory) sighting never blocks the path — it is not confirmed still there', async () => {
    readyScene();
    hoisted.getViewFn.mockResolvedValue({
      sightings: [
        {
          subject: 'demo-merchant-1',
          name: 'Demo Merchant',
          kind: MemberKind.WORLD,
          seen: { position: { x: 1, y: 0 }, standing: Standing.UP },
          currentVia: [],
        },
      ],
    });
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));

    await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalled());
    expect(hoisted.lastCanvasProps.current?.pathIndex?.occupiedCells.size).toBe(
      0
    );
  });

  it('preserves door actions and refreshes live door state', async () => {
    readyScene();
    hoisted.getDoorsFn.mockResolvedValue({
      doors: [{ door: 'crypt-door', state: DoorState.CLOSED, dc: 0 }],
    });
    hoisted.openDoorFn.mockResolvedValue({});
    renderView();
    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.doors?.get('crypt-door')
      ).toBeDefined()
    );

    act(() => {
      hoisted.lastCanvasProps.current?.onDoorClick?.('crypt-door');
    });
    await waitFor(() =>
      expect(hoisted.openDoorFn).toHaveBeenCalledWith({
        session: 'enc-1',
        member: 'char-1',
        door: 'crypt-door',
      })
    );
    await waitFor(() =>
      expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(1)
    );
  });

  it('sends CloseDoor for an observed open door and refreshes provider state', async () => {
    readyScene();
    hoisted.getDoorsFn.mockResolvedValue({
      doors: [{ door: 'crypt-door', state: DoorState.OPEN, dc: 0 }],
    });
    hoisted.closeDoorFn.mockResolvedValue({});
    renderView();
    await screen.findByTestId('session-canvas');
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.doors?.get('crypt-door')?.state
      ).toBe(DoorState.OPEN)
    );
    act(() => {
      hoisted.lastCanvasProps.current?.onDoorClick?.('crypt-door');
    });
    await waitFor(() =>
      expect(hoisted.closeDoorFn).toHaveBeenCalledWith({
        session: 'enc-1',
        member: 'char-1',
        door: 'crypt-door',
      })
    );
    expect(hoisted.openDoorFn).not.toHaveBeenCalled();
    expect(hoisted.unlockFn).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(1)
    );
    // A successful command is not a locally invented state update. This
    // fixture still supplies OPEN until the next authoritative observation.
    expect(
      hoisted.lastCanvasProps.current?.doors?.get('crypt-door')?.state
    ).toBe(DoorState.OPEN);
  });

  describe('vendor interaction (rpg-api#903 Phase 1)', () => {
    it('clicking a world NPC calls Interact and opens the vendor popover with its stock', async () => {
      readyScene();
      hoisted.interactFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: 'dnd5e:npcs:demo-merchant',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [
            {
              equipmentType: 'weapon',
              equipmentId: 'longsword',
              displayName: 'Longsword',
              stockMode: VendorStockMode.LIMITED,
              quantity: 1,
              price: { copper: 1500 },
            },
            {
              equipmentType: 'ammunition',
              equipmentId: 'arrows',
              displayName: 'Arrows',
              stockMode: VendorStockMode.UNLIMITED,
              price: { copper: 100 },
            },
          ],
        },
        seq: 1n,
      });
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));

      act(() => {
        hoisted.lastCanvasProps.current?.onInteractClick?.('demo-merchant-1');
      });

      await waitFor(() =>
        expect(hoisted.interactFn).toHaveBeenCalledWith({
          session: 'enc-1',
          actor: 'char-1',
          target: 'demo-merchant-1',
          range: 0,
        })
      );

      const popover = await waitFor(() => screen.getByTestId('vendor-popover'));
      expect(popover.textContent).toContain('Demo Merchant');
      expect(popover.textContent).toContain('Longsword');
      expect(popover.textContent).toContain('1 left');
      expect(popover.textContent).toContain('15 gp');
      expect(popover.textContent).toContain('Arrows');
      expect(popover.textContent).toContain('Always in stock');
      // The player's own wallet (privateCharacterData()'s default) reaches
      // the vendor popover header, sourced from the same characterData
      // this view already fetches — not a second RPC.
      expect(screen.getByTestId('vendor-wallet').textContent).toContain(
        '45 gp 2 sp 3 cp'
      );
    });

    it('surfaces the server refusal as a notice and never opens the popover on failure', async () => {
      readyScene();
      hoisted.interactFn.mockRejectedValue(new Error('target out of range'));
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));

      act(() => {
        hoisted.lastCanvasProps.current?.onInteractClick?.('demo-merchant-1');
      });

      await waitFor(() =>
        expect(screen.getByText('target out of range')).toBeTruthy()
      );
      expect(screen.queryByTestId('vendor-popover')).toBeNull();
    });

    it('clicking a second world NPC while one popover is open never leaves the FIRST vendor stale on a failed second click (Copilot review, PR #920)', async () => {
      readyScene();
      hoisted.interactFn.mockResolvedValueOnce({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: '',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [],
        },
        seq: 1n,
      });
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));

      act(() => {
        hoisted.lastCanvasProps.current?.onInteractClick?.('demo-merchant-1');
      });
      await waitFor(() => screen.getByTestId('vendor-popover'));
      expect(screen.getByTestId('vendor-popover').textContent).toContain(
        'Demo Merchant'
      );

      // A second click, on a DIFFERENT world NPC, fails — the first
      // vendor's popover must not linger showing stale inventory.
      hoisted.interactFn.mockRejectedValueOnce(new Error('too far away'));
      act(() => {
        hoisted.lastCanvasProps.current?.onInteractClick?.('other-npc-1');
      });

      await waitFor(() =>
        expect(screen.getByText('too far away')).toBeTruthy()
      );
      expect(screen.queryByTestId('vendor-popover')).toBeNull();
    });
  });

  describe('vendor Buy — Trade RPC (rpg-project#369/#370)', () => {
    beforeEach(() => {
      hoisted.tradeFn.mockReset();
    });

    async function openVendorWithStock() {
      readyScene();
      hoisted.interactFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: 'dnd5e:npcs:demo-merchant',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [
            {
              equipmentType: 'weapon',
              equipmentId: 'longsword',
              displayName: 'Longsword',
              stockMode: VendorStockMode.LIMITED,
              quantity: 1,
              price: { copper: 1500 },
            },
          ],
        },
        seq: 1n,
      });
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      act(() => {
        hoisted.lastCanvasProps.current?.onInteractClick?.('demo-merchant-1');
      });
      await waitFor(() => screen.getByTestId('vendor-popover'));
    }

    it('always buys exactly 1 unit per click, regardless of the row\'s remaining stock count (Kirk, live testing: "one item by one item")', async () => {
      readyScene();
      hoisted.interactFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: 'dnd5e:npcs:demo-merchant',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [
            {
              equipmentType: 'weapon',
              equipmentId: 'arrows',
              displayName: 'Arrows',
              stockMode: VendorStockMode.LIMITED,
              quantity: 20,
              price: { copper: 5 },
            },
          ],
        },
        seq: 1n,
      });
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      act(() => {
        hoisted.lastCanvasProps.current?.onInteractClick?.('demo-merchant-1');
      });
      await waitFor(() => screen.getByTestId('vendor-popover'));

      fireEvent.click(screen.getByRole('button', { name: 'Buy Arrows' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm buy Arrows' })
      );

      await waitFor(() =>
        expect(hoisted.tradeFn).toHaveBeenCalledWith({
          session: 'enc-1',
          actor: 'char-1',
          target: 'demo-merchant-1',
          range: 0,
          // 20 in stock, but one click buys exactly 1 at its unit price —
          // not the whole line.
          give: { items: [], currency: { copper: 5 } },
          receive: {
            items: [
              { equipmentType: 'weapon', equipmentId: 'arrows', quantity: 1 },
            ],
          },
        })
      );
    });

    it('clicking Buy then Confirm calls Trade with an empty give and the row read off as receive, and refreshes the popover from the response', async () => {
      await openVendorWithStock();
      hoisted.tradeFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: 'dnd5e:npcs:demo-merchant',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [
            {
              equipmentType: 'weapon',
              equipmentId: 'longsword',
              displayName: 'Longsword',
              stockMode: VendorStockMode.LIMITED,
              quantity: 0,
              price: { copper: 1500 },
            },
          ],
        },
        seq: 2n,
      });

      fireEvent.click(screen.getByRole('button', { name: 'Buy Longsword' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm buy Longsword' })
      );

      await waitFor(() =>
        expect(hoisted.tradeFn).toHaveBeenCalledWith({
          session: 'enc-1',
          actor: 'char-1',
          target: 'demo-merchant-1',
          range: 0,
          give: { items: [], currency: { copper: 1500 } },
          receive: {
            items: [
              {
                equipmentType: 'weapon',
                equipmentId: 'longsword',
                quantity: 1,
              },
            ],
          },
        })
      );

      await waitFor(() =>
        expect(
          screen.getByTestId('vendor-stock-longsword').textContent
        ).toContain('0 left')
      );
      expect(screen.getByText('Bought Longsword.')).toBeTruthy();
    });

    it('a Trade failure surfaces a notice and leaves the existing vendor descriptor in place', async () => {
      await openVendorWithStock();
      hoisted.tradeFn.mockRejectedValue(new Error('longsword: out of stock'));

      fireEvent.click(screen.getByRole('button', { name: 'Buy Longsword' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm buy Longsword' })
      );

      await waitFor(() =>
        expect(screen.getByText('longsword: out of stock')).toBeTruthy()
      );
      // Still showing the pre-failure stock, not blanked or stale-cleared.
      expect(
        screen.getByTestId('vendor-stock-longsword').textContent
      ).toContain('1 left');
    });

    it('Cancel never calls Trade', async () => {
      await openVendorWithStock();

      fireEvent.click(screen.getByRole('button', { name: 'Buy Longsword' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel buy' }));

      expect(hoisted.tradeFn).not.toHaveBeenCalled();
    });

    it("a successful Buy refetches the local player's own CharacterData — TradeResponse carries only the vendor's descriptor, nothing to replaceCharacterData from, and free-roam purchases have no turnEnded event to piggyback a refresh on", async () => {
      await openVendorWithStock();
      hoisted.tradeFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: '',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [],
        },
        seq: 2n,
      });
      const callsBeforeBuy = hoisted.getCharacterDataFn.mock.calls.length;

      fireEvent.click(screen.getByRole('button', { name: 'Buy Longsword' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm buy Longsword' })
      );

      await waitFor(() =>
        expect(hoisted.getCharacterDataFn.mock.calls.length).toBeGreaterThan(
          callsBeforeBuy
        )
      );
    });
  });

  describe('vendor Sell (rpg-toolkit#1537)', () => {
    beforeEach(() => {
      hoisted.tradeFn.mockReset();
    });

    async function openVendorSellTab() {
      hoisted.getCharacterDataFn.mockResolvedValue({
        character: privateCharacterData({
          inventory: [
            {
              ref: { module: 'dnd5e', type: 'item', id: 'dagger' },
              name: 'Dagger',
              statLine: '1d4 piercing · finesse',
              iconKey: '',
              kind: 'weapon',
              equipmentType: 'weapon',
              slotKeys: ['main_hand', 'off_hand'],
              quantity: 1,
              price: { copper: 200 },
            },
          ],
        }),
      });
      readyScene();
      hoisted.interactFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: 'dnd5e:npcs:demo-merchant',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [],
        },
        seq: 1n,
      });
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      act(() => {
        hoisted.lastCanvasProps.current?.onInteractClick?.('demo-merchant-1');
      });
      await waitFor(() => screen.getByTestId('vendor-popover'));
      fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
      await waitFor(() => screen.getByTestId('vendor-sell-dagger'));
    }

    it('always sells exactly 1 unit per click, regardless of the carried count (Kirk, live testing: "what if i only want to sell half my darts")', async () => {
      hoisted.getCharacterDataFn.mockResolvedValue({
        character: privateCharacterData({
          inventory: [
            {
              ref: { module: 'dnd5e', type: 'item', id: 'dart' },
              name: 'Dart',
              statLine: '1d4 piercing · thrown',
              iconKey: '',
              kind: 'weapon',
              equipmentType: 'weapon',
              slotKeys: [],
              quantity: 10,
              price: { copper: 5 },
            },
          ],
        }),
      });
      readyScene();
      hoisted.interactFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: 'dnd5e:npcs:demo-merchant',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [],
        },
        seq: 1n,
      });
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      act(() => {
        hoisted.lastCanvasProps.current?.onInteractClick?.('demo-merchant-1');
      });
      await waitFor(() => screen.getByTestId('vendor-popover'));
      fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
      await waitFor(() => screen.getByTestId('vendor-sell-dart'));

      fireEvent.click(screen.getByRole('button', { name: 'Sell Dart' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm sell Dart' })
      );

      await waitFor(() =>
        expect(hoisted.tradeFn).toHaveBeenCalledWith({
          session: 'enc-1',
          actor: 'char-1',
          target: 'demo-merchant-1',
          range: 0,
          give: {
            items: [
              { equipmentType: 'weapon', equipmentId: 'dart', quantity: 1 },
            ],
          },
          // 10 carried, but one click sells exactly 1 at its unit price —
          // not the whole stack.
          receive: { items: [], currency: { copper: 5 } },
        })
      );
    });

    it('clicking Sell then Confirm calls Trade with the item on give and the expected payout on receive.currency, then confirms only after the response', async () => {
      await openVendorSellTab();
      const tradeResponse = {
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: 'dnd5e:npcs:demo-merchant',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [
            {
              equipmentType: 'weapon',
              equipmentId: 'dagger',
              displayName: 'Dagger',
              stockMode: VendorStockMode.LIMITED,
              quantity: 1,
              price: { copper: 200 },
              playerSold: true,
            },
          ],
        },
        seq: 2n,
      };
      const response = deferred<typeof tradeResponse>();
      hoisted.tradeFn.mockReturnValue(response.promise);

      fireEvent.click(screen.getByRole('button', { name: 'Sell Dagger' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm sell Dagger' })
      );

      await waitFor(() =>
        expect(hoisted.tradeFn).toHaveBeenCalledWith({
          session: 'enc-1',
          actor: 'char-1',
          target: 'demo-merchant-1',
          range: 0,
          give: {
            items: [
              { equipmentType: 'weapon', equipmentId: 'dagger', quantity: 1 },
            ],
          },
          receive: { items: [], currency: { copper: 200 } },
        })
      );
      expect(screen.queryByText('Sold Dagger.')).toBeNull();

      await act(async () => {
        response.resolve(tradeResponse);
        await response.promise;
      });

      expect(await screen.findByText('Sold Dagger.')).toBeTruthy();
    });

    it('a Sell failure surfaces a notice without crashing the popover', async () => {
      await openVendorSellTab();
      hoisted.tradeFn.mockRejectedValue(
        new Error('actor does not own enough of this item to sell')
      );

      fireEvent.click(screen.getByRole('button', { name: 'Sell Dagger' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm sell Dagger' })
      );

      await waitFor(() =>
        expect(
          screen.getByText('actor does not own enough of this item to sell')
        ).toBeTruthy()
      );
    });

    it('Cancel never calls Trade', async () => {
      await openVendorSellTab();

      fireEvent.click(screen.getByRole('button', { name: 'Sell Dagger' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel sell' }));

      expect(hoisted.tradeFn).not.toHaveBeenCalled();
    });

    it("a successful Sell refetches the local player's own CharacterData", async () => {
      await openVendorSellTab();
      hoisted.tradeFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: '',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [],
        },
        seq: 2n,
      });
      const callsBeforeSell = hoisted.getCharacterDataFn.mock.calls.length;

      fireEvent.click(screen.getByRole('button', { name: 'Sell Dagger' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm sell Dagger' })
      );

      await waitFor(() =>
        expect(hoisted.getCharacterDataFn.mock.calls.length).toBeGreaterThan(
          callsBeforeSell
        )
      );
    });

    it('a "gear"-kind carried item IS sellable now that Item.equipment_type exists (rpg-api-protos#301 closed the gap)', async () => {
      hoisted.getCharacterDataFn.mockResolvedValue({
        character: privateCharacterData({
          inventory: [
            {
              ref: { module: 'dnd5e', type: 'item', id: 'torch' },
              name: 'Torch',
              statLine: 'light, 20 ft radius',
              iconKey: '',
              kind: 'gear',
              equipmentType: 'item',
              slotKeys: [],
              quantity: 1,
              price: { copper: 50 },
            },
          ],
        }),
      });
      readyScene();
      hoisted.interactFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: 'dnd5e:npcs:demo-merchant',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [],
        },
        seq: 1n,
      });
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      act(() => {
        hoisted.lastCanvasProps.current?.onInteractClick?.('demo-merchant-1');
      });
      await waitFor(() => screen.getByTestId('vendor-popover'));
      fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
      await waitFor(() => screen.getByTestId('vendor-sell-torch'));

      hoisted.tradeFn.mockResolvedValue({
        npcDescriptor: {
          targetId: 'demo-merchant-1',
          ref: 'dnd5e:npcs:demo-merchant',
          displayName: 'Demo Merchant',
          capabilities: ['vendor'],
          combatPolicy: 'non_combatant',
          inventory: [],
        },
        seq: 2n,
      });
      fireEvent.click(screen.getByRole('button', { name: 'Sell Torch' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm sell Torch' })
      );

      await waitFor(() =>
        expect(hoisted.tradeFn).toHaveBeenCalledWith({
          session: 'enc-1',
          actor: 'char-1',
          target: 'demo-merchant-1',
          range: 0,
          give: {
            items: [
              { equipmentType: 'item', equipmentId: 'torch', quantity: 1 },
            ],
          },
          receive: { items: [], currency: { copper: 50 } },
        })
      );
    });
  });

  describe('Unpack (rpg-toolkit#1546)', () => {
    beforeEach(() => {
      hoisted.unpackFn.mockReset();
    });

    const PACK_REF = { module: 'dnd5e', type: 'item', id: 'explorers-pack' };
    const PACK_INVENTORY = [
      {
        ref: PACK_REF,
        name: "Explorer's Pack",
        statLine: '',
        iconKey: '',
        kind: 'gear',
        equipmentType: 'pack',
        slotKeys: [],
        quantity: 1,
      },
    ];

    async function openUnpackConfirm() {
      readyScene();
      hoisted.getCharacterDataFn.mockResolvedValue({
        character: privateCharacterData({
          equipped: {},
          inventory: PACK_INVENTORY,
        }),
      });
      renderView();
      await screen.findByTestId('session-combat-equipment-button');
      fireEvent.click(screen.getByTestId('session-combat-equipment-button'));
      fireEvent.click(
        await screen.findByRole('button', { name: "Unpack Explorer's Pack" })
      );
      await screen.findByRole('button', {
        name: "Confirm unpack Explorer's Pack",
      });
    }

    it('Confirm calls Unpack with session/actor/itemId/quantity, shows a success notice, and refetches CharacterData', async () => {
      await openUnpackConfirm();
      hoisted.unpackFn.mockResolvedValue({
        saved: { savedCharacter: true },
      });
      const callsBeforeUnpack = hoisted.getCharacterDataFn.mock.calls.length;

      fireEvent.click(
        screen.getByRole('button', {
          name: "Confirm unpack Explorer's Pack",
        })
      );

      await waitFor(() =>
        expect(hoisted.unpackFn).toHaveBeenCalledWith({
          session: 'enc-1',
          actor: 'char-1',
          itemId: 'explorers-pack',
          quantity: 1,
        })
      );
      expect(await screen.findByText("Unpacked Explorer's Pack.")).toBeTruthy();
      await waitFor(() =>
        expect(hoisted.getCharacterDataFn.mock.calls.length).toBeGreaterThan(
          callsBeforeUnpack
        )
      );
    });

    it('Cancel never calls Unpack', async () => {
      await openUnpackConfirm();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel unpack' }));
      expect(hoisted.unpackFn).not.toHaveBeenCalled();
    });

    it.each([
      ['ErrNotAPack', 'item "torch": not a pack'],
      ['ErrNotInInventory', 'actor does not own enough of this item to sell'],
      ['ErrBadPackContents', 'pack contents do not resolve'],
    ])(
      '%s surfaces its message as the unpack notice without crashing',
      async (_name, message) => {
        await openUnpackConfirm();
        hoisted.unpackFn.mockRejectedValue(new Error(message));

        fireEvent.click(
          screen.getByRole('button', {
            name: "Confirm unpack Explorer's Pack",
          })
        );

        await waitFor(() => expect(screen.getByText(message)).toBeTruthy());
      }
    );
  });

  describe('concealed-door reveal wiring (rpg-project#886)', () => {
    // A known region containing the viewer. The old Search action was offered
    // here; now it must stay absent while the known region names the HUD.
    function readySearchableScene() {
      readyScene();
      hoisted.atlasResult.atlas = pointyAtlas({
        regions: [
          {
            id: 'entrance-hall',
            name: 'Entrance Hall',
            archetype: 'crypt',
            cells: [{ x: 0, y: 0 }],
            lighting: { intensity: 1 },
          },
        ],
      });
    }

    it('a revealed secret restores a coherent knowledge snapshot', async () => {
      readySearchableScene();
      hoisted.getDoorsFn.mockResolvedValue({ doors: [] });
      const reveal = deferredActs([
        makeAct(Family.PERCEPTION, {
          case: 'perception',
          value: {
            observer: memberParty('char-1'),
            sense: Sense.REVEAL,
            revealed: { concealment: 'secret' },
          },
        } as Act['body']),
      ]);
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      expect(hoisted.getKnowledgeFn).toHaveBeenCalledTimes(1);
      reveal.release();
      await waitFor(() =>
        expect(hoisted.getKnowledgeFn).toHaveBeenCalledTimes(2)
      );
    });

    it('Search and unsupported sharing controls are absent without known capability data', async () => {
      readyScene(); // default atlas authors no regions
      hoisted.getDoorsFn.mockResolvedValue({ doors: [] });
      renderView();
      await waitFor(() => screen.getByTestId('session-canvas'));
      expect(screen.queryByTestId('session-combat-search-button')).toBeNull();
    });

    it('does not offer Search even in a known region and uses its actual name', async () => {
      readySearchableScene();
      renderView();
      await screen.findByTestId('session-canvas');
      expect(screen.queryByTestId('session-combat-search-button')).toBeNull();
      expect(
        screen.queryByLabelText('Share discoveries with party')
      ).toBeNull();
      expect(screen.getByText('Entrance Hall', { exact: true })).toBeTruthy();
      expect(hoisted.searchFn).not.toHaveBeenCalled();
    });

    it('sends explicit false for the seated character and refreshes the sharing preference', async () => {
      readySearchableScene();
      hoisted.discoverySharing = true;
      renderView();
      const checkbox = await screen.findByLabelText(
        'Share discoveries with party'
      );
      expect((checkbox as HTMLInputElement).checked).toBe(true);
      fireEvent.click(checkbox);
      await waitFor(() =>
        expect(hoisted.setDiscoverySharingFn).toHaveBeenCalledWith({
          session: 'enc-1',
          member: 'char-1',
          sharing: false,
        })
      );
      await waitFor(() =>
        expect(
          (
            screen.getByLabelText(
              'Share discoveries with party'
            ) as HTMLInputElement
          ).checked
        ).toBe(false)
      );
      expect(hoisted.getKnowledgeFn.mock.calls.length).toBeGreaterThan(1);
      expect(hoisted.searchFn).not.toHaveBeenCalled();
    });

    it('shows a sharing failure without claiming the preference changed', async () => {
      readySearchableScene();
      hoisted.discoverySharing = true;
      hoisted.setDiscoverySharingFn.mockRejectedValue(
        new Error('preference unavailable')
      );
      renderView();
      const checkbox = await screen.findByLabelText(
        'Share discoveries with party'
      );
      fireEvent.click(checkbox);
      expect(await screen.findByText('preference unavailable')).toBeTruthy();
      expect((checkbox as HTMLInputElement).checked).toBe(true);
    });

    // SNEAKING (rpg-project#606, sneaking R1, R6): a free-roam declaration
    // whose pressed state is the server's `GetViewResponse.sneaking`.
    describe('the sneak toggle (rpg-project#606)', () => {
      it('sends SetSneaking for the seated character and reflects the re-read view', async () => {
        readyScene();
        renderView();
        const toggle = await screen.findByTestId('session-sneak-toggle');
        expect(toggle.getAttribute('aria-pressed')).toBe('false');
        const viewReads = hoisted.getViewFn.mock.calls.length;
        fireEvent.click(toggle);
        await waitFor(() =>
          expect(hoisted.setSneakingFn).toHaveBeenCalledWith({
            session: 'enc-1',
            member: 'char-1',
            sneaking: true,
          })
        );
        await waitFor(() =>
          expect(
            screen
              .getByTestId('session-sneak-toggle')
              .getAttribute('aria-pressed')
          ).toBe('true')
        );
        expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(viewReads);
        expect(hoisted.setSneakingFn).toHaveBeenCalledTimes(1);
      });

      it('shows the mode the server holds and clears it with explicit false', async () => {
        readyScene();
        hoisted.sneaking = true;
        renderView();
        const toggle = await screen.findByTestId('session-sneak-toggle');
        expect(toggle.getAttribute('aria-pressed')).toBe('true');
        expect(toggle.textContent).toContain('Sneaking');
        fireEvent.click(toggle);
        await waitFor(() =>
          expect(hoisted.setSneakingFn).toHaveBeenCalledWith({
            session: 'enc-1',
            member: 'char-1',
            sneaking: false,
          })
        );
      });

      it('keeps the server’s mode when the declaration fails', async () => {
        readyScene();
        hoisted.setSneakingFn.mockRejectedValue(
          new Error('not on the world clock')
        );
        renderView();
        const toggle = await screen.findByTestId('session-sneak-toggle');
        fireEvent.click(toggle);
        expect(await screen.findByText('not on the world clock')).toBeTruthy();
        expect(
          screen
            .getByTestId('session-sneak-toggle')
            .getAttribute('aria-pressed')
        ).toBe('false');
      });

      it('stays disabled until the re-read view lands, then shows the new mode', async () => {
        readyScene();
        renderView();
        const toggle = await screen.findByTestId('session-sneak-toggle');
        let landView: (value: { sightings: [] }) => void = () => undefined;
        hoisted.getViewFn.mockReturnValueOnce(
          new Promise((resolve) => {
            landView = resolve;
          })
        );
        fireEvent.click(toggle);
        await waitFor(() => expect(hoisted.setSneakingFn).toHaveBeenCalled());
        await waitFor(() => expect(hoisted.getViewFn).toHaveBeenCalled());
        // SetSneaking has answered; the view has not. Still the old mode, and
        // not pressable.
        const waiting = screen.getByTestId(
          'session-sneak-toggle'
        ) as HTMLButtonElement;
        expect(waiting.getAttribute('aria-pressed')).toBe('false');
        expect(waiting.disabled).toBe(true);
        fireEvent.click(waiting);
        expect(hoisted.setSneakingFn).toHaveBeenCalledTimes(1);
        landView({ sightings: [] });
        await waitFor(() => {
          const landed = screen.getByTestId(
            'session-sneak-toggle'
          ) as HTMLButtonElement;
          expect(landed.getAttribute('aria-pressed')).toBe('true');
          expect(landed.disabled).toBe(false);
        });
      });

      it('is absent until the view has been read', async () => {
        // A knowledge snapshot with no view yet: the server's mode is unknown,
        // so no toggle is drawn rather than a guessed false (R6).
        readyScene();
        hoisted.knowledgeWithoutView = true;
        hoisted.getViewFn.mockReturnValue(new Promise(() => {}));
        renderView();
        await screen.findByTestId('session-canvas');
        expect(screen.queryByTestId('session-sneak-toggle')).toBeNull();
      });

      it('is absent on the turn clock', async () => {
        readyTurn();
        renderView();
        await screen.findByTestId('session-canvas');
        await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalled());
        expect(screen.queryByTestId('session-sneak-toggle')).toBeNull();
        expect(hoisted.setSneakingFn).not.toHaveBeenCalled();
      });
    });

    it('renders an automatic failure from the event without a Search RPC', async () => {
      readySearchableScene();
      const result = deferredActs([
        makeAct(Family.PERCEPTION, {
          case: 'perception',
          value: {
            observer: memberParty('char-1'),
            sense: Sense.DISCOVERY,
            discovery: {
              ability: 'perception',
              roll: { total: 8, against: 12, beaten: false },
            },
          },
        } as Act['body']),
      ]);
      renderView();
      await screen.findByTestId('session-canvas');
      result.release();
      expect(await screen.findByText('You search')).toBeTruthy();
      // The server's verdict, not total against `against`: the line says
      // it, and the formula line carries the roll (#1301).
      expect(screen.getByText('failed perception check')).toBeTruthy();
      expect(
        screen.getByText('perception 8 vs DC 12 — not beaten')
      ).toBeTruthy();
      expect(screen.queryByTestId('session-combat-search-button')).toBeNull();
      expect(hoisted.searchFn).not.toHaveBeenCalled();
    });
  });

  it('replaces private equipment state directly from UnequipItem response without a read or client recompute', async () => {
    readyScene();
    const sword = { module: 'dnd5e', type: 'item', id: 'longsword' };
    const initial = privateCharacterData({
      equipped: { main_hand: sword },
      inventory: [
        {
          ref: sword,
          name: 'Longsword',
          statLine: '1d8 slashing',
          iconKey: '',
          kind: 'weapon',
          equipmentType: 'weapon',
          slotKeys: ['main_hand'],
        },
      ],
      slots: [
        { key: 'main_hand', displayLabel: 'Main Hand', accepts: ['weapon'] },
      ],
    });
    hoisted.getCharacterDataFn.mockResolvedValue({ character: initial });
    hoisted.unequipItemFn.mockResolvedValue({
      character: privateCharacterData({
        equipped: {},
        inventory: initial.inventory,
        slots: initial.slots,
        armorClassDetail: { total: 11, note: 'authoritative replacement' },
        mainHandDamage: '',
      }),
    });
    renderView();
    await screen.findByTestId('session-combat-equipment-button');
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.mainHandPresentation?.ref).toBe(
        'dnd5e:item:longsword'
      )
    );

    fireEvent.click(screen.getByTestId('session-combat-equipment-button'));
    await screen.findByTestId('equipment-popover');
    fireEvent.click(screen.getByTestId('equip-socket-main_hand'));

    await waitFor(() => expect(hoisted.unequipItemFn).toHaveBeenCalled());
    await waitFor(() =>
      within(screen.getByTestId('equipment-popover')).getByText('11')
    );
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.mainHandPresentation
      ).toBeUndefined()
    );
    expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(1);
  });

  it('shows the server’s refusal of an unequip in its own words and leaves the hand unchanged', async () => {
    readyScene();
    const sword = { module: 'dnd5e', type: 'item', id: 'longsword' };
    const initial = privateCharacterData({
      equipped: { main_hand: sword },
      inventory: [
        {
          ref: sword,
          name: 'Longsword',
          statLine: '1d8 slashing',
          iconKey: '',
          kind: 'weapon',
          equipmentType: 'weapon',
          slotKeys: ['main_hand'],
        },
      ],
      slots: [
        { key: 'main_hand', displayLabel: 'Main Hand', accepts: ['weapon'] },
      ],
    });
    hoisted.getCharacterDataFn.mockResolvedValue({ character: initial });
    hoisted.unequipItemFn.mockRejectedValue(
      new ConnectError('it is not your turn', Code.FailedPrecondition)
    );
    renderView();
    await screen.findByTestId('session-combat-equipment-button');
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.mainHandPresentation?.ref).toBe(
        'dnd5e:item:longsword'
      )
    );

    fireEvent.click(screen.getByTestId('session-combat-equipment-button'));
    await screen.findByTestId('equipment-popover');
    fireEvent.click(screen.getByTestId('equip-socket-main_hand'));

    expect(await screen.findByText('it is not your turn')).toBeTruthy();
    expect(hoisted.lastCanvasProps.current?.mainHandPresentation?.ref).toBe(
      'dnd5e:item:longsword'
    );
  });

  it('replaces the visible main hand directly from the authoritative EquipItem response', async () => {
    readyScene();
    const greatsword = {
      module: 'dnd5e',
      type: 'item',
      id: 'greatsword',
    };
    const inventory = [
      {
        ref: greatsword,
        name: 'Greatsword',
        statLine: '2d6 slashing',
        iconKey: '',
        kind: 'weapon',
        equipmentType: 'weapon',
        slotKeys: ['main_hand'],
      },
    ];
    const slots = [
      { key: 'main_hand', displayLabel: 'Main Hand', accepts: ['weapon'] },
    ];
    hoisted.getCharacterDataFn.mockResolvedValue({
      character: privateCharacterData({ equipped: {}, inventory, slots }),
    });
    hoisted.equipItemFn.mockResolvedValue({
      character: privateCharacterData({
        equipped: { main_hand: greatsword },
        inventory,
        slots,
        mainHandDamage: '2d6 slashing',
      }),
    });
    renderView();
    await screen.findByTestId('session-combat-equipment-button');
    expect(
      hoisted.lastCanvasProps.current?.mainHandPresentation
    ).toBeUndefined();

    fireEvent.click(screen.getByTestId('session-combat-equipment-button'));
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Greatsword — equip to Main Hand',
      })
    );

    await waitFor(() => expect(hoisted.equipItemFn).toHaveBeenCalled());
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.mainHandPresentation
      ).toMatchObject({
        ref: 'dnd5e:item:greatsword',
        weaponUrl: '/models/synty/weapons/greatsword.glb',
      })
    );
    expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(1);
  });

  it('synchronously resets and rereads private state when authenticated owner changes with the same session and character', async () => {
    readyScene();
    const secondOwner = deferred<{
      character: ReturnType<typeof privateCharacterData>;
    }>();
    hoisted.getCharacterDataFn
      .mockResolvedValueOnce({ character: privateCharacterData() })
      .mockReturnValueOnce(secondOwner.promise);
    const { rerender } = renderView();
    await screen.findByText('24/28');

    rerender(
      <SessionEncounterView
        sessionId="enc-1"
        characterId="char-1"
        playerId="player-2"
        onBack={() => {}}
      />
    );

    expect(screen.queryByText('24/28')).toBeNull();
    await screen.findByText(/loading private status/i);
    await waitFor(() =>
      expect(hoisted.getCharacterDataFn).toHaveBeenCalledTimes(2)
    );

    await act(async () => {
      secondOwner.resolve({
        character: privateCharacterData({
          playerId: 'player-2',
          hitPoints: { current: 9, max: 12, temp: 0 },
        }),
      });
      await secondOwner.promise;
    });
    await screen.findByText('9/12');
  });

  it('resets selection, Story/Debug, and private state on member change and fences stale map callbacks', async () => {
    readyTurn();
    const { rerender } = renderView();
    await screen.findByRole('button', { name: /longsword/i });
    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    const staleTargetClick = hoisted.lastCanvasProps.current?.onEntityClick;

    hoisted.getCharacterDataFn.mockResolvedValueOnce({
      character: privateCharacterData({
        playerId: 'player-2',
        level: 1,
        hitPoints: { current: 5, max: 5, temp: 0 },
      }),
    });
    hoisted.getRosterFn.mockResolvedValueOnce({
      members: [
        {
          id: 'char-2',
          kind: MemberKind.PLAYER,
          name: 'Bryn',
          classRef: 'fighter',
          raceRef: 'human',
          monsterRef: '',
        },
      ],
    });
    rerender(
      <SessionEncounterView
        sessionId="enc-1"
        characterId="char-2"
        playerId="player-2"
        onBack={() => {}}
      />
    );

    expect(screen.queryByText('24/28')).toBeNull();
    act(() => staleTargetClick?.('skeleton-1'));
    expect(hoisted.attackFn).not.toHaveBeenCalled();
    await waitFor(() => screen.getByText('5/5'));
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    await waitFor(() =>
      expect(hoisted.streamActsFn).toHaveBeenLastCalledWith(
        { session: 'enc-1', member: 'char-2', afterId: '' },
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      )
    );
    expect(hoisted.streamActsFn).not.toHaveBeenCalledWith(
      {
        session: 'enc-1',
        member: 'char-2',
        afterId: expect.stringMatching(/./),
      },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('shows reconnect status when the act stream ends, after catching up from GetStory', async () => {
    readyScene();
    hoisted.streamActsFn.mockImplementation(() => fakeStream([]));
    renderView();
    await waitFor(() => screen.getByText('Reconnecting…'));
    expect(hoisted.getStoryActsFn).toHaveBeenCalledWith(
      { session: 'enc-1', member: 'char-1', afterId: '', limit: 200 },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('announces the ending in a toast that seals nothing off, and leaves the log readable', async () => {
    // KIRK'S WALL (rpg-dnd5e-web#999). This used to assert the opposite: a
    // dialog with `aria-modal`, `inert` over the whole scene, and focus
    // dragged onto Leave. "no chance to look at the log. a toast we won or we
    // lost is sufficient. if we won maybe we wanna look around."
    readyTurn();
    const ended = deferredActs([
      clockAct(ClockMark.ENDED, { ending: 'boss-down' }),
    ]);
    const onBack = vi.fn();
    renderView({ onBack });
    await screen.findByTestId('session-combat-equipment-button');
    const underlyingEndTurn = await screen.findByRole('button', {
      name: /end turn/i,
    });

    ended.release();

    const toast = await screen.findByTestId('run-ended-toast');
    expect(toast.dataset.outcome).toBe('won');
    expect(toast.textContent).toContain('You won');
    expect(toast.textContent).toContain('The tomb is cleared.');

    // NOTHING IS SEALED OFF. No overlay, no dialog, no inert, no aria-hidden,
    // and the scene is still drawn and still reachable.
    expect(screen.queryByTestId('run-ended-overlay')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    const underlying = screen.getByTestId('session-encounter-content');
    expect(underlying.hasAttribute('inert')).toBe(false);
    expect(underlying.getAttribute('aria-hidden')).toBeNull();
    expect(underlying.style.pointerEvents).toBe('');
    screen.getByTestId('session-canvas');

    // THE LOG IS STILL THERE AND STILL SWITCHABLE. Reading is not playing.
    screen.getByTestId('session-combat-log');

    // FOCUS STAYS WHERE THE PLAYER LEFT IT. A status is announced, not seized.
    await waitFor(() => screen.getByTestId('run-ended-toast'));
    expect(document.activeElement).not.toBe(
      screen.getByRole('button', { name: 'Leave' })
    );

    // The verbs are still refused — visibly, now that the scene is live.
    expect(underlyingEndTurn.hasAttribute('disabled')).toBe(true);
    fireEvent.click(underlyingEndTurn);
    expect(hoisted.endTurnFn).not.toHaveBeenCalled();
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
      hoisted.lastCanvasProps.current?.onDoorClick?.('crypt-door');
    });
    expect(hoisted.moveFn).not.toHaveBeenCalled();
    expect(hoisted.openDoorFn).not.toHaveBeenCalled();

    // The modal's primary action kept its place and lost its power to gate.
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('says the party fell when the run ended in a wipe, and nothing leaves on its own', async () => {
    // `party_defeated` had NO case in the old table, so a wipe read "The run
    // has ended." — the one ending a player most wants named.
    readyTurn();
    const ended = deferredActs([
      clockAct(ClockMark.ENDED, { ending: 'party_defeated' }),
    ]);
    const onBack = vi.fn();
    renderView({ onBack });
    await screen.findByTestId('session-combat-equipment-button');

    ended.release();

    const toast = await screen.findByTestId('run-ended-toast');
    expect(toast.dataset.outcome).toBe('lost');
    expect(toast.textContent).toContain('You lost');
    expect(toast.textContent).toContain('The party fell.');
    expect(onBack).not.toHaveBeenCalled();
  });

  it('lets the player dismiss the toast and keep looking around', async () => {
    readyTurn();
    const ended = deferredActs([
      clockAct(ClockMark.ENDED, { ending: 'boss-down' }),
    ]);
    renderView();
    await screen.findByTestId('session-combat-equipment-button');

    ended.release();
    await screen.findByTestId('run-ended-toast');

    fireEvent.click(screen.getByTestId('run-ended-toast-dismiss'));

    expect(screen.queryByTestId('run-ended-toast')).toBeNull();
    screen.getByTestId('session-canvas');
    screen.getByTestId('session-combat-log');
  });

  it('synchronously disables declarations and movement preview when an event invalidates authority, then waits for both current snapshots', async () => {
    readyTurn();
    const update = deferredActs([clockAct(ClockMark.FIGHT_FORMED)]);
    renderView();
    const attack = await screen.findByRole('button', { name: /longsword/i });
    fireEvent.click(attack);
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    const staleTargetClick = hoisted.lastCanvasProps.current?.onEntityClick;

    const turnRefresh = deferred<unknown>();
    const affordRefresh = deferred<unknown>();
    hoisted.turnFn.mockReturnValue(turnRefresh.promise);
    hoisted.affordFn.mockReturnValue(affordRefresh.promise);
    update.release();

    await screen.findByText(/actions may be out of date/i);
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true);
    act(() => staleTargetClick?.('skeleton-1'));
    expect(hoisted.attackFn).not.toHaveBeenCalled();

    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
    await act(async () => {
      affordRefresh.resolve({
        clock: ClockKind.TURN,
        declarations: [
          attackDeclaration(),
          moveDeclaration(),
          endTurnDeclaration(),
        ],
      });
      await affordRefresh.promise;
    });
    expect(screen.getByText(/actions may be out of date/i)).toBeTruthy();
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true);

    await act(async () => {
      turnRefresh.resolve({
        clock: ClockKind.TURN,
        active: 'char-1',
        round: 2,
        order: ['char-1', 'skeleton-1'],
        participants: [
          participant('char-1', { active: true }),
          participant('skeleton-1'),
        ],
      });
      await turnRefresh.promise;
    });
    await waitFor(() =>
      expect(screen.queryByText(/actions may be out of date/i)).toBeNull()
    );
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(false);
  });

  it('recovers an Attack selector refusal with generic copy, refreshed provider why, cleared arm, and no retry', async () => {
    readyTurn();
    hoisted.attackFn.mockRejectedValue(
      new ConnectError('raw selector mismatch', Code.Aborted)
    );
    renderView();
    await screen.findByRole('button', { name: /longsword/i });

    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.TURN,
      declarations: [
        attackDeclaration({
          available: false,
          why: create(ShortfallSchema, {
            reason: ShortfallReason.NO_BUDGET,
            text: 'Action already spent.',
          }),
        }),
        moveDeclaration(),
        endTurnDeclaration(),
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: /longsword/i }));
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });

    await screen.findByText(
      'That option changed; review your current actions.'
    );
    expect(screen.queryByText(/raw selector mismatch/i)).toBeNull();
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    await waitFor(() =>
      screen.getByText(
        'That option changed; review your current actions. Action already spent.'
      )
    );
    expect(hoisted.attackFn).toHaveBeenCalledTimes(1);
  });

  it('shows an Attack refusal sentence (FAILED_PRECONDITION) as the server wrote it (rpg-project#925)', async () => {
    readyTurn();
    hoisted.attackFn.mockRejectedValue(
      new ConnectError('Guard bars the way', Code.FailedPrecondition)
    );
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /longsword/i }));
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
    });

    await screen.findByText('Guard bars the way');
    expect(
      screen.queryByText('That option changed; review your current actions.')
    ).toBeNull();
    expect(screen.queryByText(/failed_precondition/i)).toBeNull();
    expect(hoisted.attackFn).toHaveBeenCalledTimes(1);
  });

  it('recovers an End Turn selector refusal instead of swallowing it and never retries', async () => {
    readyTurn();
    hoisted.endTurnFn.mockRejectedValue(
      new ConnectError('stale end selector', Code.Aborted)
    );
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /end turn/i }));

    await screen.findByText(
      'That option changed; review your current actions.'
    );
    expect(screen.queryByText(/stale end selector/i)).toBeNull();
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    expect(hoisted.endTurnFn).toHaveBeenCalledTimes(1);
  });

  it('recovers a stale Move declaration (ABORTED, rpg-api#1238) through the stale declaration path', async () => {
    readyTurn();
    hoisted.moveFn.mockRejectedValue(
      new ConnectError('selector no longer current', Code.Aborted)
    );
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /move/i }));
    const turnRefresh = deferred<unknown>();
    const affordRefresh = deferred<unknown>();
    hoisted.turnFn.mockReturnValue(turnRefresh.promise);
    hoisted.affordFn.mockReturnValue(affordRefresh.promise);
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });

    await screen.findByText(
      'That option changed; review your current actions.'
    );
    expect(screen.queryByText(/selector no longer current/i)).toBeNull();
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true);
    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    expect(hoisted.moveFn).toHaveBeenCalledTimes(1);
  });

  it('recovers an ambiguous Attack failure without retrying or leaving old declarations executable', async () => {
    readyTurn();
    const attackFailure = deferred<unknown>();
    hoisted.attackFn.mockReturnValue(attackFailure.promise);
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /longsword/i }));
    const oldEndTurn = screen.getByRole('button', { name: /end turn/i });
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    const oldTargetClick = hoisted.lastCanvasProps.current?.onEntityClick;
    act(() => oldTargetClick?.('skeleton-1'));

    const turnRefresh = deferred<unknown>();
    const affordRefresh = deferred<unknown>();
    hoisted.turnFn.mockReturnValue(turnRefresh.promise);
    hoisted.affordFn.mockReturnValue(affordRefresh.promise);
    await act(async () => {
      attackFailure.reject(
        new ConnectError('temporary upstream failure', Code.Unavailable)
      );
      try {
        await attackFailure.promise;
      } catch {
        // The controller owns the rejected command promise.
      }
    });

    await screen.findByText(/Attack failed:.*temporary upstream failure/i);
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true);
    expect((oldEndTurn as HTMLButtonElement).disabled).toBe(true);
    act(() => {
      oldTargetClick?.('skeleton-1');
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    fireEvent.click(oldEndTurn);
    expect(hoisted.attackFn).toHaveBeenCalledTimes(1);
    expect(hoisted.moveFn).not.toHaveBeenCalled();
    expect(hoisted.endTurnFn).not.toHaveBeenCalled();
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
  });

  it('recovers an ambiguous End Turn failure without retrying or leaving old declarations executable', async () => {
    readyTurn();
    const endTurnFailure = deferred<unknown>();
    hoisted.endTurnFn.mockReturnValue(endTurnFailure.promise);
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /longsword/i }));
    const oldEndTurn = screen.getByRole('button', { name: /end turn/i });
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([
        'skeleton-1',
      ])
    );
    const oldTargetClick = hoisted.lastCanvasProps.current?.onEntityClick;
    fireEvent.click(oldEndTurn);

    const turnRefresh = deferred<unknown>();
    const affordRefresh = deferred<unknown>();
    hoisted.turnFn.mockReturnValue(turnRefresh.promise);
    hoisted.affordFn.mockReturnValue(affordRefresh.promise);
    await act(async () => {
      endTurnFailure.reject(new Error('unknown transport outcome'));
      try {
        await endTurnFailure.promise;
      } catch {
        // The controller owns the rejected command promise.
      }
    });

    await screen.findByText('End turn failed: unknown transport outcome');
    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true);
    expect((oldEndTurn as HTMLButtonElement).disabled).toBe(true);
    act(() => {
      oldTargetClick?.('skeleton-1');
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });
    fireEvent.click(oldEndTurn);
    expect(hoisted.endTurnFn).toHaveBeenCalledTimes(1);
    expect(hoisted.attackFn).not.toHaveBeenCalled();
    expect(hoisted.moveFn).not.toHaveBeenCalled();
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
  });

  it('fails closed malformed provider target kinds for Attack, Move, and End Turn dispatch', async () => {
    readyTurn([
      attackDeclaration({ targetKind: TargetKind.PATH }),
      create(DeclarationSchema, {
        ...moveDeclaration(),
        targetKind: TargetKind.MEMBER,
      }),
      create(DeclarationSchema, {
        ...endTurnDeclaration(),
        targetKind: TargetKind.MEMBER,
      }),
    ]);
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /longsword/i }));
    fireEvent.click(screen.getByRole('button', { name: /end turn/i }));
    act(() => {
      hoisted.lastCanvasProps.current?.onEntityClick?.('skeleton-1');
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });

    expect(hoisted.lastCanvasProps.current?.attackableTargets).toEqual([]);
    expect(hoisted.lastCanvasProps.current?.turnLocked).toBe(true);
    expect(hoisted.attackFn).not.toHaveBeenCalled();
    expect(hoisted.moveFn).not.toHaveBeenCalled();
    expect(hoisted.endTurnFn).not.toHaveBeenCalled();
  });
});

describe('Loot on a placed thing (rpg-project#1842)', () => {
  function placedSighting(id: string, name: string) {
    return create(PropSightingSchema, {
      name,
      currentVia: ['sight'],
      shape: {
        case: 'placed',
        value: {
          id,
          lootable: true,
          placement: { origin: { x: 5, y: 0 }, width: 1, depth: 1 },
          cells: [{ x: 1, y: 0 }],
        },
      },
      presentation: {
        id,
        ref: 'dnd5e:props:dagger',
        origin: { x: 5, y: 0 },
        heightScale: 1,
      },
    });
  }

  it('lists bodies first, then placed targets in sighting order, and sends the placement id', async () => {
    readyScene();
    hoisted.getLootFn.mockResolvedValue(create(GetLootResponseSchema));
    hoisted.lootFn.mockResolvedValue(create(LootResponseSchema));
    hoisted.getViewFn.mockResolvedValue(
      create(GetViewResponseSchema, {
        sightings: ['skeleton-2', 'skeleton-1'].map((id) => ({
          subject: id,
          name: id,
          kind: MemberKind.MONSTER,
          currentVia: ['sight'],
          seen: { position: { x: 1, y: 0 }, standing: Standing.DOWNED },
        })),
        props: [
          placedSighting('z-sword', 'Ceremonial Blade'),
          placedSighting('a-dagger', ''),
        ],
      })
    );
    renderView();

    await screen.findByTestId('session-combat-loot-skeleton-1');
    expect(
      screen
        .getAllByTestId(/session-combat-loot-/)
        .map((button) => button.textContent)
    ).toEqual([
      '🖐Loot skeleton-2',
      '🖐Loot skeleton-1',
      '🖐Loot Ceremonial Blade',
      '🖐Loot a dagger',
    ]);
    await act(async () => {
      fireEvent.click(screen.getByTestId('session-combat-loot-z-sword'));
    });
    const preview = within(screen.getByRole('dialog', { name: 'Loot' }));
    await act(async () => {
      fireEvent.click(preview.getByRole('button', { name: 'Loot' }));
    });
    expect(hoisted.lootFn).toHaveBeenCalledWith({
      session: 'enc-1',
      member: 'char-1',
      target: 'z-sword',
    });
  });

  it('after a loot act, stops drawing and offering a placement the next view reports empty', async () => {
    readyScene();
    const stream = liveActs();
    hoisted.getViewFn.mockResolvedValue(
      create(GetViewResponseSchema, {
        props: [placedSighting('floor-sword', 'Longsword')],
      })
    );
    renderView();
    const drawnIds = () =>
      hoisted.lastCanvasProps.current?.scene.propPresentations?.map(
        (prop) => prop.id
      );
    await waitFor(() => expect(drawnIds()).toContain('floor-sword'));
    const initialOffer = screen.queryByTestId(
      'session-combat-loot-floor-sword'
    );

    hoisted.getViewFn.mockResolvedValue(
      create(GetViewResponseSchema, {
        props: [
          {
            observedEmpty: true,
            shape: { case: 'placed', value: { id: 'floor-sword' } },
          },
        ],
      })
    );
    stream.push(
      create(ActSchema, {
        session: 'enc-1',
        id: actId(),
        family: Family.ACT,
        body: { case: 'loot', value: { by: memberParty('char-1') } },
      })
    );
    await waitFor(() => expect(drawnIds()).toEqual([]));
    expect(initialOffer).not.toBeNull();
    expect(screen.queryByTestId('session-combat-loot-floor-sword')).toBeNull();
  });

  describe('Loot preview (#1852)', () => {
    const body = 'skeleton-1';
    const placement = 'floor-sword';
    const items = [
      { id: 'torches', name: 'Torch', count: 3, owned: false },
      { id: 'dagger', name: 'Dagger', count: 1, owned: false },
    ];
    const owned = { id: 'key', name: 'Vault Key', count: 1, owned: true };
    const held = [{ id: 'chalice', name: 'Chalice' }];
    const params = { session: 'enc-1', member: 'char-1', target: body };

    beforeEach(() => {
      readyTurn([]);
      hoisted.getViewFn.mockResolvedValue(
        create(GetViewResponseSchema, {
          sightings: [
            {
              subject: body,
              name: 'Skeleton',
              kind: MemberKind.MONSTER,
              currentVia: ['sight'],
              seen: { position: { x: 1, y: 0 }, standing: Standing.DOWNED },
            },
          ],
          props: [placedSighting(placement, 'Longsword')],
        })
      );
      hoisted.getLootFn.mockResolvedValue(
        create(GetLootResponseSchema, { items })
      );
      hoisted.lootFn.mockResolvedValue(create(LootResponseSchema));
    });

    async function choose(target = body) {
      renderView();
      const offer = await screen.findByTestId(`session-combat-loot-${target}`);
      await act(async () => {
        fireEvent.click(offer);
      });
    }

    const panel = () => within(screen.getByRole('dialog', { name: 'Loot' }));
    const lootButton = () =>
      panel().getByRole<HTMLButtonElement>('button', { name: 'Loot' });
    const tick = (name: string | RegExp) =>
      panel().getByRole<HTMLInputElement>('checkbox', { name });

    it.each([body, placement])(
      'reads %s instead of looting it on selection',
      async (target) => {
        hoisted.getLootFn.mockReturnValue(new Promise(() => {}));
        await choose(target);
        expect(hoisted.lootFn).not.toHaveBeenCalled();
        expect(hoisted.getLootFn).toHaveBeenCalledExactlyOnceWith({
          ...params,
          target,
        });
        expect(panel().getByRole('status').textContent).toMatch(/looking/i);
        expect(
          panel()
            .getAllByRole('button')
            .map((button) => button.textContent)
        ).toEqual(['Close']);
      }
    );

    it('shows stacks, single items, held things, and already-owned items with their proper ticks', async () => {
      hoisted.getLootFn.mockResolvedValue(
        create(GetLootResponseSchema, { items: [...items, owned], held })
      );
      await choose();
      expect(tick(/Torch.*3/).checked).toBe(true);
      expect(tick('Dagger').checked).toBe(true);
      expect(tick('Dagger').disabled).toBe(false);
      expect(tick(/Chalice.*comes with it/i).checked).toBe(true);
      expect(tick(/Chalice.*comes with it/i).disabled).toBe(true);
      expect(tick(/Vault Key.*already ha/i).checked).toBe(false);
      expect(tick(/Vault Key.*already ha/i).disabled).toBe(true);
    });

    it.each([false, true])(
      'sends only the items the player unticked (untick Torch: %s)',
      async (untick) => {
        hoisted.getLootFn.mockResolvedValue(
          create(GetLootResponseSchema, { items: [...items, owned], held })
        );
        await choose();
        if (untick) fireEvent.click(tick(/Torch/));
        fireEvent.click(lootButton());
        await waitFor(() =>
          expect(hoisted.lootFn).toHaveBeenCalledExactlyOnceWith(
            untick ? { ...params, leave: ['torches'] } : params
          )
        );
      }
    );

    it('offers two item rows and an enabled Loot button for a body with two items', async () => {
      await choose();
      expect(panel().getAllByRole('checkbox')).toHaveLength(2);
      expect(lootButton().disabled).toBe(false);
    });

    it('says there is nothing to carry and still lets the player Loot an empty body', async () => {
      hoisted.getLootFn.mockResolvedValue(create(GetLootResponseSchema));
      await choose();
      expect(panel().getByText(/nothing to carry/i)).toBeTruthy();
      expect(panel().queryAllByRole('checkbox')).toHaveLength(0);
      expect(lootButton().disabled).toBe(false);
      fireEvent.click(lootButton());
      await waitFor(() =>
        expect(hoisted.lootFn).toHaveBeenCalledExactlyOnceWith(params)
      );
    });

    it('closes without another read, a Loot call, or a notice', async () => {
      await choose();
      fireEvent.click(panel().getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog', { name: 'Loot' })).toBeNull();
      expect(hoisted.getLootFn).toHaveBeenCalledTimes(1);
      expect(hoisted.lootFn).not.toHaveBeenCalled();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('shows the server’s GetLoot refusal and offers only Close', async () => {
      hoisted.getLootFn.mockRejectedValue(
        new ConnectError('You cannot see that body.', Code.NotFound)
      );
      await choose();
      expect(panel().getByRole('alert').textContent).toBe(
        'You cannot see that body.'
      );
      expect(
        panel()
          .getAllByRole('button')
          .map((button) => button.textContent)
      ).toEqual(['Close']);
      expect(hoisted.lootFn).not.toHaveBeenCalled();
    });

    it('disables duplicate submits, then keeps the ticks and shows the server’s Loot refusal', async () => {
      let refuse!: (error: Error) => void;
      hoisted.lootFn.mockReturnValue(
        new Promise((_resolve, reject) => {
          refuse = reject;
        })
      );
      await choose();
      fireEvent.click(tick(/Torch/));
      fireEvent.click(lootButton());
      expect(lootButton().disabled).toBe(true);
      fireEvent.click(lootButton());
      expect(hoisted.lootFn).toHaveBeenCalledTimes(1);
      await act(async () =>
        refuse(
          new ConnectError('It is not your turn.', Code.FailedPrecondition)
        )
      );
      expect(panel().getByRole('alert').textContent).toBe(
        'It is not your turn.'
      );
      expect(tick(/Torch/).checked).toBe(false);
      expect(tick('Dagger').checked).toBe(true);
      expect(lootButton().disabled).toBe(false);
    });

    it('closes the panel after a successful Loot', async () => {
      await choose();
      await act(async () => {
        fireEvent.click(lootButton());
      });
      expect(hoisted.lootFn).toHaveBeenCalledExactlyOnceWith(params);
      expect(screen.queryByRole('dialog', { name: 'Loot' })).toBeNull();
    });
  });
});

describe('a placed footprint on the hold beats (rpg-dnd5e-web#1182)', () => {
  it('a DROPPED beat does not mint a bare cell prop when the viewer never saw the pick-up', async () => {
    // A member who joined after the pick-up (or remounted) has no
    // `heldPropsRef` memory; the only thing that says "placed, not cell" is
    // the authored universe `placedPropIds`. The patch must leave the atlas
    // alone — no bare cell prop under the footprint's id — and let the
    // scheduled refetch restore it (rpg-api-protos#356).
    hoisted.dungeonSceneResult.placedPropIds = new Set(['reliquary']);
    const beats = deferredActs([
      makeAct(Family.ACT, {
        case: 'drop',
        value: {
          by: memberParty('char-1'),
          prop: { kind: PartyKind.PROP, id: 'reliquary' },
          cell: { x: 5, y: 7 },
        },
      } as Act['body']),
    ]);
    readyScene();
    hoisted.atlasResult.applyReveal.mockClear();
    renderView();
    await screen.findByTestId('session-canvas');
    beats.release();
    await waitFor(() =>
      expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(1)
    );
    expect(hoisted.atlasResult.applyReveal).not.toHaveBeenCalled();
    expect(hoisted.lastCanvasProps.current?.scene.props).toHaveLength(0);
    // A dropped narrative beat supplies no object shape. Only an observation
    // may introduce the footprint; no cell prop is invented from its ID.
  });
});

describe('the Leave button learns what the viewer carries (rpg-dnd5e-web#927)', () => {
  it('names the drop once a HELD beat says this member is carrying', async () => {
    // THE OTHER INTEGRATION POINT. `viewerHoldings.ts` has its own unit
    // test and `CombatExperience` has its own; nothing proved the view
    // ever connects them. Deleting the `setViewerHolding` line left the
    // whole suite green while the button silently stopped warning — which
    // is the walk finding this PR exists to fix.
    const held = deferredActs([
      makeAct(Family.ACT, {
        case: 'hold',
        value: {
          by: memberParty('char-1'),
          prop: { kind: PartyKind.PROP, id: 'heirloom' },
        },
      } as Act['body']),
    ]);
    readyScene();
    renderView();

    const leave = await screen.findByTestId('session-combat-leave-button');
    // Before the beat: nothing known to be carried, so no cost claimed.
    expect(leave.textContent).toBe('🚪Leave');

    held.release();
    await waitFor(() =>
      expect(
        screen.getByTestId('session-combat-leave-button').textContent
      ).toBe('🚪Leave (drops the heirloom)')
    );
  });

  it('goes quiet again when the member drops it', async () => {
    readyScene();
    const stream = liveActs();
    renderView();
    await screen.findByTestId('session-combat-leave-button');

    stream.push(
      makeAct(Family.ACT, {
        case: 'hold',
        value: {
          by: memberParty('char-1'),
          prop: { kind: PartyKind.PROP, id: 'heirloom' },
        },
      } as Act['body'])
    );
    await waitFor(() =>
      expect(
        screen.getByTestId('session-combat-leave-button').textContent
      ).toBe('🚪Leave (drops the heirloom)')
    );
    stream.push(
      makeAct(Family.ACT, {
        case: 'drop',
        value: {
          by: memberParty('char-1'),
          prop: { kind: PartyKind.PROP, id: 'heirloom' },
        },
      } as Act['body'])
    );
    await waitFor(() =>
      expect(
        screen.getByTestId('session-combat-leave-button').textContent
      ).toBe('🚪Leave')
    );
  });

  it('goes quiet when the member hands the thing to another (rpg-project#1503)', async () => {
    readyScene();
    const stream = liveActs();
    renderView();
    await screen.findByTestId('session-combat-leave-button');
    const prop = { kind: PartyKind.PROP, id: 'purse' };
    stream.push(
      makeAct(Family.ACT, {
        case: 'hold',
        value: { by: memberParty('char-1'), prop },
      } as Act['body'])
    );
    await waitFor(() =>
      expect(
        screen.getByTestId('session-combat-leave-button').textContent
      ).toBe('🚪Leave (drops the purse)')
    );
    stream.push(
      makeAct(Family.ACT, {
        case: 'hold',
        value: {
          by: memberParty('skeleton-1'),
          from: memberParty('char-1'),
          prop,
        },
      } as Act['body'])
    );
    await waitFor(() =>
      expect(
        screen.getByTestId('session-combat-leave-button').textContent
      ).toBe('🚪Leave')
    );
  });

  describe('the inventory screen lists what is held (rpg-project#1512)', () => {
    const prop = (id: string) => ({ kind: PartyKind.PROP, id });
    const hold = (by: string, id: string, from?: string) =>
      makeAct(Family.ACT, {
        case: 'hold',
        value: {
          by: memberParty(by),
          prop: prop(id),
          ...(from ? { from: memberParty(from) } : {}),
        },
      } as Act['body']);
    const heldLines = () =>
      within(screen.getByTestId('held-things'))
        .queryAllByRole('listitem')
        .map((li) => li.textContent);
    async function openPanel() {
      readyScene();
      const stream = liveActs();
      renderView();
      fireEvent.click(
        await screen.findByTestId('session-combat-equipment-button')
      );
      await screen.findByTestId('equipment-popover');
      return stream;
    }

    it('with nothing held the open panel says so', async () => {
      await openPanel();
      const section = screen.getByTestId('held-things');
      expect(within(section).getByText('Holding')).toBeTruthy();
      expect(within(section).getByText('Nothing held.')).toBeTruthy();
    });

    it('a pick-up, and a hand-over to the viewer, each list the thing at once', async () => {
      const stream = await openPanel();
      expect(screen.getByText('Nothing held.')).toBeTruthy();
      stream.push(hold('char-1', 'heirloom'));
      await waitFor(() => expect(heldLines()).toEqual(['heirloom']));
      stream.push(hold('char-1', 'brass-key', 'gate-1'));
      await waitFor(() =>
        expect(heldLines()).toEqual(['heirloom', 'brass key'])
      );
    });

    it('handing the thing over takes it off the list and the panel reads "Nothing held."', async () => {
      const stream = await openPanel();
      stream.push(hold('char-1', 'purse'));
      await waitFor(() => expect(heldLines()).toEqual(['purse']));
      stream.push(hold('gate-1', 'purse', 'char-1'));
      await waitFor(() =>
        expect(screen.getByText('Nothing held.')).toBeTruthy()
      );
      expect(heldLines()).toEqual([]);
    });

    it('another member’s holding is not in the viewer’s list, beside one that is', async () => {
      const stream = await openPanel();
      stream.push(hold('skeleton-1', 'crown'));
      stream.push(hold('char-1', 'heirloom'));
      await waitFor(() => expect(heldLines()).toEqual(['heirloom']));
    });

    it('the Leave button’s words are unchanged, from the same fold the list reads', async () => {
      const stream = await openPanel();
      stream.push(hold('char-1', 'heirloom'));
      await waitFor(() => expect(heldLines()).toEqual(['heirloom']));
      expect(
        screen.getByTestId('session-combat-leave-button').textContent
      ).toBe('🚪Leave (drops the heirloom)');
    });
  });

  it('says nothing about a holding that belongs to somebody else', async () => {
    // Somebody else's pickup first, then the viewer's own. The second
    // beat is what proves the first was DELIVERED and ignored rather than
    // merely slow — a label that named the crown would be this client
    // warning about a holding it does not have.
    const beats = deferredActs([
      makeAct(Family.ACT, {
        case: 'hold',
        value: {
          by: memberParty('skeleton-1'),
          prop: { kind: PartyKind.PROP, id: 'crown' },
        },
      } as Act['body']),
      makeAct(Family.ACT, {
        case: 'hold',
        value: {
          by: memberParty('char-1'),
          prop: { kind: PartyKind.PROP, id: 'heirloom' },
        },
      } as Act['body']),
    ]);
    readyScene();
    renderView();
    await screen.findByTestId('session-combat-leave-button');

    beats.release();
    await waitFor(() =>
      expect(
        screen.getByTestId('session-combat-leave-button').textContent
      ).toBe('🚪Leave (drops the heirloom)')
    );
    expect(
      screen.getByTestId('session-combat-leave-button').textContent
    ).not.toContain('crown');
  });
});

describe('the camera starts the way the dungeon says (rpg-project#374)', () => {
  it('aims it by the atlas’s authored start facing', () => {
    // THE INTEGRATION POINT. `startAzimuth` — the seed `SessionScene`
    // hands `useCameraControls` as its `initialAzimuth` option — has its
    // own mounted-hook test, but nothing proved the view ever hands the
    // atlas's word DOWN to it, and reading the facing from anywhere but
    // `GetAtlasResponse.start` is the one thing the design forbids.
    readyScene();
    hoisted.atlasResult.atlas = {
      ...pointyAtlas(),
      start: { at: { x: 0, y: 0 }, facing: 'e' },
    } as typeof hoisted.atlasResult.atlas;
    renderView();
    return waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.startFacing).toBe('e')
    );
  });

  it('hands it nothing when the author stated no facing', () => {
    // Empty is the zero value telling the truth, and the canvas seats the
    // camera exactly where it always has.
    readyScene();
    hoisted.atlasResult.atlas = {
      ...pointyAtlas(),
      start: { at: { x: 0, y: 0 }, facing: '' },
    } as typeof hoisted.atlasResult.atlas;
    renderView();
    return waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.startFacing).toBeUndefined()
    );
  });

  it('hands it nothing for a dungeon with no start at all', () => {
    // The wire OMITS `start` when nobody authored one, rather than sending
    // a zero-valued one — so this is the ordinary case for every dungeon
    // written before the field existed.
    readyScene();
    renderView();
    return waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.startFacing).toBeUndefined()
    );
  });
});

describe('every actor walks, not just you (rpg-dnd5e-web#961)', () => {
  const sightingOf = (
    subject: string,
    x: number,
    y: number,
    currentVia: string[] = ['sight']
  ) => ({
    subject,
    name: subject,
    kind: MemberKind.PLAYER,
    seen: { position: { x, y }, standing: Standing.UP },
    passage: Passage.PASS_THROUGH,
    currentVia,
  });

  it("assembles a peer's arriving steps into one route the canvas can animate", async () => {
    readyScene();
    // A movement only animates for an actor the viewer can actually see, so
    // the peer has to be a LIVE sighting for this to mean anything.
    hoisted.getViewFn.mockResolvedValue({
      sightings: [sightingOf('scout', 0, 0)],
    });
    // A walk reaches a witness as one act carrying its path (rpg-project#630).
    const steps = deferredActs([
      walkAct('scout', [
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 },
      ]),
    ]);

    renderView();
    await waitFor(() => expect(hoisted.lastCanvasProps.current).not.toBeNull());
    // The peer must be a live sighting BEFORE their steps arrive — a beat for
    // someone the viewer cannot see is deliberately not banked.
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.otherMembers?.some(
          (m) => m.subject === 'scout'
        )
      ).toBe(true)
    );
    steps.release();

    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.movements?.get('scout')?.route
      ).toHaveLength(3)
    );
    const movement = hoisted.lastCanvasProps.current?.movements?.get('scout');
    // Wire axial (q, r) bridged to cube — the route the walk clip steps along.
    expect(movement?.route).toEqual([
      { x: 1, y: -1, z: 0 },
      { x: 2, y: -2, z: 0 },
      { x: 3, y: -3, z: 0 },
    ]);
    // A sequence that never advances is exactly what used to leave every
    // non-local actor snapping in its idle pose.
    expect(movement?.seq).toBeGreaterThan(0);
  });

  it('a remembered actor banks no route — a ghost snaps, it does not walk', async () => {
    readyScene();
    // `currentVia: []` is a held MEMORY, not a live sighting. The wire still
    // sends this actor's steps (the audience for a step is the whole
    // roster), so without a visibility gate the route would sit here and
    // replay the moment they were sighted again. Kirk, 2026-09-07: "I saw
    // the skeleton move when it was a ghost, which is when we would teleport."
    hoisted.getViewFn.mockResolvedValue({
      sightings: [sightingOf('skeleton-1', 4, 0, [])],
    });
    const steps = deferredActs([
      walkAct('skeleton-1', [
        { x: 5, y: 0 },
        { x: 6, y: 0 },
      ]),
    ]);

    renderView();
    await waitFor(() => expect(hoisted.lastCanvasProps.current).not.toBeNull());
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.otherMembers?.some(
          (m) => m.subject === 'skeleton-1'
        )
      ).toBe(true)
    );
    const viewCallsBefore = hoisted.getViewFn.mock.calls.length;
    steps.release();
    // A non-local movement beat invalidates the view, so this fires only
    // once the beats have actually been handled — no arbitrary sleep.
    await waitFor(() =>
      expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(
        viewCallsBefore
      )
    );

    expect(
      hoisted.lastCanvasProps.current?.movements?.get('skeleton-1')
    ).toBeUndefined();
  });

  it('does not double-drive the local player, whose route arrives whole from their own Move answer', async () => {
    readyScene();
    const mine = deferredActs([walkAct('char-1', [{ x: 1, y: 0 }])]);

    renderView();
    await waitFor(() => expect(hoisted.lastCanvasProps.current).not.toBeNull());
    mine.release();

    await waitFor(() => expect(hoisted.whereResult.refetch).toHaveBeenCalled());
    expect(
      hoisted.lastCanvasProps.current?.movements?.get('char-1')
    ).toBeUndefined();
  });
});

/**
 * ONE FLOOR-CLICK SEAM, TWO MEANINGS. The map has exactly one handler for a
 * click that lands on the ground, and what it means depends on whether the
 * player is holding a spell that needs aiming. Walking is what it means the
 * rest of the time, which is nearly always.
 */
describe('the ground click while a cell cast is armed', () => {
  function armedTurn() {
    readyTurn([cellCastDeclaration(), moveDeclaration(), endTurnDeclaration()]);
  }

  it('sends the clicked cell to the cast and walks nowhere', async () => {
    armedTurn();
    hoisted.castFn.mockResolvedValue({ caught: [] });
    renderView();

    await waitFor(() => screen.getByTestId('session-canvas'));
    fireEvent.click(await screen.findByRole('button', { name: /move/i }));
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /thunderwave/i }));
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);

    await act(async () => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
      await Promise.resolve();
    });

    expect(hoisted.castFn).toHaveBeenCalledTimes(1);
    expect(hoisted.castFn.mock.calls[0]![0]).toEqual({
      session: 'enc-1',
      member: 'char-1',
      declarationId: 'v1.cast.thunderwave',
      target: '',
      targets: [],
      // The same cube-to-wire conversion a walk's own path cells go through,
      // reused rather than re-derived: one coordinate space, one converter.
      cell: { x: 1, y: 0 },
    });
    expect(hoisted.moveFn).not.toHaveBeenCalled();
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);
  });

  it('does nothing when no combat action is selected', async () => {
    armedTurn();
    renderView();

    await waitFor(() => screen.getByTestId('session-canvas'));
    await screen.findByRole('button', { name: /thunderwave/i });
    expect(hoisted.lastCanvasProps.current?.movementPreviewEnabled).toBe(false);

    act(() => {
      hoisted.lastCanvasProps.current?.onHexClick?.({ x: 1, y: -1, z: 0 });
    });

    expect(hoisted.moveFn).not.toHaveBeenCalled();
    expect(hoisted.castFn).not.toHaveBeenCalled();
  });

  it("casts at a clicked creature's observed occupied cell and never falls through to Move or MEMBER targeting", async () => {
    armedTurn();
    hoisted.getViewFn.mockResolvedValue({
      sightings: [
        {
          subject: 'skeleton-1',
          name: 'Skeleton',
          kind: MemberKind.MONSTER,
          seen: { position: { x: 1, y: 0 }, standing: Standing.UP },
          currentVia: ['sight'],
          passage: Passage.BLOCKED,
        },
      ],
    });
    hoisted.castFn.mockResolvedValue({ caught: [] });
    renderView();

    await waitFor(() => screen.getByTestId('session-canvas'));
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.otherMembers?.some(
          (candidate) => candidate.subject === 'skeleton-1'
        )
      ).toBe(true)
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /thunderwave/i })
    );
    expect(hoisted.lastCanvasProps.current?.cellAimEnabled).toBe(true);
    const occupied = hoisted.lastCanvasProps.current?.otherMembers?.find(
      (candidate) => candidate.subject === 'skeleton-1'
    )?.position;
    expect(occupied).toEqual({ x: 1, y: -1, z: 0 });

    await act(async () => {
      // SessionCanvas routes the entity mesh through this same cell seam;
      // this integration pins its one cube-to-wire conversion and cast owner.
      if (occupied) hoisted.lastCanvasProps.current?.onHexClick?.(occupied);
      await Promise.resolve();
    });

    expect(hoisted.castFn).toHaveBeenCalledWith({
      session: 'enc-1',
      member: 'char-1',
      declarationId: 'v1.cast.thunderwave',
      target: '',
      targets: [],
      cell: { x: 1, y: 0 },
    });
    expect(hoisted.attackFn).not.toHaveBeenCalled();
    expect(hoisted.moveFn).not.toHaveBeenCalled();
  });
});

describe('fog of war: draw what the seat knows (rpg-project#586)', () => {
  /** Wrap the default snapshot so its view carries `visible_cells`. */
  function seeing(cells: { x: number; y: number }[]) {
    const base = hoisted.getKnowledgeFn.getMockImplementation()!;
    hoisted.getKnowledgeFn.mockImplementation(async (...args: unknown[]) => {
      const snapshot = (await base(...args)) as GetKnowledgeResponse;
      snapshot.view ??= create(GetViewResponseSchema);
      snapshot.view.visibleCells = cells.map((c) => create(PositionSchema, c));
      return snapshot;
    });
    // Every later GetView answers the same seen-now.
    const baseView = hoisted.getViewFn.getMockImplementation();
    hoisted.getViewFn.mockImplementation(async (...args: unknown[]) => ({
      ...((await baseView?.(...args)) ?? {}),
      visibleCells: cells,
    }));
  }

  it('lights visible_cells, greys the rest of the atlas, and draws nothing else', async () => {
    readyScene();
    seeing([{ x: 0, y: 0 }]);
    renderView();
    const probe = await screen.findByTestId('seat-knowledge');
    expect(probe.dataset.seenCells).toBe('0,0,0');
    expect(probe.dataset.rememberedCells).toBe('1,-1,0');
    const scene = hoisted.lastCanvasProps.current?.scene;
    expect(scene?.floorLitByCell?.get('0,0,0')).toBe(1);
    expect(scene?.floorLitByCell?.get('1,-1,0')).toBeLessThan(1);
    expect([...(scene?.floorLitByCell?.keys() ?? [])].sort()).toEqual([
      '0,0,0',
      '1,-1,0',
    ]);
  });

  it('keeps a remembered room and last-seen guard in shadow until the return walk lands', async () => {
    readyTurn();
    const stream = liveActs();
    const path = [1, 2, 3].map((x) => ({ x, y: 0 }));
    const start = { x: 0, y: 0 };
    const room = { x: 4, y: 0 };
    hoisted.atlasResult.atlas = pointyAtlas({ cells: [start, ...path, room] });
    const guard = (subject: string, x: number, live: boolean) => ({
      subject,
      name: subject,
      kind: MemberKind.MONSTER,
      seen: { position: { x, y: 0 }, standing: Standing.UP },
      currentVia: live ? ['sight'] : [],
      passage: Passage.PASS_THROUGH,
    });
    const base = hoisted.getKnowledgeFn.getMockImplementation()!;
    const memory = {
      visibleCells: [start],
      sightings: [guard('captain', 4, false)],
    };
    hoisted.getKnowledgeFn.mockImplementation(async (...args: unknown[]) => ({
      ...(await base(...args)),
      view: create(GetViewResponseSchema, memory),
    }));
    hoisted.getViewFn.mockResolvedValue(memory);
    hoisted.moveFn.mockResolvedValue({
      steps: path.map((position) => ({ position })),
    });
    renderView();
    const canvas = () => hoisted.lastCanvasProps.current!;
    const light = () => canvas().scene?.floorLitByCell?.get('4,-4,0');
    const actors = () =>
      canvas().otherMembers?.map((m) => [
        m.subject,
        m.remembered,
        m.position.x,
      ]);
    const move = await screen.findByRole('button', { name: /move/i });
    await waitFor(() => expect(actors()).toEqual([['captain', true, 4]]));
    expect(light()).toBe(0);
    fireEvent.click(move);
    act(() => canvas().onHexClick?.({ x: 3, y: -3, z: 0 }));
    await waitFor(() =>
      expect(canvas().movements?.get('char-1')?.route).toHaveLength(3)
    );
    const seq = canvas().movements!.get('char-1')!.seq;
    const reads = hoisted.getViewFn.mock.calls.length;
    hoisted.getViewFn.mockResolvedValue({
      visibleCells: [...path, room],
      sightings: [guard('captain', 5, true), guard('gate-2', 4, true)],
    });
    const walk = walkAct('char-1', path);
    const gain = makeAct(Family.PERCEPTION, {
      case: 'perception',
      value: {
        observer: memberParty('char-1'),
        sense: Sense.SIGHT,
        sighted: { gained: ['captain', 'gate-2'], knowledgeChanged: true },
      },
    } as Act['body']);
    gain.act = walk.act;
    act(() => stream.push(walk, gain));
    await waitFor(() =>
      expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(reads)
    );
    for (const x of [1, 2]) {
      act(() => canvas().onLocalLanding?.(seq, { x, y: -x, z: 0 }));
      expect(light()).toBe(0);
      expect(actors()).toEqual([['captain', true, 4]]);
    }
    act(() => {
      canvas().onLocalLanding?.(seq, { x: 3, y: -3, z: 0 });
      canvas().onMovementPainted?.('char-1', seq, 3);
    });
    await waitFor(() => expect(light()).toBe(1));
    expect(actors()).toEqual([
      ['captain', false, 5],
      ['gate-2', false, 4],
    ]);
  });

  it('re-reads the view on the member’s own move, so seen-now follows the seat', async () => {
    readyScene();
    const live = deferredActs([walkAct('char-1', [{ x: 1, y: 0 }])]);
    renderView();
    await screen.findByTestId('session-canvas');
    const before = hoisted.getViewFn.mock.calls.length;
    live.release();
    await waitFor(() =>
      expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(before)
    );
  });
});

describe('the red floor: paint the zones the server sent (sneaking, rpg-project#619)', () => {
  /** Wrap the default snapshot so its view carries `watch_zones`. */
  function watched(
    zones: { watcher: string; cells: { x: number; y: number }[] }[]
  ) {
    const wire = () =>
      zones.map((z) =>
        create(WatchZoneSchema, {
          watcher: z.watcher,
          cells: z.cells.map((c) => create(PositionSchema, c)),
        })
      );
    const base = hoisted.getKnowledgeFn.getMockImplementation()!;
    hoisted.getKnowledgeFn.mockImplementation(async (...args: unknown[]) => {
      const snapshot = (await base(...args)) as GetKnowledgeResponse;
      snapshot.view ??= create(GetViewResponseSchema);
      snapshot.view.watchZones = wire();
      return snapshot;
    });
    const baseView = hoisted.getViewFn.getMockImplementation();
    hoisted.getViewFn.mockImplementation(async (...args: unknown[]) => ({
      ...((await baseView?.(...args)) ?? {}),
      watchZones: wire(),
    }));
  }

  it('hands the floor exactly the cells of the view’s zones', async () => {
    readyScene();
    watched([
      { watcher: 'knight-1', cells: [{ x: 1, y: 0 }] },
      { watcher: 'knight-2', cells: [{ x: 1, y: 0 }] },
    ]);
    renderView();
    const probe = await screen.findByTestId('seat-knowledge');
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.scene?.watchZoneCells).toEqual(
        new Set(['1,-1,0'])
      )
    );
    expect(probe.dataset.watchZoneCells).toBe('1,-1,0');
  });

  it('a walking watcher’s zone waits for its token: never ahead of it (rpg-project#630)', async () => {
    readyScene();
    const zoneAt = (x: number) => [
      create(WatchZoneSchema, {
        watcher: 'scout',
        cells: [create(PositionSchema, { x, y: 0 })],
      }),
    ];
    let walked = false;
    // Read at call time, so the view after the walk sees the scout at its end.
    const sighting = () => ({
      subject: 'scout',
      name: 'scout',
      kind: MemberKind.MONSTER,
      seen: { position: { x: walked ? 3 : 0, y: 0 }, standing: Standing.UP },
      passage: Passage.PASS_THROUGH,
      currentVia: ['sight'],
    });
    const base = hoisted.getKnowledgeFn.getMockImplementation()!;
    hoisted.getKnowledgeFn.mockImplementation(async (...args: unknown[]) => {
      const snapshot = (await base(...args)) as GetKnowledgeResponse;
      snapshot.view ??= create(GetViewResponseSchema);
      snapshot.view.watchZones = zoneAt(walked ? 5 : 1);
      snapshot.view.sightings = [
        sighting(),
      ] as unknown as typeof snapshot.view.sightings;
      return snapshot;
    });
    hoisted.getViewFn.mockImplementation(async () => ({
      sightings: [sighting()],
      watchZones: zoneAt(walked ? 5 : 1),
    }));
    const walk = deferredActs([
      walkAct('scout', [
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 },
      ]),
    ]);
    renderView();
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.scene?.watchZoneCells).toEqual(
        new Set(['1,-1,0'])
      )
    );
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.otherMembers?.some(
          (m) => m.subject === 'scout'
        )
      ).toBe(true)
    );

    // The walk lands, and the view it triggers already holds the zone the
    // scout casts from where it stops.
    const reads = hoisted.getViewFn.mock.calls.length;
    walked = true;
    walk.release();
    await waitFor(() =>
      expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(reads)
    );
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.movements?.get('scout')?.route
      ).toHaveLength(3)
    );
    // Authority already refreshed; the cursor still holds this rendered body.
    expect(hoisted.lastCanvasProps.current?.heldMovementMembers).toEqual(
      new Set(['scout'])
    );
    // The token is still walking: the floor keeps the zone it showed.
    expect(hoisted.lastCanvasProps.current?.scene?.watchZoneCells).toEqual(
      new Set(['1,-1,0'])
    );

    // The canvas paints the walk to its end: the new zone lands with it.
    const seq = hoisted.lastCanvasProps.current!.movements!.get('scout')!.seq;
    act(() =>
      hoisted.lastCanvasProps.current?.onMovementPainted?.('scout', seq, 3)
    );
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.scene?.watchZoneCells).toEqual(
        new Set(['5,-5,0'])
      )
    );
    expect(hoisted.lastCanvasProps.current?.heldMovementMembers).toEqual(
      new Set()
    );
  });

  it('a view with no zones hands the floor none', async () => {
    readyScene();
    watched([]);
    renderView();
    const probe = await screen.findByTestId('seat-knowledge');
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.scene).toBeTruthy()
    );
    expect(
      hoisted.lastCanvasProps.current?.scene?.watchZoneCells
    ).toBeUndefined();
    expect(probe.dataset.watchZoneCells).toBe('');
  });
});

describe('completion-driven remote movement seam', () => {
  it('retires active and queued walks when a scene error unmounts the cached canvas', async () => {
    readyScene();
    const sightings = () =>
      ['commoner', 'pedlar'].map((subject, index) => ({
        subject,
        name: subject,
        kind: MemberKind.MONSTER,
        seen: { position: { x: index * 3, y: 0 }, standing: Standing.UP },
        passage: Passage.PASS_THROUGH,
        currentVia: ['sight'],
      }));
    const base = hoisted.getKnowledgeFn.getMockImplementation()!;
    hoisted.getKnowledgeFn.mockImplementation(async (...args: unknown[]) => {
      const snapshot = (await base(...args)) as GetKnowledgeResponse;
      snapshot.view ??= create(GetViewResponseSchema);
      snapshot.view.sightings =
        sightings() as unknown as typeof snapshot.view.sightings;
      return snapshot;
    });
    hoisted.getViewFn.mockImplementation(async () => ({
      sightings: sightings(),
    }));
    const stream = deferredActs([
      walkAct('commoner', [{ x: 1, y: 0 }]),
      walkAct('pedlar', [{ x: 4, y: 0 }]),
    ]);
    const { rerender } = renderView();
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.otherMembers).toHaveLength(2)
    );
    stream.release();
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.movements?.has('commoner')).toBe(
        true
      )
    );

    hoisted.dungeonSceneResult.error =
      'The authored room is temporarily unreadable.';
    rerender(
      <SessionEncounterView
        sessionId="enc-1"
        characterId="char-1"
        playerId="player-1"
        onBack={() => {}}
      />
    );
    expect(screen.getByTestId('scene-presentation-error')).toBeTruthy();
    expect(screen.queryByTestId('session-canvas')).toBeNull();
    // No paint acknowledgement is possible while the canvas is gone.
    hoisted.dungeonSceneResult.error = null;
    rerender(
      <SessionEncounterView
        sessionId="enc-1"
        characterId="char-1"
        playerId="player-1"
        onBack={() => {}}
      />
    );
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.heldMovementMembers?.size).toBe(0)
    );
    expect(hoisted.lastCanvasProps.current?.movements?.has('commoner')).toBe(
      false
    );
    expect(hoisted.lastCanvasProps.current?.movements?.has('pedlar')).toBe(
      false
    );
  });

  it('releases the next world walker only after the current rendered route completes', async () => {
    readyScene();
    let delivered = false;
    const zones = () => [
      create(WatchZoneSchema, {
        watcher: 'pedlar',
        cells: [create(PositionSchema, { x: delivered ? 7 : 3, y: 0 })],
      }),
    ];
    const sightings = () =>
      ['commoner', 'pedlar'].map((subject, index) => ({
        subject,
        name: subject,
        kind: MemberKind.MONSTER,
        seen: { position: { x: index * 3, y: 0 }, standing: Standing.UP },
        passage: Passage.PASS_THROUGH,
        currentVia: ['sight'],
      }));
    const base = hoisted.getKnowledgeFn.getMockImplementation()!;
    hoisted.getKnowledgeFn.mockImplementation(async (...args: unknown[]) => {
      const snapshot = (await base(...args)) as GetKnowledgeResponse;
      snapshot.view ??= create(GetViewResponseSchema);
      snapshot.view.sightings =
        sightings() as unknown as typeof snapshot.view.sightings;
      snapshot.view.watchZones = zones();
      return snapshot;
    });
    hoisted.getViewFn.mockImplementation(async () => ({
      sightings: sightings(),
      watchZones: zones(),
    }));
    const stream = deferredActs([
      walkAct('commoner', [{ x: 1, y: 0 }]),
      walkAct('pedlar', [{ x: 4, y: 0 }]),
    ]);
    renderView();
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.otherMembers).toHaveLength(2)
    );
    delivered = true;
    const reads = hoisted.getViewFn.mock.calls.length;
    stream.release();
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.movements?.has('commoner')).toBe(
        true
      )
    );
    expect(hoisted.lastCanvasProps.current?.movements?.has('pedlar')).toBe(
      false
    );
    expect(hoisted.lastCanvasProps.current?.heldMovementMembers).toEqual(
      new Set(['commoner', 'pedlar'])
    );
    await waitFor(() =>
      expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(reads)
    );
    expect(hoisted.lastCanvasProps.current?.scene?.watchZoneCells).toEqual(
      new Set(['3,-3,0'])
    );
    const seq =
      hoisted.lastCanvasProps.current!.movements!.get('commoner')!.seq;
    act(() =>
      hoisted.lastCanvasProps.current?.onMovementPainted?.('commoner', seq, 1)
    );
    await waitFor(() =>
      expect(hoisted.lastCanvasProps.current?.movements?.has('pedlar')).toBe(
        true
      )
    );
    expect(hoisted.lastCanvasProps.current?.heldMovementMembers).toEqual(
      new Set(['pedlar'])
    );
  });
});

describe('the act funnel (rpg-project#630)', () => {
  function readyDoor() {
    readyTurn();
    hoisted.atlasResult.atlas = pointyAtlas({
      boundaries: [
        {
          from: { x: 0, y: 0 },
          to: { x: 1, y: 0 },
          blocksMovement: true,
          blocksLineOfSight: true,
        },
      ],
      doorways: [
        { connection: 'crypt-door', from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
      ],
    });
    hoisted.getDoorsFn.mockResolvedValue({
      doors: [{ door: 'crypt-door', state: DoorState.CLOSED, dc: 0 }],
    });
  }

  it('no v1 stream subscription', async () => {
    readyTurn();
    liveActs();
    renderView();
    await waitFor(() => expect(hoisted.streamActsFn).toHaveBeenCalled());
    await screen.findByTestId('session-canvas');
    expect(hoisted.streamEventsFn).not.toHaveBeenCalled();
    expect(hoisted.getStoryFn).not.toHaveBeenCalled();
  });

  it('door act clears door notice', async () => {
    readyDoor();
    hoisted.openDoorFn.mockResolvedValue({});
    const acts = liveActs();
    renderView();
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.doors?.get('crypt-door')?.state
      ).toBe(DoorState.CLOSED)
    );
    act(() => hoisted.lastCanvasProps.current?.onDoorClick?.('crypt-door'));
    await screen.findByText('The door opens.');

    act(() =>
      acts.push(
        makeAct(Family.ACT, {
          case: 'door',
          value: {
            by: memberParty('bard-1'),
            door: 'crypt-door',
            state: 'open',
          },
        } as Act['body'])
      )
    );
    await waitFor(() =>
      expect(screen.queryByText('The door opens.')).toBeNull()
    );
  });

  it('ended clock ends the run', async () => {
    readyTurn();
    const acts = liveActs();
    renderView();
    await screen.findByTestId('session-combat-equipment-button');
    expect(screen.queryByTestId('run-ended-toast')).toBeNull();

    act(() => acts.push(clockAct(ClockMark.ENDED, { ending: 'boss-down' })));

    const toast = await screen.findByTestId('run-ended-toast');
    expect(toast.dataset.outcome).toBe('won');
    expect(
      screen.getByRole('button', { name: /end turn/i }).hasAttribute('disabled')
    ).toBe(true);
  });

  it('a refused act still revokes authority and refreshes turn and afford', async () => {
    readyTurn();
    const acts = liveActs();
    renderView();
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(1));
    act(() =>
      acts.push(
        create(ActSchema, {
          session: 'enc-1',
          id: actId(),
          family: Family.ACT,
          refused: true,
          refusal: 'undecoded',
        })
      )
    );
    await waitFor(() => expect(hoisted.turnFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalledTimes(2));
  });
});

describe('a shout caught through a wall, through the live feed (rpg-dnd5e-web#1416)', () => {
  it('toasts the shout’s words once and the pedlar’s reply not at all', async () => {
    readyScene();
    const stream = liveActs();
    renderView();
    await screen.findByTestId('session-combat-free-roam');
    // The barbarian's acts as the castle record held them (session
    // 3b24f584…): the bard walks out front, shouts to the pedlar one room
    // away, and the pedlar answers in a voice too low to carry.
    const tag = 'speak:01M78FGHHV78EWWRWPNWDNF0NV';
    const shoutId = '01M78FGHJ06DQ1TCHHP1FEZY2W';
    const replyId = '01M78FGHJ35J2A5W3Z97SK78FN';
    const said = (id: string, value: Record<string, unknown>) =>
      create(ActSchema, {
        session: 'enc-1',
        id,
        act: tag,
        verb: 'speak',
        family: Family.ACT,
        perceived: { senses: [Sense.HEARING] },
        body: { case: 'speech', value },
      } as never);
    await act(async () => {
      stream.push(
        create(ActSchema, {
          ...walkAct('char-9', [
            { x: -5, y: 14 },
            { x: -2, y: 14 },
          ]),
          id: '01M78FGAE20R71H688DNV2P3BC',
          act: 'move:01M78FGA8B329K5AB08KHQTCN5',
        })
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    await act(async () => {
      stream.push(
        said(shoutId, {
          utterance: 'u952',
          words: 'Oi! Pedlar! What have you got to sell?',
          option: 'hail-the-pedlar',
          hops: 1,
          loudness: 3, // LOUDNESS_SHOUT
          place: { x: -2, y: 14 },
        }),
        said(replyId, {
          utterance: 'u957',
          hops: 1,
          loudness: 2, // LOUDNESS_SPEAK
          place: { x: 0, y: 14 },
        })
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    const notices = await screen.findByTestId('story-notices');
    await waitFor(() =>
      within(notices).getByText(
        'Someone shouts: “Oi! Pedlar! What have you got to sell?”'
      )
    );
    expect(within(notices).queryByText('You hear voices')).toBeNull();
    expect(within(notices).queryByText('You hear a voice')).toBeNull();
    expect(notices.querySelectorAll('article')).toHaveLength(1);
  });
});

describe('the run’s sharing mode (rpg-project#935)', () => {
  it('sits on the world-clock plate in the server’s words', async () => {
    readyScene();
    hoisted.getStatusFn.mockResolvedValue({ partySharing: PartySharing.VIEW });
    renderView();
    const plate = await screen.findByTestId('session-combat-free-roam');
    await waitFor(() =>
      expect(within(plate).getByText('Shared view')).toBeTruthy()
    );
  });

  it('a failed status read shows nothing and the view carries on', async () => {
    readyScene();
    hoisted.getStatusFn.mockRejectedValue(new Error('unavailable'));
    renderView();
    const plate = await screen.findByTestId('session-combat-free-roam');
    expect(within(plate).getByText('Free roam')).toBeTruthy();
    await waitFor(() => expect(hoisted.getStatusFn).toHaveBeenCalled());
    expect(screen.queryByTestId('sharing-mode')).toBeNull();
  });
});

describe('click a placed prop (rpg-project#959, the operator’s grate)', () => {
  /** The kitchen: the grate is a PLACED footprint on cell (1,0), and the
   * Speak row offers its two ways. */
  function kitchen(where = { x: 0, y: 0 }) {
    readyScene();
    hoisted.whereResult.position = where;
    hoisted.atlasResult.atlas = pointyAtlas({
      placed: [{ id: 'grate', cells: [{ x: 1, y: 0 }] }],
    });
    hoisted.affordFn.mockResolvedValue({
      clock: ClockKind.WORLD,
      declarations: [
        create(DeclarationSchema, {
          id: 'v2.speak.sealed.1',
          verb: Verb.SPEAK,
          available: true,
          targetKind: TargetKind.MEMBER,
          interactOptions: [
            create(InteractOptionSchema, {
              propId: 'grate',
              optionId: 'to-chapel',
              doWords: 'You lift the grate and take the way up.',
              available: true,
            }),
          ],
        }),
      ],
    });
  }
  const GRATE = { x: 1, y: -1, z: 0 };

  it('a click on the grate’s cell opens its menu, and walks nowhere', async () => {
    kitchen();
    renderView();
    await screen.findByTestId('session-combat-free-roam');
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalled());
    await act(async () => {
      hoisted.lastCanvasProps.current?.onHexClick?.(GRATE);
    });
    expect(await screen.findByText('What do you do with grate?')).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: 'You lift the grate and take the way up.',
      })
    ).toBeTruthy();
    expect(hoisted.moveFn).not.toHaveBeenCalled();
  });

  it('standing on the grate, a click on your own figure (or a friend on it) opens its menu', async () => {
    kitchen({ x: 1, y: 0 });
    renderView();
    await screen.findByTestId('session-combat-free-roam');
    await waitFor(() => expect(hoisted.affordFn).toHaveBeenCalled());
    let opened = false;
    await act(async () => {
      opened =
        hoisted.lastCanvasProps.current?.onPropUnderFigure?.(GRATE) ?? false;
    });
    expect(opened).toBe(true);
    expect(await screen.findByText('What do you do with grate?')).toBeTruthy();
    expect(hoisted.moveFn).not.toHaveBeenCalled();
  });

  it('a figure on a cell with no prop keeps its click', async () => {
    kitchen();
    renderView();
    await screen.findByTestId('session-combat-free-roam');
    let opened = true;
    await act(async () => {
      opened =
        hoisted.lastCanvasProps.current?.onPropUnderFigure?.({
          x: 0,
          y: 0,
          z: 0,
        }) ?? true;
    });
    expect(opened).toBe(false);
  });
});

describe('a key opens the door (rpg-project#1448)', () => {
  function readyLockedDoor() {
    readyTurn();
    hoisted.atlasResult.atlas = pointyAtlas({
      boundaries: [
        {
          from: { x: 0, y: 0 },
          to: { x: 1, y: 0 },
          blocksMovement: true,
          blocksLineOfSight: true,
        },
      ],
      doorways: [
        { connection: 'crypt-door', from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
      ],
    });
    hoisted.getDoorsFn.mockResolvedValue({
      doors: [{ door: 'crypt-door', state: DoorState.LOCKED, dc: 12 }],
    });
  }

  async function clickTheLockedDoor() {
    renderView();
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.doors?.get('crypt-door')?.state
      ).toBe(DoorState.LOCKED)
    );
    act(() => hoisted.lastCanvasProps.current?.onDoorClick?.('crypt-door'));
  }

  it('says the key opened it, by the key’s name', async () => {
    readyLockedDoor();
    hoisted.unlockFn.mockResolvedValue({
      beaten: true,
      total: 0,
      dc: 0,
      key: { item: 'dnd5e:items:crypt-key', name: 'crypt key' },
    });

    await clickTheLockedDoor();

    await screen.findByText(
      'You unlock it with the crypt key. The door swings open.'
    );
    expect(screen.queryByText(/Picked the lock/)).toBeNull();
  });

  it('names the key by its id when its name is empty', async () => {
    readyLockedDoor();
    hoisted.unlockFn.mockResolvedValue({
      beaten: true,
      total: 0,
      dc: 0,
      key: { item: 'dnd5e:items:crypt-key', name: '' },
    });

    await clickTheLockedDoor();

    await screen.findByText(
      'You unlock it with the dnd5e:items:crypt-key. The door swings open.'
    );
  });

  it('reads a beaten roll as it always did', async () => {
    readyLockedDoor();
    hoisted.unlockFn.mockResolvedValue({ beaten: true, total: 17, dc: 12 });

    await clickTheLockedDoor();

    await screen.findByText(
      'Picked the lock — 17 vs DC 12. The door swings open.'
    );
  });

  it('reads a failed roll as it always did', async () => {
    readyLockedDoor();
    hoisted.unlockFn.mockResolvedValue({ beaten: false, total: 9, dc: 12 });

    await clickTheLockedDoor();

    await screen.findByText('The lock holds — 9 vs DC 12.');
  });

  it('shows the server’s refusal for a key-only lock, as it sent it', async () => {
    readyLockedDoor();
    const sentence = 'the lock on crypt-door opens only to its key';
    hoisted.unlockFn.mockRejectedValue(
      new ConnectError(sentence, Code.FailedPrecondition)
    );

    await clickTheLockedDoor();

    await screen.findByText(new RegExp(sentence));
    expect(screen.queryByText(/Picked the lock/)).toBeNull();
  });
});

describe('a notice the member’s own door click made stays (rpg-project#1448)', () => {
  const ownDoorAct = () =>
    makeAct(Family.ACT, {
      case: 'door',
      value: {
        by: memberParty('char-1'),
        door: 'enc-1/crypt-door',
        state: 'open',
      },
    } as Act['body']);

  function readyDoorIn(state: DoorState) {
    readyTurn();
    hoisted.atlasResult.atlas = pointyAtlas({
      boundaries: [
        {
          from: { x: 0, y: 0 },
          to: { x: 1, y: 0 },
          blocksMovement: true,
          blocksLineOfSight: true,
        },
      ],
      doorways: [
        { connection: 'crypt-door', from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
      ],
    });
    hoisted.getDoorsFn.mockResolvedValue({
      doors: [{ door: 'crypt-door', state, dc: 12 }],
    });
  }

  async function clickDoor(state: DoorState) {
    renderView();
    await waitFor(() =>
      expect(
        hoisted.lastCanvasProps.current?.doors?.get('crypt-door')?.state
      ).toBe(state)
    );
    act(() => hoisted.lastCanvasProps.current?.onDoorClick?.('crypt-door'));
  }

  /** Push a door act and wait until the page has handled it: a door act
   * schedules the view read, which is observable. */
  async function deliver(acts: ReturnType<typeof liveActs>, door: Act) {
    const before = hoisted.getViewFn.mock.calls.length;
    act(() => acts.push(door));
    await waitFor(() =>
      expect(hoisted.getViewFn.mock.calls.length).toBeGreaterThan(before)
    );
  }

  it('keeps the key sentence when the member’s own door act lands after the response', async () => {
    readyDoorIn(DoorState.LOCKED);
    hoisted.unlockFn.mockResolvedValue({
      beaten: true,
      total: 0,
      dc: 0,
      key: { item: 'dnd5e:items:crypt-key', name: 'crypt key' },
    });
    const acts = liveActs();
    await clickDoor(DoorState.LOCKED);
    await screen.findByText(
      'You unlock it with the crypt key. The door swings open.'
    );

    await deliver(acts, ownDoorAct());

    expect(
      screen.getByText(
        'You unlock it with the crypt key. The door swings open.'
      )
    ).toBeTruthy();
  });

  it('keeps the picked-lock line when the member’s own door act lands after the response', async () => {
    readyDoorIn(DoorState.LOCKED);
    hoisted.unlockFn.mockResolvedValue({ beaten: true, total: 17, dc: 12 });
    const acts = liveActs();
    await clickDoor(DoorState.LOCKED);
    await screen.findByText(
      'Picked the lock — 17 vs DC 12. The door swings open.'
    );

    await deliver(acts, ownDoorAct());

    expect(
      screen.getByText('Picked the lock — 17 vs DC 12. The door swings open.')
    ).toBeTruthy();
  });

  it('keeps “The door opens.” when the member’s own door act lands after the response', async () => {
    readyDoorIn(DoorState.CLOSED);
    hoisted.openDoorFn.mockResolvedValue({});
    const acts = liveActs();
    await clickDoor(DoorState.CLOSED);
    await screen.findByText('The door opens.');

    await deliver(acts, ownDoorAct());

    expect(screen.getByText('The door opens.')).toBeTruthy();
  });

  it('shows the sentence when the member’s own door act lands before the response', async () => {
    readyDoorIn(DoorState.LOCKED);
    let resolveUnlock!: (value: object) => void;
    hoisted.unlockFn.mockReturnValue(
      new Promise<object>((resolve) => {
        resolveUnlock = resolve;
      })
    );
    const acts = liveActs();
    await clickDoor(DoorState.LOCKED);
    await waitFor(() => expect(hoisted.unlockFn).toHaveBeenCalledTimes(1));

    await deliver(acts, ownDoorAct());
    await act(async () =>
      resolveUnlock({
        beaten: true,
        total: 0,
        dc: 0,
        key: { item: 'dnd5e:items:crypt-key', name: 'crypt key' },
      })
    );

    await screen.findByText(
      'You unlock it with the crypt key. The door swings open.'
    );
  });

  it('still clears the notice when another member’s door act lands', async () => {
    readyDoorIn(DoorState.LOCKED);
    hoisted.unlockFn.mockResolvedValue({
      beaten: true,
      total: 0,
      dc: 0,
      key: { item: 'dnd5e:items:crypt-key', name: 'crypt key' },
    });
    const acts = liveActs();
    await clickDoor(DoorState.LOCKED);
    await screen.findByText(
      'You unlock it with the crypt key. The door swings open.'
    );

    act(() =>
      acts.push(
        makeAct(Family.ACT, {
          case: 'door',
          value: {
            by: memberParty('bard-1'),
            door: 'enc-1/crypt-door',
            state: 'closed',
          },
        } as Act['body'])
      )
    );

    await waitFor(() =>
      expect(
        screen.queryByText(
          'You unlock it with the crypt key. The door swings open.'
        )
      ).toBeNull()
    );
  });
});

describe('SessionEncounterView game tables (rpg-project#1683)', () => {
  /** A table with char-1 under the cup, and one face-turning offer. */
  function cuppedTable(turnMove: string) {
    return create(GameTableSchema, {
      id: 'table-1',
      name: 'The table',
      game: {
        id: 'g',
        name: 'G',
        dice: 5,
        sides: 6,
        keepAtLeast: 1,
        faceScores: [1, 2, 3, 4, 5, 6],
        slots: [],
      },
      seats: [{ memberId: 'char-1', guard: false }],
      hand: {
        potCopper: 0,
        activeMemberId: 'char-1',
        seats: [{ memberId: 'char-1', rolled: [5, 1, 6, 2], underCup: true }],
      },
      cheats: [
        { name: 'Palm', kind: 'turn', skill: 'dnd5e:skill:sleight-of-hand' },
      ],
      offers: {
        moves: [
          create(TableMoveOfferSchema, {
            sends: TableMoveSend.TURN,
            move: turnMove,
            skill: 'dnd5e:skill:sleight-of-hand',
            pieces: [0],
            faces: [2, 4],
          }),
        ],
      },
    });
  }

  it('a turn on a named offer reaches the request with that name; an unnamed offer sends none', async () => {
    readyScene();
    hoisted.listTablesFn.mockResolvedValue({
      tables: [cuppedTable('palm')],
      refused: [],
    });
    hoisted.tableMoveFn.mockResolvedValue({});
    const view = renderView();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn die 1' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Turn to 4' }));
    });
    expect(hoisted.tableMoveFn).toHaveBeenCalledTimes(1);
    expect(hoisted.tableMoveFn.mock.calls[0]![0]).toEqual({
      session: 'enc-1',
      member: 'char-1',
      tableId: 'table-1',
      move: { case: 'turn', value: { index: 0, face: 4, move: 'palm' } },
    });
    view.unmount();

    hoisted.tableMoveFn.mockClear();
    hoisted.listTablesFn.mockResolvedValue({
      tables: [cuppedTable('')],
      refused: [],
    });
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn die 1' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Turn to 4' }));
    });
    expect(hoisted.tableMoveFn.mock.calls[0]![0].move).toEqual({
      case: 'turn',
      value: { index: 0, face: 4 },
    });
  });

  it('a refused table in the list reaches the screen with its words, beside the readable one', async () => {
    readyScene();
    hoisted.listTablesFn.mockResolvedValue({
      tables: [cuppedTable('palm')],
      refused: [
        { tableId: 'old-table', words: 'saved before the table changed' },
      ],
    });
    renderView();
    // Positive first: the readable table is drawn.
    expect(
      await screen.findByRole('button', { name: 'Turn die 1' })
    ).toBeTruthy();
    const row = await screen.findByTestId('table-refused-old-table');
    expect(row.textContent).toContain('saved before the table changed');
    expect(within(row).queryAllByRole('button')).toHaveLength(0);
  });
});

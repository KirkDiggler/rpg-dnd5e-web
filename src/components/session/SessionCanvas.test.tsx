/**
 * SessionScene R3F smoke test — mirrors HexEntity.test.tsx's mocking
 * approach (stub the asset loaders so this test is about wiring, not
 * assets) and SyntyHexWall.test.tsx's pattern of rendering the
 * Canvas-content component directly through the test renderer's own root
 * rather than nesting a second `<Canvas>` inside it.
 */
import type { AuthoredWallRun } from '@/components/session/atlasWallRuns';
import { CHARACTER_CUSTOMIZATION_CATALOG } from '@/generated/characterCustomizationCatalog';
import {
  NPC_ACTIVITY_PROFILES,
  NPC_WEAPON_SETS,
} from '@/generated/npcAppearanceCatalog';
import { __resetDungeonShellProviderForTests } from '@/rendering/dungeonShellProvider';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import { create } from '@bufbuild/protobuf';
import {
  HairCustomizationSchema,
  OutfitCustomizationSchema,
  StyleSelectionSchema,
  type HairCustomization,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/customization/v1alpha1/types_pb';
import type {
  Footprint,
  PublicMemberInfo,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  FootprintOrigin,
  FootprintShape,
  MemberKind,
  PublicMemberInfoSchema,
  Standing,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { useThree } from '@react-three/fiber';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { readFileSync } from 'node:fs';
import { useEffect, useLayoutEffect, useMemo, type ReactElement } from 'react';
import * as THREE from 'three';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { cellBoundingBox } from '../../author/hexGeometry';
import type { AbsoluteFloorTile } from '../../hooks/dungeonMapGeometry';
import { buildDungeonLightingFacts } from '../../rendering/dungeonLighting';
import { facingToYaw } from '../hex-grid/facingYaw';
import { cubeToWorld } from '../hex-grid/hexMath';
import { buildAtlasPathIndex } from './atlasPath';
import type { Scene3D } from './atlasToScene3D';
import type { DoorGapPiece } from './atlasWallRuns';

vi.mock('@react-three/fiber', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@react-three/fiber')>();
  const useLoader = (loader: unknown) =>
    loader === THREE.TextureLoader ? new THREE.Texture() : new THREE.Group();
  useLoader.preload = () => {};
  useLoader.clear = () => {};
  return { ...actual, useLoader };
});

vi.mock('./local-world-die/LocalWorldDieLayer', () => ({
  LocalWorldDieWarmup: () => <group name="dice-runtime-entry-warmup" />,
}));

const gltfMockState = vi.hoisted(() => ({
  failedUrls: new Set<string>(),
  pendingUrls: new Set<string>(),
  requests: [] as string[],
  textureRequests: [] as string[],
  pending: new Promise<never>(() => undefined),
}));

// Watches what the canvas hands each entity while rendering the real one.
const entityPropsSeen = vi.hoisted(
  () => new Map<string, { statusActivityRef?: string }>()
);
vi.mock('../hex-grid/HexEntity', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hex-grid/HexEntity')>();
  return {
    ...actual,
    HexEntity: (props: Parameters<typeof actual.HexEntity>[0]) => {
      entityPropsSeen.set(props.entityId, props);
      return actual.HexEntity(props);
    },
  };
});

const mediumHumanoidMockState = vi.hoisted(() => ({
  markerPrefix: '__test-medium-humanoid__',
}));

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  __resetDungeonShellProviderForTests();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
});

afterEach(() => {
  gltfMockState.failedUrls.clear();
  gltfMockState.pendingUrls.clear();
  gltfMockState.requests.length = 0;
  gltfMockState.textureRequests.length = 0;
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
});

vi.mock('@react-three/drei', () => {
  const makeSkinned = (name: string, accessory: boolean) => {
    const scene = new THREE.Group();
    const root = new THREE.Bone();
    root.name = 'Root';
    const head = new THREE.Bone();
    head.name = 'Head';
    root.add(head);
    const bones = accessory ? [root, head] : [root, head];
    if (!accessory) {
      const hand = new THREE.Bone();
      hand.name = 'Hand_R';
      const offHand = new THREE.Bone();
      offHand.name = 'Hand_L';
      head.add(hand, offHand);
      bones.push(hand, offHand);
    }
    const mesh = new THREE.SkinnedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    // Precise downed bounds evaluate the skinned vertices, not the bind box.
    const count = mesh.geometry.getAttribute('position').count;
    mesh.geometry.setAttribute(
      'skinIndex',
      new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4)
    );
    const weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) weights[i * 4] = 1;
    mesh.geometry.setAttribute(
      'skinWeight',
      new THREE.Float32BufferAttribute(weights, 4)
    );
    const classRef = name.match(
      /-(barbarian|fighter|monk|rogue)-body\.glb/
    )?.[1];
    const outfitByClass = {
      barbarian: '01',
      fighter: '16',
      monk: '08',
      rogue: '10',
    } as const;
    mesh.name =
      !accessory && classRef
        ? `Chr_Torso_Male_${outfitByClass[classRef as keyof typeof outfitByClass]}`
        : `${name}:skinned`;
    mesh.bind(
      new THREE.Skeleton(
        bones,
        bones.map(() => new THREE.Matrix4())
      ),
      new THREE.Matrix4()
    );
    // Keep the existing ordinary-Mesh marker shape so all pre-Task-9 URL
    // assertions still observe the same test boundary while the sibling
    // SkinnedMesh supplies the real attachment contract for new tests.
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    marker.name = name;
    mesh.add(marker);
    scene.add(root, mesh);
    return scene;
  };
  const make = (name = '') => {
    if (
      (name.includes('/characters/customization/') &&
        name.includes('/bodies/')) ||
      name.includes('/characters/body-variants/')
    ) {
      return makeSkinned(name, false);
    }
    if (
      (name.includes('/characters/customization/') &&
        name.includes('/scalp/')) ||
      (name.includes('/characters/customization/') &&
        name.includes('/facial-hair/'))
    ) {
      return makeSkinned(name, true);
    }
    const scene = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    mesh.name = name;
    scene.add(mesh);
    if (
      name.includes('/models/synty/characters/') ||
      (name.includes('/models/synty/npcs/') &&
        !name.includes('/weapons/') &&
        !name.endsWith('-downed.glb'))
    ) {
      const hand = new THREE.Bone();
      hand.name = 'Hand_R';
      const offHand = new THREE.Bone();
      offHand.name = 'Hand_L';
      scene.add(hand, offHand);
    }
    return scene;
  };
  return {
    useGLTF: (url: string) => {
      gltfMockState.requests.push(url);
      if (gltfMockState.failedUrls.has(url)) {
        throw new Error(`failed to load ${url}`);
      }
      if (gltfMockState.pendingUrls.has(url)) throw gltfMockState.pending;
      const profile = NPC_ACTIVITY_PROFILES.find((p) => p.library.url === url);
      const names = profile?.library.clips ?? ['Idle_Relaxed', 'Walk_Forward'];
      return {
        scene: make(url),
        animations: names.map((name) => new THREE.AnimationClip(name, 1, [])),
      };
    },
    useTexture: (url: string) => {
      gltfMockState.textureRequests.push(url);
      return new THREE.Texture();
    },
    useAnimations: function useAnimations(
      _clips: THREE.AnimationClip[],
      root: THREE.Object3D
    ) {
      // Like Drei, own the mixer for the mount, not for each new root.
      const mixer = useMemo(
        () => new THREE.AnimationMixer(new THREE.Group()),
        []
      );
      if (root) root.userData.mixerId = mixer.getRoot().uuid;
      return { actions: {}, names: [], mixer };
    },
    // The exit markers' label (`SessionExitMarkers.tsx`). Billboard is a
    // plain group that re-aims itself each frame, so a group is a faithful
    // stand-in for what this file asserts on — where the marker sits.
    // `Text` renders nothing: troika cannot build an SDF in jsdom, and the
    // glyphs are the screenshot's job, not this suite's.
    Billboard: ({
      children,
      ...props
    }: {
      children?: React.ReactNode;
      [key: string]: unknown;
    }) => <group {...props}>{children}</group>,
    Text: () => null,
    Html: ({
      children,
      position,
    }: {
      children?: ReactElement;
      position?: [number, number, number];
    }) => (
      <group
        name="target-marker-html"
        position={position}
        userData={{ label: children }}
      />
    ),
  };
});

// The probe's own sampling needs a real GPU; here it is a marker group so the
// mount itself is what the test reads.
vi.mock('../../dev/DevPerfProbe', () => ({
  DevPerfProbe: ({ label }: { label?: string }) => (
    <group name="dev-perf-probe" userData={{ label }} />
  ),
}));

vi.mock('../hex-grid/MediumHumanoid', () => ({
  MediumHumanoid: ({ variant }: { variant?: string }) => (
    <mesh
      name={`${mediumHumanoidMockState.markerPrefix}${variant ?? 'unknown'}`}
    >
      <boxGeometry args={[0.35, 0.9, 0.35]} />
      <meshStandardMaterial color={0xff00ff} />
    </mesh>
  ),
}));

import {
  MODULAR_FANTASY_HERO_OFF_HAND_SOCKET,
  TOWNFOLK_OFF_HAND_SOCKET,
} from '../hex-grid/offHandEquipment';
import { SessionScene } from './SessionCanvas';
import { sessionCanvasStyle } from './sessionCanvasStyle';

function floorTiles(...coords: Array<[number, number, number]>) {
  const map = new Map<string, AbsoluteFloorTile>();
  for (const [x, y, z] of coords) {
    map.set(`${x},${y},${z}`, { x, y, z, roomId: '' });
  }
  return map;
}

function scene(): Scene3D {
  // Four envelope-shaped runs plus the two segments a connector's own
  // door gap would leave (rpg-dnd5e-web#787: envelope and interior seam
  // runs are no longer separate shapes — both are just AuthoredWallRun
  // entries now, see atlasWallRuns.ts's own module doc comment).
  const wallRuns: AuthoredWallRun[] = [
    {
      key: 'left',
      start: { x: -1, z: -1 },
      end: { x: -1, z: 1 },
      facing: { x: -1, z: 0 },
      height: 0,
    },
    {
      key: 'right',
      start: { x: 3, z: -1 },
      end: { x: 3, z: 1 },
      facing: { x: 1, z: 0 },
      height: 0,
    },
    {
      key: 'top',
      start: { x: -1, z: -1 },
      end: { x: 3, z: -1 },
      facing: { x: 0, z: -1 },
      height: 0,
    },
    {
      key: 'bottom',
      start: { x: -1, z: 1 },
      end: { x: 3, z: 1 },
      facing: { x: 0, z: 1 },
      height: 0,
    },
    {
      key: 'hall-1-a',
      start: { x: 1, z: -1 },
      end: { x: 1, z: -0.5 },
      facing: { x: 1, z: 0 },
      height: 0,
    },
    {
      key: 'hall-1-b',
      start: { x: 1, z: 0.5 },
      end: { x: 1, z: 1 },
      facing: { x: 1, z: 0 },
      height: 0,
    },
  ];
  const doorGaps: DoorGapPiece[] = [
    {
      key: 'hall-1',
      connection: 'hall-1',
      position: { x: 1, z: 0 },
      leafPosition: { x: 1, z: -0.5 },
      rotationY: 0,
    },
  ];
  return {
    exits: [],
    floorTiles: floorTiles([0, 0, 0], [1, -1, 0], [1, 0, -1]),
    props: [],
    archetypes: [],
    lighting: buildDungeonLightingFacts([], [], []),
    wallRuns,
    doorGaps,
  };
}

const ELF_CLASS_URLS = {
  barbarian:
    '/models/synty/characters/customization/elf-v1/bodies/elf-barbarian-body.glb',
  fighter:
    '/models/synty/characters/customization/elf-v1/bodies/elf-fighter-body.glb',
  monk: '/models/synty/characters/customization/elf-v1/bodies/elf-monk-body.glb',
  rogue:
    '/models/synty/characters/customization/elf-v1/bodies/elf-rogue-body.glb',
} as const;
const DWARF_CLASS_URLS = {
  barbarian:
    '/models/synty/characters/customization/dwarf-v1/bodies/dwarf-barbarian-body.glb',
  fighter:
    '/models/synty/characters/customization/dwarf-v1/bodies/dwarf-fighter-body.glb',
  monk: '/models/synty/characters/customization/dwarf-v1/bodies/dwarf-monk-body.glb',
  rogue:
    '/models/synty/characters/customization/dwarf-v1/bodies/dwarf-rogue-body.glb',
} as const;
const DWARF_FIGHTER_FALLBACK_URL =
  '/models/synty/characters/race-class/dwarf-fighter.glb';
const HUMAN_FIGHTER_BODY_URL =
  '/models/synty/characters/customization/human-v1/bodies/human-fighter-body.glb';
const HUMAN_FIGHTER_FALLBACK_URL =
  '/models/synty/characters/customization/human-v1/fallbacks/human-fighter-complete.glb';
const HUMAN_DEFAULT_HAIR_URL =
  '/models/synty/characters/customization/human-v1/scalp/hair-16.glb';
const HAIR_38_URL =
  '/models/synty/characters/customization/dwarf-v1/scalp/hair-38.glb';
const FACIAL_HAIR_01_URL =
  '/models/synty/characters/customization/dwarf-v1/facial-hair/facial-hair-01.glb';
const DEFAULT_HAIR_URL =
  '/models/synty/characters/customization/dwarf-v1/scalp/hair-04.glb';
const DEFAULT_FACIAL_HAIR_URL =
  '/models/synty/characters/customization/dwarf-v1/facial-hair/facial-hair-02.glb';

function customStyleUrls(raceRef: string) {
  return [
    `/models/synty/characters/customization/${raceRef}-v1/scalp/hair-38.glb`,
    `/models/synty/characters/customization/${raceRef}-v1/facial-hair/facial-hair-01.glb`,
  ] as const;
}

function customHair(colorSrgb = 0x8a4b32, roughness = 0.2): HairCustomization {
  return create(HairCustomizationSchema, {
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
    colorSrgb,
    roughness,
  });
}
function customizationClassUrls(raceRef: string) {
  return Object.fromEntries(
    ['barbarian', 'fighter', 'monk', 'rogue'].map((classRef) => [
      classRef,
      `/models/synty/characters/customization/${raceRef}-v1/bodies/${raceRef}-${classRef}-body.glb`,
    ])
  ) as Record<'barbarian' | 'fighter' | 'monk' | 'rogue', string>;
}
const HALF_ELF_CLASS_URLS = customizationClassUrls('half-elf');
const TIEFLING_CLASS_URLS = customizationClassUrls('tiefling');
const HALFLING_CLASS_URLS = customizationClassUrls('halfling');
const GNOME_CLASS_URLS = customizationClassUrls('gnome');
const HALF_ORC_CLASS_URLS = customizationClassUrls('half-orc');
const ELF_FIGHTER_URL = ELF_CLASS_URLS.fighter;
const ELF_FIGHTER_FALLBACK_URL =
  '/models/synty/characters/race-class/elf-fighter.glb';
const FIGHTER_CLASS_URL = '/models/synty/characters/fighter.glb';
const FIGHTER_DOWNED_URL = '/models/synty/characters/fighter-downed.glb';
const MEDIUM_HUMANOID_MARKER = mediumHumanoidMockState.markerPrefix + 'human';
const TOWNFOLK_MAIN_HAND_SOCKET = {
  bone: 'Hand_R',
  boneUnitMeters: 0.01,
  positionMeters: [
    -0.11356871832209599, 0.0437807216160595, -0.0070717729664129085,
  ] as const,
  rotationQuaternion: [
    -0.31717459916354807, -0.45555976264236875, 0.6828311428133312,
    0.47498148472569474,
  ] as const,
  scale: 1,
};
const MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET = {
  bone: 'Hand_R',
  boneUnitMeters: 0.01,
  positionMeters: [-0.113634511828, 0.043524894863, -0.006868128199] as const,
  rotationQuaternion: [
    -0.31697111189640637, -0.4555468694563118, 0.6829896921327775,
    0.47490151020194044,
  ] as const,
  scale: 1,
};

function renderSession(scene3D = scene()) {
  return ReactThreeTestRenderer.create(
    <SessionScene
      scene={scene3D}
      hexSize={1}
      characterId="char-1"
      characterName="Toolkit Sandbox Fighter"
      classRefId={undefined}
      myPosition={{ x: 0, y: 0, z: 0 }}
    />
  );
}

function CameraProbe({
  onReady,
  onWheelListener,
  onCanvas,
}: {
  onReady: (camera: THREE.Camera) => void;
  onCanvas?: (canvas: HTMLCanvasElement) => void;
  onWheelListener?: (listener: EventListener) => void;
}) {
  const { camera, gl } = useThree();
  useLayoutEffect(() => {
    if (!onWheelListener) return;
    const canvas = gl.domElement;
    const addEventListener = canvas.addEventListener;
    canvas.addEventListener = ((
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions
    ) => {
      if (type === 'wheel' && typeof listener === 'function') {
        onWheelListener(listener);
      }
      addEventListener.call(canvas, type, listener, options);
    }) as typeof canvas.addEventListener;
    return () => {
      canvas.addEventListener = addEventListener;
    };
  }, [gl, onWheelListener]);
  useEffect(() => {
    onReady(camera);
    onCanvas?.(gl.domElement);
  }, [camera, gl, onReady, onCanvas]);
  return null;
}

function polarFromVertical(camera: THREE.Camera): number {
  const viewDirection = camera.getWorldDirection(new THREE.Vector3());
  return Math.acos(-viewDirection.y);
}

function sceneWithProp(
  ref: string,
  position = { x: 1, y: 0, z: -1 },
  facing = '',
  offset = { x: 0, y: 0, z: 0 }
) {
  const propScene = scene();
  propScene.props = [{ ref, position, facing, offset }];
  return propScene;
}

function meshInstances(
  renderer: Awaited<ReturnType<typeof renderSession>>
): THREE.Mesh[] {
  return renderer.scene
    .findAllByType('Mesh')
    .map((node) => (node as unknown as { instance: THREE.Mesh }).instance);
}

function mediumHumanoidMarkers(
  renderer: Awaited<ReturnType<typeof renderSession>>
): THREE.Mesh[] {
  return meshInstances(renderer).filter((mesh) =>
    mesh.name.includes(MEDIUM_HUMANOID_MARKER)
  );
}

function lightIntensity(
  renderer: Awaited<ReturnType<typeof renderSession>>,
  type: string
) {
  const node = renderer.scene.find(
    (candidate) =>
      (candidate as { instance?: { type?: string } }).instance?.type === type
  ) as unknown as { instance: { intensity: number } };
  return node.instance.intensity;
}

function attachedMainHandRoot(
  renderer: Awaited<ReturnType<typeof renderSession>>
): THREE.Object3D {
  const hand = renderer.scene.findAll(
    (node) =>
      node.instance instanceof THREE.Bone &&
      (node.instance as THREE.Bone).name === 'Hand_R'
  )[0]!.instance as THREE.Bone;
  expect(hand.children.length).toBeGreaterThan(0);
  return hand.children[0]!;
}

function attachedOffHandRoot(
  renderer: Awaited<ReturnType<typeof renderSession>>
): THREE.Object3D {
  const hand = renderer.scene.findAll(
    (node) =>
      node.instance instanceof THREE.Bone &&
      (node.instance as THREE.Bone).name === 'Hand_L'
  )[0]!.instance as THREE.Bone;
  expect(hand.children.length).toBeGreaterThan(0);
  return hand.children[0]!;
}

function expectVectorCloseTo(
  actual: readonly number[],
  expected: readonly number[]
) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, index) => {
    expect(value).toBeCloseTo(expected[index]!, 6);
  });
}

function expectOneVisiblePlaceholder(
  renderer: Awaited<ReturnType<typeof renderSession>>,
  baseMeshCount: number
) {
  const meshes = meshInstances(renderer);
  expect(meshes).toHaveLength(baseMeshCount + 1);
  const expected = cubeToWorld({ x: 1, y: 0, z: -1 }, 1);
  expect(
    meshes.some(
      (mesh) =>
        mesh.position.x === expected.x &&
        mesh.position.y > 0.2 &&
        mesh.position.z === expected.z
    )
  ).toBe(true);
}

describe('SessionScene', () => {
  it('raycasts the actual game input plane beyond the former fixed world bounds', async () => {
    const cells: [number, number, number][] = [
      [-120, 120, 0],
      [120, -120, 0],
      [0, -150, 150],
      [0, 150, -150],
    ];
    const renderer = await renderSession({
      ...scene(),
      floorTiles: floorTiles(...cells),
      wallRuns: [],
      doorGaps: [],
    });
    try {
      const input = renderer.scene.find(
        (node) =>
          node.fiber.type === 'mesh' &&
          typeof node.props.onPointerMove === 'function' &&
          typeof node.props.onClick === 'function'
      ).instance as THREE.Mesh;
      input.updateWorldMatrix(true, false);
      for (const [x, y, z] of cells) {
        const world = cubeToWorld({ x, y, z }, 1);
        const ray = new THREE.Raycaster(
          new THREE.Vector3(world.x, 10, world.z),
          new THREE.Vector3(0, -1, 0)
        );
        expect(
          ray.intersectObject(input).length,
          `input misses floor at ${world.x},${world.z}`
        ).toBeGreaterThan(0);
      }
    } finally {
      await renderer.unmount();
    }
  });

  it('forwards known-floor fit requests to the real camera hook without fitting unrelated renders', async () => {
    const rig = new THREE.OrthographicCamera(-480, 480, 240, -240, 0.1, 1000);
    rig.zoom = 137;
    const fitScene = (request: number): ReactElement => (
      <>
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Fit preview"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          fitRequest={request}
        />
        <CameraProbe
          onReady={() => undefined}
          onCanvas={(canvas) => {
            Object.defineProperties(canvas, {
              clientWidth: { value: 960, configurable: true },
              clientHeight: { value: 480, configurable: true },
            });
          }}
        />
      </>
    );
    const renderer = await ReactThreeTestRenderer.create(fitScene(0), {
      camera: rig,
    });
    await renderer.advanceFrames(1, 0.016);
    expect(rig.zoom).not.toBe(137);
    const fittedZoom = rig.zoom;
    rig.zoom = 55;
    await renderer.update(fitScene(0));
    await renderer.advanceFrames(1, 0.016);
    expect(rig.zoom).toBe(55);
    await renderer.update(fitScene(1));
    await renderer.advanceFrames(1, 0.016);
    expect(rig.zoom).toBe(fittedZoom);
    await renderer.unmount();
  });

  it('wires opt-in touch pan to the real session camera', async () => {
    let camera: THREE.Camera | undefined;
    let canvas: HTMLCanvasElement | undefined;
    const renderer = await ReactThreeTestRenderer.create(
      <>
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Touch preview"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          touchPanEnabled
        />
        <CameraProbe
          onReady={(value) => {
            camera = value;
          }}
          onCanvas={(value) => {
            canvas = value;
          }}
        />
      </>,
      { orthographic: true }
    );
    if (!camera || !canvas) throw new Error('missing camera/canvas');
    const before = camera.position.clone();
    const emit = (type: string, x: number) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        clientX: x,
        clientY: 20,
      });
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        pointerType: { value: 'touch' },
      });
      (type === 'pointerdown' ? canvas! : window).dispatchEvent(event);
    };
    emit('pointerdown', 20);
    emit('pointermove', 60);
    emit('pointerup', 60);
    expect(camera.position.distanceTo(before)).toBeGreaterThan(0.01);
    await renderer.unmount();
  });
  it('mounts one shared environment and keeps doors in the game scene contract', () => {
    const source = readFileSync(
      'src/components/session/SessionCanvas.tsx',
      'utf8'
    );
    expect(source.match(/<DungeonEnvironment\b/g)).toHaveLength(1);
    expect(source).not.toMatch(/<DungeonSceneLights\b/);
    expect(source).not.toMatch(/<DungeonShell\b/);
    expect(source).not.toMatch(/<AtlasPropModel\b/);
    expect(source).toContain('doors={doors}');
    expect(source).toContain('onDoorClick={onDoorClick}');
    expect(source).toContain('compositionSource={compositionSource}');
    expect(source).not.toContain('onFallbackReason');
    expect(source).not.toContain('onLightingDiagnostics');
  });

  it('renders the actual game shell with doors/click and exactly one actual light pair', async () => {
    const onDoorClick = vi.fn();
    const gameDoors = new Map([['hall-1', { state: 1 } as never]]);
    const renderer = await ReactThreeTestRenderer.create(
      <SessionScene
        scene={scene()}
        hexSize={1}
        characterId="char-1"
        characterName="Toolkit Sandbox Fighter"
        classRefId={undefined}
        myPosition={{ x: 0, y: 0, z: 0 }}
        doors={gameDoors}
        onDoorClick={onDoorClick}
      />
    );

    // Entry warming must mount even with no roll/presentation layer.
    expect(
      renderer.scene.findByProps({ name: 'dice-runtime-entry-warmup' })
    ).toBeDefined();
    const doorGroup = renderer.scene.find((node) => {
      if (
        node.fiber.type !== 'group' ||
        typeof node.props.onClick !== 'function'
      ) {
        return false;
      }
      let hasDoorAsset = false;
      (node.instance as THREE.Object3D).traverse((child) => {
        if (child.name.includes('SM_Env_Door_Frame_01.glb')) {
          hasDoorAsset = true;
        }
      });
      return hasDoorAsset;
    });
    await renderer.fireEvent(doorGroup, 'click');
    expect(onDoorClick).toHaveBeenCalledWith('hall-1');
    expect(
      renderer.scene.findAll(
        (node) =>
          (node as { instance?: { type?: string } }).instance?.type ===
          'AmbientLight'
      )
    ).toHaveLength(1);
    expect(
      renderer.scene.findAll(
        (node) =>
          (node as { instance?: { type?: string } }).instance?.type ===
          'DirectionalLight'
      )
    ).toHaveLength(1);
  });

  it('uses the authored crypt plan for the game environment', async () => {
    const cryptScene = scene();
    cryptScene.lighting = buildDungeonLightingFacts(
      [...cryptScene.floorTiles.keys()],
      [
        {
          id: 'crypt-room',
          archetype: 'crypt',
          intensity: 0.35,
          cellKeys: [...cryptScene.floorTiles.keys()],
        },
      ],
      [
        {
          key: 'entrance-brazier',
          ref: 'dnd5e:props:brazier',
          cellKey: '0,0,0',
          groundedPosition: [0, 0, 0],
        },
      ]
    );
    const renderer = await renderSession(cryptScene);

    expect(lightIntensity(renderer, 'AmbientLight')).toBe(0.8);
    expect(lightIntensity(renderer, 'DirectionalLight')).toBe(0.4);
    expect(
      renderer.scene.findAll(
        (node) =>
          (node as { instance?: { type?: string } }).instance?.type ===
          'PointLight'
      )
    ).toHaveLength(1);
  });

  it('mounts the perf probe in the session scene only under a development-like build with ?perfProbe', async () => {
    const url = window.location.href;
    const probes = async () =>
      (await renderSession()).scene.findAll(
        (node) => node.instance.name === 'dev-perf-probe'
      );
    try {
      window.history.replaceState(null, '', '/?perfProbe&perfProbeLabel=play');
      vi.stubEnv('MODE', 'bench');
      const mounted = await probes();
      expect(mounted).toHaveLength(1);
      expect(mounted[0].instance.userData.label).toBe('play');
      vi.stubEnv('MODE', 'production');
      expect(await probes()).toHaveLength(0);
      vi.stubEnv('MODE', 'bench');
      window.history.replaceState(null, '', '/');
      expect(await probes()).toHaveLength(0);
    } finally {
      window.history.replaceState(null, '', url);
      vi.unstubAllEnvs();
    }
  });

  it('mounts the floor, walls, doors, and the local player without throwing', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <SessionScene
        scene={scene()}
        hexSize={1}
        characterId="char-1"
        characterName="Toolkit Sandbox Fighter"
        classRefId={undefined}
        myPosition={{ x: 0, y: 0, z: 0 }}
      />
    );

    // Three floor tiles -> three meshes at the shared dungeon surface.
    const floorMeshes = renderer.scene
      .findAll((node) => node.type === 'Mesh')
      .filter(
        (node) => (node.instance as THREE.Mesh).position.y === DUNGEON_SURFACE_Y
      );
    expect(floorMeshes).toHaveLength(3);

    // WallRunMesh tiles 6 authored wall runs into GLB pieces, plus the
    // door frame + leaf = several <primitive> instances, each wrapping the
    // mocked GLB scene's clone. `node.type` is the underlying THREE
    // object's own `.type` (e.g. 'Group'/'Mesh'); the JSX tag name lives
    // on the raw fiber instead (`node.fiber.type`), which is what
    // identifies a `<primitive>`.
    const glbPrimitives = renderer.scene.findAll(
      (node) => node.fiber.type === 'primitive'
    );
    expect(glbPrimitives.length).toBeGreaterThan(0);

    // The local player's entity mounted too (MediumHumanoid fallback,
    // since no classRefId is passed here) — a capsule/humanoid mesh beyond
    // the three floor tiles already counted.
    const allMeshes = renderer.scene.findAll((node) => node.type === 'Mesh');
    expect(allMeshes.length).toBeGreaterThan(floorMeshes.length);
  });

  it('mounts every exact local public Elf starter-class model URL', async () => {
    for (const [classRefId, modelUrl] of Object.entries(ELF_CLASS_URLS)) {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName={`Toolkit Sandbox ${classRefId}`}
          classRefId={classRefId}
          raceRefId="elf"
          myPosition={{ x: 0, y: 0, z: 0 }}
        />
      );

      const exactMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(modelUrl)
      );
      expect(exactMeshes.length, classRefId).toBeGreaterThan(0);
    }
  });

  it('mounts every exact local public Dwarf starter-class model URL', async () => {
    for (const [classRefId, modelUrl] of Object.entries(DWARF_CLASS_URLS)) {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName={`Toolkit Sandbox ${classRefId}`}
          classRefId={classRefId}
          raceRefId="dwarf"
          myPosition={{ x: 0, y: 0, z: 0 }}
        />
      );

      const exactMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(modelUrl)
      );
      expect(exactMeshes.length, classRefId).toBeGreaterThan(0);
    }
  });

  it.each([
    ['half-elf', HALF_ELF_CLASS_URLS],
    ['tiefling', TIEFLING_CLASS_URLS],
    ['halfling', HALFLING_CLASS_URLS],
    ['gnome', GNOME_CLASS_URLS],
    ['half-orc', HALF_ORC_CLASS_URLS],
  ] as const)(
    'mounts every exact local public %s starter-class model URL',
    async (raceRefId, classUrls) => {
      for (const [classRefId, modelUrl] of Object.entries(classUrls)) {
        const renderer = await ReactThreeTestRenderer.create(
          <SessionScene
            scene={scene()}
            hexSize={1}
            characterId="char-1"
            characterName={`Toolkit Sandbox ${classRefId}`}
            classRefId={classRefId}
            raceRefId={raceRefId}
            myPosition={{ x: 0, y: 0, z: 0 }}
          />
        );

        const exactMeshes = renderer.scene.findAll(
          (node) =>
            node.type === 'Mesh' &&
            (node.instance as THREE.Mesh).name.includes(modelUrl)
        );
        expect(exactMeshes.length, classRefId).toBeGreaterThan(0);
      }
    }
  );

  it('mounts a resolved Bard through the real model and modular-rig path', async () => {
    // Provider-declared Bard bodies supersede the historical complete-model
    // mapping. Keep the old URL as an explicit fixture fallback so this test
    // remains valid against the checked-in pre-Bard catalog as well.
    const declaredHumanBardBody = (
      CHARACTER_CUSTOMIZATION_CATALOG.profiles.human
        .bodies as unknown as Record<string, { url: string }>
    ).bard;
    const bardUrl =
      declaredHumanBardBody?.url ??
      '/models/synty/characters/race-class/human-bard.glb';
    const renderer = await ReactThreeTestRenderer.create(
      <SessionScene
        scene={scene()}
        hexSize={1}
        characterId="char-1"
        characterName="Human Bard"
        classRefId="bard"
        raceRefId="human"
        myPosition={{ x: 0, y: 0, z: 0 }}
        mainHandPresentation={{
          ref: 'dnd5e:item:longsword',
          weaponUrl: '/models/synty/weapons/longsword.glb',
          socket: TOWNFOLK_MAIN_HAND_SOCKET,
        }}
      />
    );

    expect(gltfMockState.requests).toContain(bardUrl);
    expect(
      renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(bardUrl)
      ).length
    ).toBeGreaterThan(0);

    const attached = attachedMainHandRoot(renderer);
    const unitsPerMeter =
      1 / MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.boneUnitMeters;
    expectVectorCloseTo(attached.position.toArray(), [
      MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.positionMeters[0] * unitsPerMeter,
      MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.positionMeters[1] * unitsPerMeter,
      MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.positionMeters[2] * unitsPerMeter,
    ]);
    expectVectorCloseTo(attached.quaternion.toArray(), [
      ...MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.rotationQuaternion,
    ]);
    await renderer.unmount();
  });

  it('lays the same customized Bard face up and restores the upright body on healing', async () => {
    const draw = (down: boolean) => (
      <SessionScene
        scene={scene()}
        hexSize={1}
        characterId="char-1"
        characterName="Human Bard"
        classRefId="bard"
        raceRefId="human"
        localIsDowned={down}
        myPosition={{ x: 0, y: 0, z: 0 }}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(draw(false));
    const url =
      '/models/synty/characters/customization/human-v1/bodies/human-bard-body.glb';
    const up = () => {
      const bodies = renderer.scene.findAll(
        (node) => node.instance.name === url
      );
      expect(bodies).toHaveLength(1);
      return bodies[0]!.instance.getWorldDirection(new THREE.Vector3()).y;
    };
    const mixerId = () => {
      let root: THREE.Object3D | null = renderer.scene.find(
        (node) => node.instance.name === url
      ).instance;
      while (root && !root.userData.mixerId) root = root.parent;
      expect(root).not.toBeNull();
      return root!.userData.mixerId;
    };
    expect(up()).toBeCloseTo(0);
    const live = mixerId();
    await renderer.update(draw(false));
    expect(mixerId()).toBe(live);
    await renderer.update(draw(true));
    const resting = mixerId();
    expect(resting).not.toBe(live);
    expect(mediumHumanoidMarkers(renderer)).toHaveLength(0);
    expect(up()).toBeCloseTo(1);
    await renderer.update(draw(false));
    expect(mixerId()).not.toBe(resting);
    expect(up()).toBeCloseTo(0);
    await renderer.unmount();
  });

  it('keeps the downed local Elf Fighter and modular socket', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <SessionScene
        {...({
          scene: scene(),
          hexSize: 1,
          characterId: 'char-1',
          characterName: 'Toolkit Sandbox Fighter',
          classRefId: 'fighter',
          raceRefId: 'elf',
          localIsDowned: true,
          myPosition: { x: 0, y: 0, z: 0 },
          mainHandPresentation: {
            ref: 'dnd5e:item:longsword',
            weaponUrl: '/models/synty/weapons/longsword.glb',
            socket: TOWNFOLK_MAIN_HAND_SOCKET,
          },
        } as Parameters<typeof SessionScene>[0] & {
          localIsDowned: boolean;
        })}
      />
    );

    const downedMeshes = renderer.scene.findAll(
      (node) =>
        node.type === 'Mesh' &&
        (node.instance as THREE.Mesh).name.includes(FIGHTER_DOWNED_URL)
    );
    const exactMeshes = renderer.scene.findAll(
      (node) =>
        node.type === 'Mesh' &&
        (node.instance as THREE.Mesh).name.includes(ELF_FIGHTER_URL)
    );

    expect(downedMeshes).toHaveLength(0);
    expect(exactMeshes.length).toBeGreaterThan(0);
    const attached = attachedMainHandRoot(renderer);
    const socket = MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET;
    const unitsPerMeter = 1 / socket.boneUnitMeters;
    expectVectorCloseTo(
      attached.position.toArray(),
      socket.positionMeters.map((v) => v * unitsPerMeter)
    );
    expectVectorCloseTo(attached.quaternion.toArray(), [
      ...socket.rotationQuaternion,
    ]);
    expectVectorCloseTo(
      attached.scale.toArray(),
      Array(3).fill(socket.scale * unitsPerMeter)
    );
  });

  it('uses the exact complete Elf fallback when its active customization body fails', async () => {
    gltfMockState.failedUrls.add(ELF_FIGHTER_URL);
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const outcome = await ReactThreeTestRenderer.create(
      <SessionScene
        scene={scene()}
        hexSize={1}
        characterId="char-1"
        characterName="Toolkit Sandbox Fighter"
        classRefId="fighter"
        raceRefId="elf"
        myPosition={{ x: 0, y: 0, z: 0 }}
      />
    ).then(
      (renderer) => ({ renderer }),
      (error: unknown) => ({ error })
    );
    consoleError.mockRestore();

    expect(outcome).toHaveProperty('renderer');
    if ('renderer' in outcome) {
      const exactMeshes = outcome.renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(ELF_FIGHTER_URL)
      );
      const fallbackMeshes = outcome.renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(ELF_FIGHTER_FALLBACK_URL)
      );
      expect(exactMeshes).toHaveLength(0);
      expect(fallbackMeshes.length).toBeGreaterThan(0);
      expect(mediumHumanoidMarkers(outcome.renderer)).toHaveLength(0);
    }
  });

  it('falls from a failed modular Dwarf body to its exact generated immutable class fallback without accessories', async () => {
    gltfMockState.failedUrls.add(DWARF_CLASS_URLS.fighter);
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const hair = customHair();
    const renderer = await ReactThreeTestRenderer.create(
      <SessionScene
        {...({
          scene: scene(),
          hexSize: 1,
          characterId: 'char-1',
          characterName: 'Dwarf Fighter',
          classRefId: 'fighter',
          raceRefId: 'dwarf',
          localHair: hair,
          myPosition: { x: 0, y: 0, z: 0 },
        } as Parameters<typeof SessionScene>[0] & {
          localHair: HairCustomization;
        })}
      />
    );
    consoleError.mockRestore();

    expect(gltfMockState.requests).toContain(DWARF_CLASS_URLS.fighter);
    expect(gltfMockState.requests).toContain(DWARF_FIGHTER_FALLBACK_URL);
    expect(
      renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name === DWARF_FIGHTER_FALLBACK_URL
      ).length
    ).toBeGreaterThan(0);
    expect(gltfMockState.requests).not.toContain(HAIR_38_URL);
    expect(gltfMockState.requests).not.toContain(FACIAL_HAIR_01_URL);
    expect(mediumHumanoidMarkers(renderer)).toHaveLength(0);
  });

  it('falls from a failed Human active body to its generated complete fallback without accessories', async () => {
    gltfMockState.failedUrls.add(HUMAN_FIGHTER_BODY_URL);
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const renderer = await ReactThreeTestRenderer.create(
      <SessionScene
        {...({
          scene: scene(),
          hexSize: 1,
          characterId: 'char-1',
          characterName: 'Human Fighter',
          classRefId: 'fighter',
          raceRefId: 'human',
          localHair: customHair(),
          myPosition: { x: 0, y: 0, z: 0 },
        } as Parameters<typeof SessionScene>[0] & {
          localHair: HairCustomization;
        })}
      />
    );
    consoleError.mockRestore();

    expect(gltfMockState.requests).toContain(HUMAN_FIGHTER_BODY_URL);
    expect(gltfMockState.requests).toContain(HUMAN_FIGHTER_FALLBACK_URL);
    expect(
      renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(
            HUMAN_FIGHTER_FALLBACK_URL
          )
      ).length
    ).toBeGreaterThan(0);
    for (const url of customStyleUrls('human')) {
      expect(gltfMockState.requests).not.toContain(url);
    }
  });

  it('falls from failed modular and generated Dwarf bodies to the existing generic model fallback', async () => {
    gltfMockState.failedUrls.add(DWARF_CLASS_URLS.fighter);
    gltfMockState.failedUrls.add(DWARF_FIGHTER_FALLBACK_URL);
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const renderer = await ReactThreeTestRenderer.create(
      <SessionScene
        scene={scene()}
        hexSize={1}
        characterId="char-1"
        characterName="Dwarf Fighter"
        classRefId="fighter"
        raceRefId="dwarf"
        myPosition={{ x: 0, y: 0, z: 0 }}
      />
    );
    consoleError.mockRestore();

    expect(gltfMockState.requests).toContain(DWARF_CLASS_URLS.fighter);
    expect(gltfMockState.requests).toContain(DWARF_FIGHTER_FALLBACK_URL);
    expect(mediumHumanoidMarkers(renderer)).toHaveLength(1);
  });

  it('places a mapped AtlasProp on the same dungeon surface as the floor', async () => {
    const position = { x: 1, y: -1, z: 0 };
    const renderer = await renderSession(
      sceneWithProp('dnd5e:props:pillar', position)
    );
    const propMesh = meshInstances(renderer).find(
      (mesh) => mesh.name === '/models/synty/props/SM_Env_Pillar_Round_01.glb'
    );
    expect(propMesh).toBeDefined();

    const expected = cubeToWorld(position, 1);
    const propAnchor = propMesh?.parent?.parent as THREE.Group | undefined;
    expect(propAnchor?.position.x).toBeCloseTo(expected.x);
    expect(propAnchor?.position.y).toBeCloseTo(DUNGEON_SURFACE_Y);
    expect(propAnchor?.position.z).toBeCloseTo(expected.z);
  });

  it('an authored offset/facing reaches the shared AtlasPropModel render path', async () => {
    const position = { x: 1, y: -1, z: 0 };
    const renderer = await renderSession(
      sceneWithProp('dnd5e:props:pillar', position, 'ne', {
        x: 0.2,
        y: -0.3,
        z: 0.6,
      })
    );

    const propMesh = meshInstances(renderer).find(
      (mesh) => mesh.name === '/models/synty/props/SM_Env_Pillar_Round_01.glb'
    );
    expect(propMesh).toBeDefined();

    // The planar offset is BOUNDING-BOX FRACTIONS (atlasToScene3D.ts's
    // propWorldPosition doc comment) — x in cell widths (sqrt(3)*hexSize
    // for pointy-top), y in cell heights (2*hexSize) — not raw hexSize,
    // which used to put an offset partway to a hex VERTEX instead of the
    // side it names.
    const { width, height } = cellBoundingBox('pointy', 1);
    const cellCenter = cubeToWorld(position, 1);
    const propAnchor = propMesh?.parent?.parent as THREE.Group | undefined;
    expect(propAnchor?.position.x).toBeCloseTo(cellCenter.x + 0.2 * width, 9);
    expect(propAnchor?.position.y).toBeCloseTo(DUNGEON_SURFACE_Y + 0.6, 9);
    expect(propAnchor?.position.z).toBeCloseTo(cellCenter.z - 0.3 * height, 9);
    expect(propAnchor?.rotation.y).toBeCloseTo(facingToYaw('ne'), 9);
  });

  it('renders a visible placeholder at the cell when an AtlasProp ref is unknown', async () => {
    const baseMeshCount = meshInstances(await renderSession()).length;
    const renderer = await renderSession(
      sceneWithProp('homebrew:props:unknown')
    );

    expectOneVisiblePlaceholder(renderer, baseMeshCount);
  });

  it('keeps a placeholder visible when a mapped AtlasProp model fails to load', async () => {
    const baseMeshCount = meshInstances(await renderSession()).length;
    gltfMockState.failedUrls.add(
      '/models/synty/props/SM_Env_Pillar_Round_01.glb'
    );
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const outcome = await renderSession(
      sceneWithProp('dnd5e:props:pillar')
    ).then(
      (renderer) => ({ renderer }),
      (error: unknown) => ({ error })
    );
    consoleError.mockRestore();

    expect(outcome).toHaveProperty('renderer');
    if ('renderer' in outcome) {
      expectOneVisiblePlaceholder(outcome.renderer, baseMeshCount);
    }
  });

  it('keeps a placeholder visible while a mapped AtlasProp model is loading', async () => {
    const baseMeshCount = meshInstances(await renderSession()).length;
    gltfMockState.pendingUrls.add(
      '/models/synty/props/SM_Env_Pillar_Round_01.glb'
    );
    const renderer = await renderSession(sceneWithProp('dnd5e:props:pillar'));

    expectOneVisiblePlaceholder(renderer, baseMeshCount);
  });

  it('steps through overview, tabletop, tactical, shoulder, and fixed-angle detail bands', async () => {
    let camera: THREE.OrthographicCamera | undefined;
    const wheelListeners: EventListener[] = [];
    const onReady = (readyCamera: THREE.Camera) => {
      camera = readyCamera as THREE.OrthographicCamera;
    };
    const testCamera = new THREE.OrthographicCamera(
      -640,
      640,
      400,
      -400,
      0.1,
      1000
    );
    testCamera.position.set(10, 20, 10);
    testCamera.zoom = 80;

    const renderer = await ReactThreeTestRenderer.create(
      <>
        <CameraProbe
          onReady={onReady}
          onWheelListener={(listener) => wheelListeners.push(listener)}
        />
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
        />
      </>,
      { camera: testCamera }
    );

    expect(camera).toBeDefined();
    expect(wheelListeners.length).toBeGreaterThan(0);

    let wheelTime = 0;
    const wheelOnce = async (deltaY: number, elapsedMs = 200) => {
      wheelTime += elapsedMs;
      await ReactThreeTestRenderer.act(async () => {
        const event = new WheelEvent('wheel', { deltaY, cancelable: true });
        Object.defineProperty(event, 'timeStamp', { value: wheelTime });
        wheelListeners.forEach((listener) => listener(event));
      });
    };

    expect(camera!.zoom).toBe(80);
    expect(polarFromVertical(camera!)).toBeCloseTo((45 * Math.PI) / 180, 5);

    await wheelOnce(100);
    expect(camera!.zoom).toBe(50);
    expect(polarFromVertical(camera!)).toBeCloseTo((28 * Math.PI) / 180, 5);

    await wheelOnce(100);
    expect(camera!.zoom).toBe(35);
    expect(polarFromVertical(camera!)).toBeCloseTo((28 * Math.PI) / 180, 5);

    await wheelOnce(-100);
    expect(camera!.zoom).toBe(50);
    expect(polarFromVertical(camera!)).toBeCloseTo((28 * Math.PI) / 180, 5);

    await wheelOnce(-100);
    expect(camera!.zoom).toBe(80);
    expect(polarFromVertical(camera!)).toBeCloseTo((45 * Math.PI) / 180, 5);

    await wheelOnce(-100);
    expect(camera!.zoom).toBe(110);
    expect(polarFromVertical(camera!)).toBeCloseTo((62 * Math.PI) / 180, 5);
    camera!.updateMatrixWorld(true);
    const playerInView = new THREE.Vector3(0, 0, 0).project(camera!);
    expect(playerInView.y).toBeLessThan(-0.2);

    await wheelOnce(-100);
    expect(camera!.zoom).toBe(140);
    expect(polarFromVertical(camera!)).toBeCloseTo((62 * Math.PI) / 180, 5);

    await wheelOnce(-100);
    expect(camera!.zoom).toBe(140);
    expect(polarFromVertical(camera!)).toBeCloseTo((62 * Math.PI) / 180, 5);

    await wheelOnce(100);
    expect(camera!.zoom).toBe(110);
    expect(polarFromVertical(camera!)).toBeCloseTo((62 * Math.PI) / 180, 5);

    await wheelOnce(100);
    expect(camera!.zoom).toBe(80);
    expect(polarFromVertical(camera!)).toBeCloseTo((45 * Math.PI) / 180, 5);

    await wheelOnce(-100);
    await wheelOnce(-100, 10);
    expect(camera!.zoom).toBe(110);
    expect(polarFromVertical(camera!)).toBeCloseTo((62 * Math.PI) / 180, 5);

    await renderer.unmount();
  });

  it('preserves the shared perspective projection opt-in on the session route', async () => {
    window.history.replaceState({}, '', '/?camera=persp');
    let camera: THREE.PerspectiveCamera | undefined;
    const wheelListeners: EventListener[] = [];
    const testCamera = new THREE.PerspectiveCamera(24, 16 / 9, 0.1, 1000);
    testCamera.position.set(10, 20, 10);

    const renderer = await ReactThreeTestRenderer.create(
      <>
        <CameraProbe
          onReady={(readyCamera) => {
            camera = readyCamera as THREE.PerspectiveCamera;
          }}
          onWheelListener={(listener) => wheelListeners.push(listener)}
        />
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
        />
      </>,
      { camera: testCamera }
    );

    expect(camera).toBe(testCamera);
    expect(polarFromVertical(camera!)).toBeCloseTo(
      (38.21788129226145 * Math.PI) / 180,
      5
    );

    const event = new WheelEvent('wheel', {
      deltaY: -100,
      cancelable: true,
    });
    wheelListeners.forEach((listener) => listener(event));
    expect(polarFromVertical(camera!)).toBeCloseTo(
      (49.58527422990233 * Math.PI) / 180,
      5
    );

    await renderer.unmount();
  });

  it('places the local player and camera target at the given cube position', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <SessionScene
        scene={scene()}
        hexSize={1}
        characterId="char-1"
        characterName="Toolkit Sandbox Fighter"
        classRefId={undefined}
        myPosition={{ x: 1, y: -1, z: 0 }}
      />
    );
    // Doesn't throw and produces a scene graph — the camera itself lives
    // outside this component (SessionCanvas owns the actual <Canvas>), so
    // this only asserts the hook ran without error and content mounted.
    expect(renderer.scene.children.length).toBeGreaterThan(0);
  });

  it('mounts without throwing when a walk is in flight (movements/onMovementPainted wired)', async () => {
    const onMovementPainted = vi.fn();
    const renderer = await ReactThreeTestRenderer.create(
      <SessionScene
        scene={scene()}
        hexSize={1}
        characterId="char-1"
        characterName="Toolkit Sandbox Fighter"
        classRefId={undefined}
        myPosition={{ x: 1, y: 0, z: -1 }}
        movements={
          new Map([
            [
              'char-1',
              {
                route: [
                  { x: 0, y: 0, z: 0 },
                  { x: 1, y: 0, z: -1 },
                ],
                seq: 1,
                reached: 0,
              },
            ],
          ])
        }
        onMovementPainted={onMovementPainted}
      />
    );
    expect(renderer.scene.children.length).toBeGreaterThan(0);
  });

  describe('ground-plane click', () => {
    /** Finds the invisible raycast plane by its geometry's `.type`
     * (`'PlaneGeometry'`, distinct from every other mesh in the scene:
     * floor tiles, walls and HexEntity's own invisible raycast-proxy
     * capsule all use different geometry types). Compared by `.type`
     * string rather than `instanceof THREE.PlaneGeometry` — R3F's
     * internal `three` module resolution and this test file's own `three`
     * import aren't guaranteed to be the same module instance (see the
     * "Multiple instances of Three.js being imported" warning this suite
     * already emits), which would make `instanceof` silently false. */
    function findGroundPlane(renderer: {
      scene: { findAll: (p: (n: unknown) => boolean) => unknown[] };
    }) {
      const nodes = renderer.scene.findAll(
        (node) =>
          (node as { instance: THREE.Mesh }).instance.geometry?.type ===
          'PlaneGeometry'
      ) as Array<{ fiber: { props: Record<string, unknown> } }>;
      expect(nodes).toHaveLength(1);
      return nodes[0]!.fiber.props;
    }

    it('a click on a valid floor cell calls onHexClick with its cube coordinate', async () => {
      const onHexClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          onHexClick={onHexClick}
        />
      );
      const planeProps = findGroundPlane(renderer);
      const onClick = planeProps.onClick as (event: {
        point: THREE.Vector3;
        stopPropagation: () => void;
      }) => void;

      // scene()'s floor includes cube (1, -1, 0) — click at its world
      // center (hexSize 1).
      const worldPos = cubeToWorld({ x: 1, y: -1, z: 0 }, 1);
      onClick({
        point: new THREE.Vector3(worldPos.x, 0, worldPos.z),
        stopPropagation: () => {},
      });

      expect(onHexClick).toHaveBeenCalledWith({ x: 1, y: -1, z: 0 });
    });

    it('a click well outside the floor mask does not call onHexClick', async () => {
      const onHexClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          onHexClick={onHexClick}
        />
      );
      const planeProps = findGroundPlane(renderer);
      const onClick = planeProps.onClick as (event: {
        point: THREE.Vector3;
        stopPropagation: () => void;
      }) => void;

      onClick({
        point: new THREE.Vector3(500, 0, 500),
        stopPropagation: () => {},
      });

      expect(onHexClick).not.toHaveBeenCalled();
    });
  });

  describe('authoritative main-hand presentation (#832)', () => {
    it('mounts the resolved weapon on the local class character', async () => {
      const weaponUrl = '/models/synty/weapons/greatsword.glb';
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId="fighter"
          myPosition={{ x: 0, y: 0, z: 0 }}
          mainHandPresentation={{
            ref: 'dnd5e:item:greatsword',
            weaponUrl,
            socket: {
              bone: 'Hand_R',
              boneUnitMeters: 0.01,
              positionMeters: [0, 0, 0],
              rotationQuaternion: [0, 0, 0, 1],
              scale: 1,
            },
          }}
        />
      );

      const weaponMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(weaponUrl)
      );
      expect(weaponMeshes.length).toBeGreaterThan(0);
    });

    it('mounts exact off-hand presentation independently on the local class character', async () => {
      const assetUrl = '/models/synty/off-hand/shield.glb';
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId="fighter"
          myPosition={{ x: 0, y: 0, z: 0 }}
          offHandPresentation={{
            ref: 'dnd5e:item:shield',
            assetUrl,
            assetKind: 'shield',
            socket: TOWNFOLK_OFF_HAND_SOCKET,
          }}
        />
      );

      expect(
        attachedOffHandRoot(renderer).getObjectByName(assetUrl)
      ).toBeDefined();
    });

    it('uses the modular off-hand socket for exact modular player models', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId="fighter"
          raceRefId="elf"
          myPosition={{ x: 0, y: 0, z: 0 }}
          offHandPresentation={{
            ref: 'dnd5e:item:dagger',
            assetUrl: '/models/synty/weapons/dagger.glb',
            assetKind: 'weapon',
            socket: TOWNFOLK_OFF_HAND_SOCKET,
          }}
        />
      );
      const attached = attachedOffHandRoot(renderer);
      const unitsPerMeter =
        1 / MODULAR_FANTASY_HERO_OFF_HAND_SOCKET.boneUnitMeters;
      expectVectorCloseTo(attached.position.toArray(), [
        MODULAR_FANTASY_HERO_OFF_HAND_SOCKET.positionMeters[0] * unitsPerMeter,
        MODULAR_FANTASY_HERO_OFF_HAND_SOCKET.positionMeters[1] * unitsPerMeter,
        MODULAR_FANTASY_HERO_OFF_HAND_SOCKET.positionMeters[2] * unitsPerMeter,
      ]);
      expectVectorCloseTo(attached.quaternion.toArray(), [
        ...MODULAR_FANTASY_HERO_OFF_HAND_SOCKET.rotationQuaternion,
      ]);
    });

    it.each([
      'elf',
      'dwarf',
      'half-elf',
      'tiefling',
      'halfling',
      'gnome',
      'half-orc',
    ])(
      'applies the reviewed modular rig-family override to the exact local %s Fighter model',
      async (raceRefId) => {
        const renderer = await ReactThreeTestRenderer.create(
          <SessionScene
            scene={scene()}
            hexSize={1}
            characterId="char-1"
            characterName="Toolkit Sandbox Fighter"
            classRefId="fighter"
            raceRefId={raceRefId}
            myPosition={{ x: 0, y: 0, z: 0 }}
            mainHandPresentation={{
              ref: 'dnd5e:item:longsword',
              weaponUrl: '/models/synty/weapons/longsword.glb',
              socket: TOWNFOLK_MAIN_HAND_SOCKET,
            }}
          />
        );

        const attached = attachedMainHandRoot(renderer);
        const unitsPerMeter =
          1 / MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.boneUnitMeters;

        expectVectorCloseTo(attached.position.toArray(), [
          MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.positionMeters[0] *
            unitsPerMeter,
          MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.positionMeters[1] *
            unitsPerMeter,
          MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.positionMeters[2] *
            unitsPerMeter,
        ]);
        expectVectorCloseTo(attached.quaternion.toArray(), [
          ...MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.rotationQuaternion,
        ]);
        expectVectorCloseTo(attached.scale.toArray(), [
          MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.scale * unitsPerMeter,
          MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.scale * unitsPerMeter,
          MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET.scale * unitsPerMeter,
        ]);
      }
    );

    it('keeps class-model fallback players on the Townfolk socket family', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId="fighter"
          myPosition={{ x: 0, y: 0, z: 0 }}
          mainHandPresentation={{
            ref: 'dnd5e:item:longsword',
            weaponUrl: '/models/synty/weapons/longsword.glb',
            socket: MODULAR_FANTASY_HERO_MAIN_HAND_SOCKET,
          }}
        />
      );

      const attached = attachedMainHandRoot(renderer);
      const unitsPerMeter = 1 / TOWNFOLK_MAIN_HAND_SOCKET.boneUnitMeters;

      expectVectorCloseTo(attached.position.toArray(), [
        TOWNFOLK_MAIN_HAND_SOCKET.positionMeters[0] * unitsPerMeter,
        TOWNFOLK_MAIN_HAND_SOCKET.positionMeters[1] * unitsPerMeter,
        TOWNFOLK_MAIN_HAND_SOCKET.positionMeters[2] * unitsPerMeter,
      ]);
      expectVectorCloseTo(attached.quaternion.toArray(), [
        ...TOWNFOLK_MAIN_HAND_SOCKET.rotationQuaternion,
      ]);
      expectVectorCloseTo(attached.scale.toArray(), [
        TOWNFOLK_MAIN_HAND_SOCKET.scale * unitsPerMeter,
        TOWNFOLK_MAIN_HAND_SOCKET.scale * unitsPerMeter,
        TOWNFOLK_MAIN_HAND_SOCKET.scale * unitsPerMeter,
      ]);
    });
  });

  describe('observed monster equipment through the real render chain', () => {
    const member = {
      subject: 'skeleton-1',
      name: 'Skeleton',
      monsterRefId: 'skeleton',
      kind: MemberKind.MONSTER,
      position: { x: 1, y: -1, z: 0 },
      remembered: false,
      standing: Standing.UP,
      stance: '',
      equipment: { mainHand: 'dnd5e:item:shortsword', offHand: '' },
    };
    const draw = (other = member) => (
      <SessionScene
        scene={scene()}
        hexSize={1}
        characterId="char-1"
        characterName="Fighter"
        classRefId={undefined}
        myPosition={{ x: 0, y: 0, z: 0 }}
        otherMembers={[other]}
      />
    );
    const fitted = NPC_WEAPON_SETS.find(
      (set) => set.appearanceRef === 'dnd5e:npcs:skeleton:soldier-01'
    )!;
    const sword = fitted.weapons.find(
      (weapon) => weapon.itemRef === 'dnd5e:item:shortsword'
    )!;
    const bow = fitted.weapons.find(
      (weapon) => weapon.itemRef === 'dnd5e:item:shortbow'
    )!;

    it.each([false, true])(
      'attaches only the observed weapon at its exact fitted socket, remembered=%s',
      async (remembered) => {
        const renderer = await ReactThreeTestRenderer.create(
          draw({ ...member, remembered })
        );
        const root = attachedMainHandRoot(renderer);
        expect(root.parent?.name).toBe('Hand_R');
        expect(root.getObjectByName(sword.weaponUrl)).toBeDefined();
        const units = 1 / sword.socket.boneUnitMeters;
        expectVectorCloseTo(
          root.position.toArray(),
          sword.socket.positionMeters.map((v) => v * units)
        );
        expectVectorCloseTo(
          root.quaternion.toArray(),
          sword.socket.rotationQuaternion
        );
        expect(gltfMockState.requests).not.toContain(
          '/models/synty/weapons/shortsword.glb'
        );
        await renderer.unmount();
        expect(root.parent).toBeNull();
      }
    );

    it('replaces an observation without leaving the old weapon attached, and removes attachment on a downed body', async () => {
      const renderer = await ReactThreeTestRenderer.create(draw());
      const old = attachedMainHandRoot(renderer);
      await renderer.update(
        draw({ ...member, equipment: { mainHand: bow.itemRef, offHand: '' } })
      );
      expect(old.parent).toBeNull();
      const replacement = attachedMainHandRoot(renderer);
      expect(replacement.getObjectByName(bow.weaponUrl)).toBeDefined();
      await renderer.update(draw({ ...member, standing: Standing.DOWNED }));
      expect(replacement.parent).toBeNull();
      expect(
        renderer.scene.findAll(
          (node) =>
            node.instance.name === sword.weaponUrl ||
            node.instance.name === bow.weaponUrl
        )
      ).toHaveLength(0);
      await renderer.unmount();
    });

    it('isolates a weapon load failure without replacing the known body', async () => {
      gltfMockState.failedUrls.add(sword.weaponUrl);
      const renderer = await ReactThreeTestRenderer.create(draw());
      expect(gltfMockState.requests).toContain(sword.weaponUrl);
      expect(
        renderer.scene.findAll((node) => node.instance.name === fitted.bodyUrl)
      ).toHaveLength(1);
      expect(
        renderer.scene.findAll((node) => node.instance.name === sword.weaponUrl)
      ).toHaveLength(0);
      await renderer.unmount();
    });

    it('never borrows the fitted warrior socket for an archer appearance', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        draw({
          ...member,
          subject: 'goblin-1',
          name: 'Goblin',
          monsterRefId: 'goblin',
          equipment: { mainHand: 'dnd5e:item:shortbow', offHand: '' },
        })
      );
      expect(gltfMockState.requests).toContain(
        '/models/synty/npcs/goblin-archer-male-01.glb'
      );
      expect(
        gltfMockState.requests.some((url) => url.includes('/weapons/'))
      ).toBe(false);
      await renderer.unmount();
    });
  });

  describe('roster identity (rpg-project#264, rpg-dnd5e-web#806)', () => {
    const sightedPlayer = {
      subject: 'char-bob',
      name: 'Bob',
      monsterRefId: undefined,
      kind: MemberKind.PLAYER,
      position: { x: 1, y: -1, z: 0 },
      remembered: false,
      standing: Standing.UP,
      stance: '',
      equipment: undefined,
    };

    it('a PLAYER-kind member with a roster entry mounts their exact public Elf Rogue GLB, not the neutral placeholder', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[sightedPlayer]}
          roster={
            new Map([
              [
                'char-bob',
                {
                  id: 'char-bob',
                  kind: MemberKind.PLAYER,
                  name: 'Bob',
                  classRef: 'rogue',
                  raceRef: 'elf',
                  monsterRef: '',
                } as PublicMemberInfo,
              ],
            ])
          }
        />
      );
      const exactMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(ELF_CLASS_URLS.rogue)
      );
      expect(exactMeshes.length).toBeGreaterThan(0);
    });

    it('a PLAYER-kind member with a roster entry mounts their exact public Dwarf Monk GLB, not the neutral placeholder', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[sightedPlayer]}
          roster={
            new Map([
              [
                'char-bob',
                {
                  id: 'char-bob',
                  kind: MemberKind.PLAYER,
                  name: 'Bob',
                  classRef: 'monk',
                  raceRef: 'dwarf',
                  monsterRef: '',
                } as PublicMemberInfo,
              ],
            ])
          }
        />
      );
      const exactMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(DWARF_CLASS_URLS.monk)
      );
      expect(exactMeshes.length).toBeGreaterThan(0);
    });

    it.each([
      'human',
      'elf',
      'dwarf',
      'half-elf',
      'tiefling',
      'halfling',
      'gnome',
      'half-orc',
    ])(
      'renders equal local Appearance and peer roster customization through the same %s accessory presentation',
      async (raceRef) => {
        const hair = customHair();
        const renderer = await ReactThreeTestRenderer.create(
          <SessionScene
            {...({
              scene: scene(),
              hexSize: 1,
              characterId: 'char-1',
              characterName: 'Owner',
              classRefId: 'fighter',
              raceRefId: raceRef,
              localHair: hair,
              myPosition: { x: 0, y: 0, z: 0 },
              otherMembers: [sightedPlayer],
              roster: new Map([
                [
                  'char-bob',
                  {
                    id: 'char-bob',
                    kind: MemberKind.PLAYER,
                    name: 'Bob',
                    classRef: 'rogue',
                    raceRef,
                    monsterRef: '',
                    customization: { hair },
                  } as PublicMemberInfo,
                ],
              ]),
            } as Parameters<typeof SessionScene>[0] & {
              localHair: HairCustomization;
            })}
          />
        );

        const materialUuids: string[] = [];
        for (const url of customStyleUrls(raceRef)) {
          const accessories = renderer.scene.findAll(
            (node) => (node.instance as THREE.Mesh).name === `${url}:skinned`
          );
          expect(accessories, url).toHaveLength(2);
          for (const accessory of accessories) {
            const material = (accessory.instance as THREE.Mesh)
              .material as THREE.MeshStandardMaterial;
            materialUuids.push(material.uuid);
            expect(material.color.getHexString()).toBe('8a4b32');
            expect(material.roughness).toBeCloseTo(0.2);
            expect(material.metalness).toBe(0);
          }
        }
        expect(new Set(materialUuids).size).toBe(4);
        expect(gltfMockState.requests.some((url) => url.endsWith('.png'))).toBe(
          false
        );
      }
    );

    it('keeps different owner/peer treatments on disjoint per-instance material UUIDs', async () => {
      const ownerHair = customHair(0x8a4b32, 0.2);
      const peerHair = customHair(0xd6b26e, 0.55);
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          {...({
            scene: scene(),
            hexSize: 1,
            characterId: 'char-1',
            characterName: 'Owner',
            classRefId: 'fighter',
            raceRefId: 'dwarf',
            localHair: ownerHair,
            myPosition: { x: 0, y: 0, z: 0 },
            otherMembers: [sightedPlayer],
            roster: new Map([
              [
                'char-bob',
                {
                  id: 'char-bob',
                  kind: MemberKind.PLAYER,
                  name: 'Bob',
                  classRef: 'rogue',
                  raceRef: 'dwarf',
                  monsterRef: '',
                  customization: { hair: peerHair },
                } as PublicMemberInfo,
              ],
            ]),
          } as Parameters<typeof SessionScene>[0] & {
            localHair: HairCustomization;
          })}
        />
      );

      const scalpMaterials = renderer.scene
        .findAll(
          (node) =>
            (node.instance as THREE.Mesh).name === `${HAIR_38_URL}:skinned`
        )
        .map(
          (node) =>
            (node.instance as THREE.Mesh).material as THREE.MeshStandardMaterial
        );
      expect(scalpMaterials).toHaveLength(2);
      expect(
        new Set(scalpMaterials.map((material) => material.uuid)).size
      ).toBe(2);
      expect(
        scalpMaterials.map((material) => ({
          color: material.color.getHexString(),
          roughness: material.roughness,
        }))
      ).toEqual(
        expect.arrayContaining([
          { color: '8a4b32', roughness: expect.closeTo(0.2) },
          { color: 'd6b26e', roughness: expect.closeTo(0.55) },
        ])
      );
    });

    it('routes owner Appearance and peer Customization outfit values to isolated class mask uniforms', async () => {
      const ownerOutfit = create(OutfitCustomizationSchema, {
        primaryColorSrgb: 0,
        secondaryColorSrgb: 0x123456,
      });
      const peerOutfit = create(OutfitCustomizationSchema, {
        primaryColorSrgb: 0xabcdef,
        secondaryColorSrgb: 0x654321,
      });
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Owner"
          classRefId="fighter"
          raceRefId="dwarf"
          localCustomization={{ outfit: ownerOutfit }}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[sightedPlayer]}
          roster={
            new Map([
              [
                'char-bob',
                {
                  id: 'char-bob',
                  kind: MemberKind.PLAYER,
                  name: 'Bob',
                  classRef: 'rogue',
                  raceRef: 'dwarf',
                  monsterRef: '',
                  customization: { outfit: peerOutfit },
                } as PublicMemberInfo,
              ],
            ])
          }
        />
      );
      const uniformFor = (meshName: string) => {
        const mesh = renderer.scene.findAll(
          (node) => (node.instance as THREE.Mesh).name === meshName
        )[0]!.instance as THREE.Mesh;
        const material = mesh.material as THREE.MeshStandardMaterial;
        const shader = {
          fragmentShader: '#include <common>\n#include <map_fragment>',
          uniforms: {},
        };
        material.onBeforeCompile(shader as never, {} as THREE.WebGLRenderer);
        return shader.uniforms as Record<string, { value: THREE.Color }>;
      };
      const owner = uniformFor('Chr_Torso_Male_16');
      const peer = uniformFor('Chr_Torso_Male_10');

      expect(owner.primaryColor.value.getHex()).toBe(0);
      expect(owner.secondaryColor.value.getHex()).toBe(0x123456);
      expect(peer.primaryColor.value.getHex()).toBe(0xabcdef);
      expect(peer.secondaryColor.value.getHex()).toBe(0x654321);
      expect(owner.primaryColor).not.toBe(peer.primaryColor);
      expect(gltfMockState.textureRequests).toEqual(
        expect.arrayContaining([
          '/models/synty/characters/outfit-customization/v1/masks/fighter-16.png',
          '/models/synty/characters/outfit-customization/v1/masks/rogue-10.png',
        ])
      );
    });

    it('uses provider defaults for an absent peer roster customization', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Owner"
          classRefId="fighter"
          raceRefId="human"
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[sightedPlayer]}
          roster={
            new Map([
              [
                'char-bob',
                {
                  id: 'char-bob',
                  kind: MemberKind.PLAYER,
                  name: 'Bob',
                  classRef: 'monk',
                  raceRef: 'dwarf',
                  monsterRef: '',
                } as PublicMemberInfo,
              ],
            ])
          }
        />
      );

      expect(
        renderer.scene.findAll(
          (node) =>
            node.type === 'Mesh' &&
            (node.instance as THREE.Mesh).name === HUMAN_DEFAULT_HAIR_URL
        )
      ).toHaveLength(1);
      for (const url of [DEFAULT_HAIR_URL, DEFAULT_FACIAL_HAIR_URL]) {
        expect(
          renderer.scene.findAll(
            (node) =>
              node.type === 'Mesh' && (node.instance as THREE.Mesh).name === url
          ),
          url
        ).toHaveLength(1);
      }
    });

    it('keeps owner and downed player hair without dressing a monster', async () => {
      const hair = customHair();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          {...({
            scene: scene(),
            hexSize: 1,
            characterId: 'char-1',
            characterName: 'Elf Owner',
            classRefId: 'fighter',
            raceRefId: 'elf',
            localHair: hair,
            myPosition: { x: 0, y: 0, z: 0 },
            otherMembers: [
              { ...sightedPlayer, standing: Standing.DOWNED },
              {
                ...sightedPlayer,
                subject: 'monster-1',
                kind: MemberKind.MONSTER,
                position: { x: 1, y: 0, z: -1 },
              },
            ],
            roster: new Map([
              [
                'char-bob',
                {
                  id: 'char-bob',
                  kind: MemberKind.PLAYER,
                  name: 'Bob',
                  classRef: 'fighter',
                  raceRef: 'dwarf',
                  monsterRef: '',
                  customization: { hair },
                } as PublicMemberInfo,
              ],
              [
                'monster-1',
                {
                  id: 'monster-1',
                  kind: MemberKind.MONSTER,
                  name: 'Monster',
                  classRef: 'fighter',
                  raceRef: 'dwarf',
                  monsterRef: 'dnd5e:monsters:skeleton',
                  customization: { hair },
                } as PublicMemberInfo,
              ],
            ]),
          } as Parameters<typeof SessionScene>[0] & {
            localHair: HairCustomization;
          })}
        />
      );

      for (const url of customStyleUrls('elf')) {
        expect(
          renderer.scene.findAll(
            (node) => (node.instance as THREE.Mesh).name === `${url}:skinned`
          ),
          url
        ).toHaveLength(1);
      }
      for (const url of [HAIR_38_URL, FACIAL_HAIR_01_URL]) {
        expect(
          renderer.scene.findAll(
            (node) => node.instance.name === `${url}:skinned`
          ),
          url
        ).toHaveLength(1);
      }
    });

    it.each([
      ['half-elf', 'rogue', HALF_ELF_CLASS_URLS.rogue],
      ['tiefling', 'monk', TIEFLING_CLASS_URLS.monk],
      ['halfling', 'barbarian', HALFLING_CLASS_URLS.barbarian],
      ['gnome', 'fighter', GNOME_CLASS_URLS.fighter],
      ['half-orc', 'rogue', HALF_ORC_CLASS_URLS.rogue],
    ])(
      'a PLAYER-kind member mounts their exact public %s %s GLB',
      async (raceRef, classRef, modelUrl) => {
        const renderer = await ReactThreeTestRenderer.create(
          <SessionScene
            scene={scene()}
            hexSize={1}
            characterId="char-1"
            characterName="Toolkit Sandbox Fighter"
            classRefId={undefined}
            myPosition={{ x: 0, y: 0, z: 0 }}
            otherMembers={[sightedPlayer]}
            roster={
              new Map([
                [
                  'char-bob',
                  {
                    id: 'char-bob',
                    kind: MemberKind.PLAYER,
                    name: 'Bob',
                    classRef,
                    raceRef,
                    monsterRef: '',
                  } as PublicMemberInfo,
                ],
              ])
            }
          />
        );
        const exactMeshes = renderer.scene.findAll(
          (node) =>
            node.type === 'Mesh' &&
            (node.instance as THREE.Mesh).name.includes(modelUrl)
        );
        expect(exactMeshes.length).toBeGreaterThan(0);
      }
    );

    it('keeps both the owner and the observed body choice through downing and recovery', async () => {
      const bodyRef = 'modular-fantasy-hero:body:female';
      const peer = create(PublicMemberInfoSchema, {
        id: 'char-bob',
        kind: MemberKind.PLAYER,
        raceRef: 'dwarf',
        classRef: 'fighter',
        customization: { bodyRef, hair: customHair() },
      });
      const draw = (down: boolean) => (
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Owner"
          raceRefId="elf"
          classRefId="fighter"
          localCustomization={{ bodyRef }}
          localIsDowned={down}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              ...sightedPlayer,
              standing: down ? Standing.DOWNED : Standing.UP,
            },
          ]}
          roster={new Map([[peer.id, peer]])}
        />
      );
      const renderer = await ReactThreeTestRenderer.create(draw(false));
      for (const down of [false, true, false]) {
        await renderer.update(draw(down));
        for (const race of ['elf', 'dwarf']) {
          const body = renderer.scene.find(
            (node) =>
              node.instance.name ===
              `/models/synty/characters/body-variants/v1/${race}-fighter.glb`
          );
          expect(
            body.instance.getWorldDirection(new THREE.Vector3()).y
          ).toBeCloseTo(down ? 1 : 0);
        }
        expect(
          renderer.scene.findAll(
            (node) => node.instance.name === `${FACIAL_HAIR_01_URL}:skinned`
          )
        ).toHaveLength(1);
      }
      await renderer.unmount();
    });

    it('keeps the exact Elf Fighter for a downed observed player', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[{ ...sightedPlayer, standing: Standing.DOWNED }]}
          roster={
            new Map([
              [
                'char-bob',
                {
                  id: 'char-bob',
                  kind: MemberKind.PLAYER,
                  name: 'Bob',
                  classRef: 'fighter',
                  raceRef: 'elf',
                  monsterRef: '',
                } as PublicMemberInfo,
              ],
            ])
          }
        />
      );
      const downedMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(FIGHTER_DOWNED_URL)
      );
      const exactMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(ELF_FIGHTER_URL)
      );
      expect(downedMeshes).toHaveLength(0);
      expect(exactMeshes.length).toBeGreaterThan(0);
    });

    it('a PLAYER-kind member with NO roster entry keeps the neutral placeholder — a missing row degrades, never blocks', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[sightedPlayer]}
          roster={new Map()}
        />
      );
      const classMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(FIGHTER_CLASS_URL)
      );
      const exactMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(ELF_FIGHTER_URL)
      );
      expect(classMeshes).toHaveLength(0);
      expect(exactMeshes).toHaveLength(0);
      expect(mediumHumanoidMarkers(renderer)).toHaveLength(2);
    });

    it('carries the observed default activity instead of silently playing a different idle', async () => {
      const identity = create(PublicMemberInfoSchema, {
        id: 'merchant',
        kind: MemberKind.MONSTER,
        name: 'Merchant',
        monsterRef: 'dnd5e:monsters:skeleton',
        appearanceRef: 'dnd5e:npcs:kingdom:merchant-01',
        defaultActivityRef: 'other:activities:unsupported',
      });
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              subject: 'merchant',
              name: 'Merchant',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
              monsterRefId: 'skeleton',
            },
          ]}
          roster={new Map([['merchant', identity]])}
        />
      );
      expect(
        gltfMockState.requests.some((url) =>
          url.includes('castle-merchant-01.glb')
        )
      ).toBe(false);
      await renderer.unmount();
    });

    it("hands a creature's status activity from its roster row to its entity, and a player's to nobody", async () => {
      entityPropsSeen.clear();
      const drunk = 'dnd5e:activities:drunken-sway';
      const creatureRow = create(PublicMemberInfoSchema, {
        id: 'guard',
        kind: MemberKind.MONSTER,
        name: 'Guard',
        monsterRef: 'dnd5e:monsters:skeleton',
        appearanceRef: 'dnd5e:npcs:kingdom:merchant-01',
        statusActivityRef: drunk,
      });
      const playerRow = create(PublicMemberInfoSchema, {
        id: 'char-bob',
        kind: MemberKind.PLAYER,
        name: 'Bob',
        statusActivityRef: drunk,
      });
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              subject: 'guard',
              name: 'Guard',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
              monsterRefId: 'skeleton',
            },
            {
              subject: 'char-bob',
              name: 'Bob',
              monsterRefId: undefined,
              kind: MemberKind.PLAYER,
              position: { x: 2, y: -2, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
          roster={
            new Map([
              ['guard', creatureRow],
              ['char-bob', playerRow],
            ])
          }
        />
      );
      expect(entityPropsSeen.get('guard')?.statusActivityRef).toBe(drunk);
      expect(entityPropsSeen.has('char-bob')).toBe(true);
      expect(
        entityPropsSeen.get('char-bob')?.statusActivityRef
      ).toBeUndefined();
      await renderer.unmount();
    });

    it('renders the observed appearance ref for current and remembered NPCs without changing their rules ref', async () => {
      for (const remembered of [false, true]) {
        const identity = create(PublicMemberInfoSchema, {
          id: 'merchant',
          kind: MemberKind.MONSTER,
          name: 'Merchant',
          monsterRef: 'dnd5e:monsters:skeleton',
          appearanceRef: 'dnd5e:npcs:kingdom:merchant-01',
          faction: 'townsfolk',
        });
        const renderer = await ReactThreeTestRenderer.create(
          <SessionScene
            scene={scene()}
            hexSize={1}
            characterId="char-1"
            characterName="Fighter"
            classRefId={undefined}
            myPosition={{ x: 0, y: 0, z: 0 }}
            otherMembers={[
              {
                subject: 'merchant',
                name: 'Merchant',
                kind: MemberKind.MONSTER,
                position: { x: 1, y: -1, z: 0 },
                remembered,
                standing: Standing.UP,
                stance: '',
                equipment: undefined,
                monsterRefId: 'skeleton',
              },
            ]}
            roster={new Map([['merchant', identity]])}
          />
        );
        expect(
          renderer.scene.findAll(
            (node) =>
              node.type === 'Mesh' &&
              (node.instance as THREE.Mesh).name.includes(
                'castle-merchant-01.glb'
              )
          ).length
        ).toBeGreaterThan(0);
        expect(
          renderer.scene.findAll(
            (node) =>
              node.type === 'Mesh' &&
              (node.instance as THREE.Mesh).name.includes(
                'skeleton-soldier-01.glb'
              )
          )
        ).toHaveLength(0);
        expect(identity.monsterRef).toBe('dnd5e:monsters:skeleton');
        expect(identity.faction).toBe('townsfolk');
        await renderer.unmount();
      }
    });

    it("a MONSTER-kind member's model resolves from the roster's authored ref — no subject-derived monsterRefId needed", async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              subject: 'bag-of-bones-7',
              name: 'Skeleton',
              // Deliberately NO derived ref: the roster's authored ref is
              // the primary source now (rpg-project#264); derivation
              // survives only as the missing-entry fallback.
              monsterRefId: undefined,
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
          roster={
            new Map([
              [
                'bag-of-bones-7',
                {
                  id: 'bag-of-bones-7',
                  kind: MemberKind.MONSTER,
                  name: 'Skeleton',
                  classRef: '',
                  raceRef: '',
                  monsterRef: 'dnd5e:monsters:skeleton',
                } as PublicMemberInfo,
              ],
            ])
          }
        />
      );
      const skeletonMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes('skeleton')
      );
      expect(skeletonMeshes.length).toBeGreaterThan(0);
    });
  });

  describe('otherMembers (rpg-dnd5e-web#762 slice 3)', () => {
    it('mounts one extra entity per otherMembers entry, beyond the local player alone', async () => {
      const withoutOthers = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
        />
      );
      const baselineMeshes = withoutOthers.scene.findAll(
        (node) => node.type === 'Mesh'
      ).length;

      const withOthers = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
        />
      );
      const withOthersMeshes = withOthers.scene.findAll(
        (node) => node.type === 'Mesh'
      ).length;

      expect(withOthersMeshes).toBeGreaterThan(baselineMeshes);
    });

    it('mounts without throwing for a remembered (faded-memory) other member', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: true,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
        />
      );
      expect(renderer.scene.children.length).toBeGreaterThan(0);
    });

    it('mounts without throwing for a downed other member (Standing.DOWNED)', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.DOWNED,
              stance: '',
              equipment: undefined,
            },
          ]}
        />
      );
      expect(renderer.scene.children.length).toBeGreaterThan(0);
    });

    it('a MONSTER-kind member renders via the monster path -- its resolved npc GLB mounts', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
        />
      );
      // The mocked useGLTF (top of file) names its mesh after the resolved
      // URL -- resolveMonsterModelUrl('skeleton', ...) resolves a real npc
      // GLB under monsterModels.ts's own MONSTER_MODEL_BASE, so its path
      // shows up somewhere in the tree only when ClassCharacterModel
      // actually mounted it.
      const monsterGlbMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes(
            '/models/synty/npcs/skeleton'
          )
      );
      expect(monsterGlbMeshes.length).toBeGreaterThan(0);
    });

    it('a PLAYER-kind member renders via the player path -- no monster ref is derived, and no monster GLB mounts', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              // A player subject id looks nothing like a monster ref --
              // sightingEntities.ts already leaves monsterRefId undefined
              // for PLAYER kind, so this member carries none, unlike every
              // other case in this describe block.
              subject: 'char-2',
              name: 'Second Barbarian',
              monsterRefId: undefined,
              kind: MemberKind.PLAYER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
        />
      );
      // No classRefId/character is known for a sighted player (rpg-api#814:
      // GetCharacterData is owner-gated), so the player path's own class-GLB
      // resolution falls through to undefined and this entity mounts the
      // MediumHumanoid placeholder instead. Scoped to the npc GLB base path
      // (monsterModels.ts's MONSTER_MODEL_BASE) rather than "any named
      // mesh" -- the floor/walls in `scene()` mount their own real GLBs via
      // this same useGLTF mock, so a blanket non-empty-name check would
      // false-fail on those, unrelated to this entity's own render path.
      const monsterGlbMeshes = renderer.scene.findAll(
        (node) =>
          node.type === 'Mesh' &&
          (node.instance as THREE.Mesh).name.includes('/models/synty/npcs/')
      );
      expect(monsterGlbMeshes).toHaveLength(0);
      // Still mounts something -- the neutral fallback, not a blank void.
      expect(renderer.scene.children.length).toBeGreaterThan(0);
    });
  });

  describe('move indicator (rpg-dnd5e-web#762 slice 4)', () => {
    /** scene()'s floor as an atlas path index: (0,0,0)/(1,-1,0)/(1,0,-1) —
     * axial q,r such that positionToCube(q,r) lands on each cube (no
     * boundaries/doorways/props, so every declared pair is open floor). */
    function fullPathIndex() {
      return buildAtlasPathIndex({
        cells: [
          { x: 0, y: 0 } as never,
          { x: 1, y: 0 } as never,
          { x: 1, y: -1 } as never,
        ],
        boundaries: [],
        doorways: [],
        props: [],
      });
    }

    /** Only the local player's own cell declared as floor — any OTHER
     * scene() floor tile is still a valid raycast hover (it's in
     * `scene.floorTiles`) but has no route in this index, so it selects
     * 'invalid'. */
    function myCellOnlyPathIndex() {
      return buildAtlasPathIndex({
        cells: [{ x: 0, y: 0 } as never],
        boundaries: [],
        doorways: [],
        props: [],
      });
    }

    /** Same lookup `SessionCanvas.test.tsx`'s ground-plane click tests
     * already use — finds the invisible raycast plane's own props by its
     * geometry type. */
    function findGroundPlaneProps(renderer: {
      scene: { findAll: (p: (n: unknown) => boolean) => unknown[] };
    }) {
      const nodes = renderer.scene.findAll(
        (node) =>
          (node as { instance: THREE.Mesh }).instance.geometry?.type ===
          'PlaneGeometry'
      ) as Array<{ fiber: { props: Record<string, unknown> } }>;
      return nodes[0]!.fiber.props;
    }

    // Firing the raw prop handler (matching this file's own ground-plane
    // click helper above) updates `hoveredHex` React state outside of
    // React's own event system, so — unlike the click tests, which only
    // assert a callback was called — reading the resulting scene graph
    // needs an explicit `act` to flush that update AND the R3F
    // test-renderer's own re-render before `renderer.scene` reflects it.
    async function hoverAt(
      renderer: {
        scene: { findAll: (p: (n: unknown) => boolean) => unknown[] };
      },
      cube: { x: number; y: number; z: number }
    ) {
      const planeProps = findGroundPlaneProps(renderer);
      const onPointerMove = planeProps.onPointerMove as (event: {
        point: THREE.Vector3;
        stopPropagation: () => void;
      }) => void;
      const worldPos = cubeToWorld(cube, 1);
      await ReactThreeTestRenderer.act(async () => {
        onPointerMove({
          point: new THREE.Vector3(worldPos.x, 0, worldPos.z),
          stopPropagation: () => {},
        });
      });
    }

    /** `PathPreview`'s own `PATH_Y_OFFSET` (0.21) — the indicator's
     * meshes live at this Y regardless of which color/kind they render,
     * distinct from the floor (0.2) and every other mesh in this scene. */
    function indicatorMeshes(renderer: {
      scene: { findAll: (p: (n: unknown) => boolean) => unknown[] };
    }) {
      return renderer.scene.findAll(
        (node) =>
          (node as { instance: THREE.Mesh }).instance.type === 'Mesh' &&
          Math.abs(
            (node as { instance: THREE.Mesh }).instance.position.y - 0.21
          ) < 0.001
      ) as Array<{ instance: THREE.Mesh }>;
    }

    it('uses the existing effective hover to aim a provider box and clears it for self-cell aim', async () => {
      const areaFootprint: Footprint = {
        $typeName: 'dnd5e.api.session.v1alpha1.Footprint',
        shape: FootprintShape.BOX,
        sizeFeet: 15,
        origin: FootprintOrigin.CASTER_EDGE,
      };
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          movementPreviewEnabled={false}
          areaFootprint={areaFootprint}
        />
      );

      expect(
        renderer.scene.findAllByProps({ name: 'area-footprint-preview' })
      ).toHaveLength(0);
      await hoverAt(renderer, { x: 1, y: -1, z: 0 });

      const preview = renderer.scene.findByProps({
        name: 'area-footprint-preview',
      });
      expect(preview.instance.position.x).toBeCloseTo(2 * Math.sqrt(3));
      expect(preview.instance.position.z).toBeCloseTo(0);

      await hoverAt(renderer, { x: 0, y: 0, z: 0 });
      expect(
        renderer.scene.findAllByProps({ name: 'area-footprint-preview' })
      ).toHaveLength(0);
    });

    it("keeps the area preview aimed at an observed creature's occupied cell when its mesh stops the ground hover", async () => {
      const areaFootprint: Footprint = {
        $typeName: 'dnd5e.api.session.v1alpha1.Footprint',
        shape: FootprintShape.BOX,
        sizeFeet: 15,
        origin: FootprintOrigin.CASTER_EDGE,
      };
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          movementPreviewEnabled={false}
          areaFootprint={areaFootprint}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'Skeleton',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
        />
      );

      const overNodes = renderer.scene.findAll(
        (node) =>
          typeof (node as { props: Record<string, unknown> }).props
            ?.onPointerOver === 'function'
      ) as Array<{ props: Record<string, unknown> }>;
      await ReactThreeTestRenderer.act(async () => {
        for (const node of overNodes) {
          (
            node.props.onPointerOver as (event: {
              stopPropagation: () => void;
            }) => void
          )({ stopPropagation: () => {} });
        }
      });

      const preview = renderer.scene.findByProps({
        name: 'area-footprint-preview',
      });
      expect(preview.instance.position.x).toBeCloseTo(2 * Math.sqrt(3));
      expect(preview.instance.position.z).toBeCloseTo(0);
      expect(
        renderer.scene.findByProps({ name: 'area-footprint-preview-grid' })
      ).toBeDefined();
    });

    it('nothing is drawn before any hover', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
        />
      );
      expect(indicatorMeshes(renderer)).toHaveLength(0);
    });

    it('draws no prospective floor marker while movement preview is disabled', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
          movementPreviewEnabled={false}
        />
      );

      await hoverAt(renderer, { x: 1, y: -1, z: 0 });

      expect(indicatorMeshes(renderer)).toHaveLength(0);
    });

    it('hovering a valid floor cell with no pathIndex at all draws nothing (not a false "invalid" hex) — rpg-dnd5e-web#768 Copilot review', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          // pathIndex omitted entirely — defaults to null, the "haven't
          // loaded an atlas yet" state `moveIndicator.ts`'s own doc
          // comment distinguishes from a COMPUTED 'invalid' answer.
        />
      );
      await hoverAt(renderer, { x: 1, y: -1, z: 0 });

      expect(indicatorMeshes(renderer)).toHaveLength(0);
    });

    it('hovering a reachable floor cell draws a path-colored preview through the route', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
        />
      );
      await hoverAt(renderer, { x: 1, y: -1, z: 0 });

      const meshes = indicatorMeshes(renderer);
      // (0,0,0) is adjacent to (1,-1,0) in this fixture -> a 2-cell route
      // (start + destination), each rendered as its own PathPreview hex.
      expect(meshes).toHaveLength(2);
      const color = (
        (meshes[0]!.instance as THREE.Mesh).material as THREE.MeshBasicMaterial
      ).color;
      expect(color.getHexString()).toBe('3b82f6'); // MoveIndicator's PATH_COLOR
    });

    it('hovering a floor cell with no route in the current pathIndex draws a single invalid-colored hex', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={myCellOnlyPathIndex()}
        />
      );
      // (1,-1,0) is real scene() floor (a valid raycast hover) but is NOT
      // in this test's deliberately-narrow pathIndex.
      await hoverAt(renderer, { x: 1, y: -1, z: 0 });

      const meshes = indicatorMeshes(renderer);
      expect(meshes).toHaveLength(1);
      const color = (
        (meshes[0]!.instance as THREE.Mesh).material as THREE.MeshBasicMaterial
      ).color;
      expect(color.getHexString()).toBe('ef4444'); // MoveIndicator's INVALID_COLOR
    });

    it('turnLocked overrides an otherwise-reachable hover with a single locked-colored hex, not a path', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
          turnLocked
        />
      );
      await hoverAt(renderer, { x: 1, y: -1, z: 0 });

      const meshes = indicatorMeshes(renderer);
      expect(meshes).toHaveLength(1);
      const color = (
        (meshes[0]!.instance as THREE.Mesh).material as THREE.MeshBasicMaterial
      ).color;
      expect(color.getHexString()).toBe('a855f7'); // MoveIndicator's LOCKED_COLOR
    });

    it('hovering an attackable entity draws the target-colored hex regardless of pathIndex/turnLocked (rpg-project#249: Attack is a hover state, not a mode)', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
          attackableTargets={['skeleton-1']}
        />
      );
      await hoverAt(renderer, { x: 1, y: -1, z: 0 });

      // TWO meshes at the indicator's own Y offset now: the persistent,
      // quiet in-reach ring (SessionScene's own ATTACKABLE_RING_OPACITY)
      // PLUS MoveIndicator's own brighter 'target' ring for the specific
      // hovered entity — Kirk's own ruling: "hover state can add a
      // little more" on top of an always-visible passive ring, not a
      // single mesh that only exists on hover.
      const meshes = indicatorMeshes(renderer);
      expect(meshes).toHaveLength(2);
      const materials = meshes.map(
        (m) => (m.instance as THREE.Mesh).material as THREE.MeshBasicMaterial
      );
      expect(
        materials.every((mat) => mat.color.getHexString() === 'f97316')
      ).toBe(true); // both share MoveIndicator's own TARGET_COLOR hue
      const opacities = materials
        .map((mat) => mat.opacity)
        .sort((a, b) => a - b);
      expect(opacities[0]).toBeLessThan(opacities[1]!); // quiet ring, then the brighter hover ring
    });

    it('an attackable target draws its own quiet ring even when nothing is hovered at all (the passive, persistent state)', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
          attackableTargets={['skeleton-1']}
        />
      );
      // No hover at all -- indicatorMeshes still finds the passive ring.
      const meshes = indicatorMeshes(renderer);
      expect(meshes).toHaveLength(1);
      const material = (meshes[0]!.instance as THREE.Mesh)
        .material as THREE.MeshBasicMaterial;
      expect(material.color.getHexString()).toBe('f97316');
      expect(material.opacity).toBeLessThan(0.3); // quiet, not an emissive wash
    });

    it('a remembered (faded-memory) entity never draws an attackable ring, even if listed in attackableTargets', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: true,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
          attackableTargets={['skeleton-1']}
        />
      );
      expect(indicatorMeshes(renderer)).toHaveLength(0);
    });

    it('hovering an entity that is present but NOT in attackableTargets falls through to the ordinary walk preview', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
        />
      );
      await hoverAt(renderer, { x: 1, y: -1, z: 0 });

      const color = (
        (indicatorMeshes(renderer)[0]!.instance as THREE.Mesh)
          .material as THREE.MeshBasicMaterial
      ).color;
      expect(color.getHexString()).toBe('3b82f6'); // PATH_COLOR, not TARGET_COLOR
    });

    it('a stale mesh-hover on a target that\'s no longer offered (fight ended, otherMembers dropped attackableTargets) never pins the indicator to that entity\'s OLD cell -- a later floor hover elsewhere draws normally (rpg-project#251 web#771: caught live as "the path looks like it continues from the downed skeleton")', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
          attackableTargets={['skeleton-1']}
        />
      );

      // Hover the entity's OWN mesh (not the floor beside it) -- sets
      // `meshHoveredSubject`, same trigger `onHoverEntity`'s own "over the
      // model" test above uses.
      const overNodes = renderer.scene.findAll(
        (node) =>
          typeof (node as { props: Record<string, unknown> }).props
            ?.onPointerOver === 'function'
      ) as Array<{ props: Record<string, unknown> }>;
      expect(overNodes.length).toBeGreaterThan(0);
      await ReactThreeTestRenderer.act(async () => {
        for (const node of overNodes) {
          (
            node.props.onPointerOver as (e: {
              stopPropagation: () => void;
            }) => void
          )({ stopPropagation: () => {} });
        }
      });

      // Fight ends: the caller drops attackableTargets to undefined (free
      // roam) -- deliberately WITHOUT ever firing onPointerOut first,
      // reproducing the live gap (the downed pose's geometry doesn't
      // overlap the standing pose's, so pointer-out never re-fires
      // naturally either).
      await renderer.update(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          pathIndex={fullPathIndex()}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.DOWNED,
              stance: '',
              equipment: undefined,
            },
          ]}
        />
      );

      // A later floor hover, on a DIFFERENT reachable cell than the
      // downed skeleton's own -- both are one step from the player, so
      // EITHER destination draws a legitimate 2-mesh path (start +
      // destination, same as the plain "reachable floor cell" test
      // above); the mesh COUNT alone can't distinguish correct from
      // stuck, only the destination's actual world position can.
      await hoverAt(renderer, { x: 1, y: 0, z: -1 });

      const meshes = indicatorMeshes(renderer);
      expect(meshes).toHaveLength(2);
      const colors = meshes.map(
        (m) =>
          ((m.instance as THREE.Mesh).material as THREE.MeshBasicMaterial).color
      );
      expect(colors.every((c) => c.getHexString() === '3b82f6')).toBe(true); // PATH_COLOR throughout, never TARGET/INVALID

      const newHoverWorld = cubeToWorld({ x: 1, y: 0, z: -1 }, 1);
      const staleEntityWorld = cubeToWorld({ x: 1, y: -1, z: 0 }, 1);
      const positions = meshes.map((m) => (m.instance as THREE.Mesh).position);
      const closeTo = (
        a: { x: number; z: number },
        b: { x: number; z: number }
      ) => Math.abs(a.x - b.x) < 0.001 && Math.abs(a.z - b.z) < 0.001;
      // The path's destination is the NEW hovered cell...
      expect(positions.some((p) => closeTo(p, newHoverWorld))).toBe(true);
      // ...and NEVER the stale mesh-hovered entity's own cell -- the bug,
      // unfixed, pins the whole path to that cell regardless of where
      // the floor is actually hovered next.
      expect(positions.some((p) => closeTo(p, staleEntityWorld))).toBe(false);
    });
  });

  describe('click routing: attack vs walk (rpg-project#249)', () => {
    function findGroundPlaneProps(renderer: {
      scene: { findAll: (p: (n: unknown) => boolean) => unknown[] };
    }) {
      const nodes = renderer.scene.findAll(
        (node) =>
          (node as { instance: THREE.Mesh }).instance.geometry?.type ===
          'PlaneGeometry'
      ) as Array<{ fiber: { props: Record<string, unknown> } }>;
      return nodes[0]!.fiber.props;
    }

    function clickAt(
      props: Record<string, unknown>,
      cube: { x: number; y: number; z: number }
    ) {
      const onClick = props.onClick as (event: {
        point: THREE.Vector3;
        stopPropagation: () => void;
      }) => void;
      const worldPos = cubeToWorld(cube, 1);
      onClick({
        point: new THREE.Vector3(worldPos.x, 0, worldPos.z),
        stopPropagation: () => {},
      });
    }

    const oneMember = [
      {
        subject: 'skeleton-1',
        name: 'skeleton-1',
        monsterRefId: 'skeleton',
        kind: MemberKind.MONSTER,
        position: { x: 1, y: -1, z: 0 },
        remembered: false,
        standing: Standing.UP,
        stance: '',
        equipment: undefined,
      },
    ];

    /** Finds a node with its OWN `onClick` handler that is NOT the ground
     * plane (`PlaneGeometry`) — i.e. the entity's own model wrapper,
     * exactly the node whose click a raycast actually hits first when the
     * cursor is over the model (rpg-project#249, Kirk's own live-walk
     * finding: clicking the skeleton itself did nothing; only a click on
     * the floor cell under/near it worked, because `HexEntity`'s own
     * `handleClick` unconditionally stops propagation and, before this
     * fix, `SessionScene` never wired an `onClick` for it to call). */
    /** Every node with its OWN `onClick` handler that is NOT the ground
     * plane (`PlaneGeometry`) — i.e. each entity's own model wrapper,
     * exactly the node whose click a raycast actually hits first when the
     * cursor is over a model (rpg-project#249, Kirk's own live-walk
     * finding: clicking the skeleton itself did nothing; only a click on
     * the floor cell under/near it worked, because `HexEntity`'s own
     * `handleClick` unconditionally stops propagation and, before this
     * fix, `SessionScene` never wired an `onClick` for it to call). The
     * local player's OWN `HexEntity` is one of these too (`HexEntity`
     * builds its own `handleClick` regardless of whether an `onClick`
     * prop was ever passed to it — it simply no-ops on the inner call
     * when there's nothing to call) — this fires EVERY match, not just
     * the first, so the assertion is robust to render order rather than
     * assuming which one is the skeleton's. */
    function fireEveryEntityClick(renderer: {
      scene: { findAll: (p: (n: unknown) => boolean) => unknown[] };
    }) {
      const nodes = renderer.scene.findAll(
        (node) =>
          typeof (node as { props: Record<string, unknown> }).props?.onClick ===
            'function' &&
          (node as { instance?: THREE.Mesh }).instance?.geometry?.type !==
            'PlaneGeometry'
      ) as Array<{ props: Record<string, unknown> }>;
      expect(nodes.length).toBeGreaterThan(0);
      for (const node of nodes) {
        const onClick = node.props.onClick as (event: {
          stopPropagation: () => void;
        }) => void;
        onClick({ stopPropagation: () => {} });
      }
    }

    it('carries displaced routes into actual self and peer positional writers', async () => {
      const painted = vi.fn();
      const props = {
        scene: scene(),
        hexSize: 1,
        characterId: 'char-1',
        characterName: 'Self',
        classRefId: undefined,
        myPosition: { x: 0, y: 0, z: 0 },
        otherMembers: oneMember,
        attackableTargets: ['char-1', 'skeleton-1'],
        selectedTargets: ['char-1', 'skeleton-1'],
        onMovementPainted: painted,
      };
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene {...props} />
      );
      const destination = { x: 2, y: -2, z: 0 };
      const movements = new Map(
        ['char-1', 'skeleton-1'].map((id) => [
          id,
          {
            seq: 1,
            route: [destination],
            reached: 0,
            kind: 'displaced' as const,
          },
        ])
      );
      await renderer.update(<SessionScene {...props} movements={movements} />);
      await renderer.advanceFrames(1, 0.18);
      for (const id of ['char-1', 'skeleton-1']) {
        const marker = renderer.scene.findByProps({
          name: `member-target-marker-${id}`,
        });
        expect(marker.instance.parent!.position.x).toBeCloseTo(
          cubeToWorld(destination, 1).x
        );
        expect(painted).toHaveBeenCalledWith(id, 1, 1);
      }
      expect(painted).toHaveBeenCalledTimes(2);
      await renderer.unmount();
    });

    it('holds a live queued walker against snapshots but releases the hold for remembered bodies', async () => {
      const props = {
        scene: scene(),
        hexSize: 1,
        characterId: 'char-1',
        characterName: 'Self',
        classRefId: undefined,
        myPosition: { x: 0, y: 0, z: 0 },
        otherMembers: oneMember,
        attackableTargets: ['skeleton-1'],
        selectedTargets: ['skeleton-1'],
      };
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene {...props} />
      );
      const marker = renderer.scene.findByProps({
        name: 'member-target-marker-skeleton-1',
      });
      const group = marker.instance.parent!;
      const initial = group.position.x;
      const later = [{ ...oneMember[0]!, position: { x: 3, y: -3, z: 0 } }];
      await renderer.update(
        <SessionScene
          {...props}
          otherMembers={later}
          heldMovementMembers={new Set(['skeleton-1'])}
        />
      );
      expect(group.position.x).toBeCloseTo(initial);
      await renderer.update(
        <SessionScene
          {...props}
          otherMembers={later}
          heldMovementMembers={new Set()}
        />
      );
      expect(group.position.x).toBeCloseTo(
        cubeToWorld(later[0]!.position, 1).x
      );
      const remembered = [
        { ...later[0]!, remembered: true, position: { x: 4, y: -4, z: 0 } },
      ];
      await renderer.update(
        <SessionScene
          {...props}
          otherMembers={remembered}
          heldMovementMembers={new Set(['skeleton-1'])}
        />
      );
      expect(group.position.x).toBeCloseTo(
        cubeToWorld(remembered[0]!.position, 1).x
      );
      await renderer.unmount();
    });

    it('opt-in member targeting marks selected peers and self, follows their entity groups, and routes mesh/cell clicks once', async () => {
      const onEntityClick = vi.fn();
      const onHexClick = vi.fn();
      const props = {
        scene: scene(),
        hexSize: 1,
        characterId: 'char-1',
        characterName: 'Self',
        classRefId: undefined,
        myPosition: { x: 0, y: 0, z: 0 },
        otherMembers: oneMember,
        attackableTargets: ['char-1', 'skeleton-1'],
        onEntityClick,
        onHexClick,
      };
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene {...props} selectedTargets={['char-1', 'skeleton-1']} />
      );
      const self = renderer.scene.findByProps({
        name: 'member-target-marker-char-1',
      });
      const peer = renderer.scene.findByProps({
        name: 'member-target-marker-skeleton-1',
      });
      expect(self.props.userData).toMatchObject({ selected: true, order: 1 });
      expect(peer.props.userData).toMatchObject({ selected: true, order: 2 });
      expect(self.instance.parent?.position.y).toBeCloseTo(0.21);
      fireEveryEntityClick(renderer);
      expect(onEntityClick.mock.calls.map((call) => call[0]).sort()).toEqual([
        'char-1',
        'skeleton-1',
      ]);
      clickAt(findGroundPlaneProps(renderer), { x: 0, y: 0, z: 0 });
      expect(onEntityClick).toHaveBeenLastCalledWith('char-1');
      expect(onHexClick).not.toHaveBeenCalled();
      await renderer.update(<SessionScene {...props} selectedTargets={[]} />);
      expect(
        renderer.scene.findByProps({ name: 'member-target-marker-char-1' })
          .props.userData.selected
      ).toBe(false);
      await renderer.unmount();
    });

    it('keeps an explicitly offered downed body targetable without changing default dead-body policy', async () => {
      const onEntityClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Self"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={oneMember.map((member) => ({
            ...member,
            standing: Standing.DOWNED,
          }))}
          attackableTargets={['skeleton-1']}
          selectedTargets={[]}
          onEntityClick={onEntityClick}
        />
      );
      expect(
        renderer.scene.findByProps({ name: 'member-target-marker-skeleton-1' })
      ).toBeTruthy();
      fireEveryEntityClick(renderer);
      expect(onEntityClick).toHaveBeenCalledOnce();
      expect(onEntityClick).toHaveBeenCalledWith('skeleton-1');
      await renderer.unmount();
    });

    it('target mode never marks/selects remembered or unoffered members or walks instead', async () => {
      const onEntityClick = vi.fn();
      const onHexClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Self"
          myPosition={{ x: 0, y: 0, z: 0 }}
          classRefId={undefined}
          otherMembers={oneMember.map((member) => ({
            ...member,
            remembered: true,
          }))}
          attackableTargets={['skeleton-1']}
          selectedTargets={['skeleton-1']}
          onEntityClick={onEntityClick}
          onHexClick={onHexClick}
        />
      );
      expect(
        renderer.scene.findAll((node) =>
          String(node.props.name ?? '').startsWith('member-target-marker-')
        )
      ).toHaveLength(0);
      fireEveryEntityClick(renderer);
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: -1, z: 0 });
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: 0, z: -1 });
      expect(onEntityClick).not.toHaveBeenCalled();
      expect(onHexClick).not.toHaveBeenCalled();
      await renderer.unmount();
    });

    it('a live creature the offer does not list is an approach click, a remembered one is not (rpg-project#753 R4)', async () => {
      const sceneProps = {
        scene: scene(),
        hexSize: 1,
        characterId: 'char-1',
        characterName: 'Self',
        myPosition: { x: 0, y: 0, z: 0 },
        classRefId: undefined,
        attackableTargets: [] as string[],
      };
      const onEntityClick = vi.fn();
      const onApproachClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          {...sceneProps}
          otherMembers={oneMember}
          onEntityClick={onEntityClick}
          onApproachClick={onApproachClick}
        />
      );
      fireEveryEntityClick(renderer);
      expect(onApproachClick).toHaveBeenCalledWith('skeleton-1');
      expect(onEntityClick).not.toHaveBeenCalled();
      await renderer.unmount();

      const remembered = vi.fn();
      const second = await ReactThreeTestRenderer.create(
        <SessionScene
          {...sceneProps}
          otherMembers={oneMember.map((member) => ({
            ...member,
            remembered: true,
          }))}
          onApproachClick={remembered}
        />
      );
      clickAt(findGroundPlaneProps(second), { x: 1, y: -1, z: 0 });
      expect(remembered).not.toHaveBeenCalled();
      await second.unmount();
    });

    it('a ground click on a GHOST’s cell is the floor: it walks there (rpg-project#961); a live member’s cell still targets them', async () => {
      const sceneProps = {
        scene: scene(),
        hexSize: 1,
        characterId: 'char-1',
        characterName: 'Self',
        myPosition: { x: 0, y: 0, z: 0 },
        classRefId: undefined,
        attackableTargets: ['skeleton-1'],
      };
      const onHexClick = vi.fn();
      const onEntityClick = vi.fn();
      const ghost = await ReactThreeTestRenderer.create(
        <SessionScene
          {...sceneProps}
          otherMembers={oneMember.map((member) => ({
            ...member,
            remembered: true,
          }))}
          onHexClick={onHexClick}
          onEntityClick={onEntityClick}
        />
      );
      clickAt(findGroundPlaneProps(ghost), { x: 1, y: -1, z: 0 });
      expect(onHexClick).toHaveBeenCalledWith({ x: 1, y: -1, z: 0 });
      expect(onEntityClick).not.toHaveBeenCalled();
      await ghost.unmount();

      onHexClick.mockClear();
      const live = await ReactThreeTestRenderer.create(
        <SessionScene
          {...sceneProps}
          otherMembers={oneMember}
          onHexClick={onHexClick}
          onEntityClick={onEntityClick}
        />
      );
      clickAt(findGroundPlaneProps(live), { x: 1, y: -1, z: 0 });
      expect(onEntityClick).toHaveBeenCalledWith('skeleton-1');
      expect(onHexClick).not.toHaveBeenCalled();
      await live.unmount();
    });

    it('a ghost standing on a thing’s cell does not hide it: its figure takes no click, and the cell reaches the floor route that opens the thing (rpg-project#959, #961)', async () => {
      const onHexClick = vi.fn();
      const onEntityClick = vi.fn();
      const onPropUnderFigure = vi.fn(() => true);
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Self"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={oneMember.map((member) => ({
            ...member,
            remembered: true,
          }))}
          attackableTargets={[]}
          onHexClick={onHexClick}
          onEntityClick={onEntityClick}
          onPropUnderFigure={onPropUnderFigure}
        />
      );
      // The ghost's figure is inert: a click on it is never its own.
      fireEveryEntityClick(renderer);
      expect(onEntityClick).not.toHaveBeenCalled();
      // A click on its cell is the floor's, where the view's prop route
      // (`atlasPropAt` → the thing's menu) or the walk takes it.
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: -1, z: 0 });
      expect(onHexClick).toHaveBeenCalledWith({ x: 1, y: -1, z: 0 });
      expect(onEntityClick).not.toHaveBeenCalled();
      await renderer.unmount();
    });

    it('an explicitly offered world member selects through targeting instead of opening interaction', async () => {
      const onEntityClick = vi.fn();
      const onInteractClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Self"
          myPosition={{ x: 0, y: 0, z: 0 }}
          classRefId={undefined}
          otherMembers={oneMember.map((member) => ({
            ...member,
            kind: MemberKind.WORLD,
          }))}
          attackableTargets={['skeleton-1']}
          selectedTargets={[]}
          onEntityClick={onEntityClick}
          onInteractClick={onInteractClick}
        />
      );
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: -1, z: 0 });
      expect(onEntityClick).toHaveBeenCalledWith('skeleton-1');
      expect(onInteractClick).not.toHaveBeenCalled();
      await renderer.unmount();
    });

    it("clicking an ENTITY'S OWN mesh (not the floor underneath it) fires onEntityClick — the exact raycast-order bug caught live", async () => {
      const onHexClick = vi.fn();
      const onEntityClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={oneMember}
          attackableTargets={['skeleton-1']}
          onHexClick={onHexClick}
          onEntityClick={onEntityClick}
        />
      );
      fireEveryEntityClick(renderer);

      // The skeleton's own mesh click resolved to onEntityClick exactly
      // once; the local player's own (unwired) click handler safely
      // no-oped, same as it does in the live app.
      expect(onEntityClick).toHaveBeenCalledTimes(1);
      expect(onEntityClick).toHaveBeenCalledWith('skeleton-1');
      expect(onHexClick).not.toHaveBeenCalled();
    });

    it("clicking an entity's own mesh during CELL aiming submits its observed occupied cell through the shared floor seam", async () => {
      const onHexClick = vi.fn();
      const onEntityClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={oneMember}
          cellAimEnabled
          onHexClick={onHexClick}
          onEntityClick={onEntityClick}
        />
      );
      fireEveryEntityClick(renderer);

      expect(onHexClick).toHaveBeenCalledTimes(1);
      expect(onHexClick).toHaveBeenCalledWith({ x: 1, y: -1, z: 0 });
      expect(onEntityClick).not.toHaveBeenCalled();
    });

    it('clicking an attackable entity fires onEntityClick, not onHexClick', async () => {
      const onHexClick = vi.fn();
      const onEntityClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={oneMember}
          attackableTargets={['skeleton-1']}
          onHexClick={onHexClick}
          onEntityClick={onEntityClick}
        />
      );
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: -1, z: 0 });

      expect(onEntityClick).toHaveBeenCalledWith('skeleton-1');
      expect(onHexClick).not.toHaveBeenCalled();
    });

    it('clicking a non-attackable entity is a no-op — never onEntityClick, never onHexClick either', async () => {
      const onHexClick = vi.fn();
      const onEntityClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={oneMember}
          attackableTargets={[]}
          onHexClick={onHexClick}
          onEntityClick={onEntityClick}
        />
      );
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: -1, z: 0 });

      expect(onEntityClick).not.toHaveBeenCalled();
      expect(onHexClick).not.toHaveBeenCalled();
    });

    it('clicking empty floor still walks, unaffected by attackableTargets', async () => {
      const onHexClick = vi.fn();
      const onEntityClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={oneMember}
          attackableTargets={['skeleton-1']}
          onHexClick={onHexClick}
          onEntityClick={onEntityClick}
        />
      );
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: 0, z: -1 });

      expect(onHexClick).toHaveBeenCalledWith({ x: 1, y: 0, z: -1 });
      expect(onEntityClick).not.toHaveBeenCalled();
    });
  });

  describe('click routing: world NPC interact (rpg-api#903 Phase 1)', () => {
    function findGroundPlaneProps(renderer: {
      scene: { findAll: (p: (n: unknown) => boolean) => unknown[] };
    }) {
      const nodes = renderer.scene.findAll(
        (node) =>
          (node as { instance: THREE.Mesh }).instance.geometry?.type ===
          'PlaneGeometry'
      ) as Array<{ fiber: { props: Record<string, unknown> } }>;
      return nodes[0]!.fiber.props;
    }

    function clickAt(
      props: Record<string, unknown>,
      cube: { x: number; y: number; z: number }
    ) {
      const onClick = props.onClick as (event: {
        point: THREE.Vector3;
        stopPropagation: () => void;
      }) => void;
      const worldPos = cubeToWorld(cube, 1);
      onClick({
        point: new THREE.Vector3(worldPos.x, 0, worldPos.z),
        stopPropagation: () => {},
      });
    }

    const worldMember = [
      {
        subject: 'demo-merchant-1',
        name: 'Demo Merchant',
        monsterRefId: undefined,
        kind: MemberKind.WORLD,
        position: { x: 1, y: -1, z: 0 },
        remembered: false,
        standing: Standing.UP,
        stance: '',
        equipment: undefined,
      },
    ];

    it('renders the exact tomb demo WORLD member with the bartender GLB', async () => {
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={worldMember}
        />
      );
      expect(
        renderer.scene.findAll(
          (node) =>
            (node.instance as THREE.Object3D).name ===
            '/models/synty/npcs/bartender-01.glb'
        )
      ).toHaveLength(1);
      await renderer.unmount();
    });

    it.each([
      ['same name, other NPC', MemberKind.WORLD, 'another-person'],
      ['similar id, other NPC', MemberKind.WORLD, 'demo-merchant-2'],
      ['same id, player', MemberKind.PLAYER, 'demo-merchant-1'],
      ['same id, monster', MemberKind.MONSTER, 'demo-merchant-1'],
    ])(
      'does not give %s the demo appearance',
      async (_label, kind, subject) => {
        const renderer = await ReactThreeTestRenderer.create(
          <SessionScene
            scene={scene()}
            hexSize={1}
            characterId="char-1"
            characterName="Fighter"
            classRefId={undefined}
            myPosition={{ x: 0, y: 0, z: 0 }}
            otherMembers={[{ ...worldMember[0]!, kind, subject }]}
          />
        );
        expect(
          renderer.scene.findAll(
            (node) =>
              (node.instance as THREE.Object3D).name ===
              '/models/synty/npcs/bartender-01.glb'
          )
        ).toHaveLength(0);
        await renderer.unmount();
      }
    );

    it('keeps NPC interaction routing when the bartender asset cannot load', async () => {
      gltfMockState.failedUrls.add('/models/synty/npcs/bartender-01.glb');
      const onInteractClick = vi.fn();
      const onEntityClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={worldMember}
          onInteractClick={onInteractClick}
          onEntityClick={onEntityClick}
        />
      );
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: -1, z: 0 });
      expect(onInteractClick).toHaveBeenCalledWith('demo-merchant-1');
      expect(onEntityClick).not.toHaveBeenCalled();
      expect(
        renderer.scene.findAll(
          (node) =>
            (node.instance as THREE.Object3D).name ===
            '/models/synty/npcs/bartender-01.glb'
        )
      ).toHaveLength(0);
      await renderer.unmount();
    });

    it('clicking a WORLD-kind member fires onInteractClick, never onEntityClick or onHexClick — it is never an attack candidate', async () => {
      const onHexClick = vi.fn();
      const onEntityClick = vi.fn();
      const onInteractClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={worldMember}
          onHexClick={onHexClick}
          onEntityClick={onEntityClick}
          onInteractClick={onInteractClick}
        />
      );
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: -1, z: 0 });

      expect(onInteractClick).toHaveBeenCalledWith('demo-merchant-1');
      expect(onEntityClick).not.toHaveBeenCalled();
      expect(onHexClick).not.toHaveBeenCalled();
    });

    it('a WORLD-kind member is never drawn as an attackable ring even if a caller mistakenly lists it in attackableTargets', async () => {
      const onEntityClick = vi.fn();
      const onInteractClick = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={worldMember}
          attackableTargets={['demo-merchant-1']}
          onEntityClick={onEntityClick}
          onInteractClick={onInteractClick}
        />
      );
      clickAt(findGroundPlaneProps(renderer), { x: 1, y: -1, z: 0 });

      // handleTargetClick checks kind === WORLD before the attackableSet
      // gate, so onInteractClick still wins even in this misconfigured case.
      expect(onInteractClick).toHaveBeenCalledWith('demo-merchant-1');
      expect(onEntityClick).not.toHaveBeenCalled();
    });
  });

  describe('onHoverEntity', () => {
    async function hoverAtPlane(
      renderer: {
        scene: { findAll: (p: (n: unknown) => boolean) => unknown[] };
      },
      cube: { x: number; y: number; z: number }
    ) {
      const nodes = renderer.scene.findAll(
        (node) =>
          (node as { instance: THREE.Mesh }).instance.geometry?.type ===
          'PlaneGeometry'
      ) as Array<{ fiber: { props: Record<string, unknown> } }>;
      const onPointerMove = nodes[0]!.fiber.props.onPointerMove as (event: {
        point: THREE.Vector3;
        stopPropagation: () => void;
      }) => void;
      const worldPos = cubeToWorld(cube, 1);
      await ReactThreeTestRenderer.act(async () => {
        onPointerMove({
          point: new THREE.Vector3(worldPos.x, 0, worldPos.z),
          stopPropagation: () => {},
        });
      });
    }

    it('reports the subject under the cursor, and null once the pointer leaves it', async () => {
      const onHoverEntity = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
          onHoverEntity={onHoverEntity}
        />
      );

      await hoverAtPlane(renderer, { x: 1, y: -1, z: 0 });
      expect(onHoverEntity).toHaveBeenLastCalledWith('skeleton-1');

      await hoverAtPlane(renderer, { x: 0, y: 0, z: 0 });
      expect(onHoverEntity).toHaveBeenLastCalledWith(null);
    });

    it("reports the subject when the pointer is over the ENTITY'S OWN mesh, not just the bare hex beside it — Kirk's own live-walk finding: the hover affordance only ever worked over the floor, never over the model", async () => {
      const onHoverEntity = vi.fn();
      const renderer = await ReactThreeTestRenderer.create(
        <SessionScene
          scene={scene()}
          hexSize={1}
          characterId="char-1"
          characterName="Toolkit Sandbox Fighter"
          classRefId={undefined}
          myPosition={{ x: 0, y: 0, z: 0 }}
          otherMembers={[
            {
              subject: 'skeleton-1',
              name: 'skeleton-1',
              monsterRefId: 'skeleton',
              kind: MemberKind.MONSTER,
              position: { x: 1, y: -1, z: 0 },
              remembered: false,
              standing: Standing.UP,
              stance: '',
              equipment: undefined,
            },
          ]}
          onHoverEntity={onHoverEntity}
        />
      );

      // Every node with its OWN onPointerOver handler (the local
      // player's included — HexEntity builds one regardless of whether a
      // prop was ever passed, same as onClick) — fire all of them, same
      // robust-to-render-order approach the entity click test uses.
      const nodes = renderer.scene.findAll(
        (node) =>
          typeof (node as { props: Record<string, unknown> }).props
            ?.onPointerOver === 'function'
      ) as Array<{ props: Record<string, unknown> }>;
      expect(nodes.length).toBeGreaterThan(0);
      await ReactThreeTestRenderer.act(async () => {
        for (const node of nodes) {
          const onPointerOver = node.props.onPointerOver as (event: {
            stopPropagation: () => void;
          }) => void;
          onPointerOver({ stopPropagation: () => {} });
        }
      });

      expect(onHoverEntity).toHaveBeenLastCalledWith('skeleton-1');

      const outNodes = renderer.scene.findAll(
        (node) =>
          typeof (node as { props: Record<string, unknown> }).props
            ?.onPointerOut === 'function'
      ) as Array<{ props: Record<string, unknown> }>;
      await ReactThreeTestRenderer.act(async () => {
        for (const node of outNodes) {
          (node.props.onPointerOut as () => void)();
        }
      });
      expect(onHoverEntity).toHaveBeenLastCalledWith(null);
    });
  });
});

describe('the ways out reach the map (rpg-dnd5e-web#927)', () => {
  it('draws a marker for every exit the scene carries', async () => {
    // THE INTEGRATION POINT. `SessionExitMarkers` has its own unit test,
    // but nothing proved the scene ever hands it anything: deleting the
    // element from `SessionScene`, or passing `scene.props` in place of
    // `scene.exits`, left the whole suite green while the game map showed
    // no way out at all — which is the entire bug this fixes.
    const renderer = await renderSession({
      ...scene(),
      exits: [
        { id: 'entrance', position: { x: 0, y: 0, z: 0 } },
        { id: 'sally-port', position: { x: 1, y: -1, z: 0 } },
      ],
    });
    expect(
      renderer.scene.findByProps({ name: 'session-exit-markers' })
    ).toBeTruthy();
    expect(
      renderer.scene.findByProps({ name: 'session-exit-entrance' })
    ).toBeTruthy();
    expect(
      renderer.scene.findByProps({ name: 'session-exit-sally-port' })
    ).toBeTruthy();
    await renderer.unmount();
  });

  it('draws no marker layer for a dungeon that declares no way out', async () => {
    const renderer = await renderSession();
    expect(
      renderer.scene.findAllByProps({ name: 'session-exit-markers' })
    ).toHaveLength(0);
    await renderer.unmount();
  });
});

describe('the canvas stacks as one layer under the HUD (rpg-dnd5e-web#1416)', () => {
  it('isolates its Html labels so none can sit over a notice and turn its click into a walk', () => {
    expect(sessionCanvasStyle({}).isolation).toBe('isolate');
    expect(sessionCanvasStyle({ touchPanEnabled: true }).isolation).toBe(
      'isolate'
    );
    expect(
      sessionCanvasStyle({ interactionEnabled: false }).pointerEvents
    ).toBe('none');
  });
});

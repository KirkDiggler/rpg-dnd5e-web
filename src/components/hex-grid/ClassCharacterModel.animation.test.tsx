import { useFrame, useThree, type RootState } from '@react-three/fiber';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { useEffect, useMemo } from 'react';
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

// Replace asset I/O and drei's lazy root-binding wrapper (which sees different
// Object3D class identities under this test renderer). Keep a real Three mixer
// driven on every R3F frame, just like drei, to test actual pose movement.
const fixture = vi.hoisted(() => ({
  scene: undefined as THREE.Group | undefined,
  animations: [] as THREE.AnimationClip[],
  played: [] as string[],
  boundRoot: undefined as THREE.Object3D | undefined,
}));
vi.mock('@react-three/drei', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@react-three/drei')>();
  return {
    ...actual,
    useGLTF: () => fixture,
    useAnimations: (clips: THREE.AnimationClip[], root: THREE.Object3D) => {
      fixture.boundRoot = root;
      const mixer = useMemo(() => new THREE.AnimationMixer(root), [root]);
      const actions = useMemo(
        () =>
          Object.fromEntries(
            clips.map((clip) => {
              const action = mixer.clipAction(clip);
              const play = action.play.bind(action);
              action.play = () => {
                fixture.played.push(clip.name);
                return play();
              };
              return [clip.name, action];
            })
          ),
        [clips, mixer]
      );
      useFrame((_state, delta) => mixer.update(delta));
      useEffect(
        () => () => {
          mixer.stopAllAction();
        },
        [mixer]
      );
      return { mixer, actions, names: clips.map((clip) => clip.name) };
    },
  };
});

import { NPC_ACTIVITY_PROFILES } from '@/generated/npcAppearanceCatalog';
import { ClassCharacterModel } from './ClassCharacterModel';

let state: RootState;
function CaptureState() {
  state = useThree();
  return null;
}

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => vi.restoreAllMocks());

beforeEach(() => {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial()
  );
  mesh.name = 'MotionTarget';
  fixture.scene = new THREE.Group();
  fixture.scene.add(mesh);
  fixture.played.length = 0;
  fixture.animations = [
    new THREE.AnimationClip('Idle_Relaxed', 1, [
      new THREE.NumberKeyframeTrack('MotionTarget.position[x]', [0, 1], [0, 1]),
    ]),
  ];
});

function view(remembered: boolean) {
  return (
    <>
      <CaptureState />
      <ClassCharacterModel
        url="/models/synty/npcs/bartender-01.glb"
        remembered={remembered}
      />
    </>
  );
}

function motionTarget(
  renderer: Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>
): THREE.Object3D {
  return renderer.scene.find(
    (node) => (node.instance as THREE.Object3D).name === 'MotionTarget'
  ).instance as THREE.Object3D;
}

describe('Bard idle/walk playback through ClassCharacterModel', () => {
  it.each(['plain', 'provider'])(
    'only sustains an opted-in %s clip after a body draw, and releases the hook on unmount',
    async (kind) => {
      const profile = NPC_ACTIVITY_PROFILES[0];
      if (kind === 'provider')
        fixture.animations.push(new THREE.AnimationClip('Walk_Forward', 1, []));
      const activity =
        kind === 'provider'
          ? {
              profile,
              clips: profile.library.clips.map(
                (name) => new THREE.AnimationClip(name, 1, [])
              ),
              defaultActivityRef: 'dnd5e:activities:thoughtful',
              ready: vi.fn(),
            }
          : undefined;
      const actor = (remembered = false) => (
        <>
          <CaptureState />
          <ClassCharacterModel
            url="/body.glb"
            remembered={remembered}
            activity={activity}
            sustainOnDraw
          />
        </>
      );
      const renderer = await ReactThreeTestRenderer.create(actor());
      const mesh = motionTarget(renderer) as THREE.Mesh;
      const invalidate = vi.spyOn(state, 'invalidate');
      const draw = () =>
        mesh.onAfterRender(
          state.gl,
          state.scene,
          state.camera,
          mesh.geometry,
          mesh.material as THREE.Material,
          new THREE.Group()
        );
      await renderer.advanceFrames(2, 0.1);
      expect(invalidate).not.toHaveBeenCalled();
      draw();
      draw();
      expect(invalidate).toHaveBeenCalledTimes(1);
      await renderer.advanceFrames(1, 0.1);
      draw();
      expect(invalidate).toHaveBeenCalledTimes(2);
      await renderer.update(actor(true));
      invalidate.mockClear();
      await renderer.advanceFrames(1, 0.1);
      draw();
      expect(invalidate).not.toHaveBeenCalled();
      await renderer.unmount();
      expect(mesh.onAfterRender).toBe(THREE.Object3D.prototype.onAfterRender);
    }
  );
  it('holds an unprofiled moving pose during displacement instead of starting an idle or another walk', async () => {
    fixture.animations.push(
      new THREE.AnimationClip('Walk_Forward', 1, [
        new THREE.NumberKeyframeTrack(
          'MotionTarget.position[x]',
          [0, 1],
          [1, 2]
        ),
      ])
    );
    const model = (pushed = false) => (
      <ClassCharacterModel
        url="/body.glb"
        isMoving={!pushed}
        isDisplaced={pushed}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(model());
    await renderer.advanceFrames(3, 0.1);
    const mesh = motionTarget(renderer);
    const x = mesh.position.x;
    await renderer.update(model(true));
    await renderer.advanceFrames(20, 0.1);
    expect(mesh.position.x).toBe(x);
    expect(fixture.played).toEqual(['Walk_Forward']);
    await renderer.unmount();
  });
  it('holds the sampled player pose on unrelated frames and resumes idle after healing', async () => {
    const draw = (down: boolean) => (
      <ClassCharacterModel
        key={String(down)}
        url="/body.glb"
        poseModularPlayer={down}
        isDownedVariant={down}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(draw(true));
    await renderer.advanceFrames(5, 0.1);
    expect(fixture.played).toEqual([]);
    expect(motionTarget(renderer).position.x).toBeCloseTo(0);
    await renderer.update(draw(false));
    await renderer.advanceFrames(5, 0.1);
    expect(fixture.played).toContain('Idle_Relaxed');
    expect(motionTarget(renderer).position.x).toBeGreaterThan(0);
    await renderer.unmount();
  });

  it.each(['Idle_Relaxed', 'Zombie_Idle_Stagger'])(
    'poses thumbnails at full %s weight before the first frame',
    async (name) => {
      fixture.animations = [
        new THREE.AnimationClip('Walk_Forward', 1, []),
        new THREE.AnimationClip(name, 1, [
          new THREE.NumberKeyframeTrack(
            'MotionTarget.position[x]',
            [0, 1],
            [1, 2]
          ),
        ]),
      ];
      const renderer = await ReactThreeTestRenderer.create(
        <ClassCharacterModel url="/body.glb" thumbnailPose />
      );
      expect(motionTarget(renderer).position.x).toBe(1);
      await renderer.advanceFrames(3, 1 / 120);
      expect(motionTarget(renderer).position.x).toBe(1);
      await renderer.unmount();
    }
  );
  it('initializes an unprofiled late-loaded displaced body to idle rather than bind pose', async () => {
    fixture.animations = [
      new THREE.AnimationClip('Idle_Relaxed', 1, [
        new THREE.NumberKeyframeTrack(
          'MotionTarget.position[x]',
          [0, 1],
          [1, 2]
        ),
      ]),
    ];
    const renderer = await ReactThreeTestRenderer.create(
      <ClassCharacterModel url="/body.glb" isDisplaced />
    );
    await renderer.advanceFrames(2, 0.1);
    expect(motionTarget(renderer).position.x).toBe(1);
    await renderer.unmount();
  });
  it('does not carry an unavailable old clip into a replacement body loaded during displacement', async () => {
    fixture.animations = [new THREE.AnimationClip('Walk_Forward', 1, [])];
    const renderer = await ReactThreeTestRenderer.create(
      <ClassCharacterModel url="/old.glb" isMoving />
    );
    fixture.scene = fixture.scene!.clone();
    fixture.animations = [
      new THREE.AnimationClip('Idle_New', 1, [
        new THREE.NumberKeyframeTrack(
          'MotionTarget.position[x]',
          [0, 1],
          [1, 2]
        ),
      ]),
    ];
    await renderer.update(<ClassCharacterModel url="/new.glb" isDisplaced />);
    await renderer.advanceFrames(1, 0.1);
    expect(fixture.played.at(-1)).toBe('Idle_New');
    // This test renderer retains the old primitive during object replacement
    // (its Three class identities differ). Assert the real mixer's new root,
    // not the stale renderer wrapper; THREE's property binding remains real.
    expect(fixture.boundRoot?.getObjectByName('MotionTarget')?.position.x).toBe(
      1
    );
    await renderer.unmount();
  });

  it('plays the exact supplied idle clip while stationary and walk clip while moving', async () => {
    fixture.animations = [
      new THREE.AnimationClip('Idle_Relaxed', 1, []),
      new THREE.AnimationClip('Walk_Forward', 1, []),
    ];
    const bard = (isMoving: boolean) => (
      <ClassCharacterModel
        url="/models/synty/characters/race-class/human-bard.glb"
        isMoving={isMoving}
      />
    );

    const renderer = await ReactThreeTestRenderer.create(bard(false));
    expect(fixture.played.at(-1)).toBe('Idle_Relaxed');

    await renderer.update(bard(true));
    expect(fixture.played.at(-1)).toBe('Walk_Forward');
    await renderer.unmount();
  });
});

describe('provider activity playback through ClassCharacterModel', () => {
  it('consumes a response request once and plays its counted sequence after the request is retired', async () => {
    const profile = NPC_ACTIVITY_PROFILES[0];
    fixture.animations = [
      new THREE.AnimationClip('Idle_Relaxed', 1, []),
      new THREE.AnimationClip('Walk_Forward', 1, []),
    ];
    const clips = profile.library.clips.map(
      (name) => new THREE.AnimationClip(name, 1, [])
    );
    const consumed = vi.fn();
    const cue = {
      id: 'reply-1',
      activityRef: 'dnd5e:activities:thoughtful',
      cycles: 2,
    };
    const model = (request: typeof cue | undefined) => (
      <ClassCharacterModel
        url="/body.glb"
        activity={{
          profile,
          clips,
          cue: request,
          consumed,
          ready: () => {},
        }}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(model(cue));
    expect(consumed).toHaveBeenCalledExactlyOnceWith('reply-1');
    await renderer.update(model(undefined));
    await renderer.advanceFrames(70, 0.1);
    expect(fixture.played).toEqual([
      'Idle_Relaxed',
      'Idle_Thoughtful_Enter',
      'Idle_Thoughtful',
      'Idle_Thoughtful_Exit',
      'Idle_Relaxed',
    ]);
    await renderer.unmount();
    fixture.played.length = 0;
    const fresh = await ReactThreeTestRenderer.create(model(undefined));
    await fresh.advanceFrames(30, 0.1);
    expect(fixture.played).toEqual(['Idle_Relaxed']);
    await fresh.unmount();
  });
  it('requests demand frames for provider sustain and arrival entry, but not memory or downed playback', async () => {
    const profile = NPC_ACTIVITY_PROFILES[0];
    fixture.animations = [
      new THREE.AnimationClip('Idle_Relaxed', 1, []),
      new THREE.AnimationClip('Walk_Forward', 1, []),
    ];
    const clips = profile.library.clips.map(
      (name) => new THREE.AnimationClip(name, 1, [])
    );
    const ready = vi.fn();
    const model = (moving = false, remembered = false, downed = false) => (
      <>
        <CaptureState />
        <ClassCharacterModel
          url="/body.glb"
          isMoving={moving}
          remembered={remembered}
          isDownedVariant={downed}
          activity={{
            profile,
            clips,
            defaultActivityRef: 'dnd5e:activities:thoughtful',
            moveSeq: 1,
            ready,
          }}
        />
      </>
    );
    const renderer = await ReactThreeTestRenderer.create(model());
    const invalidate = vi.spyOn(state, 'invalidate');
    await renderer.advanceFrames(1, 0.1);
    expect(invalidate).toHaveBeenCalled();
    await renderer.update(model(true));
    await renderer.advanceFrames(1, 1.01);
    await renderer.advanceFrames(1, 0.68);
    expect(ready).toHaveBeenLastCalledWith({ moveSeq: 1, ready: true });
    await renderer.update(model());
    await renderer.advanceFrames(1, 1.01);
    expect(fixture.played.at(-1)).toBe('Idle_Thoughtful_Enter');
    invalidate.mockClear();
    await renderer.advanceFrames(1, 0.1);
    expect(invalidate).toHaveBeenCalled();
    await renderer.update(model(false, true));
    invalidate.mockClear();
    await renderer.advanceFrames(1, 0.1);
    expect(invalidate).not.toHaveBeenCalled();
    await renderer.update(model(false, false, true));
    invalidate.mockClear();
    await renderer.advanceFrames(1, 0.1);
    expect(invalidate).not.toHaveBeenCalled();
    invalidate.mockRestore();
    await renderer.unmount();
  });
  it('uses exact default clips and acknowledges walking only after the mixer finishes the exit', async () => {
    const profile = NPC_ACTIVITY_PROFILES[0];
    fixture.animations = [
      new THREE.AnimationClip('Idle_Relaxed', 1, []),
      new THREE.AnimationClip('Walk_Forward', 1, []),
    ];
    const clips = profile.library.clips.map(
      (name) => new THREE.AnimationClip(name, 1, [])
    );
    const ready = vi.fn();
    const model = (moving: boolean, remembered = false) => (
      <ClassCharacterModel
        url="/body.glb"
        isMoving={moving}
        remembered={remembered}
        activity={{
          profile,
          clips,
          defaultActivityRef: 'dnd5e:activities:thoughtful',
          moveSeq: 1,
          ready,
        }}
      />
    );
    const renderer = await ReactThreeTestRenderer.create(model(false));
    expect(fixture.played.at(-1)).toBe('Idle_Thoughtful');
    await renderer.update(model(true));
    expect(ready).toHaveBeenLastCalledWith({ moveSeq: 1, ready: false });
    await renderer.advanceFrames(1, 1.01);
    expect(fixture.played.at(-1)).toBe('Idle_Thoughtful_Exit');
    await renderer.advanceFrames(1, 0.68);
    expect(fixture.played.at(-1)).toBe('Walk_Forward');
    expect(ready).toHaveBeenLastCalledWith({ moveSeq: 1, ready: true });
    await renderer.update(model(false, true));
    const count = fixture.played.length;
    await renderer.advanceFrames(3, 2);
    expect(fixture.played).toHaveLength(count);
    await renderer.update(model(false));
    expect(fixture.played.at(-1)).toBe('Idle_Thoughtful');
    await renderer.unmount();
  });
});

describe('remembered animated models stay frozen', () => {
  it('does not animate or request another frame when mounted as a memory', async () => {
    const renderer = await ReactThreeTestRenderer.create(view(true));
    const mesh = motionTarget(renderer);
    const start = mesh.position.x;
    const invalidate = vi.spyOn(state, 'invalidate');
    await renderer.advanceFrames(2, 0.15);
    expect(mesh.position.x).toBe(start);
    expect(invalidate).not.toHaveBeenCalled();
    invalidate.mockRestore();
    await renderer.unmount();
  });

  it('freezes the observed pose on becoming remembered, even when other frames run, and resumes when live', async () => {
    const renderer = await ReactThreeTestRenderer.create(view(false));
    await renderer.advanceFrames(2, 0.15);
    const mesh = motionTarget(renderer);
    expect(mesh.position.x).toBeGreaterThan(0);
    await renderer.update(view(true));
    const rememberedX = mesh.position.x;
    const invalidate = vi.spyOn(state, 'invalidate');
    await renderer.advanceFrames(3, 0.1);
    expect(mesh.position.x).toBe(rememberedX);
    expect(invalidate).not.toHaveBeenCalled();
    invalidate.mockRestore();
    await renderer.update(view(false));
    const resumedX = mesh.position.x;
    await renderer.advanceFrames(2, 0.2);
    expect(mesh.position.x).not.toBe(resumedX);
    await renderer.unmount();
  });
});

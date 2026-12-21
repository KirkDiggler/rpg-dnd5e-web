import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import {
  resolveNpcAppearance,
  VILLAGE,
} from '@/generated/npcAppearanceCatalog';
import { createActivityPlayback } from '@/npc-activities/activityPlayback';
import { npcActivityProfile } from '@/npc-activities/activityProfile';
import type { NpcActivityProfile } from '@/npc-activities/activityTypes';
import { zombieWalkClips } from '@/npc-activities/zombieWalk';
import { VillageSource } from '@/npc-appearances/villageModel';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AnimationClip, Object3D } from 'three';
import { AnimationMixer, Box3, SkinnedMesh, Vector3 } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

type PreviewMotion = { url: string; walking: boolean; idle?: string };
function BoundCharacter({
  profile,
  ...props
}: PreviewMotion & { profile: NpcActivityProfile; preparedScene?: Object3D }) {
  const library = useGLTF(profile.library.url);
  return <Character {...props} profile={profile} clips={library.animations} />;
}
function Character({
  url,
  walking,
  idle,
  profile,
  clips,
  preparedScene,
}: PreviewMotion & {
  profile?: NpcActivityProfile;
  clips?: AnimationClip[];
  preparedScene?: Object3D;
}) {
  const { scene: cachedScene, animations: sourceClips } = useGLTF(url);
  const animations = useMemo(() => zombieWalkClips(sourceClips), [sourceClips]);
  const scene = preparedScene ?? cachedScene;
  const { body, mixer, scale, offset } = useMemo(() => {
    const body = clone(scene);
    // Skin bounds depend on every joint's world transform, including bones
    // visited after the mesh during the first bounds traversal.
    body.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(body, true);
    const scale = 2 / Math.max(0.01, bounds.max.y - bounds.min.y);
    const offset = bounds.getCenter(new Vector3()).multiplyScalar(-scale);
    return { body, mixer: new AnimationMixer(body), scale, offset };
  }, [scene]);
  const playback = useRef<ReturnType<typeof createActivityPlayback> | null>(
    null
  );
  useLayoutEffect(() => {
    if (!profile || !clips) return;
    const owner = createActivityPlayback({
      profile,
      mixer,
      clips: [...animations, ...clips],
      ready: () => {},
    });
    playback.current = owner;
    return () => {
      owner.dispose();
      playback.current = null;
    };
  }, [animations, clips, profile, mixer]);
  useLayoutEffect(() => {
    if (playback.current) {
      playback.current.update({
        active: true,
        wantsWalk: walking,
        defaultActivityRef: idle,
        speed: 1,
        transitionSpeed: 1.5,
      });
      return;
    }
    const take = animations.find((a) =>
      walking ? a.name === 'Walk_Forward' : /idle/i.test(a.name)
    );
    if (!take) return;
    const action = mixer.clipAction(take).reset().play();
    return () => {
      action.stop();
    };
  }, [animations, clips, profile, idle, walking, mixer]);
  useEffect(
    () => () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(body);
      // Only the cloned skeleton belongs to the preview; useGLTF owns shared buffers.
      body.traverse((node) => {
        if (node instanceof SkinnedMesh) node.skeleton.dispose();
      });
    },
    [body, mixer]
  );
  useFrame((_, delta) => mixer.update(Math.min(delta, 0.1)));
  return (
    <group position={offset} scale={scale} dispose={null}>
      <primitive object={body} />
    </group>
  );
}

export function CastPreview({
  appearanceRef,
  walking,
  walk,
  idle,
}: {
  appearanceRef: string;
  walking: boolean;
  walk: (value: boolean) => void;
  idle?: string;
}) {
  const profile = npcActivityProfile({ appearanceRef });
  const [reset, setReset] = useState(0);
  const look = resolveNpcAppearance(appearanceRef);
  if (!look) return <p>Look unavailable.</p>;
  return (
    <>
      <div className="al-row">
        <button aria-pressed={!walking} onClick={() => walk(false)}>
          Idle
        </button>
        <button aria-pressed={walking} onClick={() => walk(true)}>
          Walk
        </button>
        <button onClick={() => setReset(reset + 1)}>Reset view</button>
        <small>Drag to orbit · Scroll to zoom</small>
      </div>
      <section
        className="al-preview"
        aria-label={`Preview ${look.displayName}`}
      >
        <ErrorBoundary
          fallback={
            <p>Preview unavailable. Choose a look and reset the view.</p>
          }
          key={reset}
        >
          <Canvas dpr={[1, 1.5]} camera={{ fov: 35, position: [0, 0.12, 4] }}>
            <hemisphereLight intensity={1.9} groundColor="#b4a9a1" />
            <directionalLight position={[3, 5, 4]} intensity={2} />
            <Suspense key={appearanceRef} fallback={null}>
              {VILLAGE.looks.has(appearanceRef) ||
              VILLAGE.realms.has(appearanceRef) ? (
                <VillageSource
                  url={look.standingUrl}
                  appearanceRef={appearanceRef}
                >
                  {(scene) =>
                    profile ? (
                      <BoundCharacter
                        preparedScene={scene}
                        profile={profile}
                        url={look.standingUrl}
                        walking={walking}
                        idle={idle}
                      />
                    ) : (
                      <Character
                        preparedScene={scene}
                        url={look.standingUrl}
                        walking={walking}
                      />
                    )
                  }
                </VillageSource>
              ) : profile ? (
                <BoundCharacter
                  profile={profile}
                  url={look.standingUrl}
                  walking={walking}
                  idle={idle}
                />
              ) : (
                <Character url={look.standingUrl} walking={walking} />
              )}
            </Suspense>
            <OrbitControls makeDefault minDistance={0.5} maxDistance={9} />
          </Canvas>
        </ErrorBoundary>
      </section>
    </>
  );
}

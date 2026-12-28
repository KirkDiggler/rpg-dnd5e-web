import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Mesh, MeshStandardMaterial } from 'three';
import { numberedDie } from './numberedDie';
import { describeDie, type DiePresentation } from './presentation';
import type { Cue } from './recorded';
import { railWidth, settledRail } from './settledRail';
import type { Sides } from './shapes';
import { dieScale, fps, halfDepth, halfWidth, type Throw } from './toss';

interface Selection {
  picked: readonly number[];
  toggle: (index: number) => void;
}
interface TrayProps {
  selection?: Selection;
  playback?: Playback;
  sides: Sides;
}

export interface Playback {
  rolls: (Throw & { presentation?: DiePresentation; subtract?: boolean })[];
  cues?: Cue[];
  kept?: boolean[];
  start: number;
  duration: number;
}
type Rail = ReturnType<typeof settledRail>;
function Dice({
  playback,
  sides,
  rail,
  empty,
  selection,
}: TrayProps & { rail: Rail; empty: boolean }) {
  const rolls = playback?.rolls;
  // The tray owns the GPU resources. Share by finish (not owner or reason),
  // keep them across replay, and release them together when the pool changes.
  const assets = useMemo(() => {
    const cache = new Map<string, ReturnType<typeof numberedDie>>();
    const active = empty ? [] : (rolls ?? [{ sides, presentation: undefined }]);
    return [...active, ...rail.map((die) => die.roll)].map((roll) => {
      const appearance = roll.presentation?.appearance;
      const key = JSON.stringify([
        roll.sides,
        appearance?.body,
        appearance?.edge,
        appearance?.ink,
      ]);
      let asset = cache.get(key);
      if (!asset) {
        asset = numberedDie(roll.sides, appearance);
        cache.set(key, asset);
      }
      return asset;
    });
  }, [rolls, sides, rail, empty]);
  useEffect(
    () => () => {
      for (const { texture, geometry } of new Set(assets)) {
        texture.dispose();
        geometry.dispose();
      }
    },
    [assets]
  );
  const count = assets.length - rail.length;
  // Apply the same scale to the entire moving world, never individual frames.
  const inset = rail.length ? railWidth / 2 : 0;
  return (
    <>
      <group position={[inset, 0, 0]} scale={1 - inset / halfWidth}>
        {assets.slice(0, count).map((asset, index) => (
          <Die
            key={index}
            asset={asset}
            playback={playback}
            index={index}
            selection={selection}
          />
        ))}
      </group>
      {rail.map((parked, index) => (
        <Die
          key={index}
          asset={assets[count + index]}
          index={index}
          parked={parked}
        />
      ))}
    </>
  );
}
function Die({
  playback,
  asset,
  index: i,
  parked,
  selection,
}: {
  selection?: Selection;
  parked?: Rail[number];
  playback?: Playback;
  asset: ReturnType<typeof numberedDie>;
  index: number;
}) {
  const ref = useRef<Mesh>(null);
  const presentation =
    parked?.roll.presentation ?? playback?.rolls[i].presentation;
  const canvas = useThree((s) => s.gl.domElement);
  const [hovered, setHovered] = useState(false);
  const clickable = hovered && !!selection;
  useEffect(() => {
    if (!clickable) return;
    const previous = canvas.style.cursor;
    canvas.style.cursor = 'pointer';
    return () => {
      canvas.style.cursor = previous;
    };
  }, [canvas, clickable]);
  const title = parked
    ? [
        `d${parked.roll.sides}: ${parked.roll.value}`,
        describeDie(presentation),
        parked.kept ? '' : 'Discarded',
      ]
        .filter(Boolean)
        .join(' · ')
    : describeDie(presentation);
  useEffect(
    () => () => {
      if (canvas.title === title) canvas.removeAttribute('title');
    },
    [canvas, title, playback]
  );
  const { geometry, texture, upright, height } = asset;
  const invalidate = useThree((s) => s.invalidate);
  const picked = selection?.picked.includes(i) ?? false;
  useEffect(() => invalidate(), [playback, invalidate, picked]);
  useFrame(() => {
    if (!playback) return;
    const { rolls, start, duration } = playback;
    const last = rolls[0].frames.length - 1;
    const frame =
      duration === 0
        ? last
        : Math.min(
            last,
            Math.max(0, ((performance.now() - start) * fps) / 1000)
          );
    const cue = playback.cues?.find((c) => frame >= c.start && frame < c.end);
    const roll = rolls[i];
    const mesh = ref.current;
    if (!mesh || !(mesh.material instanceof MeshStandardMaterial)) return;
    mesh.material.emissive.setHex(
      picked ? 0x99500a : cue?.index === i ? 0x9c570b : 0
    );
    mesh.material.color.setScalar(
      frame === last && playback.kept?.[i] === false ? 0.25 : 1
    );
    const index = Math.floor(frame),
      a = roll.frames[index],
      b = roll.frames[Math.min(index + 1, last)];
    mesh.position.lerpVectors(a.position, b.position, frame - index);
    if (picked) mesh.position.y += 0.22;
    mesh.quaternion.slerpQuaternions(a.rotation, b.rotation, frame - index);
    if (frame < last) invalidate();
  });
  const count = playback?.rolls.length ?? 1;
  return (
    <mesh
      scale={parked?.scale ?? dieScale(count)}
      ref={ref}
      onClick={
        selection
          ? (e) => {
              e.stopPropagation();
              selection.toggle(i);
            }
          : undefined
      }
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        canvas.title = title;
      }}
      onPointerOut={() => {
        setHovered(false);
        canvas.removeAttribute('title');
      }}
      castShadow
      geometry={geometry}
      position={parked?.position ?? [0, height, 0]}
      quaternion={parked?.rotation ?? upright}
    >
      {parked ? (
        <meshLambertMaterial
          map={texture}
          color={parked.kept ? 0xffffff : 0x898989}
        />
      ) : (
        <meshStandardMaterial map={texture} roughness={0.43} />
      )}
    </mesh>
  );
}

export function TossTray({
  playback,
  sides,
  empty = false,
  previous,
  selection,
  tabletop = false,
}: TrayProps & {
  empty?: boolean;
  previous?: readonly Playback[];
  tabletop?: boolean;
}) {
  const rail = useMemo(() => settledRail(previous ?? []), [previous]);
  return (
    <Canvas
      frameloop="demand"
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 16, 2.6], fov: 25, near: 1, far: 40 }}
    >
      <hemisphereLight intensity={1.6} groundColor="#64748b" />
      <directionalLight
        position={[-3, 9, -3]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-bias={-0.0003}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[halfWidth * 2, halfDepth * 2]} />
        {tabletop ? (
          <shadowMaterial transparent opacity={0.52} />
        ) : (
          <meshStandardMaterial color="#183638" roughness={1} />
        )}
      </mesh>
      {!tabletop &&
        [-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[0, 0.15, side * (halfDepth + 0.08)]} receiveShadow>
              <boxGeometry args={[halfWidth * 2 + 0.32, 0.3, 0.16]} />
              <meshStandardMaterial color="#886b44" />
            </mesh>
            <mesh position={[side * (halfWidth + 0.08), 0.15, 0]} receiveShadow>
              <boxGeometry args={[0.16, 0.3, halfDepth * 2]} />
              <meshStandardMaterial color="#886b44" />
            </mesh>
          </group>
        ))}
      {rail.length > 0 && (
        <group>
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[-halfWidth + railWidth / 2, 0.003, 0]}
            receiveShadow
          >
            <planeGeometry args={[railWidth, halfDepth * 2]} />
            <meshStandardMaterial color="#102126" roughness={1} />
          </mesh>
          <mesh position={[-halfWidth + railWidth, 0.07, 0]} receiveShadow>
            <boxGeometry args={[0.065, 0.14, halfDepth * 2]} />
            <meshStandardMaterial color="#b89058" />
          </mesh>
        </group>
      )}
      <Dice
        key={sides}
        sides={sides}
        playback={playback}
        empty={empty}
        rail={rail}
        selection={selection}
      />
    </Canvas>
  );
}

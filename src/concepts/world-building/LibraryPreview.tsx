import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Box3, MeshStandardMaterial, Vector3, type Group } from 'three';
import type { OrbitControls as Controls } from 'three-stdlib';
import type { LibraryLook } from './libraryCatalog';
import { WorldPropModel } from './WorldPropModel';

export type PreviewMode = 'Texture' | 'Clay' | 'Wireframe';
/** Fit once per model, not per material. The frame is read after the real renderer
 * has anchored and scaled its meshes. No changes to shared GLBs or materials. */
function Stage({
  row,
  mode,
  reset,
}: {
  row: LibraryLook;
  mode: PreviewMode;
  reset: number;
}) {
  const controls = useRef<Controls>(null);
  const group = useRef<Group>(null);
  const framed = useRef('');
  const { scene, invalidate } = useThree();
  const key = JSON.stringify([row.entry.ref, reset]);
  useFrame(({ camera, size }) => {
    if (
      framed.current === key ||
      !controls.current ||
      !group.current ||
      !size.width ||
      !size.height ||
      !('fov' in camera)
    )
      return;
    const box = new Box3().setFromObject(group.current, true);
    if (box.isEmpty()) return;
    const center = box.getCenter(new Vector3());
    const extent = box.getSize(new Vector3());
    const radius = Math.max(0.001, extent.length() / 2);
    const distance =
      (radius / Math.sin((camera.fov * Math.PI) / 360)) *
      Math.max(1, size.height / size.width);
    controls.current.target.copy(center);
    controls.current.minDistance = radius * 0.08;
    controls.current.maxDistance = distance * 8;
    camera.position
      .set(1.1, 0.65, 1.55)
      .normalize()
      .multiplyScalar(distance)
      .add(center);
    camera.near = radius * 0.002;
    camera.far = distance * 15;
    camera.updateProjectionMatrix();
    controls.current.update();
    framed.current = key;
    invalidate();
  });
  useLayoutEffect(() => {
    const material =
      mode === 'Texture'
        ? null
        : new MeshStandardMaterial({
            color: mode === 'Clay' ? 0xc9c4bc : 0x89ded4,
            roughness: 0.88,
            wireframe: mode === 'Wireframe',
          });
    scene.overrideMaterial = material;
    invalidate();
    return () => {
      scene.overrideMaterial = null;
      material?.dispose();
    };
  }, [mode, scene, invalidate]);
  return (
    <>
      <ambientLight intensity={2.15} />
      <directionalLight position={[4, 7, 5]} intensity={2.15} />
      <directionalLight position={[-4, 2, -3]} intensity={1.1} />
      <OrbitControls ref={controls} makeDefault enableDamping={false} />
      <Suspense fallback={null}>
        <group key={row.entry.ref} ref={group}>
          <WorldPropModel
            entry={row.entry}
            position={[0, 0, 0]}
            rotationY={0}
            materialOverrides={
              row.look.overrides.length ? row.look.overrides : undefined
            }
          />
        </group>
      </Suspense>
    </>
  );
}
export function LibraryPreview({
  row,
  mode,
  reset,
  action,
}: {
  row: LibraryLook;
  mode: PreviewMode;
  reset: number;
  action?: ReactNode;
}) {
  return (
    <section
      className="al-preview"
      aria-label={`Preview ${row.entry.label} · ${row.option}`}
    >
      <ErrorBoundary
        fallback={<p>Preview unavailable. Choose another prop.</p>}
      >
        <Canvas
          frameloop="demand"
          dpr={[1, 1.6]}
          camera={{ fov: 38, position: [2, 2, 3] }}
        >
          <Stage row={row} mode={mode} reset={reset} />
        </Canvas>
      </ErrorBoundary>
      <div className="al-caption">
        <span>
          {row.entry.label} · {row.option}
        </span>
        {action}
      </div>
    </section>
  );
}

import { useRememberedModelTint } from '@/components/hex-grid/useRememberedModelTint';
import { render } from '@testing-library/react';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import {
  WallCutBinding,
  createWallCut,
  cutWallMaterial,
} from './wallCutawayMaterial';

it('keys shader programs by source and span count, not span endpoints', () => {
  const source = new THREE.MeshStandardMaterial();
  source.customProgramCacheKey = () => 'lit-wall';
  const line = { start: { x: 0, z: 0 }, end: { x: 8, z: 0 } };
  const span = { from: 0, to: 1 },
    other = { from: 3, to: 5 };
  const key = (spans: (typeof span)[]) =>
    cutWallMaterial(source, createWallCut(line, spans)).customProgramCacheKey();
  expect(key([span])).toContain('lit-wall');
  expect(key([span])).toBe(key([other]));
  expect(key([span])).not.toBe(key([span, other]));
});

it('composes after lighting on an owned material, restores shared sources and never cuts a remembered model', () => {
  const source = new THREE.MeshStandardMaterial();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), source);
  const sibling = new THREE.Mesh(mesh.geometry, source);
  const original = vi.spyOn(source, 'dispose');
  source.onBeforeCompile = (shader) => {
    shader.uniforms.existingLight = { value: 1 };
  };
  const cut = createWallCut({ start: { x: 1, z: 0 }, end: { x: 1, z: 10 } }, [
    { from: 0, to: 1 },
    { from: 3, to: 5 },
  ]);
  function Body({ memory = false }) {
    useRememberedModelTint(mesh, memory);
    return null;
  }
  const view = render(
    <WallCutBinding.Provider value={cut}>
      <Body />
    </WallCutBinding.Provider>
  );
  expect(sibling.material).toBe(source);
  expect(mesh.material).not.toBe(source);
  const shader = {
    ...THREE.ShaderLib.standard,
    uniforms: {},
  } as THREE.WebGLProgramParametersWithUniforms;
  mesh.material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  expect(shader.uniforms.existingLight.value).toBe(1);
  expect(shader.uniforms.cutLimits.value).toBe(cut.limits);
  expect(shader.fragmentShader).toContain('cutSpans[2]');
  expect(shader.vertexShader).toContain('modelMatrix');
  const dispose = vi.spyOn(mesh.material, 'dispose');
  view.rerender(
    <WallCutBinding.Provider value={cut}>
      <Body memory />
    </WallCutBinding.Provider>
  );
  expect(dispose).toHaveBeenCalledOnce();
  expect(mesh.material.customProgramCacheKey()).not.toContain('room-cut');
  view.unmount();
  expect(mesh.material).toBe(source);
  expect(original).not.toHaveBeenCalled();
});

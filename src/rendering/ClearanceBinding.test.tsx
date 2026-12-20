import { useRememberedModelTint } from '@/components/hex-grid/useRememberedModelTint';
import { defaultDialValues } from '@/feel/dials';
import { render } from '@testing-library/react';
import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { PlacedProp } from './ClearanceBinding';
import { ClearanceView } from './clearanceMaterial';
import { PlayerClearance } from './playerClearance';

const pillar = 'dnd5e:props:keep-regalia:heraldic_banner_pillar_01';
function compile(m: T.Material) {
  const shader = {
    ...T.ShaderLib.standard,
    uniforms: {},
  } as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return shader;
}
it('binds only live gameplay models, preserves the source hook, retires owned copies and rechecks replaced poses', () => {
  const view = new PlayerClearance(),
    camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 60),
    figure = new T.Group();
  camera.position.z = 10;
  const settle = () => {
    for (let i = 0; i < 10; i++)
      view.advance(camera, figure, 0.05, defaultDialValues());
  };
  const stone = new T.MeshStandardMaterial(),
    flag = new T.MeshStandardMaterial();
  flag.name = 'Grand_Banner';
  stone.onBeforeCompile = (s) => {
    s.uniforms.lightProbeTest = { value: 3 };
  };
  const root = new T.Group(),
    mesh = new T.Mesh(new T.BoxGeometry(2, 4, 2), stone),
    banner = new T.Mesh(mesh.geometry, flag);
  root.add(mesh, banner);
  root.position.z = 4;
  const source = vi.spyOn(stone, 'dispose');
  function Model({ memory }: { memory: boolean }) {
    useRememberedModelTint(root, memory);
    return null;
  }
  const frame = (memory = false, door = false, asset = pillar, x = 0) => (
    <ClearanceView.Provider value={view}>
      <PlacedProp
        asset={asset}
        remembered={memory}
        door={door}
        x={x}
        y={0}
        z={4}
        rotation={0}
      >
        <Model memory={memory} />
      </PlacedProp>
    </ClearanceView.Provider>
  );
  const mounted = render(<Model memory={false} />);
  expect(mesh.material).toBe(stone);
  mounted.rerender(frame());
  settle();
  expect(mesh.material).not.toBe(stone);
  const dispose = vi.spyOn(mesh.material, 'dispose');
  const patched = compile(mesh.material);
  expect(patched.uniforms.lightProbeTest.value).toBe(3);
  expect(patched.uniforms.clearanceParams.value.toArray()).toEqual([
    1.51, 0.66, 0.66, 0,
  ]);
  expect(
    compile(banner.material).uniforms.clearanceParams.value.toArray()
  ).toEqual([1, 0.5, 1, 1]);
  expect(patched.fragmentShader).toContain('discard');
  expect(mesh.material.customProgramCacheKey()).not.toBe(
    stone.customProgramCacheKey()
  );
  root.position.x = 6;
  mounted.rerender(frame(false, false, pillar, 6));
  settle();
  expect(compile(mesh.material).uniforms.clearanceParams.value.z).toBe(0);
  root.position.x = 0;
  mounted.rerender(frame(false, false, 'another'));
  settle();
  expect(compile(banner.material).uniforms.clearanceParams.value.z).toBe(0.66);
  mounted.rerender(frame(true));
  expect(compile(mesh.material).uniforms.clearanceParams).toBeUndefined();
  expect(dispose).toHaveBeenCalledTimes(1);
  mounted.rerender(frame(false, true));
  expect(mesh.material).toBe(stone);
  expect(banner.material).toBe(flag);
  mounted.rerender(frame());
  mounted.unmount();
  expect(mesh.material).toBe(stone);
  expect(source).not.toHaveBeenCalled();
  expect(view.advance(camera, figure, 0.01, defaultDialValues())).toBe(false);
});

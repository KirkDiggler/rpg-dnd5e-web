import { create } from '@bufbuild/protobuf';
import { SightAreaSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { SightAreaOverlay } from './SightAreaOverlay';

// Text and Billboard load fonts; the label is not what these tests read.
vi.mock('@react-three/drei', () => ({
  Billboard: ({ children }: { children: unknown }) => children,
  Text: () => null,
}));

async function meshNames(
  areas: Parameters<typeof SightAreaOverlay>[0]['areas']
) {
  const renderer = await ReactThreeTestRenderer.create(
    <SightAreaOverlay areas={areas} hexSize={1} />
  );
  const names: string[] = [];
  renderer.scene.instance.traverse((node) => {
    if ((node as { isMesh?: boolean }).isMesh) names.push(node.name);
  });
  const geometries: string[] = [];
  renderer.scene.instance.traverse((node) => {
    const g = (node as { geometry?: { type: string } }).geometry;
    if (g) geometries.push(g.type);
  });
  await renderer.unmount();
  return { names, geometries };
}

describe('SightAreaOverlay (rpg-project#1859)', () => {
  it('draws an area sent with cells only, one tile per listed cell', async () => {
    const { names, geometries } = await meshNames([
      create(SightAreaSchema, {
        id: 'fog-1',
        name: 'Fog Cloud',
        cells: [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
        ],
      }),
    ]);
    expect(names).toEqual(['sight-area-fog-1-cell', 'sight-area-fog-1-cell']);
    expect(geometries).toEqual(['ShapeGeometry', 'ShapeGeometry']);
  });

  it('draws a radius-only area as the disc it always was', async () => {
    const { geometries } = await meshNames([
      create(SightAreaSchema, {
        id: 'smoke-1',
        name: 'Smoke',
        center: { x: 3, y: 3 },
        radiusFeet: 10,
      }),
    ]);
    expect(geometries).toEqual(['CircleGeometry']);
  });

  it('draws nothing for an area with neither', async () => {
    const { geometries } = await meshNames([
      create(SightAreaSchema, { id: 'none' }),
    ]);
    expect(geometries).toEqual([]);
  });
});

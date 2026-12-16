import type { GroundCatalogSnapshot } from '@/rendering/groundCatalog';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { RoomRegion } from '../world-building/roomDraft';
import { LayoutGroundOverlay } from './LayoutGroundOverlay';
import { outlineCells } from './drawnGrid.test-support';

const ref = 'dnd5e:ground:fantasy-kingdom:grass_01';
const hash = 'a'.repeat(64);
const catalog: GroundCatalogSnapshot = {
  status: 'ready',
  catalog: {
    schemaVersion: 1,
    styles: [
      {
        ref,
        displayName: 'Grass',
        diffuse: `ground/images/${hash}.png`,
        sha256: hash,
        width: 2048,
        height: 2048,
        worldUnitsPerRepeat: 6,
      },
    ],
  },
};
const region: RoomRegion = {
  id: 'court',
  name: 'Court',
  lighting: { intensity: 1 },
  cells: [{ r: 0, q: [[0, 0]] }],
};
afterEach(cleanup);

describe('Layout ground feedback', () => {
  it('bounds SVG work by materials across holes, disjoint islands, paint and workspace edges', () => {
    const cells = Array.from({ length: 21 }, (_, i) => i - 10).flatMap((r) =>
      Array.from({ length: 101 }, (_, i) => ({ q: i - 50, r }))
    );
    const base: RoomRegion = {
      ...region,
      cells: Array.from({ length: 21 }, (_, i) => ({
        r: i - 10,
        q: [[-51, 51]],
      })),
      ground: {
        baseRef: ref,
        paint: [
          {
            ref: 'unknown',
            cells: [
              {
                r: 0,
                q: [
                  [-3, -3],
                  [3, 3],
                ],
              },
            ],
          },
        ],
      },
    };
    const view = render(
      <svg>
        <LayoutGroundOverlay cells={cells} regions={[base]} catalog={catalog} />
      </svg>
    );
    expect(view.container.querySelectorAll('polygon')).toHaveLength(0);
    expect(
      view.container.querySelectorAll('path[data-ground-ref]')
    ).toHaveLength(2);
    const grass = view.container.querySelector(`[data-ground-ref="${ref}"]`)!;
    expect(grass.getAttribute('fill-rule')).toBe('evenodd');
    expect(outlineCells(grass)).toEqual(
      cells
        .filter(({ q, r }) => r !== 0 || Math.abs(q) !== 3)
        .map(({ q, r }) => `${q},${r}`)
    );
    const missing = view.container.querySelector('[data-ground-error]')!;
    expect(outlineCells(missing)).toEqual(['-3,0', '3,0']);
    expect(missing.textContent).toContain('unavailable: unknown');
  });
  it('does not introduce resource patterns or ground paths into unpainted maps', () => {
    const view = render(
      <svg>
        <LayoutGroundOverlay
          cells={[{ q: 0, r: 0 }]}
          regions={[region]}
          catalog={catalog}
        />
      </svg>
    );
    expect(view.container.querySelector('pattern')).toBeNull();
    expect(view.container.querySelector('[data-ground-ref]')).toBeNull();
  });
  it('draws only owned styled cells and replaces a failed image with a visible diagnostic', () => {
    const view = render(
      <svg>
        <LayoutGroundOverlay
          cells={[
            { q: 0, r: 0 },
            { q: 9, r: 9 },
          ]}
          regions={[{ ...region, ground: { baseRef: ref } }]}
          catalog={catalog}
        />
      </svg>
    );
    const path = view.container.querySelector('path[data-ground-ref]')!;
    expect(path.getAttribute('fill')).toMatch(/^url\(#ground-/);
    expect(outlineCells(path)).toEqual(['0,0']);
    expect(view.container.querySelector('pattern')?.getAttribute('width')).toBe(
      '6'
    );
    // World Z increases downward in Layout; WebGL v=0 samples the
    // bottom of a flipY image. Both views must share that chart.
    expect(
      view.container.querySelector('image')?.getAttribute('transform')
    ).toBe('translate(0 6) scale(1 -1)');
    fireEvent.error(view.container.querySelector('image')!);
    expect(path.getAttribute('fill')).toBe('#d850a0');
    expect(path.textContent).toContain('unavailable');
  });
});

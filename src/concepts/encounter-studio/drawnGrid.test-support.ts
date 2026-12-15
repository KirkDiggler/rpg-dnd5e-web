/** Read back the painted SVG, independently of the production cell sets.
 * A scanline through hex centres crosses only vertical boundary edges. */
export function drawnCells(
  surface: Element,
  layer: 'workspace' | 'floor'
): string[] {
  return outlineCells(surface.querySelector(`[data-grid="${layer}"]`)!);
}

export function drawnGroundAt(
  surface: Element,
  cell: { q: number; r: number }
) {
  return Array.from(surface.querySelectorAll('path[data-ground-ref]'))
    .find((path) => outlineCells(path).includes(`${cell.q},${cell.r}`))
    ?.getAttribute('data-ground-ref');
}

export function outlineCells(path: Element): string[] {
  const d = path.getAttribute('d')!;
  const rows = new Map<number, number[]>();
  for (const ring of d.split('Z').filter(Boolean)) {
    const points = ring
      .slice(1)
      .split(' ')
      .map((pair) => pair.split(',').map(Number));
    let [prevX, prevZ] = points[points.length - 1]!;
    for (const [x, z] of points) {
      if (x === prevX) {
        const r = Math.round((z + prevZ) / 3);
        const row = rows.get(r) ?? [];
        row.push(Math.round(x / Math.sqrt(3) - r / 2 + 0.5));
        rows.set(r, row);
      }
      prevX = x;
      prevZ = z;
    }
  }
  const keys: string[] = [];
  for (const [r, row] of [...rows].sort(([a], [b]) => a - b)) {
    row.sort((a, b) => a - b);
    if (row.length % 2) throw new Error('Open grid outline');
    for (let i = 0; i < row.length; i += 2)
      for (let q = row[i]!; q < row[i + 1]!; q++) keys.push(`${q},${r}`);
  }
  return keys;
}

import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { shapeOf, type Sides } from './shapes';

export function numberedDie(
  sides: Sides,
  appearance?: import('./presentation').DiceAppearance
) {
  const { vertices, faces, points } = shapeOf(sides);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  const uv = new Float32BufferAttribute(
    new Float32Array(vertices.length * 2),
    2
  );
  geometry.setAttribute('uv', uv);
  const atlas = document.createElement('canvas');
  atlas.width = 1280;
  atlas.height = 1024;
  const ctx = atlas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  faces.forEach(({ value, outward, indices }, i) => {
    const x = (i % 5) * 256,
      y = Math.floor(i / 5) * 256;
    ctx.fillStyle = appearance?.body ?? '#137873';
    ctx.fillRect(x, y, 256, 256);
    // Project all triangles of a face together, so quads and pentagons share one label.
    const up = vertices[indices[0]].clone().projectOnPlane(outward).normalize();
    const right = up.clone().cross(outward);
    const coords = indices.map((id) => ({
      id,
      u: vertices[id].dot(right),
      v: -vertices[id].dot(up),
    }));
    const us = coords.map((p) => p.u),
      vs = coords.map((p) => p.v);
    const scale =
      236 /
      Math.max(
        Math.max(...us) - Math.min(...us),
        Math.max(...vs) - Math.min(...vs)
      );
    const corners: { u: number; v: number; id: number }[] = [];
    for (const { id, u, v } of coords) {
      const px = 128 + scale * (u - (Math.max(...us) + Math.min(...us)) / 2),
        py = 128 + scale * (v - (Math.max(...vs) + Math.min(...vs)) / 2);
      uv.setXY(id, (x + px) / atlas.width, 1 - (y + py) / atlas.height);
      if (!corners.some((c) => vertices[c.id].distanceTo(vertices[id]) < 1e-6))
        corners.push({ u: px, v: py, id });
    }
    corners.sort(
      (a, b) =>
        Math.atan2(a.v - 128, a.u - 128) - Math.atan2(b.v - 128, b.u - 128)
    );
    ctx.beginPath();
    for (const c of corners) ctx.lineTo(x + c.u, y + c.v);
    ctx.closePath();
    ctx.strokeStyle = appearance?.edge ?? '#97e4c9';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = appearance?.ink ?? '#fff2c8';
    const center = corners.reduce((sum, p) => sum + p.v, 0) / corners.length;
    if (sides === 4) {
      // Repeat the vertex number on each of the three adjoining faces.
      ctx.font = 'bold 45px Georgia';
      for (const c of corners) {
        const dir = vertices[c.id].clone().normalize();
        const tip = faces.find((f) => f.normal.dot(dir) > 0.999)!;
        ctx.save();
        ctx.translate(
          x + 128 + (c.u - 128) * 0.53,
          y + center + (c.v - center) * 0.53
        );
        ctx.rotate(Math.atan2(c.u - 128, center - c.v));
        ctx.fillText(String(tip.value), 0, 0);
        ctx.restore();
      }
    } else {
      const size =
        sides === 6 ? 146 : sides === 12 ? 110 : sides === 10 ? 68 : 76;
      ctx.font = `bold ${size}px Georgia`;
      ctx.fillText(String(value), x + 128, y + center + 3);
      if (value === 6 || value === 9)
        ctx.fillRect(x + 128 - size / 4, y + center + size * 0.46, size / 2, 4);
    }
  });
  const texture = new CanvasTexture(atlas);
  texture.colorSpace = SRGBColorSpace;
  return { geometry, texture, ...uprightFace(sides, faces[0].value) };
}

/** Seat an already-known face flat, with the number upright to the viewer. */
export function uprightFace(sides: Sides, value: number) {
  const { faces, vertices } = shapeOf(sides);
  const face = faces.find((f) => f.value === value);
  if (!face) throw new RangeError(`Invalid d${sides} face`);
  const upright = new Quaternion().setFromUnitVectors(
    face.normal,
    new Vector3(0, 1, 0)
  );
  const tip = vertices[face.indices[0]].clone().applyQuaternion(upright);
  upright.premultiply(
    new Quaternion().setFromAxisAngle(
      new Vector3(0, 1, 0),
      Math.atan2(tip.x, -tip.z)
    )
  );
  const height = -Math.min(
    ...vertices.map((v) => v.clone().applyQuaternion(upright).y)
  );
  return { upright, height };
}

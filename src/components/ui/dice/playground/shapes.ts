import {
  BoxGeometry,
  DodecahedronGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  TetrahedronGeometry,
  Vector3,
} from 'three';

export const kinds = [4, 6, 8, 10, 12, 20] as const;
export type Sides = (typeof kinds)[number];
export const radius = 0.81;

// A pentagonal trapezohedron. The alternating ring heights put both triangles
// of each kite on one plane. Keep the pole first for the symmetry transform.
function kites() {
  const c = Math.cos(Math.PI / 5),
    h = (radius * (1 - c)) / (1 + c);
  const ring = Array.from(
    { length: 10 },
    (_, i) =>
      new Vector3(
        Math.cos((i * Math.PI) / 5) * 0.69,
        i % 2 ? -h : h,
        Math.sin((i * Math.PI) / 5) * 0.69
      )
  );
  return ring.flatMap((v, i) => {
    const pole = new Vector3(0, i % 2 ? radius : -radius, 0),
      a = ring[(i + 9) % 10],
      b = ring[(i + 1) % 10];
    return i % 2 ? [pole, b, v, pole, v, a] : [pole, a, v, pole, v, b];
  });
}
function triangles(sides: Sides) {
  if (sides === 10) return kites();
  const edge = (2 * radius) / Math.sqrt(3);
  const geometry =
    sides === 4
      ? new TetrahedronGeometry(radius)
      : sides === 6
        ? new BoxGeometry(edge, edge, edge)
        : sides === 8
          ? new OctahedronGeometry(radius)
          : sides === 12
            ? new DodecahedronGeometry(radius)
            : new IcosahedronGeometry(radius);
  const pos = geometry.getAttribute('position'),
    index = geometry.index;
  const result = Array.from({ length: index?.count ?? pos.count }, (_, i) =>
    new Vector3().fromBufferAttribute(pos, index?.getX(i) ?? i)
  );
  geometry.dispose();
  return result;
}
function build(sides: Sides) {
  const vertices = triangles(sides);
  const faces: {
    normal: Vector3;
    outward: Vector3;
    value: number;
    indices: number[];
  }[] = [];
  for (let i = 0; i < vertices.length; i += 3) {
    const [a, b, c] = vertices.slice(i, i + 3);
    const outward = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (outward.dot(a) < 0) throw new Error(`Inverted d${sides} face`);
    let face = faces.find((f) => f.outward.dot(outward) > 0.99999);
    if (!face) {
      // For a tetrahedron the vertex opposite the supporting face points up.
      face = {
        normal: sides === 4 ? outward.clone().negate() : outward,
        outward,
        value: 0,
        indices: [],
      };
      faces.push(face);
    }
    face.indices.push(i, i + 1, i + 2);
  }
  const labels = sides === 20 ? [20, 2, 12, 8, 15, 10, 4, 18, 7, 5] : [];
  let next = 1;
  faces.forEach((face, i) => {
    if (face.value) return;
    face.value = labels[i] ?? next++;
    const opposite = faces.find((f) => f.normal.dot(face.normal) < -0.999);
    if (opposite) opposite.value = sides + 1 - face.value;
  });
  return {
    faces,
    vertices,
    points: new Float32Array(vertices.flatMap((v) => v.toArray())),
  };
}
const shapes = new Map<Sides, ReturnType<typeof build>>();
export function shapeOf(sides: Sides) {
  let shape = shapes.get(sides);
  if (!shape) {
    shape = build(sides);
    shapes.set(sides, shape);
  }
  return shape;
}

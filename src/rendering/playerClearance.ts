import type { DialValues } from '@/feel/dialTypes';
import * as T from 'three';

/** Screen-right offset and height above the moving feet, in world units.
 * The clearance dial changes the window, not what counts as an obstruction. */
const BODY = [
  [0, 0.22],
  [0, 0.85],
  [0, 1.48],
  [-0.28, 0.84],
  [0.28, 0.84],
  [-0.23, 1.34],
  [0.23, 1.34],
] as const;

export class ClearanceProp {
  readonly feet = new T.Vector3();
  readonly head = new T.Vector3();
  readonly body = new T.Vector4(0, 0, 0, 0);
  readonly banner = new T.Vector4(1, 0.5, 0, 1);
  hit = false;
  amount = 0;
  constructor(readonly assetRef: string) {}
  reset() {
    this.hit = false;
    this.amount = this.body.z = this.banner.z = 0;
  }
}

/** One observer, not a global scene index. Only static placed models register.
 * A model/pose replacement re-registers; camera and actor movement never do. */
export class PlayerClearance {
  private readonly props = new Map<ClearanceProp, readonly T.Mesh[]>();
  private readonly rays = BODY.map(() => new T.Raycaster());
  private readonly actor = new T.Vector3();
  private readonly previous = new T.Vector3();
  private readonly right = new T.Vector3();
  private readonly target = new T.Vector3();
  private readonly pose = new T.Matrix4();
  private readonly projection = new T.Matrix4();
  private readonly bounds = new WeakMap<T.Mesh, T.Box3>();
  private readonly hits: T.Intersection[] = [];
  private dirty = true;
  invalidatePose(prop: ClearanceProp) {
    for (const mesh of this.props.get(prop) ?? []) this.bounds.delete(mesh);
    this.dirty = true;
  }
  register(prop: ClearanceProp, meshes: readonly T.Mesh[]) {
    this.props.set(prop, meshes);
    this.invalidatePose(prop);
    return () => {
      this.props.delete(prop);
      prop.reset();
    };
  }
  private sample(camera: T.Camera) {
    this.right.setFromMatrixColumn(camera.matrixWorld, 0);
    BODY.forEach(([x, y], i) => {
      const target = this.target
        .copy(this.actor)
        .addScaledVector(this.right, x);
      target.y += y;
      const ray = this.rays[i];
      if ((camera as T.PerspectiveCamera).isPerspectiveCamera)
        ray.ray.origin.setFromMatrixPosition(camera.matrixWorld);
      else {
        // Parallel rays begin on the camera plane, never at the orbit pivot.
        ray.ray.origin.copy(target).applyMatrix4(camera.matrixWorldInverse);
        ray.ray.origin.z = 0;
        ray.ray.origin.applyMatrix4(camera.matrixWorld);
      }
      ray.ray.direction.subVectors(target, ray.ray.origin);
      ray.far = ray.ray.direction.length() - 0.025;
      ray.ray.direction.normalize();
      ray.near = (camera as T.OrthographicCamera).near;
    });
  }
  private blocks(mesh: T.Mesh, camera: T.Camera) {
    if (!mesh.layers.test(camera.layers)) return false;
    for (let node: T.Object3D | null = mesh; node; node = node.parent)
      if (!node.visible) return false;
    let box = this.bounds.get(mesh);
    if (!box) {
      mesh.updateWorldMatrix(true, false);
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
      this.bounds.set(mesh, box);
    }
    for (const ray of this.rays) {
      if (!ray.ray.intersectsBox(box)) continue;
      // Rendered geometry, independent of disabled pointer picking or custom hit areas.
      T.Mesh.prototype.raycast.call(mesh, ray, this.hits);
      const blocked = this.hits.some((hit) =>
        Array.isArray(mesh.material)
          ? mesh.material[hit.face?.materialIndex ?? 0]?.visible
          : mesh.material.visible
      );
      this.hits.length = 0;
      if (blocked) return true;
    }
    return false;
  }
  advance(
    camera: T.Camera,
    figure: T.Object3D | null,
    dt: number,
    values: DialValues
  ): boolean {
    if (!this.props.size) return false;
    if (!figure) {
      for (const prop of this.props.keys()) prop.reset();
      this.dirty = true;
      return false;
    }
    camera.updateWorldMatrix(true, false);
    figure.getWorldPosition(this.actor);
    const active =
      values.propCut !== 'off' && Number(values.propTransparency) > 0;
    const changed =
      this.dirty ||
      !this.previous.equals(this.actor) ||
      !this.pose.equals(camera.matrixWorld) ||
      !this.projection.equals(camera.projectionMatrix);
    if (active && changed) {
      this.sample(camera);
      this.pose.copy(camera.matrixWorld);
      this.projection.copy(camera.projectionMatrix);
      this.previous.copy(this.actor);
      for (const [prop, meshes] of this.props) {
        prop.hit = meshes.some((mesh) => this.blocks(mesh, camera));
      }
    }
    this.dirty = !active;
    let moving = false;
    const radius = Number(values.propClearance),
      strength = Number(values.propTransparency);
    for (const prop of this.props.keys()) {
      const hit = active && prop.hit;
      const step =
        Math.min(dt, 0.05) / Number(hit ? values.propFade : values.propRestore);
      prop.amount = T.MathUtils.clamp(prop.amount + (hit ? step : -step), 0, 1);
      if (prop.amount !== Number(hit)) moving = true;
      // Off stops hit testing immediately, but the last window still moves
      // with the player and camera until the restore transition settles.
      if (changed && (hit || prop.amount > 0)) {
        prop.feet.copy(this.actor);
        prop.feet.y += 0.18;
        prop.feet.applyMatrix4(camera.matrixWorldInverse);
        prop.head.copy(this.actor);
        prop.head.y += 1.51;
        prop.head.applyMatrix4(camera.matrixWorldInverse);
      }
      prop.body.set(
        radius,
        Math.min(radius, Number(values.propSoftness)),
        prop.amount * strength,
        active ? Number(values.propCut === 'whole') : prop.body.w
      );
      // The hanging cloth and its crossbar withdraw together at the tuned strength.
      prop.banner.z = prop.amount * T.MathUtils.smoothstep(strength, 0, 0.6);
    }
    return moving;
  }
}

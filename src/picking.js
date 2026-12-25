import { Box3, BufferGeometry, BufferAttribute, Matrix4, Ray, Vector3, FrontSide, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

// Component roots translate independently. Store triangles in root coordinates
// so exploding, hiding and pulling out parts never rebuilds a spatial index.
export function componentPicker(parts) {
  const ray = new Ray(),
    point = new Vector3(),
    inverse = new Matrix4(),
    local = new Matrix4();
  const entries = [],
    prototypes = new Map();
  for (const [id, { group, data }] of parts) {
    // These are repeated physical parts. Reference designators differ in
    // artwork only. Leave geometrically distinct housings and bus bars alone.
    const key = { mosfet: 'Q', capacitor: data.tall ? 'tall' : 'short', driver: 'GD', film: 'CX' }[data.type];
    if (key && prototypes.has(key)) {
      entries.push({ id, group, ...prototypes.get(key) });
      continue;
    }
    group.updateWorldMatrix(true, true);
    inverse.copy(group.matrixWorld).invert();
    const vertices = [],
      indices = [];
    group.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const {
        attributes: { position },
        index,
      } = mesh.geometry;
      local.multiplyMatrices(inverse, mesh.matrixWorld);
      const start = vertices.length / 3;
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(local);
        vertices.push(point.x, point.y, point.z);
      }
      const count = index?.count ?? position.count;
      for (let i = 0; i < count; i += 3) {
        const a = start + (index ? index.getX(i) : i);
        const b = start + (index ? index.getX(i + 1) : i + 1);
        const c = start + (index ? index.getX(i + 2) : i + 2);
        indices.push(a, b, c);
        if (mesh.material.side === DoubleSide) indices.push(c, b, a);
      }
    });
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
    geo.setIndex(indices);
    const tree = new MeshBVH(geo, { maxLeafTris: 8 });
    const shape = { tree, box: tree.getBoundingBox(new Box3()) };
    if (key) prototypes.set(key, shape);
    entries.push({ id, group, ...shape });
  }
  // World-space broad phase is updated only when parts actually move.
  const modelBounds = new Box3(),
    offset = new Vector3();
  function refit() {
    modelBounds.makeEmpty();
    for (const entry of entries) {
      entry.world ??= new Box3();
      entry.world.copy(entry.box).translate(entry.group.position);
      if (entry.group.visible) modelBounds.union(entry.world);
    }
  }
  refit();
  function pick(worldRay) {
    let nearest = Infinity,
      selected;
    if (!worldRay.intersectsBox(modelBounds)) return;
    ray.direction.copy(worldRay.direction);
    for (let i = 0; i < entries.length; i++) {
      const { id, group, world, tree } = entries[i];
      if (!group.visible || !worldRay.intersectBox(world, offset)) continue;
      if (
        nearest < Infinity &&
        worldRay.origin.distanceToSquared(offset) > nearest * nearest &&
        !world.containsPoint(worldRay.origin)
      )
        continue;
      ray.origin.subVectors(worldRay.origin, group.position);
      const hit = tree.raycastFirst(ray, FrontSide, 0, nearest);
      if (hit && hit.distance < nearest) {
        nearest = hit.distance;
        selected = id;
      }
    }
    return selected;
  }
  pick.refit = refit;
  return pick;
}

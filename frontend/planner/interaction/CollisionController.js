import { basinTap, isWallMounted, kitchenSinkLayout, overallHeight, sinkOrigin } from "../catalog/HardFurnitureCatalog.js";
import { getRotatedFootprint } from "./Transform3D.js";

function axes(rect) {
  const angle = (Number(rect.rotationY) || 0) * Math.PI / 180;
  return [{ x: Math.cos(angle), z: Math.sin(angle) }, { x: -Math.sin(angle), z: Math.cos(angle) }];
}

function corners(rect, clearance = 0) {
  const [u, v] = axes(rect); const hw = Number(rect.width) / 2 + clearance; const hd = Number(rect.depth) / 2 + clearance;
  return [[-1,-1],[-1,1],[1,-1],[1,1]].map(([a,b]) => ({ x: Number(rect.x) + u.x*hw*a + v.x*hd*b, z: Number(rect.z) + u.z*hw*a + v.z*hd*b }));
}

const projection = (points, axis) => points.reduce((range, p) => ({ min: Math.min(range.min, p.x*axis.x+p.z*axis.z), max: Math.max(range.max, p.x*axis.x+p.z*axis.z) }), { min: Infinity, max: -Infinity });

// A hanging cabinet can clear the worktop and still hit the mixer above it.
// Keep the extra clearance local to the tap, leaving the rest of the run usable.
export function collisionTop(item, other) {
  const top = (Number(item.y) || 0) + overallHeight(item);
  if (!isWallMounted(other)) return top;
  if (item.variant === "k-base-cooktop") return top + 9;
  const basin = item.type === "bathroom_sink" || item.type === "bath_vanity";
  const sink = item.variant?.startsWith("k-") && kitchenSinkLayout(item);
  if (!basin && !sink) return top;
  const [across, forward] = axes(item);
  const relative = corners(other).map(p => ({ x: p.x - item.x, z: p.z - item.z }));
  const x = projection(relative, across);
  const z = projection(relative, forward);
  if (basin) {
    const tap = basinTap(item.type === "bath_vanity" ? item.depth * 0.91 : item.depth);
    const r = tap.radius * 1.35;
    const hitsTap = x.min < r && x.max > -r && z.min < tap.z + tap.size * 0.81 && z.max > tap.z - r;
    return hitsTap ? top : (Number(item.y) || 0) + Number(item.height);
  }
  const origin = sinkOrigin(item);
  const tap = origin.z + sink.tapZ;
  if (x.min < origin.x + 30 && x.max > origin.x - 30 && z.min < tap + 175 && z.max > tap - sink.tapRadius) {
    return top + 290;
  }
  const bowl = origin.z + sink.bowlZ;
  const hitsRim = x.min < origin.x + sink.w / 2 + sink.rim && x.max > origin.x - sink.w / 2 - sink.rim &&
    z.min < bowl + sink.d / 2 + sink.rim && z.max > bowl - sink.d / 2 - sink.rim;
  return hitsRim ? top + 5 : top;
}

export function intersectsOriented(a, b, clearance = 0) {
  const aMinY = Number(a.y) || 0;
  const bMinY = Number(b.y) || 0;
  const aMaxY = collisionTop(a, b);
  const bMaxY = collisionTop(b, a);
  if (aMaxY + clearance / 2 <= bMinY - clearance / 2 || bMaxY + clearance / 2 <= aMinY - clearance / 2) return false;
  const ac = corners(a, clearance / 2); const bc = corners(b, clearance / 2);
  // Rotating two faces in contact can leave a sub-micron projection error.
  return [...axes(a), ...axes(b)].every((axis) => {
    const pa = projection(ac, axis);
    const pb = projection(bc, axis);
    return pa.max - pb.min > 1e-6 && pb.max - pa.min > 1e-6;
  });
}

export function findCollisions(subject, placements, clearance = 0) {
  return placements.filter((other) => other.id !== subject.id && intersectsOriented(subject, other, clearance));
}

/** Wall mounting and embedding are handled separately. Contact never lifts a floor item. */
export function resolvePlanarPlacement(subject, placements = [], room) {
  if (isWallMounted(subject) || overallHeight(subject) > room.height) return null;
  const floor = { ...subject, y: 0 };
  const { width, depth } = getRotatedFootprint(floor);
  if (floor.x < width / 2 - 1e-6 || floor.x > room.width - width / 2 + 1e-6 ||
      floor.z < depth / 2 - 1e-6 || floor.z > room.length - depth / 2 + 1e-6) return null;
  return placements.some(other => other.id !== floor.id && intersectsOriented(floor, other)) ? null : floor;
}

// Sweep the footprint over the entire pointer step. Checking only the end
// position would let a fast drag skip straight through a narrow obstacle.
function firstContact(item, dx, dz, objects) {
  const start = corners(item);
  let hit = null;
  for (const other of objects) {
    if (item.id === other.id || collisionTop(item, other) <= (other.y || 0)) continue;
    const obstacle = corners(other);
    let enter = -Infinity, leave = Infinity, normal;
    for (const axis of [...axes(item), ...axes(other)]) {
      const a = projection(start, axis), b = projection(obstacle, axis);
      const speed = dx * axis.x + dz * axis.z;
      if (Math.abs(speed) < 1e-8) {
        if (a.max <= b.min + 1e-6 || b.max <= a.min + 1e-6) {
          leave = -Infinity;
          break;
        }
        continue;
      }
      const t1 = (b.min - a.max) / speed, t2 = (b.max - a.min) / speed;
      if (Math.min(t1, t2) > enter) {
        enter = Math.min(t1, t2);
        normal = axis;
      }
      leave = Math.min(leave, Math.max(t1, t2));
    }
    if (enter >= -1e-8 && enter < leave && enter < (hit?.time ?? 1)) {
      hit = { time: Math.max(0, enter), normal };
    }
  }
  return hit;
}

function earliestContact(items, dx, dz, others) {
  let hit = null;
  for (const item of items) {
    const next = firstContact(item, dx, dz, others);
    if (next && (!hit || next.time < hit.time)) hit = next;
  }
  return hit;
}

// All parts stop at the first contact and slide by the same amount.
export function sweepFloorGroup(items, target, others) {
  const dx = target.x - items[0].x, dz = target.z - items[0].z;
  const hit = earliestContact(items, dx, dz, others);
  if (!hit) return null;
  const contact = items.map(item => ({ ...item, x: item.x + dx * hit.time, z: item.z + dz * hit.time }));
  const { normal } = hit;
  const dot = dx * normal.x + dz * normal.z;
  const sx = (dx - dot * normal.x) * (1 - hit.time);
  const sz = (dz - dot * normal.z) * (1 - hit.time);
  const t = earliestContact(contact, sx, sz, others)?.time ?? 1;
  return contact.map(item => ({ ...item, x: item.x + sx * t, z: item.z + sz * t }));
}

export function dragOnFloor(current, target, objects, room) {
  const swept = sweepFloorGroup([{ ...current, y: 0 }], target, objects);
  return resolvePlanarPlacement(swept?.[0] || target, objects, room);
}

/** Search only when inserting an item. A drag must never teleport to a vacant spot. */
export function findFreeFloorPlacement(item, objects, room) {
  const direct = resolvePlanarPlacement(item, objects, room);
  if (direct) return direct;
  const { width, depth } = getRotatedFootprint(item);
  const xs = new Set([item.x, width / 2, room.width - width / 2]);
  const zs = new Set([item.z, depth / 2, room.length - depth / 2]);
  for (const other of objects) {
    if (other.id === item.id || collisionTop(item, other) <= (other.y || 0)) continue;
    const size = getRotatedFootprint(other);
    for (const side of [-1, 1]) {
      xs.add(other.x + side * (size.width + width) / 2);
      zs.add(other.z + side * (size.depth + depth) / 2);
    }
  }
  const nearest = (values, origin) => [...values].sort((a, b) => Math.abs(a - origin) - Math.abs(b - origin));
  const offsets = nearest(xs, item.x);
  let best = null, distance = Infinity;
  for (const z of nearest(zs, item.z)) {
    if (Math.abs(z - item.z) >= distance) break;
    for (const x of offsets) {
      const gap = Math.hypot(x - item.x, z - item.z);
      if (gap >= distance) break;
      const candidate = resolvePlanarPlacement({ ...item, x, z }, objects, room);
      if (candidate) {
        best = candidate;
        distance = gap;
        break;
      }
    }
  }
  return best;
}

// Old scenes can contain furniture lifted by the former auto-stacking rule.
// Only change the in-memory layout, preserving every item if the room is full.
export function restoreFloorPlacements(objects, room) {
  let moved = 0, unplaced = 0;
  for (const item of objects) {
    if (!item.y || isWallMounted(item)) continue;
    const placement = findFreeFloorPlacement(item, objects, room);
    if (placement) {
      Object.assign(item, placement);
      moved++;
    } else {
      unplaced++;
    }
  }
  return { moved, unplaced };
}

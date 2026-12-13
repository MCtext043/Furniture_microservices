import { isWallMounted, overallHeight } from "../catalog/HardFurnitureCatalog.js";
import { collisionTop, findCollisions } from "./CollisionController.js";
import { getRotatedFootprint } from "./Transform3D.js";

// The local front of a cabinet is +Z. Its rotation identifies the supporting
// wall, so the existing scene format stores both the wall and the elevation.
const walls = [
  { rotationY: 0, along: "x", normal: "z", sign: 1 },
  { rotationY: 90, along: "z", normal: "x", sign: -1 },
  { rotationY: 180, along: "x", normal: "z", sign: -1 },
  { rotationY: 270, along: "z", normal: "x", sign: 1 },
];

export function wallFor(item) {
  const turns = Math.round((Number(item.rotationY) || 0) / 90);
  return walls[((turns % 4) + 4) % 4];
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function onWall(item, room) {
  if (!isWallMounted(item)) return null;
  const { rotationY, along, normal, sign } = wallFor(item);
  const span = along === "x" ? room.width : room.length;
  const across = normal === "x" ? room.width : room.length;
  if (item.width > span || overallHeight(item) > room.height || item.depth > across) return null;
  return {
    ...item, rotationY,
    [along]: clamp(item[along], item.width / 2, span - item.width / 2),
    [normal]: sign > 0 ? item.depth / 2 : across - item.depth / 2,
    y: clamp(item.y || 0, 0, room.height - overallHeight(item)),
  };
}

// During dragging, slide along a nearby obstacle. Numeric edits must either
// reach the requested position or leave the previous transform intact.
export function moveOnWall(item, objects, room, drag = false) {
  const target = onWall(item, room);
  if (!target) return null;
  const collisions = findCollisions(target, objects);
  if (!collisions.length) return target;
  if (!drag) return null;
  const { along } = wallFor(target);
  const candidates = [];
  for (const other of collisions) {
    const size = getRotatedFootprint(other);
    const gap = (item.width + (along === "x" ? size.width : size.depth)) / 2;
    for (const x of [other[along] - gap, other[along] + gap]) {
      candidates.push({ ...target, [along]: x });
    }
    const bottom = other.y || 0;
    for (const y of [bottom - overallHeight(item), collisionTop(other, target)]) candidates.push({ ...target, y });
  }
  const distance = p => Math.hypot(p[along] - target[along], p.y - target.y);
  for (const p of candidates.sort((a, b) => distance(a) - distance(b))) {
    if (distance(p) > 100) break;
    const snapped = onWall(p, room);
    if (!findCollisions(snapped, objects).length) return snapped;
  }
  return null;
}

// On insertion, try the chosen height first, then free space above/below
// other items. Switching walls and duplicating use the same search.
export function placeOnWall(item, objects, room) {
  const target = onWall(item, room);
  if (!target) return null;
  if (!findCollisions(target, objects).length) return target;
  const { along, normal } = wallFor(target);
  const positions = new Set([target[along]]);
  const heights = new Set([target.y]);
  for (const other of objects) {
    if (other.id === item.id) continue;
    const footprint = getRotatedFootprint(other);
    const depth = normal === "x" ? footprint.width : footprint.depth;
    if (Math.abs(other[normal] - target[normal]) >= (depth + target.depth) / 2) continue;
    const gap = (item.width + (along === "x" ? footprint.width : footprint.depth)) / 2;
    positions.add(other[along] + gap);
    positions.add(other[along] - gap);
    heights.add(collisionTop(other, target));
    heights.add((other.y || 0) - overallHeight(item));
  }
  const nearest = (values, start) => [...values].sort((a, b) => Math.abs(a - start) - Math.abs(b - start));
  const offsets = nearest(positions, target[along]);
  for (const y of nearest(heights, target.y)) {
    for (const offset of offsets) {
      const result = moveOnWall({ ...target, [along]: offset, y }, objects, room);
      if (result) return result;
    }
  }
  return null;
}

import { CORNER_DEPTH, cornerSide, isWallMounted } from "../catalog/HardFurnitureCatalog.js";
import { intersectsOriented, sweepFloorGroup } from "./CollisionController.js";
import { onWall, moveOnWall } from "./WallPlacement.js";
import { getRotatedFootprint } from "./Transform3D.js";

const SNAP_MM = 100;
const EPS = 1e-6;

export function isKitchenBase(item) {
  return item?.section === "kitchen" && ["cabinet", "shelf"].includes(item.type) &&
    !/wall|tall|hood|island|peninsula/.test(item.variant || "") &&
    item.height >= 400 && item.height <= 1200 && item.depth >= 400 && item.width >= 80 &&
    !item.modelAssetKey && (item.variant?.startsWith("k-") || Boolean(item.countertopType));
}

function rotate(x, z, degrees) {
  const angle = degrees * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: x * c - z * s, z: x * s + z * c };
}

function limits(items, room) {
  const bounds = { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
  for (const item of items) {
    const { width, depth } = getRotatedFootprint(item);
    bounds.minX = Math.max(bounds.minX, width / 2 - item.x);
    bounds.maxX = Math.min(bounds.maxX, room.width - width / 2 - item.x);
    bounds.minZ = Math.max(bounds.minZ, depth / 2 - item.z);
    bounds.maxZ = Math.min(bounds.maxZ, room.length - depth / 2 - item.z);
  }
  return bounds;
}

function fits(items, others, room) {
  const { minX, maxX, minZ, maxZ } = limits(items, room);
  return minX <= EPS && maxX >= -EPS && minZ <= EPS && maxZ >= -EPS &&
    items.every(item => (item.y || 0) + item.height <= room.height + EPS &&
      !others.some(other => other.id !== item.id && intersectsOriented(item, other)));
}

export function moduleKind(item) {
  if (!item || item.modelAssetKey) return null;
  const { section, type } = item;
  const variant = item.variant || "";
  if (isWallMounted(item)) {
    if (["cabinet", "shelf"].includes(type) && !/hood|mirror/.test(variant)) return "wall";
    return null;
  }
  if (isKitchenBase(item)) return "base";
  if (section === "kitchen" && (variant.startsWith("k-tall-") ||
      (!variant && type === "wardrobe" && item.height >= 1500))) return "tall";
  if (section === "wardrobe" && (["wardrobe", "wardrobe_sliding"].includes(type) ||
      (type === "shelf" && variant.startsWith("w-open")))) return "wardrobe";
  if (["living", "office"].includes(section) && type === "shelf") return "shelf";
  if (type === "sofa" && variant.startsWith("l-sofa-")) return "sofa";
  if (section === "office" && type === "table" && (!variant || /^(o-desk|o-corner-desk)/.test(variant))) return "desk";
  if (section === "office" && type === "cabinet" && (!variant || variant === "o-pedestal")) return "pedestal";
  return null;
}

function compatible(a, b) {
  const kind = moduleKind(a), other = moduleKind(b);
  if (!kind || !other || (cornerSide(a) && cornerSide(b))) return false;
  if (kind === "wall") return other === kind && a.section === b.section;
  if (a.y || b.y) return false;
  if (kind === "desk" || other === "desk") {
    return kind === "desk" ? other === "pedestal" : kind === "pedestal";
  }
  if (kind === "tall" || other === "tall") {
    return ["base", "tall"].includes(kind) && ["base", "tall"].includes(other);
  }
  if (kind !== other || kind === "pedestal" || a.height !== b.height) return false;
  if (kind === "base") {
    if ((a.countertopType || "skif") !== (b.countertopType || "skif")) return false;
    return a.countertopType !== "matching" ||
      (a.customColor || a.texture) === (b.customColor || b.texture);
  }
  if (kind === "sofa") return a.depth === b.depth;
  return true;
}

const angleOf = item => item.rotationY || 0;
const sameAngle = (a, b) => Math.abs((angleOf(a) - angleOf(b)) % 360) < EPS;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z, (a.y || 0) - (b.y || 0));

// Positions of a straight module relative to a corner, or the inverse when
// the user brings a corner up to an existing straight module.
function cornerJoints(corner, straight, inverse) {
  const side = cornerSide(corner);
  if (isKitchenBase(corner)) {
    if (corner.embeddedAppliance || straight.depth !== CORNER_DEPTH || Math.min(corner.width, corner.depth) < CORNER_DEPTH + 120) return [];
  } else if (corner.width !== straight.depth) return [];
  const poses = [
    { x: -side * (corner.width + straight.width) / 2, z: (straight.depth - corner.depth) / 2, turn: 0 },
    { x: side * (corner.width - straight.depth) / 2, z: (corner.depth + straight.width) / 2, turn: side * 90 },
  ];
  return poses.map(({x, z, turn}) => {
    const angle = inverse ? angleOf(straight) - turn : angleOf(corner);
    const offset = rotate(x, z, angle);
    return inverse
      ? { x: straight.x - offset.x, z: straight.z - offset.z, y: 0, rotationY: angle }
      : { x: corner.x + offset.x, z: corner.z + offset.z, y: 0, rotationY: angle + turn };
  });
}

function joints(item, target) {
  if (!compatible(item, target)) return [];
  if (cornerSide(target)) return cornerJoints(target, item, false);
  if (cornerSide(item)) return cornerJoints(item, target, true);
  // Wall cabinets align at the back. Floor units align at the front.
  const inset = (target.depth - item.depth) / 2 * (isWallMounted(item) ? -1 : 1);
  return [1, -1].map(side => {
    const offset = rotate(side * (target.width + item.width) / 2, inset, angleOf(target));
    return { x: target.x + offset.x, z: target.z + offset.z, y: target.y || 0, rotationY: angleOf(target) };
  });
}

function connected(a, b) {
  return joints(a, b).some(p => sameAngle(p, a) && distance(a, p) < EPS);
}

// Derive components from exact contact. No stale links after deletion,
// undo or reload. Each component keeps its constituent placement IDs.
export function assemblies(objects, selected = null) {
  const remaining = new Set(objects.filter(moduleKind));
  const result = new Map();
  for (const seed of selected ? [selected] : remaining) {
    if (!remaining.delete(seed)) continue;
    const group = [seed];
    for (const part of group) {
      result.set(part.id, group);
      for (const other of remaining) {
        if (!connected(part, other)) continue;
        remaining.delete(other);
        group.push(other);
      }
    }
  }
  return result;
}

// A worktop stops at a tall unit or the separately shaped corner slab.
export function kitchenRuns(objects) {
  const runs = assemblies(objects.filter(item => isKitchenBase(item) && !cornerSide(item) && !item.y));
  for (const run of new Set(runs.values())) {
    const axis = rotate(1, 0, angleOf(run[0]));
    run.sort((a,b) => (a.x - b.x) * axis.x + (a.z - b.z) * axis.z);
  }
  return runs;
}

export function sofaArms(item, group) {
  if (moduleKind(item) !== "sofa") return null;
  const arms = { left: true, right: true, corner: cornerSide(item) };
  const axis = rotate(1, 0, angleOf(item));
  for (const other of group || []) {
    if (item === other || !connected(item, other)) continue;
    const side = (other.x - item.x) * axis.x + (other.z - item.z) * axis.z;
    arms[side < 0 ? "left" : "right"] = false;
  }
  return arms;
}

function transform(group, pivot, next) {
  const angle = angleOf(next) - angleOf(pivot);
  return group.map(item => {
    const offset = rotate(item.x - pivot.x, item.z - pivot.z, angle);
    return { ...item, x: next.x + offset.x, z: next.z + offset.z,
      rotationY: (angleOf(item) + angle + 720) % 360, y: next.y || 0 };
  });
}

function dock(items, others, room, radius, preferredId) {
  const options = [];
  const inserting = radius === Infinity;
  const wall = isWallMounted(items[0]);
  const selected = inserting && wall && others.find(item => item.id === preferredId);
  for (const target of others) {
    if (inserting && wall && (!selected || !compatible(items[0], selected) || !sameAngle(target, selected)
        || target.y !== selected.y)) continue;
    for (const part of items) {
      for (const point of joints(part, target)) {
        const turn = !sameAngle(part, point);
        if (!inserting && turn && !(items.length === 1 && (cornerSide(target) || cornerSide(part)))) continue;
        const gap = distance(part, point);
        if (gap <= radius) options.push({ part, point, gap, turn, preferred: target.id === preferredId });
      }
    }
  }
  options.sort((a,b) => b.preferred - a.preferred || a.turn - b.turn || a.gap - b.gap);
  for (const {part, point} of options) {
    const moved = transform(items, part, point);
    if (fits(moved, others, room)) return moved;
  }
  return null;
}

export function placeModule(item, others, room, selectedId) {
  return dock([item], others, room, Infinity, selectedId)?.[0] || null;
}

// Keep the membership from pointer-down, even if the group temporarily
// touches another unit in the middle of the gesture.
export function moveAssembly(group, next, objects, room, snap = true, drag = false) {
  const pivot = group.find(item => item.id === next.id);
  const ids = new Set(group.map(item => item.id));
  const others = objects.filter(item => !ids.has(item.id));
  const wall = isWallMounted(pivot);
  if (wall) {
    next = onWall(next, room);
    if (!next) return null;
    next.y = Math.min(next.y, room.height - Math.max(...group.map(item => item.height)));
    if (next.y < 0) return null;
  } else next = { ...next, y: 0 };
  const rotated = transform(group, pivot, next);
  const { minX, maxX, minZ, maxZ } = limits(rotated, room);
  const dx = Math.max(minX, Math.min(0, maxX)), dz = Math.max(minZ, Math.min(0, maxZ));
  const moved = rotated.map(item => ({ ...item, x: item.x + dx, z: item.z + dz }));
  const joined = snap && dock(moved, others, room, SNAP_MM);
  if (drag && !wall) {
    const start = group.map(item => objects.find(other => other.id === item.id));
    const goal = joined || moved;
    if (sameAngle(start[0], goal[0])) {
      const swept = sweepFloorGroup(start, goal[0], others);
      if (swept) return fits(swept, others, room) ? swept : null;
    }
  }
  if (joined) return joined;
  if (fits(moved, others, room)) return moved;
  if (drag && wall && group.length === 1) {
    const candidate = moveOnWall(next, others, room, true);
    if (candidate) return [candidate];
  }
  return null;
}

export function detachModule(item, objects, room) {
  const others = objects.filter(other => other.id !== item.id);
  const wall = isWallMounted(item);
  const offsets = wall
    ? [[0, 0, 160], [0, 0, -160], [160, 0], [-160, 0], [item.width + 160, 0], [-item.width - 160, 0]]
    : [[0, item.depth + 160], [0, 160], [0, -160], [160, 0], [-160, 0], [0, -item.depth - 160]];
  if (!wall && cornerSide(item)) {
    offsets.push([-cornerSide(item) * (item.width + 160), item.depth + 160]);
  }
  for (const [x, z, y = 0] of offsets) {
    const delta = rotate(x, z, angleOf(item));
    const point = { ...item, x: item.x + delta.x, z: item.z + delta.z, y: (item.y || 0) + y };
    const candidate = wall ? onWall(point, room) : point;
    if (candidate && fits([candidate], others, room) &&
        !others.some(other => joints(candidate, other).some(p => sameAngle(p, candidate) && distance(p, candidate) <= SNAP_MM))) {
      return candidate;
    }
  }
  return null;
}

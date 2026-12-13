import { applianceModel } from "./ApplianceModels.js";
import { CORNER_DEPTH, cornerSide, sinkOrigin } from "../catalog/HardFurnitureCatalog.js";

// Local +Z points towards the doors. The first cabinet owns the shared
// worktop and plinth, while every cabinet keeps its own selectable body.
const KICK = 90;
const OVERHANG = 32;

function mesh(parent, geometry, material, x, y, z) {
  const part = new THREE.Mesh(geometry, material);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function box(parent, mat, w, h, d, x, y, z, frontTone = 1) {
  const geometry = window.Texture3D.prepareGeometry(new THREE.BoxGeometry(w, h, d));
  if (mat.vertexColors) {
    const normals = geometry.attributes.normal;
    const tones = [];
    for (let i = 0; i < normals.count; i++) {
      const tone = normals.getZ(i) === 1 ? frontTone : 0.33;
      tones.push(tone, tone, tone);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(tones, 3));
  }
  return mesh(parent, geometry, mat, x, y, z);
}

function rounded(path, x, z, w, d, r) {
  const l = x - w / 2, b = -z - d / 2, t = b + d, right = l + w;
  path.moveTo(l + r, b);
  path.lineTo(right - r, b);
  path.quadraticCurveTo(right, b, right, b + r);
  path.lineTo(right, t - r);
  path.quadraticCurveTo(right, t, right - r, t);
  path.lineTo(l + r, t);
  path.quadraticCurveTo(l, t, l, t - r);
  path.lineTo(l, b + r);
  path.quadraticCurveTo(l, b, l + r, b);
  return path;
}

function horizontal(group, shape, mat, y, thickness) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 8 });
  const { position, uv, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    // Millimetres to metres, with a separate mapping on vertical edges.
    const u = Math.abs(normal.getX(i)) > 0.5 ? position.getY(i) : position.getX(i);
    const v = Math.abs(normal.getZ(i)) > 0.5 ? position.getY(i) : position.getZ(i);
    uv.setXY(i, u / 1000, v / 1000);
  }
  geometry.rotateX(-Math.PI / 2);
  return mesh(group, window.Texture3D.prepareGeometry(geometry), mat, 0, y, 0);
}

function sinkSize(item) {
  if (!item.variant?.includes("sink") || item.embeddedAppliance || item.width < 220) return null;
  return { w: Math.min(item.width - 100, 490), d: Math.min(item.depth - 170, 380) };
}

function addRunSurface(group, run, top, thickness) {
  const first = run[0];
  const front = first.depth / 2;
  const left = -first.width / 2;
  const shape = new THREE.Shape();
  const spans = [];
  let x = left;
  shape.moveTo(left, -front - OVERHANG);
  for (const [index, item] of run.entries()) {
    const center = x + item.width / 2;
    if (item.depth !== run[index - 1]?.depth) shape.lineTo(x, item.depth - front);
    x += item.width;
    if (item.depth !== run[index + 1]?.depth) shape.lineTo(x, item.depth - front);
    spans.push({ id: item.id, right: x });
    const sink = sinkSize(item);
    if (sink) {
      shape.holes.push(rounded(new THREE.Path(), center, front - item.depth / 2 + 28, sink.w, sink.d, 35));
    }
  }
  shape.lineTo(x, -front - OVERHANG);
  shape.closePath();
  const slab = horizontal(group, shape, top, first.height - thickness, thickness);
  slab.name = "kitchen-worktop";
  const base = new THREE.MeshStandardMaterial({ color: 0x897667, roughness: 0.75, envMapIntensity: 0.25 });
  const plinth = box(group, base, x - left, KICK, 18, (x + left) / 2, KICK / 2, front - 58);
  for (const [part, edge] of [[first, left + 14], [run.at(-1), x - 14]]) {
    const length = part.depth - 92;
    const side = box(group, base, 18, KICK, length, edge, KICK / 2, front - 67 - length / 2);
    side.userData.spans = spans;
  }
  plinth.name = "kitchen-plinth";
  slab.userData.spans = plinth.userData.spans = spans;
}

function addSink(group, item, sink, metal, shadow) {
  const { w, d } = sink;
  const h = item.height;
  const rim = rounded(new THREE.Shape(), 0, 28, w + 26, d + 26, 48);
  rim.holes.push(rounded(new THREE.Path(), 0, 28, w - 10, d - 10, 30));
  horizontal(group, rim, metal, h, 5);
  const basin = rounded(new THREE.Shape(), 0, 28, w, d, 35);
  basin.holes.push(rounded(new THREE.Path(), 0, 28, w - 10, d - 10, 30));
  const inner = metal.clone();
  inner.vertexColors = true;
  const bowl = horizontal(group, basin, inner, h - 160, 160);
  const position = bowl.geometry.attributes.position;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const shade = 0.22 + 0.68 * position.getY(i) / 160;
    colors.push(shade, shade, shade);
  }
  bowl.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const bottom = rounded(new THREE.Shape(), 0, 28, w, d, 35);
  const floor = metal.clone();
  floor.color.multiplyScalar(0.52);
  horizontal(group, bottom, floor, h - 166, 6);
  mesh(group, new THREE.CylinderGeometry(33, 33, 3, 32), shadow, 0, h - 159, 28);
  mesh(group, new THREE.CylinderGeometry(24, 24, 4, 32), metal, 0, h - 157, 28);
  const tapZ = 28 - d / 2 - 56;
  mesh(group, new THREE.CylinderGeometry(21, 25, 78, 24), metal, 0, h + 39, tapZ);
  box(group, metal, 9, 60, 12, 24, h + 64, tapZ);
  const arc = new THREE.CatmullRomCurve3([
    [0, 62, 0], [0, 200, 0], [0, 255, 24], [0, 275, 84],
    [0, 250, 146], [0, 188, 162],
  ].map(p => new THREE.Vector3(...p)));
  mesh(group, new THREE.TubeGeometry(arc, 36, 12, 12), metal, 0, h, tapZ);
}

function addCooktop(group, item, shadow, metal) {
  const w = Math.min(580, item.width - 36), d = Math.min(490, item.depth - 50);
  box(group, shadow, w, 7, d, 0, item.height + 3.5, 0);
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const radius = Math.min(w, d) * (i === j ? 0.185 : 0.135);
    const ring = mesh(group, new THREE.TorusGeometry(radius, 1.7, 6, 48), metal,
      w * i * 0.24, item.height + 7, d * j * 0.225);
    ring.rotation.x = Math.PI / 2;
  }
}

// A single L-shaped slab meets both runs at their end planes. Mirror the
// cutout and the return door together for the left-hand variant.
function buildCorner(item, materials, side, thickness) {
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const arm = CORNER_DEPTH;
  const bodyH = h - thickness - KICK;
  const centerY = KICK + bodyH / 2;
  const front = arm - d / 2;
  const inner = w / 2 - arm;
  const shape = new THREE.Shape();
  shape.moveTo(-side * w / 2, d / 2);
  shape.lineTo(side * w / 2, d / 2);
  shape.lineTo(side * w / 2, -d / 2);
  shape.lineTo(side * (inner - OVERHANG), -d / 2);
  shape.lineTo(side * (inner - OVERHANG), -front - OVERHANG);
  shape.lineTo(-side * w / 2, -front - OVERHANG);
  shape.closePath();
  const sink = sinkSize(item);
  if (sink) {
    const fixture = new THREE.Group();
    const origin = sinkOrigin(item);
    fixture.position.set(origin.x, 0, origin.z);
    shape.holes.push(rounded(new THREE.Path(), fixture.position.x, origin.z + 28, sink.w, sink.d, 35));
    const metal = new THREE.MeshStandardMaterial({ color: 0x9ca3a9, metalness: 0.55, roughness: 0.32 });
    addSink(fixture, item, sink, metal, new THREE.MeshStandardMaterial({ color: 0x242126 }));
    group.add(fixture);
  }
  horizontal(group, shape, materials.countertop, h - thickness, thickness).name = "kitchen-worktop";
  const base = new THREE.MeshStandardMaterial({ color: 0x897667, roughness: 0.75, envMapIntensity: 0.25 });
  box(group, base, w - arm + 58, KICK, 18, side * (29 - arm / 2), KICK / 2, front - 58);
  box(group, base, 18, KICK, d - arm + 58, side * (inner + 58), KICK / 2, arm / 2 - 29);
  // Hollow carcass with separate end panels, leaving space for the bowl.
  const body = materials.body;
  box(group, body, w, 18, arm, 0, KICK + 9, (arm - d) / 2);
  box(group, body, arm, 18, d - arm, side * (w - arm) / 2, KICK + 9, arm / 2);
  box(group, materials.back, w, bodyH, 8, 0, centerY, -d / 2 + 4);
  box(group, materials.back, 8, bodyH, d - 8, side * (w / 2 - 4), centerY, 4);
  box(group, body, 18, bodyH - 18, arm - 8, -side * (w / 2 - 9), centerY + 9, (arm - d + 8) / 2);
  box(group, body, arm - 8, bodyH - 18, 18, side * (w - arm - 8) / 2, centerY + 9, d / 2 - 9);
  box(group, base, 18, KICK, arm - 86, -side * (w / 2 - 10), KICK / 2, (arm - d) / 2 - 16);
  box(group, base, arm - 86, KICK, 18, side * ((w - arm) / 2 + 16), KICK / 2, d / 2 - 10);
  for (const turn of [false, true]) {
    const face = new THREE.Group();
    face.position.set(side * (turn ? inner : -arm / 2 - 11), 0, turn ? arm / 2 + 11 : front);
    if (turn) face.rotation.y = -side * Math.PI / 2;
    const width = (turn ? d : w) - arm - 26;
    const count = item.drawers || 1;
    const height = bodyH / count;
    box(face, base, width + 6, bodyH, 4, 0, centerY, 0);
    for (let i = 0; i < count; i++) {
      const y = KICK + height * (i + 0.5);
      box(face, materials.facade, width, height - 4, 18, 0, y, 11);
      if (item.milling && width > 130 && height > 130) {
        for (const sign of [-1, 1]) {
          box(face, materials.facade, width, 34, 5, 0, y + sign * (height / 2 - 19), 22);
          box(face, materials.facade, 34, height - 72, 5, sign * (width / 2 - 17), y, 22);
        }
      }
      if (!turn || item.drawers) {
        const x = item.drawers ? 0 : -side * (width / 2 - 38);
        box(face, materials.handles, item.drawers ? 100 : 10, item.drawers ? 10 : 142, 24,
          x, y + height / 2 - (item.drawers ? 54 : 112), 32);
      }
    }
    group.add(face);
  }
  return group;
}

export function buildKitchenBase(item, materials, run = [item]) {
  const group = new THREE.Group();
  const { width: w, height: h, depth: d } = item;
  const thickness = item.countertopType === "compact" ? 12 : 38;
  const bodyH = h - thickness - KICK;
  const centerY = KICK + bodyH / 2;
  if (cornerSide(item) && Math.min(w, d) >= CORNER_DEPTH + 120 && !item.embeddedAppliance) {
    return buildCorner(item, materials, cornerSide(item), thickness);
  }
  if (run[0].id === item.id) addRunSurface(group, run, materials.countertop, thickness);

  for (const side of [-1, 1]) {
    box(group, materials.body, 18, bodyH, d, side * (w / 2 - 9), centerY, 0);
  }
  box(group, materials.back, w - 36, bodyH, 6, 0, centerY, -d / 2 + 3);
  box(group, materials.body, w - 36, 18, d - 6, 0, KICK + 9, 3);
  if (item.type === "shelf") {
    if (item.variant === "k-special-wine-rack") {
      const rows = Math.max(2, Math.floor(bodyH / 110));
      for (let n = 1; n < rows; n++) {
        box(group, materials.interior, w - 36, 13, d - 20, 0, KICK + 18 + (bodyH - 18) * n / rows, -2);
      }
      if (w >= 256) box(group, materials.interior, 14, bodyH - 18, d - 20, 0, centerY + 9, -2);
    } else {
      for (const n of [1, 2]) box(group, materials.interior, w - 36, 18, d - 20, 0, KICK + bodyH * n / 3, -2);
    }
    return group;
  }

  const sink = sinkSize(item);
  const metal = new THREE.MeshStandardMaterial({ color: 0x9ca3a9, metalness: 0.55, roughness: 0.32, envMapIntensity: 0.52 });
  const shadow = new THREE.MeshStandardMaterial({ color: 0x242126, roughness: 0.45, envMapIntensity: 0.25 });
  if (sink) addSink(group, item, sink, metal, shadow);
  if (item.variant === "k-base-cooktop") addCooktop(group, item, shadow, metal);
  const front = d / 2;
  const gap = 4;
  if (item.variant !== "k-oven-base" || item.embeddedAppliance) {
    box(group, shadow, w - 1, bodyH, 2, 0, centerY, front + 1);
  }
  function face(x, y, width, height, handle) {
    const framed = item.milling && width > 150 && height > 130;
    box(group, materials.facade, width - gap, height - gap, framed ? 12 : 18, x, y,
      front + (framed ? 8 : 11), framed ? 0.82 : 1);
    if (framed) {
      for (const side of [-1, 1]) {
        box(group, materials.facade, 42, height - gap, 6, x + side * (width - gap - 42) / 2, y, front + 17);
        box(group, materials.facade, width - gap - 84, 42, 6, x, y + side * (height - gap - 42) / 2, front + 17);
      }
    }
    if (handle == null) return;
    const vertical = handle !== 0;
    const hx = x + handle * Math.max(0, width / 2 - 38);
    const hy = vertical ? y + height / 2 - 112 : y + Math.max(0, height / 2 - 54);
    const length = Math.min(142, (vertical ? height : width) * 0.66);
    box(group, materials.handles, vertical ? 10 : length, vertical ? length : 10, 12, hx, hy, front + 45);
    for (const sign of [-1, 1]) {
      const offset = sign * (length / 2 - 9);
      box(group, materials.handles, 9, 9, 20, hx + (vertical ? 0 : offset), hy + (vertical ? offset : 0), front + 30);
    }
  }

  if (item.embeddedAppliance) {
    const appliance = item.embeddedAppliance;
    const ah = Math.min(bodyH - 4, appliance.height || bodyH);
    const aw = Math.min(w - 4, appliance.width || w);
    const ad = Math.min(d - 16, appliance.depth || d);
    const model = applianceModel(appliance.type, aw, ah, ad) || window.Texture3D.buildFurnitureGroup({ type: appliance.type }, aw, ah, ad, { body: shadow, handles: materials.handles });
    model.position.set(0, h - thickness - ah - 2, front - ad / 2 + 8);
    group.add(model);
    if (w - aw > 12) {
      for (const side of [-1, 1]) {
        face(side * (w + aw) / 4, h - thickness - ah / 2, (w - aw) / 2, ah, null);
      }
    }
    if (bodyH - ah > 18) face(0, KICK + (bodyH - ah) / 2, w, bodyH - ah, 0);
  } else if (item.variant === "k-base-dishwasher-450") {
    face(0, centerY, w, bodyH, 0);
  } else if (item.variant === "k-oven-base") {
    // Keep the oven niche open until the user actually inserts an appliance.
    const drawerH = Math.max(50, bodyH - 600);
    face(0, KICK + drawerH / 2, w, drawerH, 0);
    box(group, materials.body, w - 36, 18, d - 6, 0, KICK + drawerH - 9, 3);
  } else {
    const drawers = item.drawers || 0;
    const mixed = drawers && item.doorCount > 0;
    const drawerW = mixed ? w * 0.5 : w;
    for (let i = 0; i < drawers; i++) {
      face((drawerW - w) / 2, KICK + bodyH * (i + 0.5) / drawers, drawerW, bodyH / drawers, 0);
    }
    if (!drawers || mixed) {
      const blind = item.variant?.includes("corner") && w >= 700;
      const offset = mixed ? drawerW : blind ? w * 0.45 : 0;
      if (blind) face((offset - w) / 2, centerY, offset, bodyH, null);
      const doors = blind ? 1 : Math.min(4, item.doorCount || (item.handles === 2 ? 2 : 1));
      const dw = (w - offset) / doors;
      for (let i = 0; i < doors; i++) {
        face(-w / 2 + offset + dw * (i + 0.5), centerY, dw, bodyH, i % 2 ? -1 : 1);
      }
    }
  }
  return group;
}

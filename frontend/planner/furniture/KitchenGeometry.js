import { box, doors, finish, mesh, post, ring } from "./ModelParts.js";
import { applianceModel } from "./ApplianceModels.js";
import { CORNER_DEPTH, cornerSide, kitchenSinkLayout, sinkOrigin } from "../catalog/HardFurnitureCatalog.js";

// Local +Z points towards the doors. The first cabinet owns the shared
// worktop and plinth, while every cabinet keeps its own selectable body.
const KICK = 90;
const OVERHANG = 32;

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
  // Offset the bevel inwards so adjoining slabs still meet at the joint.
  const bevel = 2;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - bevel * 2, curveSegments: 8, bevelSegments: 2,
    bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
  });
  geometry.translate(0, 0, bevel);
  const { position, uv, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    // Millimetres to metres, with a separate mapping on vertical edges.
    const u = Math.abs(normal.getX(i)) > 0.5 ? position.getY(i) : position.getX(i);
    const v = Math.abs(normal.getZ(i)) > 0.5 ? position.getY(i) : position.getZ(i);
    uv.setXY(i, u / 1000, v / 1000);
  }
  geometry.rotateX(-Math.PI / 2);
  return mesh(group, mat, geometry, 0, y, 0);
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
    const sink = kitchenSinkLayout(item);
    if (sink) {
      shape.holes.push(rounded(new THREE.Path(), center, front - item.depth / 2 + sink.bowlZ, sink.w, sink.d, 35));
    }
  }
  shape.lineTo(x, -front - OVERHANG);
  shape.closePath();
  const slab = horizontal(group, shape, top, first.height - thickness, thickness);
  slab.name = "kitchen-worktop";
  const base = finish(0xada59a, 0.72, 0, { envMapIntensity: 0.22 });
  const plinth = box(group, base, x - left, KICK, 18, (x + left) / 2, KICK / 2, front - 58);
  for (const [part, edge] of [[first, left + 14], [run.at(-1), x - 14]]) {
    const length = part.depth - 92;
    const side = box(group, base, 18, KICK, length, edge, KICK / 2, front - 67 - length / 2);
    side.userData.spans = spans;
  }
  plinth.name = "kitchen-plinth";
  slab.userData.spans = plinth.userData.spans = spans;
}

// Follow the cutout with a rolled lip, slightly tapered walls and a
// fillet at the bottom. Each ring has the same number of corner samples.
function addSink(group, item, sink) {
  const { w, d, bowlZ, rim, tapZ, tapRadius } = sink;
  const h = item.height;
  const steel = finish(0xc2c8ce, 0.26, 0.82, { envMapIntensity: 0.84 });
  const chrome = finish(0xdce1e5, 0.15, 0.92, { envMapIntensity: 0.92 });
  const dark = finish(0x22262b, 0.52, 0.2);
  const positions = [], colors = [], indices = [];
  const profiles = [
    // Inset from the cutout, elevation above the worktop, corner radius, tone
    [-rim, 0, 48, 0.45], [-12, 3, 47, 0.98], [-9, 5, 44, 1],
    [1, 5, 34, 1], [4, 3, 31, 0.95], [6, -2, 29, 0.88],
    [7, -16, 28, 0.79], [13, -134, 27, 0.42], [15, -144, 25, 0.39],
    [20, -151, 20, 0.42], [28, -155, 12, 0.48], [34, -156, 8, 0.56],
  ];
  for (const [inset, y, radius, shade] of profiles) {
    const points = rounded(new THREE.Path(), 0, 0, w - inset * 2, d - inset * 2, radius).getPoints(8);
    points.pop(); // shared seam
    const start = positions.length / 3;
    const n = points.length;
    points.forEach((point, i) => {
      positions.push(point.x, y, point.y);
      colors.push(shade, shade, shade);
      if (!start) return;
      const a = start + i, b = start + (i + 1) % n;
      indices.push(a - n, a, b, b, b - n, a - n);
    });
  }
  const bowl = new THREE.BufferGeometry();
  bowl.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  bowl.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  bowl.setIndex(indices);
  // A separate flat bottom keeps the last contour's normals smooth.
  const floor = rounded(new THREE.Shape(), 0, 0, w - 68, d - 68, 8);
  const bottom = new THREE.ShapeGeometry(floor, 8);
  bottom.rotateX(-Math.PI / 2);
  bowl.computeVertexNormals();
  const brushed = steel.clone();
  brushed.vertexColors = true;
  mesh(group, brushed, bowl, 0, h, bowlZ);
  const satin = steel.clone();
  satin.color.multiplyScalar(0.56);
  mesh(group, satin, bottom, 0, h - 156, bowlZ);

  const drain = new THREE.Group();
  drain.position.set(0, h - 156, bowlZ);
  drain.scale.setScalar(Math.min(1, (w - 76) / 96));
  group.add(drain);
  post(drain, steel, 46, 2, 0, 1, 0, 48, 48);
  ring(drain, chrome, 39, 2, 0, 2, 0, true);
  post(drain, dark, 34, 1, 0, 2.5, 0, 34, 48);
  post(drain, steel, 18, 3, 0, 4, 0);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    box(drain, steel, 5, 2, 18, 26 * Math.sin(a), 4, 26 * Math.cos(a)).rotation.y = a;
  }
  box(group, chrome, 64, 15, 5, 0, h - 42, bowlZ + 9 - d / 2, 2);
  box(group, dark, 54, 7, 3, 0, h - 42, bowlZ + 12 - d / 2, 1);

  post(group, chrome, 24, 6, 0, h + 3, tapZ, tapRadius);
  post(group, dark, 21, 3, 0, h + 7, tapZ);
  post(group, chrome, 19, 76, 0, h + 46, tapZ, 21);
  post(group, dark, 17, 3, 0, h + 85, tapZ);
  post(group, chrome, 14, 12, 0, h + 92, tapZ, 18);
  post(group, chrome, 15, 15, 22, h + 54, tapZ).rotation.z = Math.PI / 2;
  box(group, chrome, 8, 80, 12, 26, h + 86, tapZ + 5, 3).rotation.x = 0.16;
  const arc = new THREE.CatmullRomCurve3([
    [0, 96, 0], [0, 195, 0], [0, 252, 24], [0, 275, 81],
    [0, 252, 138], [0, 195, 162],
  ].map(p => new THREE.Vector3(...p)));
  mesh(group, chrome, new THREE.TubeGeometry(arc, 40, 12, 16), 0, h, tapZ);
  post(group, dark, 12, 3, 0, h + 194, tapZ + 162);
  post(group, chrome, 13, 16, 0, h + 185, tapZ + 162);
  post(group, dark, 10, 2, 0, h + 177, tapZ + 162);
}

function addCooktop(group, item, shadow, metal) {
  const w = Math.min(580, item.width - 36), d = Math.min(490, item.depth - 50);
  box(group, shadow, w, 7, d, 0, item.height + 3.5, 0);
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const radius = Math.min(w, d) * (i === j ? 0.185 : 0.135);
    ring(group, metal, radius, 1.7, w * i * 0.24, item.height + 7, d * j * 0.225, true);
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
  const sink = kitchenSinkLayout(item);
  if (sink) {
    const fixture = new THREE.Group();
    const origin = sinkOrigin(item);
    fixture.position.set(origin.x, 0, origin.z);
    shape.holes.push(rounded(new THREE.Path(), fixture.position.x, origin.z + sink.bowlZ, sink.w, sink.d, 35));
    addSink(fixture, item, sink);
    group.add(fixture);
  }
  horizontal(group, shape, materials.countertop, h - thickness, thickness).name = "kitchen-worktop";
  const base = finish(0xada59a, 0.72, 0, { envMapIntensity: 0.22 });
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
      const grip = item.drawers ? "top" : side === 1 ? "left" : "side";
      doors(face, materials.facade, width + 5, y - height / 2, y + height / 2, 20, 1, {
        milling: item.milling, hardware: !turn || item.drawers ? materials.handles : null,
        grip, gripY: y + Math.max(0, height / 2 - (item.drawers ? 54 : 112)), gripLength: 152,
      });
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

  const sink = kitchenSinkLayout(item);
  const shadow = new THREE.MeshStandardMaterial({ color: 0x242126, roughness: 0.45, envMapIntensity: 0.25 });
  if (sink) addSink(group, item, sink);
  if (item.variant === "k-base-cooktop") addCooktop(group, item, shadow, finish(0x9ca3a9, 0.32, 0.55));
  const front = d / 2;
  if (item.variant !== "k-oven-base" || item.embeddedAppliance) {
    box(group, shadow, w - 1, bodyH, 2, 0, centerY, front + 1);
  }
  function face(x, y, width, height, handle) {
    const vertical = Boolean(handle);
    doors(group, materials.facade, width, y - height / 2, y + height / 2, front + 20, 1, {
      center: x, hardware: handle == null ? null : materials.handles, milling: item.milling,
      grip: vertical ? (handle < 0 ? "left" : "side") : "top",
      gripY: y + Math.max(0, height / 2 - (vertical ? 120 : 54)),
      gripLength: vertical ? 160 : 192,
    });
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
  } else if (item.variant?.startsWith("k-base-dishwasher-")) {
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
      const doorCount = blind ? 1 : Math.min(4, item.doorCount || (item.handles === 2 ? 2 : 1));
      const dw = (w - offset) / doorCount;
      for (let i = 0; i < doorCount; i++) {
        face(-w / 2 + offset + dw * (i + 0.5), centerY, dw, bodyH, i % 2 ? -1 : 1);
      }
    }
  }
  return group;
}

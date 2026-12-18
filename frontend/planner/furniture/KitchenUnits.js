import { box, carcass, doors, drawers, finish, handle, mesh, plinth } from "./ModelParts.js";
import { applianceModel, cookingFront } from "./ApplianceModels.js";

function wallCabinet(g, item, m) {
  const { width: w, depth: d, height: h, variant: v = "" } = item;
  const open = item.type === "shelf";
  const lift = v.includes("lift");
  const hood = v === "k-wall-hood";
  const inset = open ? 0 : 22;
  const low = hood ? Math.min(42, h * 0.18) : 0;
  carcass(g, m.body, w, h - low, d - inset, 0, (h + low) / 2, -inset / 2, m.back);
  if (open) {
    const cubes = v === "k-wall-open-cubes";
    const rows = cubes ? 2 : 3;
    for (let i = 1; i < rows; i++) {
      box(g, m.interior, w - 36, 18, d - 14, 0, h * i / rows, -1, 2);
    }
    if (cubes) {
      for (const side of [-1, 1]) box(g, m.body, 18, h / 2 - 27, d - 14, 0, h / 2 + side * (h / 4 - 4.5), -1, 2);
    }
    return;
  }
  if (hood) g.add(applianceModel("appliance_hood_builtin", w, low / 0.18, d));
  const count = Math.min(4, item.doorCount || (item.handles === 2 || v === "k-wall-hinged" ? 2 : 1));
  const face = d / 2;
  box(g, finish(0x443d36), w - 4, h - low - 4, 4, 0, (h + low) / 2, face - 20);
  doors(g, m.facade, w, low, h, face, count, {
    hardware: m.handles, milling: item.milling,
    grip: lift || hood ? "top" : "side",
    gripY: low + Math.min((h - low) / 2, lift || hood ? 47 : 120),
    gripLength: lift ? Math.min(w * 0.36, 320) : 160,
  });
}

function column(g, item, m) {
  const { width: w, depth: d, height: h, variant: v = "" } = item;
  const z = d / 2,
    bottom = 90,
    dark = finish(0x413b35);
  plinth(g, dark, w, bottom, d);
  box(g, m.body, w, h - bottom, d - 24, 0, (bottom + h) / 2, -12, 2);
  box(g, dark, w - 4, h - bottom - 4, 6, 0, (bottom + h) / 2, z - 21);
  const front = (a, b, count, y, span = w, x = 0) =>
    doors(g, m.facade, span, a, b, z, count, {
      hardware: m.handles,
      gripY: y,
      center: x,
      milling: item.milling,
    });
  const appliance = item.embeddedAppliance?.type;
  if (appliance === "appliance_fridge" || (!appliance && v.includes("fridge"))) {
    const fridge = v.endsWith("-side") ? w * 0.67 : w,
      x = (fridge - w) / 2;
    const seam = bottom + (h - bottom) * 0.34,
      top = h * 0.904;
    front(bottom, seam, 1, seam - 155, fridge, x);
    front(seam, top, 1, seam + 155, fridge, x);
    doors(g, m.facade, fridge, top, h, z, 1, { center: x });
    if (fridge < w) front(bottom, h, 1, h * 0.46, w - fridge, fridge / 2);
  } else if (v.includes("oven") || appliance === "appliance_oven" || appliance === "appliance_microwave") {
    const dual = v.endsWith("-micro"),
      micro = appliance === "appliance_microwave";
    const low = h * (dual ? 0.348 : 0.392),
      ovenH = Math.min(598, h * 0.29),
      microH = Math.min(380, h * 0.19);
    const first = micro && !dual ? microH : ovenH,
      high = low + first + (dual ? microH : 0);
    if (v.endsWith("drawers")) drawers(g, m.facade, m.handles, w, bottom, low, z, 2);
    else front(bottom, low, 1, low - 167);
    cookingFront(g, w, first, 0, low, z, micro && !dual);
    if (dual) cookingFront(g, w, microH, 0, low + first, z, true);
    front(high, h, 1, high + 165);
  } else if (v === "k-tall-pullout") {
    doors(g, m.facade, w, bottom, h, z, 1, { milling: item.milling });
    handle(g, m.handles, 0, h * 0.49, z, Math.min(w * 0.71, 320));
  } else if (v === "k-tall-broom") {
    front(bottom, h * 0.81, 1, h * 0.47);
    front(h * 0.81, h, 1, h * 0.81 + 143);
  } else {
    const n = w > 650 ? 2 : 1;
    front(bottom, h * 0.717, n, h * 0.48);
    front(h * 0.717, h, n, h * 0.717 + 160);
  }
}

function upperCorner(g, item, m) {
  const { width: w, height: h, depth: d } = item;
  const arm = Math.min(340, w * 0.61, d * 0.61);
  const front = arm - d / 2,
    bend = w / 2 - arm,
    length = d - arm;
  box(g, m.body, w, h, arm, 0, h / 2, (arm - d) / 2, 2);
  box(g, m.body, arm, h, length, (w - arm) / 2, h / 2, arm / 2, 2);
  const dark = finish(0x5b5146);
  box(g, dark, w - arm, h - 3, 3, -arm / 2, h / 2, front + 1);
  box(g, dark, 3, h - 3, length, bend - 1, h / 2, arm / 2);
  doors(g, m.facade, w - arm - 20, 0, h, front + 20, 1, {
    center: -arm / 2 - 10, hardware: m.handles, grip: "left", gripY: Math.min(h / 2, 120),
    gripLength: 160, milling: item.milling,
  });
  const returnFace = new THREE.Group();
  returnFace.rotation.y = -Math.PI / 2;
  returnFace.position.set(bend, 0, arm / 2 + 10);
  doors(returnFace, m.facade, length - 20, 0, h, 20, 1, { milling: item.milling });
  g.add(returnFace);
}

// One corrugated panel per end, regardless of the number of flutes.
function flutedEnd(g, material, side, x, y, z, width, height) {
  const segments = Math.max(2, Math.round(width / 46)) * 8;
  const panel = new THREE.PlaneGeometry(width, height, segments, 1);
  const { position, uv } = panel.attributes;
  const size = material.userData.panelSize;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i);
    const ridge = 0.5 - 0.5 * Math.cos((i % (segments + 1)) * Math.PI / 4);
    position.setZ(i, 1 + 11 * ridge);
    // Ambient occlusion at the bottom of each groove.
    const shade = 0.38 + 0.62 * Math.sqrt(ridge);
    colors.push(shade, shade, shade);
    if (size) uv.setXY(i, 0.5 + (side * u - z) / size.width, (y + position.getY(i)) / size.height);
  }
  panel.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  panel.computeVertexNormals();
  mesh(g, material, panel, x, y, z).rotation.y = side * Math.PI / 2;
}

function island(g, item, m) {
  const { width: w, height: h, depth: d, variant: v } = item;
  const peninsula = v === "k-peninsula",
    seating = peninsula || v.endsWith("-seating");
  const sideClear = peninsula ? w * 0.38 : 0,
    overhang = seating && !peninsula ? d * 0.355 : 24;
  const bw = w - sideClear - 48,
    bd = d - overhang - 32,
    x = -sideClear / 2,
    z = overhang / 2 - 16;
  const thickness = item.countertopType === "compact" ? 12 : 38;
  const top = h - thickness,
    dark = finish(0x211c19);
  box(g, m.countertop, w, thickness, d, 0, h - thickness / 2, 0, 4);
  plinth(g, dark, bw - 44, 88, bd, x, z);
  box(g, dark, bw + 6, 12, bd + 8, x, top - 6, z, 2);
  if (!seating || peninsula) {
    for (const side of [-1, 1]) {
      const end = x + side * bw / 2;
      flutedEnd(g, m.facade, side, end, (top + 76) / 2, z - 10.5, bd - 45, top - 104);
      for (const edge of [-1, 1]) {
        box(g, m.body, 12, top - 100, 14, end + side * 4, (top + 76) / 2, z - 10.5 + edge * (bd - 33) / 2, 2);
      }
    }
  }
  box(g, m.body, bw, top - 88, bd - 21, x, (top + 88) / 2, z - 10.5, 2);
  const face = z + bd / 2;
  box(g, dark, bw - 6, top - 92, 3, x, (top + 88) / 2, face - 20);
  if (peninsula) {
    drawers(g, m.facade, m.handles, bw, 88, top - 12, face, 2, x, item.milling);
    box(g, m.countertop, 36, top, d - 5, w / 2 - 21, top / 2, 0, 3);
  } else {
    const bays = seating ? 3 : v === "k-special-island-1200" || item.drawers === 3 ? 1 : 2;
    const rows = seating ? 3 : Math.max(1, Math.round((item.drawers || 4) / bays));
    for (let i = 0; i < bays; i++) {
      const cx = ((i + 0.5 - bays / 2) * bw) / bays;
      const sideDoors = bays === 1 && bw > 1300;
      const span = sideDoors ? bw * 0.44 : bw / bays;
      drawers(g, m.facade, m.handles, span, 88, top - 12, face, rows, cx, item.milling);
      if (sideDoors) {
        for (const sign of [-1, 1]) doors(g, m.facade, (bw - span) / 2, 88, top - 12, face, 1, {
          center: sign * (bw + span) / 4, hardware: m.handles, grip: sign < 0 ? "side" : "left",
          milling: item.milling, gripY: top - 190,
        });
      }
    }
    if (seating) {
      for (const s of [-1, 1]) box(g, m.body, 28, top, d - 6, s * (w / 2 - 15), top / 2, 0, 3);
    } else {
      const rear = new THREE.Group();
      rear.rotation.y = Math.PI;
      g.add(rear);
      doors(rear, m.facade, bw, 88, top - 12, bd / 2 - z + 19, Math.ceil(bw / 550), { hardware: m.handles, gripY: top - 160, milling: item.milling });
    }
  }
}

export function kitchenUnit(item, m) {
  const v = item.variant || "",
    g = new THREE.Group();
  if (v.startsWith("k-tall-") || (!v && item.type === "wardrobe" && !item.embeddedAppliance)) column(g, item, m);
  else if (item.embeddedAppliance) return null;
  else if (v === "k-wall-corner" || v === "k-wall-corner-900") upperCorner(g, item, m);
  else if ((item.wallMounted || v.startsWith("k-wall-")) && !v.includes("glass")) wallCabinet(g, item, m);
  else if (v === "k-peninsula" || v === "k-island" || v.startsWith("k-special-island-")) island(g, item, m);
  else return null;
  return g;
}

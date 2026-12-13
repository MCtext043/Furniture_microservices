import { box, doors, drawers, finish, handle, plinth } from "./ModelParts.js";
import { cookingFront } from "./ApplianceModels.js";

function column(g, item, m) {
  const { width: w, depth: d, height: h, variant: v } = item;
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
  box(g, m.facade, w - arm - 25, h - 6, 18, -arm / 2 - 10, h / 2, front + 11, 2);
  box(g, m.facade, 18, h - 6, length - 25, bend - 11, h / 2, arm / 2 + 10, 2);
  handle(g, m.handles, -w / 2 + 42, 124, front + 20, 150, true);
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
  const top = h - 40,
    dark = finish(0x53463d);
  box(g, m.countertop, w, 40, d, 0, h - 20, 0, 5);
  plinth(g, dark, bw, 88, bd, x, z);
  box(g, m.facade, bw, top - 88, bd - 21, x, (top + 88) / 2, z - 10.5, 2);
  const face = z + bd / 2;
  box(g, dark, bw - 6, top - 92, 3, x, (top + 88) / 2, face - 20);
  if (peninsula) {
    drawers(g, m.facade, m.handles, bw, 88, top, face, 2, x);
    box(g, m.countertop, 36, top, d - 5, w / 2 - 21, top / 2, 0, 3);
  } else {
    const bays = seating ? 3 : 2;
    for (let i = 0; i < bays; i++) {
      const cx = ((i + 0.5 - bays / 2) * bw) / bays;
      drawers(g, m.facade, m.handles, bw / bays, 88, top, face, seating ? 3 : 2, cx);
    }
    if (seating) {
      for (const s of [-1, 1]) box(g, m.facade, 28, top, d - 6, s * (w / 2 - 15), top / 2, 0, 3);
    } else {
      const rear = new THREE.Group();
      rear.rotation.y = Math.PI;
      g.add(rear);
      doors(rear, m.facade, bw, 88, top, bd / 2 - z + 19, 4, { hardware: m.handles, gripY: top - 160 });
    }
  }
}

export function kitchenUnit(item, m) {
  const v = item.variant || "",
    g = new THREE.Group();
  if (v.startsWith("k-tall-") && v !== "k-tall-pantry") column(g, item, m);
  else if (item.embeddedAppliance) return null;
  else if (v === "k-wall-corner" || v === "k-wall-corner-900") upperCorner(g, item, m);
  else if (["k-peninsula", "k-special-island-2000", "k-special-island-seating"].includes(v)) island(g, item, m);
  else return null;
  return g;
}

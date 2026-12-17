import { box, carcass, doors, drawers, finish, frame, handle, plinth, rod } from "./ModelParts.js";
import { mirror } from "./Mirror.js";

export function displayCabinet(item, m) {
  const { width: w, height: h, depth: d, variant: v } = item;
  const g = new THREE.Group(),
    standing = v === "l-display";
  const count = v === "k-wall-glass" ? 1 : 2,
    step = w / count;
  const trim = standing ? 55 : 41,
    base = standing ? h * 0.24 : 0;
  const glass = finish(0x789499, 0.16, 0.12, {
    transparent: true,
    opacity: 0.23,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dark = finish(0x615648);
  if (standing) {
    plinth(g, dark, w, 75, d);
    box(g, dark, w, base - 75, d - 20, 0, (base + 75) / 2, -10);
    drawers(g, m.facade, m.handles, w, 75, base, d / 2, 2);
  }
  carcass(g, m.body, w, h - base, d - 22, 0, (base + h) / 2, -11, finish(0x887968));
  const rows = standing ? 5 : 3;
  for (let n = 1; n < rows; n++) {
    const y = base + ((h - base) * n) / rows;
    box(g, m.interior, w - 36, 15, d - 42, 0, y, -11, 2);
    box(g, dark, w - 36, 3, 7, 0, y - 8, d / 2 - 34);
  }
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5 - count / 2) * step;
    frame(g, m.facade, step - 5, h - base - 4, x, (base + h) / 2, d / 2 - 10, trim, 20);
    box(g, glass, step - 2 * trim, h - base - 2 * trim, 5, x, (base + h) / 2, d / 2 - 12, 1);
    handle(
      g,
      m.handles,
      x + ((i ? -1 : 1) * (step - trim)) / 2,
      standing ? h * 0.5 : 124,
      d / 2,
      standing ? 210 : 128,
      true,
    );
  }
  return g;
}

function wardrobe(g, item, m) {
  const { width: w, height: h, depth: d, variant: v, type } = item;
  const sliding = type === "wardrobe_sliding",
    mirrored = v === "w-mirror-double" || v === "w-sliding-mirror";
  const count = item.doorCount || { "w-single": 1, "w-triple": 3, "w-narrow": 1 }[v] || (v ? 2 : 3);
  const dark = finish(0x393631),
    trim = finish(sliding ? 0xb7aa99 : 0x9f907c, 0.34, 0.48);
  const kick = 84,
    front = d / 2;
  plinth(g, m.body, w, kick, d);
  box(g, m.body, w, h - kick, d - 64, 0, (kick + h) / 2, -32, 2);
  box(g, dark, w - 3, h - kick - 4, sliding ? 9 : 38, 0, (h + kick) / 2, front - (sliding ? 59 : 45));
  if (sliding) {
    for (const y of [kick + 14, h - 14]) box(g, trim, w, 28, 63, 0, y, front - 31, 2);
    for (let i = 0; i < 2; i++) {
      const x = (i - 0.5) * (w / 2 - 18),
        z = front - 13 - i * 26;
      const span = w / 2 + 14,
        height = h - kick - 60,
        center = (kick + h) / 2;
      frame(g, trim, span, height, x, center, z, 24, 24);
      if (mirrored) mirror(g, span - 46, height - 46, x, center, z + 3);
      else box(g, m.facade, span - 47, height - 46, 14, x, center, z, 1);
      for (const f of [0.27, 0.78]) box(g, trim, span - 48, 10, 5, x, kick + 30 + height * f, z + 9, 1);
    }
    return;
  }
  if (mirrored) {
    for (const side of [-1, 1]) {
      const x = (side * w) / 4;
      frame(g, m.facade, w / 2 - 5, h - kick - 4, x, (h + kick) / 2, front - 12, 44, 24);
      mirror(g, w / 2 - 91, h - kick - 90, x, (h + kick) / 2, front - 4);
      handle(g, m.handles, side * 24, h * 0.47, front, 300, true);
    }
  } else {
    for (let i = 1; i < count; i++)
      box(g, dark, 5, h - kick - 4, 24, w * (i / count - 0.5), (kick + h) / 2, front - 13);
    doors(g, m.facade, w, kick, h, front, count, { hardware: m.handles, gripY: h * 0.47, milling: item.milling });
  }
}

function openWardrobe(g, item, m) {
  const { width: w, depth: d, height: h } = item;
  const corner = item.variant === "w-corner-open",
    arm = corner ? Math.min(w * 0.38, d * 0.45) : d;
  const steel = finish(0x908578, 0.29, 0.72);
  carcass(g, m.body, w, h, arm, 0, h / 2, (arm - d) / 2, m.back);
  const split = corner ? w / 2 - arm : 0;
  if (!corner) box(g, m.body, 18, h - 36, arm - 9, split, h / 2, (arm - d) / 2, 1);
  const start = -w / 2 + 18,
    end = corner ? w / 2 - 18 : split - 9;
  for (const y of [0.12, 0.51, 0.91]) {
    box(g, m.body, end - start, 18, arm - 10, (start + end) / 2, h * y, (arm - d) / 2, 2);
  }
  for (const y of [0.46, 0.86]) {
    const z = (arm - d) / 2;
    rod(g, steel, 15, [start, h * y, z], [end, h * y, z]);
    for (const x of [start, end]) rod(g, steel, 26, [x - 4, h * y, z], [x + 4, h * y, z]);
  }
  if (!corner)
    for (let i = 1; i < 6; i++)
      box(g, m.interior, w / 2 - split - 27, 18, arm - 12, (split + w / 2 - 9) / 2, (h * i) / 6, (arm - d) / 2, 1);
  if (corner) {
    const wing = new THREE.Group();
    wing.position.set((w - arm) / 2, 0, arm / 2);
    wing.rotation.y = -Math.PI / 2;
    g.add(wing);
    // Keep the inner end open so the corner is reachable from both wings.
    box(wing, m.body, 18, h, arm, (d - arm) / 2 - 9, h / 2, 0);
    box(wing, m.back, d - arm - 18, h, 6, -9, h / 2, -arm / 2 + 3);
    for (const y of [9, h - 9]) box(wing, m.body, d - arm - 18, 18, arm, -9, y, 0);
    for (const y of [0.12, 0.9]) box(wing, m.body, d - arm - 36, 18, arm - 14, 0, h * y, 0);
    rod(wing, steel, 15, [-(d - arm) / 2, h * 0.85, 0], [(d - arm) / 2 - 18, h * 0.85, 0]);
    rod(wing, steel, 10, [-(d - arm) / 2, h * 0.85, 0], [-(d - arm) / 2, h * 0.9, 0]);
  }
}

function media(g, item, m) {
  const { width: w, depth: d, height: h } = item;
  const wall = item.variant === "l-media-wall",
    low = wall ? h * 0.218 : h;
  const dark = finish(0x473d35, 0.74),
    z = d / 2;
  const span = w * (wall ? 0.246 : 0.32);
  plinth(g, dark, w, 70, d);
  carcass(g, m.body, w, low - 70, d, 0, (low + 70) / 2, 0, dark);
  for (const s of [-1, 1]) {
    const x = (s * (w - span)) / 2;
    box(g, dark, span - 8, low - 112, d - 54, x, (low + 70) / 2, -1);
    box(g, m.body, 18, low - 102, d - 6, s * (w / 2 - span), low / 2 + 35, 0);
    drawers(g, m.facade, m.handles, span, 72, low - 18, z, wall ? 2 : 1, x);
  }
  box(g, m.interior, w - 2 * span - 18, 18, d - 12, 0, (low + 70) / 2, 0);
  if (!wall) return;
  const tower = w * 0.189,
    middle = w - 2 * tower;
  for (const s of [-1, 1]) {
    const x = (s * (w - tower)) / 2;
    carcass(g, m.body, tower, h - low, d * 0.82, x, (low + h) / 2, -d * 0.09, dark);
    for (let i = 1; i <= 4; i++) box(g, m.interior, tower - 36, 18, d * 0.78, x, low + ((h - low) * i) / 5, -d * 0.09);
    doors(g, m.facade, tower, low, low + (h - low) * 0.4, d * 0.336, 1, { center: x, hardware: m.handles });
  }
  box(g, m.facade, middle, h - low, 24, 0, (h + low) / 2, -z + 12);
  box(g, dark, middle, h * 0.14, d * 0.65, 0, h * 0.93, -d * 0.16);
  doors(g, m.facade, middle, h * 0.86, h, d * 0.175, 3, { hardware: m.handles, grip: "top", gripY: h * 0.86 + 41 });
  const tv = Math.min(middle * 0.85, (h * 0.86 - low) * 1.32);
  box(g, finish(0x111315), tv, (tv * 9) / 16, 42, 0, (low + h * 0.86) / 2, -z + 72, 9);
  box(g, finish(0x192331, 0.13, 0.45), tv - 24, (tv * 9) / 16 - 24, 5, 0, (low + h * 0.86) / 2, -z + 95, 2);
}

// Freestanding and suspended cases share the kitchen's fronts and fittings.
function cabinet(g, item, m) {
  const { width: w, depth: d, height: h, variant: v, wallMounted, milling } = item;
  const low = wallMounted ? 0 : Math.min(90, h * 0.12);
  const cap = wallMounted ? 0 : item.countertopType === "compact" ? 12 : 26;
  const top = h - cap;
  const z = d / 2;
  if (low) plinth(g, m.body, w, low, d);
  if (cap) box(g, m.countertop, w, cap, d, 0, top + cap / 2, 0, 3);
  carcass(g, m.body, w, top - low, d - 22, 0, (top + low) / 2, -11, m.back);
  box(g, finish(0x443d36), w - 4, top - low - 4, 4, 0, (top + low) / 2, z - 20);
  const count = item.drawers || 0;
  const hardware = m.handles;
  if (!count) {
    const n = Math.min(4, item.doorCount || (item.handles === 2 ? 2 : 1));
    doors(g, m.facade, w, low, top, z, n, {
      hardware, milling, gripY: wallMounted ? Math.min(h / 2, 120) : top - Math.min(135, (top - low) / 2),
      gripLength: 160,
    });
    return;
  }
  const buffet = v === "l-sideboard";
  const split = count % 2 === 0 && (v === "w-island" || v === "w-dresser");
  const bays = split ? 2 : 1;
  const span = buffet ? w * 0.4 : w / bays;
  const rows = count / bays;
  for (let b = 0; b < bays; b++) {
    const center = (b - (bays - 1) / 2) * span;
    drawers(g, m.facade, hardware, span, low, top, z, rows, center, milling);
  }
  if (v === "o-file") {
    const step = (top - low) / rows;
    for (let i = 0; i < rows; i++) {
      const y = low + step * (i + 0.72);
      box(g, hardware, 124, 37, 5, 0, y, z + 2.5, 2);
      box(g, m.back, 112, 25, 2, 0, y, z + 6, 1);
    }
  }
  if (buffet) {
    for (const side of [-1, 1]) {
      doors(g, m.facade, (w - span) / 2, low, top, z, 1, {
        center: side * (w + span) / 4, grip: side < 0 ? "side" : "left", hardware, milling,
      });
    }
  }
}

export function storageModel(item, m) {
  const { width: w, depth: d, height: h, variant: v, section, type } = item;
  const g = new THREE.Group(),
    z = d / 2;
  if (["l-display", "k-wall-glass", "k-wall-glass-double"].includes(v)) return displayCabinet(item, m);
  if (v === "l-tv" || v === "l-media-wall") media(g, item, m);
  else if (v === "w-open-double" || v === "w-corner-open") openWardrobe(g, item, m);
  else if (
    (section === "wardrobe" && !v && type === "wardrobe") ||
    ["w-single", "w-double", "w-triple", "w-narrow", "w-sliding", "w-sliding-mirror", "w-mirror-double"].includes(v)
  )
    wardrobe(g, item, m);
  else if (v === "l-asymmetric" || (!v && section === "wardrobe" && type === "shelf")) {
    const shoe = !v,
      rows = shoe ? 4 : 5;
    carcass(g, m.body, w, h, d, 0, h / 2, 0, shoe ? m.back : null);
    const step = (h - 36) / rows;
    for (let i = 0; i < rows; i++) {
      const y = 18 + i * step;
      if (shoe) {
        const depth = d * 0.84;
        box(g, m.interior, w - 36, 16, depth, 0, y + 56, 0, 2).rotation.x = 0.246;
        box(g, m.body, w - 36, 38, 13, 0, y + 32, depth * 0.49, 2);
      } else {
        if (i) box(g, m.body, w - 36, 18, d, 0, y, 0, 1);
        for (const x of [[-0.19], [0.24], [-0.27, 0.13], [0.28], [-0.14]][i]) {
          box(
            g,
            m.body,
            18,
            step - (i === 0 || i === rows - 1 ? 9 : 18),
            d,
            x * w,
            y + step / 2 + (i === 0 ? -4.5 : i === rows - 1 ? 4.5 : 0),
            0,
            1,
          );
        }
      }
    }
  } else if (["b-overbed", "w-overhead", "o-wall"].includes(v)) {
    const count = v === "b-overbed" ? 4 : v === "w-overhead" ? 3 : 2;
    const dark = finish(0x453e35);
    box(g, m.body, w, h, d - 25, 0, h / 2, -12.5, 2);
    box(g, dark, w - 5, h - 5, 6, 0, h / 2, z - 22);
    for (let i = 1; i < count; i++) box(g, dark, 5, h - 4, 18, w * (i / count - 0.5), h / 2, z - 10);
    doors(g, m.facade, w, 0, h, z, count, {
      hardware: m.handles,
      gripY: count > 2 ? 49 : 153,
      grip: count > 2 ? "top" : "side",
      milling: item.milling,
    });
  } else if (v === "w-dressing-table") {
    const top = h,
      glassHeight = h * 0.65;
    plinth(g, m.body, w, 52, d);
    box(g, m.body, w, top - 52, d - 20, 0, (top + 52) / 2, -10);
    for (const s of [-1, 1]) drawers(g, m.facade, m.handles, w * 0.5, 52, top - 20, z, s < 0 ? 2 : 3, s * w * 0.25);
    box(g, m.countertop, w, 21, d, 0, top - 10, 0, 3);
    frame(g, m.facade, w * 0.84, glassHeight, 0, top + glassHeight / 2, -z + 32, 27, 42);
    mirror(g, w * 0.84 - 52, glassHeight - 52, 0, top + glassHeight / 2, -z + 46);
  } else if (v === "b-chest") {
    plinth(g, m.body, w, 42, d);
    box(g, m.facade, w - 12, h - 87, d - 12, 0, (h - 3) / 2, 0, 6);
    box(g, m.handles, w - 22, 9, d - 22, 0, h - 42, 0);
    box(g, m.facade, w, 38, d, 0, h - 19, 0, 8);
    handle(g, m.handles, 0, h - 76, z - 6, 184);
    for (const s of [-1, 1]) box(g, m.handles, 90, 54, 10, w * 0.34 * s, h - 40, -z);
  } else if (type === "cabinet" && section !== "kitchen" && !(item.drawers && item.doorCount)) {
    cabinet(g, item, m);
  } else return null;
  return g;
}

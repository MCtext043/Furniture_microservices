import { box, finish, handle, post, ring } from "./ModelParts.js";

const glass = () => finish(0x151b21, 0.16, 0.32);
const steel = () => finish(0x9ca5aa, 0.29, 0.68, { envMapIntensity: 0.68 });

function dial(g, mat, r, x, y, z) {
  post(g, mat, r, 20, x, y, z + 10, r, 36).rotation.x = Math.PI / 2;
}

function clock(g, x, y, z, scale) {
  const led = new THREE.MeshBasicMaterial({ color: 0xffae59 });
  for (const [i, pattern] of ["bc", "abged", "abcdef", "acdfg"].entries()) {
    const cx = x + (i - 1.5) * 13 * scale;
    for (const segment of pattern) {
      const n = "abcdefg".indexOf(segment),
        vertical = ![0, 3, 6].includes(n);
      box(
        g,
        led,
        (vertical ? 1.5 : 7) * scale,
        (vertical ? 7 : 1.5) * scale,
        1,
        cx + [0, 4, 4, 0, -4, -4, 0][n] * scale,
        y + [8, 4, -4, -8, -4, 4, 0][n] * scale,
        z,
      );
    }
  }
  for (const s of [-1, 1]) box(g, led, 2, 2, 1, x, y + s * 4 * scale, z);
}

// Built-in and stand-alone fronts use the same controls. z is the face plane.
export function cookingFront(g, w, h, x, bottom, z, micro = false, stove = false) {
  const steelMat = steel(),
    black = glass(),
    bezel = finish(0x30353a, 0.4, 0.32);
  const mid = bottom + h / 2;
  box(g, bezel, w - 4, h - 4, 24, x, mid, z - 12, 5);
  const paneW = micro ? w * 0.736 : w - 14,
    paneH = micro ? h - 14 : h * 0.78;
  const px = micro ? x - w * 0.123 : x,
    py = bottom + paneH / 2 + 7;
  box(g, black, paneW, paneH, 8, px, py, z + 3, 4);
  const windowW = paneW * 0.76,
    windowH = paneH * 0.64;
  box(g, finish(0x080a0b), windowW, windowH, 2, px, py, z + 8, 1);
  for (const i of [-1, 0, 1]) {
    box(g, bezel, windowW * 0.92, 4, 2, px, py + windowH * 0.21 * i, z + 10);
  }
  box(
    g,
    finish(0x5c6e7c, 0.15, 0.25, { transparent: true, opacity: 0.23, depthWrite: false }),
    windowW,
    windowH,
    2,
    px,
    py,
    z + 12,
  );
  if (micro) {
    const cx = x + w * 0.374;
    box(g, black, w * 0.222, h - 14, 8, cx, mid, z + 3, 4);
    clock(g, cx, bottom + h * 0.77, z + 8, 1.12);
    dial(g, steelMat, Math.min(w * 0.05, h * 0.105), cx, mid, z + 7);
    box(g, steelMat, w * 0.154, 23, 9, cx, bottom + h * 0.169, z + 10, 4);
    handle(g, steelMat, px + paneW * 0.426, py, z + 7, h * 0.68, true);
  } else {
    handle(g, steelMat, x, py + paneH * 0.404, z + 7, w * 0.82);
    const cy = bottom + h * 0.904;
    box(g, black, w - 14, h * 0.17, 8, x, cy, z + 3, 3);
    const controls = stove ? [-0.39, -0.255, -0.12, 0.12, 0.255, 0.39] : [-0.32, 0.32];
    for (const offset of controls) {
      const r = Math.min(w * 0.044, h * 0.054);
      dial(g, steelMat, r, x + w * offset, cy, z + 7);
      box(g, black, 3, r * 0.58, 2, x + w * offset, cy + r * 0.56, z + 28);
    }
    clock(g, x, cy, z + 8, 1.34);
    box(g, steelMat, w - 12, 12, 10, x, bottom + 9, z + 4, 2);
  }
}

function stove(g, w, h, d, gas) {
  const steelMat = steel(),
    black = glass(),
    grate = finish(0x28292b, 0.68, 0.38);
  const top = h - (gas ? 36 : 4),
    depth = d - 34;
  box(g, grate, w - 21, 55, depth - 31, 0, 27.5, -14);
  box(g, steelMat, w, top - 66, depth, 0, (top + 44) / 2, -17, 7);
  cookingFront(g, w, top - 65, 0, 50, d / 2 - 9, false, true);
  box(g, gas ? steelMat : black, w, 15, d - 10, 0, top - 7.5, -5, 4);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const x = a * w * 0.233,
        z = b * d * 0.228;
      const r = Math.min(w, d) * (a === b ? 0.161 : 0.122);
      if (gas) {
        post(g, grate, r * 0.68, 14, x, top + 7, z);
        post(g, black, r * 0.58, 7, x, top + 17, z);
        ring(g, grate, r, 5, x, top + 12, z, true);
        for (let i = 0; i < 4; i++) {
          const angle = (i * Math.PI) / 2;
          const dx = Math.cos(angle),
            dz = Math.sin(angle);
          box(g, grate, 9, 10, r * 0.89, x + dx * r * 0.93, top + 30, z + dz * r * 0.93, 2).rotation.y =
            Math.PI / 2 - angle;
          box(g, grate, 10, 26, 10, x + dx * r * 1.28, top + 13, z + dz * r * 1.28, 2);
        }
      } else {
        const ink = finish(0x9da1a1);
        ring(g, ink, r, 2.1, x, top + 1, z, true);
        if (a === b) ring(g, ink, r * 0.69, 1.6, x, top + 1, z, true);
      }
    }
}

function hood(g, w, h, d, builtin) {
  const satin = steel(),
    dark = glass();
  const lip = builtin ? h * 0.18 : h * 0.092;
  if (!builtin) {
    box(g, satin, w * 0.46, h - lip, d * 0.48, 0, (h + lip) / 2, -d * 0.1, 6);
    const canopy = post(g, satin, 1, h * 0.26, 0, lip + h * 0.13, 0, 2, 4);
    canopy.geometry.rotateY(Math.PI / 4);
    canopy.scale.set(w * 0.35, 1, d * 0.35);
    canopy.geometry.computeVertexNormals();
    canopy.position.z = -d * 0.098;
    const coords = canopy.geometry.attributes.position;
    for (let i = 0; i < coords.count; i++) if (coords.getY(i) < 0) coords.setZ(i, coords.getZ(i) + 0.28);
  } else {
    box(g, satin, w * 0.96, h - lip, d * 0.89, 0, (h + lip) / 2, -d * 0.055, 4);
  }
  box(g, satin, w, lip - 6, d, 0, lip * 0.5 + 3, 0, 5);
  box(g, dark, w * 0.99, lip * 0.64, 6, 0, lip * 0.53, d / 2, 2);
  for (let i = -2; i <= 2; i++) dial(g, satin, 6, i * 29, lip * 0.53, d / 2 - 10);
  for (const s of [-1, 1]) {
    box(g, dark, w * 0.422, 5, d * 0.67, w * s * 0.222, 5, -d * 0.08);
    for (let i = -6; i <= 6; i++) box(g, satin, w * 0.394, 5, 6, w * s * 0.222, 2.5, d * (i * 0.048 - 0.08));
    post(g, finish(0xffefd2, 0.26, 0, { emissive: 0x806848 }), 22, 5, s * w * 0.345, 2.5, d * 0.366);
  }
}

function washer(g, w, h, d) {
  const white = finish(0xe3e6e3, 0.31),
    black = glass(),
    satin = steel(),
    z = d / 2 - 34;
  box(g, white, w, h, d - 46, 0, h / 2, -23, 10);
  box(g, black, w - 14, h * 0.155, 15, 0, h * 0.905, z - 4, 5);
  box(g, white, w * 0.32, h * 0.135, 17, -w * 0.315, h * 0.906, z + 1, 3);
  box(g, satin, w * 0.237, 14, 9, -w * 0.315, h * 0.884, z + 10, 4);
  dial(g, satin, w * 0.072, -w * 0.037, h * 0.905, z + 3);
  clock(g, w * 0.272, h * 0.907, z + 4, 1.5);
  const y = h * 0.484,
    r = Math.min(w * 0.314, h * 0.226);
  dial(g, black, r * 1.17, 0, y, z - 15);
  ring(g, satin, r, 21, 0, y, z + 6);
  ring(g, black, r * 0.816, 15, 0, y, z + 10);
  ring(g, finish(0x43505b, 0.25, 0.5), r * 0.715, 8, 0, y, z + 9);
  box(g, satin, 16, r * 0.54, 16, r * 0.984, y, z + 22, 6);
  box(g, satin, w * 0.94, 4, 2, 0, h * 0.098, z - 11);
}

export function applianceModel(type, w, h, d) {
  const g = new THREE.Group(),
    z = d / 2;
  switch (type) {
    case "appliance_fridge": {
      const satin = steel(),
        gap = glass();
      box(g, gap, w - 6, h - 16, d - 55, 0, h / 2, -23, 8);
      for (const [low, high] of [
        [0.016, 0.323],
        [0.327, 1],
      ]) {
        box(g, satin, w, (high - low) * h, 62, 0, ((low + high) * h) / 2, z - 31, 11);
        box(g, gap, w * 0.74, 13, 9, 0, h * (low + 0.013), z - 1, 4);
      }
      box(g, gap, 78, h * 0.14, 8, 0, h * 0.733, z + 2, 4);
      clock(g, 0, h * 0.772, z + 7, 0.89);
      for (const side of [-1, 1]) post(g, gap, 23, 22, side * w * 0.39, 11, z - 95);
      break;
    }
    case "appliance_microwave":
      box(g, steel(), w, h, d - 26, 0, h / 2, -13, 7);
      cookingFront(g, w, h, 0, 0, z - 5, true);
      break;
    case "appliance_hood":
    case "appliance_hood_builtin":
      hood(g, w, h, d, type.endsWith("builtin"));
      break;
    case "appliance_stove_gas":
    case "appliance_stove_electric":
      stove(g, w, h, d, type.endsWith("gas"));
      break;
    case "appliance_washer":
      washer(g, w, h, d);
      break;
    default:
      return null;
  }
  return g;
}

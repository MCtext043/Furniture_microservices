import { washerNicheHeight } from "./EmbeddedAppliance.js";
import { basinTap } from "../catalog/HardFurnitureCatalog.js";
import { applianceModel } from "./ApplianceModels.js";
import { box, carcass, doors, drawers, finish, mesh, pipe, plinth, post, ring, rod } from "./ModelParts.js";
import { mirror } from "./Mirror.js";

// Consecutive horizontal contours describe the outside, rim and inside of
// each piece of sanitary ware. Darker inner rings give the bowl depth.
function porcelain(g, profiles, exponent, offsetZ = 0, surface) {
  const pos = [],
    colors = [],
    index = [],
    n = 64;
  const curve = (t) => Math.sign(t) * Math.pow(Math.abs(t), exponent);
  for (const [i, [w, d, y, shade, z = 0]] of profiles.entries()) {
    for (let j = 0; j < n; j++) {
      const a = (j * 2 * Math.PI) / n;
      pos.push(w * 0.5 * curve(Math.cos(a)), y, z + d * 0.5 * curve(Math.sin(a)));
      colors.push(shade, shade, shade);
      if (!i) continue;
      const p = i * n + j,
        q = i * n + ((j + 1) % n);
      index.push(p - n, p, q, q, q - n, p - n);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = surface || finish(0xf6f5f0, 0.23);
  mat.vertexColors = true;
  mat.side = THREE.DoubleSide;
  mat.envMapIntensity = 0.22;
  if (mat.map) {
    const width = Math.max(...profiles.map(row => row[0]), 1);
    const depth = Math.max(...profiles.map(row => row[1]), 1);
    const uv = [];
    for (let i = 0; i < pos.length; i += 3) uv.push(0.5 + pos[i] / width, 0.5 - pos[i + 2] / depth);
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  }
  return mesh(g, mat, geo, 0, 0, offsetZ);
}

function faucet(g, steel, x, y, { z, size, radius: r }) {
  post(g, steel, r * 1.35, 8, x, y + 4, z);
  post(g, steel, r, size, x, y + size / 2, z);
  box(g, steel, r * 1.64, 17, size * 0.83, x, y + size * 0.81, z + size * 0.38, 6);
  post(g, steel, r * 0.7, 15, x, y + size * 0.76, z + size * 0.735);
  box(g, steel, r * 1.9, 8, size * 0.54, x, y + size + 4, z + size * 0.18, 3);
}

function basin(g, w, d, h, y, steel, surface) {
  const bowl = d * 0.797;
  porcelain(
    g,
    [
      [0, 0, y, 0.45],
      [w * 0.67, bowl * 0.72, y, 0.61],
      [w * 0.8, bowl * 0.85, y + h * 0.09, 0.75],
      [w * 0.96, bowl * 0.97, y + h * 0.55, 0.84],
      [w, bowl, y + h * 0.94, 0.98],
      [w - 5, bowl - 5, y + h, 1],
      [w - 28, bowl - 28, y + h, 0.94],
      [w - 38, bowl - 38, y + h * 0.94, 0.72],
      [w * 0.8, bowl * 0.77, y + h * 0.41, 0.59],
      [w * 0.59, bowl * 0.52, y + h * 0.22, 0.47],
      [0, 0, y + h * 0.18, 0.36],
    ],
    0.83,
    d * 0.084,
    surface,
  );
  post(g, steel, 28, 5, 0, y + h * 0.192, d * 0.084);
  ring(g, steel, 28, 3, 0, y + h * 0.21, d * 0.084, true);
  box(g, surface || finish(0xedede9), w * 0.61, h * 0.75, d * 0.18, 0, y + h * 0.375, -d * 0.366, 14);
  faucet(g, steel, 0, y + h * 0.73, basinTap(d));
}

function tub(g, w, h, d, steel, surface) {
  porcelain(
    g,
    [
      [0, 0, 0, 0.7],
      [w * 0.83, d * 0.76, 0, 0.63],
      [w * 0.89, d * 0.84, h * 0.08, 0.76],
      [w * 0.983, d * 0.982, h * 0.82, 0.92],
      [w, d, h - 14, 1],
      [w - 8, d - 7, h, 1],
      [w - 85, d - 82, h, 0.99],
      [w - 104, d - 98, h - 16, 0.8],
      [w * 0.827, d * 0.728, h * 0.35, 0.7],
      [w * 0.742, d * 0.635, h * 0.236, 0.55],
      [w * 0.642, d * 0.54, h * 0.18, 0.53],
      [0, 0, h * 0.18, 0.51],
    ],
    0.63,
    0,
    surface,
  );
  post(g, steel, 35, 6, w * 0.243, h * 0.18, d * 0.085);
  ring(g, steel, 32, 5, w * 0.243, h * 0.19, d * 0.085, true);
}

function shower(g, w, h, d, steel, frameFinish) {
  const z = d / 2,
    glass = finish(0x91bbc3, 0.17, 0.13, {
      transparent: true,
      opacity: 0.23,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  const trim = frameFinish || finish(0x373f42, 0.34, 0.47),
    white = finish(0xf3f1e8);
  box(g, white, w, 78, d, 0, 39, 0, 20);
  post(g, steel, 39, 5, -w * 0.31, 80, -d * 0.3);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) box(g, trim, 19, h - 76, 19, s * (w / 2 - 10), h / 2 + 38, t * (z - 10), 2);
    box(g, glass, 7, h - 105, d - 36, s * (w / 2 - 9), h / 2 + 41, 0);
    box(g, glass, w / 2 - 21, h - 115, 7, s * (w / 4 - 3), h / 2 + 47, z - 10);
    box(g, trim, 9, h - 107, 11, s * 8, h / 2 + 42, z - 10);
    const x = s * 56;
    rod(g, steel, 9, [x, h * 0.423, z + 23], [x, h * 0.55, z + 23]);
    for (const y of [0.423, 0.55]) rod(g, steel, 8, [x, h * y, z - 12], [x, h * y, z + 23]);
    for (const y of [92, h - 13]) {
      box(g, trim, w, 25, 18, 0, y, s * (z - 10), 3);
      box(g, trim, 18, 25, d - 35, s * (w / 2 - 10), y, 0, 3);
    }
  }
  box(g, glass, w - 35, h - 105, 7, 0, h / 2 + 41, -z + 10);
  const x = -w * 0.176;
  pipe(g, steel, 12, [
    [x, h * 0.451, -z + 60],
    [x, h * 0.89, -z + 60],
    [x, h * 0.924, -z + 95],
    [x, h * 0.924, -z + 302],
  ]);
  post(g, steel, 108, 19, x, h * 0.916, -z + 302);
  box(g, steel, w * 0.32, 46, 87, x, h * 0.45, -z + 55, 19);
  pipe(g, steel, 6, [
    [x + 22, h * 0.45, -z + 87],
    [x + 49, h * 0.228, -z + 93],
    [x + 186, h * 0.246, -z + 99],
    [x + 186, h * 0.637, -z + 74],
  ]);
  rod(g, steel, 17, [x + 186, h * 0.637, -z + 74], [x + 186, h * 0.727, -z + 30]);
}

function toilet(g, w, h, d, steel, white, surface) {
  const top = h * 0.516;
  box(g, white, w * 0.88, h * 0.94, d * 0.282, 0, h * 0.47, -d * 0.35, 36);
  box(g, white, w * 0.917, h * 0.051, d * 0.31, 0, h * 0.966, -d * 0.35 + 4, 15);
  post(g, steel, 32, 7, 0, h * 0.993, -d * 0.366);
  porcelain(
    g,
    [
      [0, 0, 0, 0.7],
      [w * 0.65, d * 0.48, 0, 0.69],
      [w * 0.68, d * 0.51, 23, 0.82],
      [w * 0.66, d * 0.527, top * 0.37, 0.75],
      [w * 0.85, d * 0.653, top * 0.56, 0.86, 37],
      [w, d * 0.734, top * 0.825, 0.91, 47],
      [w, d * 0.732, top * 0.973, 1, 47],
      [w * 0.93, d * 0.693, top, 1, 47],
      [0, 0, top, 0.8, 47],
    ],
    0.81,
    d * 0.054,
    surface,
  );
  const seat = post(g, white, 1, 24, 0, top + 18, d * 0.127, 1, 64);
  seat.scale.set(w * 0.47, 1, d * 0.345);
  const lid = post(g, white, 1, 19, 0, top + 44, d * 0.127, 1, 64);
  lid.scale.set(w * 0.48, 1, d * 0.354);
  for (const side of [-1, 1]) box(g, steel, 44, 28, 38, w * side * 0.226, top + 24, -d * 0.179, 9);
}

export function bathroomModel(item, m) {
  const { type, variant: v, width: w, height: h, depth: d } = item;
  const g = new THREE.Group(),
    steel = finish(0x9ca8ac, 0.23, 0.69),
    z = d / 2;
  const surface = ["ceramic_black", "ceramic_white", "stone_marble"].includes(item.texture) ? m.interior : null;
  switch (type) {
    case "bathroom_bathtub":
      tub(g, w, h, d, steel, surface);
      break;
    case "bathroom_sink":
      basin(g, w, d, h, 0, steel, surface);
      break;
    case "bathroom_shower":
      shower(g, w, h, d, steel, ["metal_graphite", "chrome_polished"].includes(item.texture) ? m.body : null);
      break;
    case "bathroom_toilet":
      toilet(g, w, h, d, steel, surface ? m.body : finish(0xf1f1ea, 0.24), surface);
      break;
    case "bathroom_mirror":
      box(g, steel, w, h, d, 0, h / 2, 0, 11);
      mirror(g, w - 21, h - 21, 0, h / 2, z + 1);
      break;
    case "bath_vanity": {
      const top = h * 0.823;
      plinth(g, m.body, w, 73, d);
      box(g, m.body, w, top - 97, d - 20, 0, (top + 49) / 2, -10);
      drawers(g, m.facade, m.handles, w, 73, top - 24, z, 2);
      box(g, finish(0xf4f3ef), w, 24, d, 0, top - 12, 0, 6);
      basin(g, w * 0.747, d * 0.91, h - top, top, steel);
      break;
    }
    default:
      if (v === "ba-mirror") {
        box(g, m.body, w, h, d - 12, 0, h / 2, -6, 5);
        for (const s of [-1, 1]) {
          box(g, steel, w / 2 - 3, h - 6, 11, (s * w) / 4, h / 2, z - 6, 3);
          mirror(g, w / 2 - 12, h - 15, (s * w) / 4, h / 2, z + 1);
        }
      } else if (v === "ba-laundry") {
        const niche = washerNicheHeight(h);
        const washer = item.embeddedAppliance;
        if (washer?.type === "appliance_washer") {
          const unit = applianceModel(washer.type, washer.width, washer.height, washer.depth);
          unit.position.z = (d - washer.depth) / 2;
          g.add(unit);
        }
        for (const s of [-1, 1]) box(g, m.body, 20, niche, d, s * (w / 2 - 10), niche / 2, 0, 1);
        carcass(g, m.body, w, h - niche, d, 0, (h + niche) / 2, 0, m.back);
        box(g, m.body, w - 36, 20, d - 7, 0, niche + 211, 0);
        doors(g, m.facade, w, niche + 220, h, z, 2, { hardware: m.handles, gripY: niche + 371 });
      } else if (v === "ba-hamper") {
        plinth(g, m.body, w, 70, d);
        box(g, m.body, w, h - 70, d - 24, 0, h / 2 + 35, -12, 3);
        box(g, m.facade, w - 6, h - 87, 19, 0, h / 2 + 31, z - 11, 4);
        box(g, m.handles, w * 0.35, 23, 8, 0, h - 67, z, 4);
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 7; j++) {
            post(g, m.handles, 8, 4, (j - 3) * w * 0.098, h * 0.591 + i * 34, z, 8, 14).rotation.x = Math.PI / 2;
          }
      } else return null;
  }
  return g;
}

import { box, finish, pipe, post, rod } from "./ModelParts.js";

function cushion(g, mat, seam, w, h, d, x, y, z, tilt = 0) {
  const part = new THREE.Group();
  part.position.set(x, y, z);
  part.rotation.x = tilt;
  g.add(part);
  const r = Math.min(66, h * 0.4, w * 0.18, d * 0.18);
  box(part, mat, w, h, d, 0, 0, 0, r, h * 0.11);
  const points = [];
  for (const [a, b] of [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ]) {
    const u = a * (w / 2 - r),
      v = b * (d / 2 - r);
    const start = Math.atan2(b, a) - Math.PI / 4;
    for (let i = 0; i <= 4; i++) {
      const t = start + (i * Math.PI) / 8;
      points.push([u + r * Math.cos(t), h * 0.08, v + r * Math.sin(t)]);
    }
  }
  pipe(part, seam, 2.8, points, true);
}

function feet(g, w, d, h, inset) {
  const oak = finish(0x51392c);
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      post(g, oak, 34, h, i * (w / 2 - inset), h / 2, j * (d / 2 - inset), 23);
    }
}

export function sofa(item, m) {
  const { width: w, height: h, depth: d, sofaArms: arms } = item;
  const g = new THREE.Group(),
    cloth = m.facade,
    seam = finish(0x75695c);
  const leg = h * 0.115,
    deck = h * 0.31,
    pad = h * 0.16;
  const arm = Math.min(210, 0.16 * w),
    back = d * 0.23;
  const corner = arms?.corner || 0;
  const left = corner ? (corner < 0 ? back : 0) : arms?.left === false ? 0 : arm;
  const right = corner ? (corner > 0 ? back : 0) : arms?.right === false ? 0 : arm;
  const seats = arms ? (w > 1250 ? 2 : 1) : Math.max(2, Math.round(w / 730));
  const span = (w - left - right) / seats;
  feet(g, w, d, leg, 94);
  box(g, cloth, w - 6, deck - leg, d - 28, 0, (deck + leg) / 2, -3, 42);
  box(g, cloth, w - 8, h * 0.57, d * 0.13, 0, deck + h * 0.24, -0.43 * d, 45);
  for (const s of [-1, 1]) {
    const size = s < 0 ? left : right;
    if (!size) continue;
    const x = (s * (w - size)) / 2;
    if (corner) {
      box(g, cloth, d * 0.13, h * 0.57, d * 0.87, s * (w / 2 - d * 0.065), deck + h * 0.24, 0.065 * d, 44);
      const side = new THREE.Group();
      side.rotation.y = (-s * Math.PI) / 2;
      side.position.set(x - s * size * 0.29, h * 0.715, d * 0.07);
      g.add(side);
      cushion(side, cloth, seam, d * 0.82, d * 0.2, h * 0.54, 0, 0, 0, Math.PI / 2 - 0.14);
    } else {
      box(g, cloth, size - 5, h * 0.39, d * 0.85, x, h * 0.495, d * 0.062, 62, 10);
    }
  }
  for (let i = 0; i < seats; i++) {
    const x = -w / 2 + left + span * (i + 0.5);
    cushion(g, cloth, seam, span - 6, pad, d * 0.76, x, deck + pad * 0.48, d * 0.115);
    cushion(g, cloth, seam, span - 5, d * 0.21, h * 0.54, x, h * 0.714, -d * 0.235, Math.PI / 2 - 0.155);
  }
  return g;
}

export function bed(item, m) {
  const { width: w, height: h, depth: d } = item;
  const g = new THREE.Group(),
    seam = finish(0xa19788);
  const cotton = finish(0xfaf5e9, 0.92),
    duvet = finish(0x9ca9a8, 0.91);
  const leg = h * 0.085,
    base = h * 0.31,
    head = d * 0.065;
  feet(g, w, d, leg, 110);
  box(g, m.body, w, base - leg, d - head, 0, (leg + base) / 2, head / 2, 42);
  box(g, m.body, w, h - leg, head * 0.75, 0, (h + leg) / 2, (head * 0.75 - d) / 2, 45);
  const panels = w > 1300 ? 8 : 5;
  for (let i = 0; i < panels; i++) {
    box(
      g,
      m.facade,
      w / panels - 4,
      h - base - 12,
      72,
      ((i + 0.5) * w) / panels - w / 2,
      (base + h) / 2 - 6,
      head * 0.75 - d / 2,
      35,
    );
  }
  cushion(g, cotton, seam, w - 92, h * 0.18, d - head - 72, 0, base + h * 0.08, head / 2);
  const n = w >= 1300 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    cushion(
      g,
      cotton,
      seam,
      Math.min(740, w / n - 94),
      145,
      d * 0.214,
      (i + 0.5 - n / 2) * w * 0.46,
      h * 0.567,
      -d * 0.29,
      0.22,
    );
  }
  cushion(g, duvet, seam, w - 22, 107, d * 0.655, 0, base + h * 0.18 + 46, d * 0.157);
  box(g, cotton, w - 32, 46, d * 0.118, 0, base + h * 0.18 + 123, -d * 0.103, 22, 9);
  return g;
}

export function taskChair(item, m) {
  const { width: w, height: h, depth: d } = item;
  const g = new THREE.Group(),
    graphite = finish(0x242729, 0.42, 0.18),
    steel = finish(0x9ca5ac, 0.26, 0.7);
  const radius = Math.min(w, d) * 0.434;
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Group();
    spoke.rotation.y = (2 * Math.PI * i) / 5;
    g.add(spoke);
    rod(spoke, graphite, 18, [0, h * 0.14, 0], [radius, 78, 0]);
    post(spoke, graphite, 14, 54, radius, 66, 0);
    for (const s of [-1, 1]) {
      post(spoke, graphite, 33, 17, radius, 33, s * 13).rotation.x = Math.PI / 2;
      post(spoke, steel, 14, 3, radius, 33, s * 22).rotation.x = Math.PI / 2;
    }
  }
  post(g, graphite, 45, h * 0.21, 0, h * 0.21, 0);
  post(g, steel, 26, h * 0.14, 0, h * 0.375, 0);
  box(g, graphite, w * 0.72, 64, d * 0.72, 0, h * 0.41, 0, 29);
  cushion(g, m.facade, graphite, w * 0.8, 87, d * 0.77, 0, h * 0.47, d * 0.06);
  box(g, graphite, w * 0.71, h * 0.54, 75, 0, h * 0.72, -d * 0.385, 36).rotation.x = -0.105;
  cushion(g, m.facade, graphite, w * 0.68, 92, h * 0.46, 0, h * 0.757, -d * 0.306, Math.PI / 2 - 0.105);
  for (const s of [-1, 1]) {
    pipe(g, graphite, 16, [
      [s * w * 0.28, h * 0.4, 0],
      [s * w * 0.438, h * 0.41, 0],
      [s * w * 0.444, h * 0.605, 0],
    ]);
    box(g, graphite, w * 0.114, 39, d * 0.47, s * w * 0.444, h * 0.613, 0, 18);
  }
  return g;
}

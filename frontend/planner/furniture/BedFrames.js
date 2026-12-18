import { box, cushion, finish, mesh, pipe } from "./ModelParts.js";

// A cloth surface bends around the mattress. Carry the piping along the
// very same curve so it stays attached when the user resizes a bed.
function drape(g, w, d, top, loose) {
  const fall = Math.min(168, w * 0.096);
  const reach = w / 2 + fall;
  const radius = Math.min(66, w * 0.044);
  const bend = w / 2 + (loose ? 35 : 21) - radius;
  const edge = (u, v) => {
    const x = (u * 2 - 1) * reach;
    const over = Math.max(0, Math.abs(x) - bend);
    const angle = Math.min(Math.PI / 2, over / radius);
    const wave = Math.sin(v * 28 + u * 11) + 0.52 * Math.cos(v * 54 - u * 6);
    const r = radius + (loose ? 9 : 2) * wave;
    const drift = loose ? 0.034 * Math.sin(u * 7) + 0.012 * Math.sin(u * 21) : 0;
    return [
      over ? Math.sign(x) * (bend + r * Math.sin(angle)) : x,
      top + 108 + (loose ? 16 : 5) - radius + r * Math.cos(angle) - (over - angle * radius),
      d * ((loose ? 0.23 : 0.29) + drift - (v - 0.5) * (loose ? 0.317 : 0.157)),
    ];
  };
  const geometry = new THREE.PlaneGeometry(1, 1, 80, loose ? 42 : 12);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...edge(uv.getX(i), uv.getY(i)));
  geometry.computeVertexNormals();
  const wool = finish(loose ? 0xaa624b : 0x686f55, 0.94, 0, { side: THREE.DoubleSide });
  mesh(g, wool, geometry, 0, 0, 0);
  const thread = finish(loose ? 0xce8667 : 0xe0d5ae);
  for (const v of loose ? [0, 1] : [0.06, 0.12, 0.88, 0.94]) {
    const line = Array.from({ length: 61 }, (_, i) => edge(i / 60, v));
    pipe(g, thread, loose ? 6 : 3.5, line);
  }
}

function dressBed(g, w, d, base, mattress, loose) {
  const cotton = finish(0xfaf5eb, 0.96);
  const binding = finish(0xc8bcac, 0.92);
  const cover = finish(loose ? 0xd8d2cb : 0xe7d9be, 0.96);
  const top = base + mattress;
  cushion(g, cotton, binding, w, mattress, d * 0.88, 0, base + mattress * 0.47, d * 0.037);
  const count = w > 1240 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5 - count / 2) * w * 0.46;
    const span = Math.min(780, w / count - 65);
    if (loose) {
      cushion(g, cotton, binding, span, mattress * 0.94, d * 0.256, x, top + d * 0.112, -d * 0.312, 1.12);
      cushion(g, cover, binding, span * 0.86, mattress * 0.79, d * 0.184, x, top + d * 0.081, -d * 0.206, 1.02);
    } else {
      cushion(g, cotton, binding, span, mattress * 0.83, d * 0.202, x, top + mattress * 0.42, -d * 0.286, 0.19);
    }
  }
  cushion(g, cover, binding, w + 24, 104, d * (loose ? 0.597 : 0.663), 0, top + 44, d * (loose ? 0.185 : 0.152));
  box(g, cotton, w + 16, 51, d * 0.107, 0, top + 115, -d * (loose ? 0.058 : 0.117), 24, 10);
  if (loose) cushion(g, finish(0xb87558), binding, w * 0.42, 137, d * 0.127, 0, top + 218, -d * 0.108, 1.13);
  drape(g, w, d, top, loose);
}

export function kyoto({ width: w, depth: d, height: h }, m) {
  const g = new THREE.Group();
  const base = h * 0.248;
  const dark = finish(0x302725);
  const head = d * 0.065;
  // Recessed plinth, broad cantilevered platform and exposed end grain.
  box(g, dark, w * 0.745, base * 0.68, d * 0.776, 0, base * 0.34, 0, 12);
  box(g, m.body, w * 0.944, base * 0.186, d * 0.918, 0, base * 0.766, 0, 8);
  box(g, m.interior, w, base * 0.162, d, 0, base * 0.919, 0, 9);
  const z = (head - d) / 2;
  for (const sign of [-1, 1]) {
    box(g, m.body, w * 0.039, h - base, head, sign * w * 0.48, (h + base) / 2, z, 7);
  }
  box(g, m.body, w * 0.92, h * 0.065, head * 0.88, 0, h * 0.9675, z, 6);
  box(g, m.body, w * 0.92, h * 0.092, head * 0.74, 0, h * 0.39, z, 6);
  const count = Math.max(8, Math.min(32, Math.round(w / 91)));
  const step = w * 0.92 / count;
  for (let i = 0; i < count; i++) {
    box(g, m.facade, step * 0.59, h * 0.5, head * 0.39, (i + 0.5 - count / 2) * step, h * 0.685, z, 6);
  }
  dressBed(g, w * 0.82, d, base, h * 0.216, false);
  return g;
}

export function aurora({ width: w, depth: d, height: h }, m) {
  const g = new THREE.Group();
  const gold = finish(0xc6a06b, 0.32, 0.56);
  const plinth = finish(0x342d2a);
  const base = h * 0.235;
  const head = d * 0.088;
  box(g, plinth, w * 0.87, base * 0.23, d * 0.842, 0, base * 0.115, head / 2, 32);
  box(g, gold, w * 0.924, base * 0.056, d * 0.882, 0, base * 0.243, head / 2, 9);
  box(g, m.body, w, base * 0.748, d - head, 0, base * 0.626, head / 2, 82, 9);

  // Individually crowned upholstered panels form a scalloped arch.
  const step = w / 7;
  const z = (head - d) / 2;
  for (let i = -3; i <= 3; i++) {
    const x = i * step;
    const high = h * (1 - 0.024 * i * i) - 3.2;
    const radius = Math.min(step * 0.49, head * 0.55);
    const low = base * 0.21;
    const panel = box(g, m.facade, step - 3, high - low, head, x, (high + low) / 2, z, radius);
    // Fold the outside panels slightly forward to cradle the pillows.
    const inset = head * 0.025 * i * i;
    panel.position.z += inset;
    const trimZ = z + inset + head * 0.34;
    const outline = [[x - radius, base, trimZ], [x - radius, high - radius, trimZ]];
    for (let j = 1; j <= 10; j++) {
      const t = Math.PI * j / 10;
      outline.push([x - radius * Math.cos(t), high - radius + radius * Math.sin(t), trimZ]);
    }
    outline.push([x + radius, base, trimZ]);
    pipe(g, gold, 3.2, outline);
  }
  dressBed(g, w * 0.922, d, base, h * 0.149, true);
  return g;
}

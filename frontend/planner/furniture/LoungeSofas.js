import { box, cushion, finish, mesh, pipe, post } from "./ModelParts.js";

const tau = Math.PI * 2;
const soft = (value, exponent) => Math.sign(value) * Math.pow(Math.abs(value), exponent);

// A parametric skin keeps seams, depressions and the fabric weave on the same surface.
function skin(group, material, across, rows, point) {
  const geo = new THREE.PlaneGeometry(1, 1, across, rows);
  const { position, uv } = geo.attributes;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const [x, y, z, s, t, shade] = point(uv.getX(i), uv.getY(i));
    position.setXYZ(i, x, y, z);
    uv.setXY(i, s, t);
    if (shade != null) colors.push(shade, shade, shade);
  }
  if (colors.length) geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  mesh(group, material, geo, 0, 0, 0);
}

export function luna({ width: w, depth: d, height: h }, m) {
  const group = new THREE.Group();
  const rim = finish(0x463930, 0.45, 0.15);
  // A continuous seat with an inward curve along the front edge.
  function oval(mat, rx, rz, y, rise, offset) {
    skin(group, mat, 88, 24, (u, v) => {
      const theta = tau * u;
      const phi = Math.PI * (v - 0.5);
      const radius = soft(Math.cos(phi), 0.58);
      const x = rx * radius * soft(Math.sin(theta), 0.8);
      const z = offset + rz * radius * soft(Math.cos(theta), 0.8) + d * 0.15 * (x / rx) ** 2;
      return [x, y + rise * soft(Math.sin(phi), 0.58), z, u * 2.45, v * 0.55];
    });
  }
  oval(rim, w * 0.415, d * 0.38, h * 0.054, h * 0.054, d * 0.02);
  oval(m.body, w * 0.492, d * 0.48, h * 0.20, h * 0.13, 0);
  oval(m.facade, w * 0.448, d * 0.412, h * 0.417, h * 0.122, d * 0.081);

  // The back sweeps forward at both ends, falling gradually to elbow height.
  const path = (u, v) => {
    const a = (2 * u - 1) * 2.03;
    const edge = Math.abs(2 * u - 1);
    const cap = Math.sqrt(1 - Math.max(0, (edge - 0.88) / (1 - 0.88)) ** 2);
    const phi = tau * v;
    const radial = cap * soft(Math.cos(phi), 0.78);
    const x = w * (0.445 - 0.054 * radial) * Math.sin(a);
    const z = d * (0.025 - (0.395 - 0.126 * radial) * Math.cos(a));
    const top = 0.997 - 0.30 * edge ** 1.65;
    const y = h * (0.29 + (top - 0.29) * (1 + cap * soft(Math.sin(phi), 0.72)) / 2);
    return [x, y, z, u * 1.6, v * 1.52];
  };
  skin(group, m.body, 100, 34, path);
  const seam = finish(0x887567);
  pipe(group, seam, 2.4, Array.from({ length: 59 }, (_, i) => path(i / 58, 0.26).slice(0, 3)));
  for (const sign of [-1, 1]) {
    const pillow = new THREE.Group();
    group.add(pillow);
    pillow.position.set(sign * w * 0.285, h * 0.69, -d * 0.025);
    pillow.rotation.y = -sign * 0.58;
    pillow.rotation.z = sign * 0.14;
    const contrast = finish(sign === 1 ? 0xb47c55 : 0x7d8266, 0.94);
    cushion(pillow, contrast, seam, w * 0.182, d * 0.146, h * 0.436, 0, 0, 0, 1.19);
  }
  return group;
}

export function chester({ width: w, depth: d, height: h }, m) {
  const group = new THREE.Group();
  const leather = m.body;
  const wood = finish(0x41291d);
  const brass = finish(0xc59b61, 0.34, 0.64);
  const arm = Math.min(w * 0.14, h * 0.32);
  const inside = w - arm * 2;
  const front = 0.486 * d;
  const seam = finish(0x50342b);
  for (const sign of [-1, 1]) {
    const x = sign * (w - arm) / 2;
    for (const end of [-1, 1]) {
      const z = d * 0.388 * end;
      post(group, wood, 46, h * 0.136, x, h * 0.068, z, 28);
      post(group, brass, 34, h * 0.022, x, h * 0.012, z);
    }
    box(group, leather, arm * 0.86, h * 0.68, d * 0.958, x, h * 0.46, 0, arm * 0.22);
    const radius = arm / 2;
    const center = h - radius;
    post(group, leather, radius, d * 0.97, x, center, 0, radius, 48).rotation.x = Math.PI / 2;
    const edging = [];
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * (i / 20 * 1.38 - 0.19);
      const px = x + radius * 0.864 * Math.cos(a);
      const py = center + radius * 0.864 * Math.sin(a);
      edging.push([px, py, front]);
      if (i % 2 === 0) post(group, brass, 7, 7, px, py, front + 1, 7, 10).rotation.x = Math.PI / 2;
    }
    pipe(group, seam, 4, edging);
  }
  box(group, leather, w * 0.966, h * 0.22, d * 0.952, 0, h * 0.235, 0, 42);
  box(group, wood, w * 0.946, h * 0.034, d * 0.92, 0, h * 0.141, 0, 7);
  box(group, leather, inside + arm, h * 0.62, d * 0.152, 0, h * 0.646, -d * 0.421, 57);
  post(group, leather, h * 0.088, w - arm, 0, h * 0.912, -d * 0.397, h * 0.088, 36).rotation.z = Math.PI / 2;

  // Two crossing diagonal pleats. The deepest points carry covered buttons.
  const columns = Math.max(4, Math.min(12, Math.round(inside / 215)));
  const quilt = (u, v) => {
    const a = Math.abs(Math.sin(Math.PI * (u * columns + v * 2)));
    const b = Math.abs(Math.sin(Math.PI * (u * columns - v * 2)));
    const loft = Math.sqrt(a * b);
    const z = d * (-0.278 - 0.064 * v + 0.041 * loft - 0.018 * (1 - a) * (1 - b));
    return [(u - 0.5) * (inside + 16), h * (0.452 + v * 0.451), z, u * inside / w, v * 0.451, 0.33 + 0.67 * loft];
  };
  skin(group, m.facade, columns * 14, 40, quilt);
  for (let j = 1; j < 4; j++) {
    for (let i = 0; i < columns; i++) {
      const [x, y, z] = quilt((i + (j % 2) / 2) / columns, j / 4);
      post(group, leather, 13, 21, x, y, z + 11, 12, 12).rotation.x = Math.PI / 2;
    }
  }
  for (const sign of [-1, 1])
    cushion(group, leather, seam, inside / 2 - 7, h * 0.172, d * 0.774, sign * inside / 4, h * 0.432, d * 0.101);
  return group;
}

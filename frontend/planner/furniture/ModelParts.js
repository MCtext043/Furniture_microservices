// Millimetres, floor at y = 0, front at +Z. All geometry belongs to the
// returned group, including hardware, so picking and disposal stay local.
export function finish(color, roughness = 0.55, metalness = 0, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.45, ...extra });
}

export function mesh(parent, material, geometry, x, y, z) {
  const part = new THREE.Mesh(window.Texture3D.prepareGeometry(geometry, material), material);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

// Keep long faces flat and put subdivisions in the bevel. For upholstery
// the central grid also bulges outwards, like a filled and stitched cushion.
function roundedBox(w, h, d, radius, loft) {
  const count = loft ? 14 : radius > 8 ? 7 : 3;
  const geometry = new THREE.BoxGeometry(2, 2, 2, count, count, count);
  const { position, normal, uv } = geometry.attributes;
  const r = Math.min(radius, w * 0.49, h * 0.49, d * 0.49);
  const half = new THREE.Vector3(w, h, d).multiplyScalar(0.5);
  const core = half.clone().addScalar(-r);
  const v = new THREE.Vector3(),
    n = new THREE.Vector3();
  const edge = loft ? 1 - 4 / count : 1 / count;
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    for (const axis of ["x", "y", "z"]) {
      const t = Math.abs(v[axis]);
      n[axis] = Math.sign(v[axis]) * Math.max(0, t - edge);
      v[axis] = core[axis] * THREE.MathUtils.clamp(v[axis] / edge, -1, 1);
    }
    n.normalize();
    v.addScaledVector(n, r);
    if (loft) {
      const crown = (1 - (v.x / half.x) ** 2) * (1 - (v.z / half.z) ** 2);
      v.y += n.y * loft * crown;
    }
    position.setXYZ(i, v.x, v.y, v.z);
    const ax = normal.getX(i),
      ay = normal.getY(i),
      az = normal.getZ(i);
    uv.setXY(i, 0.5 + (ax ? (-ax * v.z) / d : ((az || 1) * v.x) / w), 0.5 + (ay ? (-ay * v.z) / d : v.y / h));
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  if (loft) geometry.computeVertexNormals();
  return geometry;
}

export function box(g, mat, w, h, d, x, y, z, radius = 0, loft = 0) {
  w = Math.max(1, w);
  h = Math.max(1, h);
  d = Math.max(1, d);
  const geo = radius ? roundedBox(w, h, d, radius, loft) : new THREE.BoxGeometry(w, h, d);
  // The material's repeat is set for the whole cabinet. Sample only the
  // corresponding part of it on each door, drawer and strip of trim.
  const panel = mat.userData.panelSize;
  if (panel && mat.userData.alignPanelGrain && !loft) {
    const { position, uv } = geo.attributes;
    // BoxGeometry emits two equally subdivided faces per axis. Use the
    // original projection even at a bevel where the normals turn.
    for (let i = 0; i < uv.count; i++) {
      const axis = Math.floor(3 * i / uv.count);
      const u = axis === 0 ? -(z + position.getZ(i)) : x + position.getX(i);
      const v = axis === 1 ? -(z + position.getZ(i)) : y + position.getY(i);
      uv.setXY(i, 0.5 + u / panel.width, v / panel.height);
    }
  }
  return mesh(g, mat, geo, x, y, z);
}

export function post(g, mat, radius, height, x, y, z, bottom = radius, sides = 24) {
  return mesh(g, mat, new THREE.CylinderGeometry(radius, bottom, height, sides), x, y, z);
}

export function rod(g, mat, radius, a, b) {
  const start = new THREE.Vector3(...a),
    end = new THREE.Vector3(...b);
  const mid = start.clone().lerp(end, 0.5);
  const part = post(g, mat, radius, start.distanceTo(end), mid.x, mid.y, mid.z, radius, 12);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
  return part;
}

export function pipe(g, mat, radius, points, closed = false) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    closed,
  );
  return mesh(g, mat, new THREE.TubeGeometry(curve, Math.max(18, points.length * 4), radius, 8, closed), 0, 0, 0);
}

export function ring(g, mat, r, tube, x, y, z, flat = false) {
  const part = mesh(g, mat, new THREE.TorusGeometry(r, tube, 10, 52), x, y, z);
  if (flat) part.rotation.x = Math.PI / 2;
  return part;
}

export function handle(g, mat, x, y, z, length, vertical = false) {
  box(g, mat, vertical ? 12 : length, vertical ? length : 12, 14, x, y, z + 29, 4);
  for (const side of [-1, 1]) {
    const delta = side * (length / 2 - 11);
    box(g, mat, 10, 10, 24, x + (vertical ? 0 : delta), y + (vertical ? delta : 0), z + 12, 2);
  }
}

export function plinth(g, mat, w, h, d, x = 0, z = 0) {
  box(g, mat, w - 24, h, d - 56, x, h / 2, z - 18, 2);
}

export function frame(g, mat, w, h, x, y, z, trim = 30, depth = 18) {
  for (const s of [-1, 1]) {
    box(g, mat, trim, h, depth, x + (s * (w - trim)) / 2, y, z, 2);
    box(g, mat, w - trim * 2, trim, depth, x, y + (s * (h - trim)) / 2, z, 2);
  }
}

// Each row can have its own split. Bounds are elevations, not centre points.
export function doors(g, mat, w, low, high, z, count, options = {}) {
  const { center = 0, grip = "side", gripY, hardware, milling = false, gripLength } = options;
  const step = w / count,
    height = high - low,
    y = (low + high) / 2;
  for (let i = 0; i < count; i++) {
    const x = center + (i + 0.5 - count / 2) * step;
    const gap = height < 400 ? 8 : 6;
    box(g, mat, step - 6, height - gap, 18, x, y, z - 9, 4);
    const framed = milling && step > 150 && height > 130;
    if (framed) frame(g, mat, step - 6, height - gap, x, y, z + 3, 43, 6);
    if (!hardware) continue;
    const vertical = grip === "side" || grip === "left";
    const hx = vertical ? x + (grip === "left" || i % 2 ? -1 : 1) * Math.max(0, step / 2 - 42) : x;
    const length = Math.min(gripLength ?? (vertical ? 240 : 176), (vertical ? height : step) * 0.46);
    handle(g, hardware, hx, gripY ?? y, z + (framed ? 6 : 0), length, vertical);
  }
}

export function drawers(g, mat, hardware, w, low, high, z, count, center = 0, milling = false) {
  const step = (high - low) / count;
  for (let i = 0; i < count; i++) {
    doors(g, mat, w, low + step * i, low + step * (i + 1), z, 1, { center, hardware, grip: "top", milling });
  }
}

export function carcass(g, mat, w, h, d, x, y, z, back = mat) {
  for (const side of [-1, 1]) {
    box(g, mat, 18, h, d, x + side * (w / 2 - 9), y, z, 1);
    box(g, mat, w - 36, 18, d, x, y + side * (h / 2 - 9), z, 1);
  }
  if (back) box(g, back, w - 36, h - 36, 6, x, y, z - d / 2 + 3);
}

export function cushion(g, mat, seam, w, h, d, x, y, z, tilt = 0) {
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

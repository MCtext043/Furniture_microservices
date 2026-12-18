import { box, finish, drawers, plinth, rod, post, ring } from "./ModelParts.js";
import { mirror } from "./Mirror.js";

export function tableModel(item, m) {
  const { width: w, depth: d, height: h, variant: v } = item;
  const g = new THREE.Group(),
    steel = finish(0x303132, 0.38, 0.55);
  const wood = m.facade, worktop = m.countertop,
    z = d / 2;
  if (v === "l-coffee") {
    box(g, worktop, w, 38, d, 0, h - 19, 0, 18);
    box(g, wood, w - 122, 21, d - 122, 0, h * 0.29, 0, 10);
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        rod(g, steel, 18, [i * (w / 2 - 36), 4, j * (z - 36)], [i * (w / 2 - 80), h - 38, j * (z - 80)]);
      }
  } else if (v === "l-console" || v === "b-vanity") {
    const vanity = v === "b-vanity",
      top = h,
      height = top * 0.23;
    box(g, worktop, w, 24, d, 0, top - 12, 0, 6);
    box(g, steel, w - 32, height, d - 40, 0, top - 24 - height / 2, -8, 3);
    for (const side of [-1, 1]) {
      drawers(g, wood, steel, w / 2 - 16, top - 24 - height, top - 24, z, 1, (side * (w - 32)) / 4);
      const x = side * (w / 2 - 42);
      for (const end of [-1, 1])
        box(g, steel, 25, top - 24 - height, 24, x, (top - 24 - height) / 2, end * (z - 38), 3);
      box(g, steel, 25, 22, d - 50, x, 11, 0, 3);
    }
    if (vanity) {
      const r = Math.min(w * 0.21, h * 0.28);
      ring(g, steel, r, 6, 0, top + r + 6, -z + 34);
      post(g, steel, r, 15, 0, top + r + 6, -z + 34, r, 64).rotation.x = Math.PI / 2;
      box(g, steel, 118, 20, 62, 0, top + 10, -z + 34, 8);
      const panel = mirror(g, 2 * r, 2 * r, 0, top + r + 6, -z + 43);
      panel.geometry.dispose();
      panel.geometry = new THREE.CircleGeometry(r - 4, 64);
    }
  } else if (v === "o-corner-desk") {
    // The inside bend is rounded so there is no seam where the two wings meet.
    const arm = Math.min(w * 0.41, d * 0.53);
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, z);
    shape.lineTo(w / 2, z);
    shape.lineTo(w / 2, -z);
    shape.lineTo(w / 2 - arm, -z);
    shape.lineTo(w / 2 - arm, z - arm - 120);
    shape.quadraticCurveTo(w / 2 - arm, z - arm, w / 2 - arm - 120, z - arm);
    shape.lineTo(-w / 2, z - arm);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 30, bevelSize: 2, bevelThickness: 2, bevelSegments: 2 });
    const { position, uv } = geo.attributes;
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / d + 0.5);
    geo.rotateX(-Math.PI / 2);
    const top = new THREE.Mesh(window.Texture3D.prepareGeometry(geo), worktop);
    top.position.y = h - 32;
    g.add(top);
    for (const [x, p] of [
      [-w / 2 + 57, -z + arm / 2],
      [w / 2 - 57, -z + arm / 2],
      [w / 2 - arm / 2, z - 57],
    ]) {
      const end = p > 0;
      box(g, wood, end ? arm - 46 : 28, h - 34, end ? 28 : arm - 46, x, (h - 34) / 2, p, 4);
    }
    box(g, wood, w - 146, h * 0.417, 20, 0, h * 0.68, -z + 57, 3);
  } else if (v === "o-desk-storage") {
    const base = w * 0.29;
    box(g, worktop, w, 32, d, 0, h - 16, 0, 5);
    const x = (w - base) / 2 - 36;
    plinth(g, steel, base, 58, d - 54, x);
    box(g, steel, base, h - 90, d - 70, x, (h + 26) / 2, -12, 4);
    drawers(g, wood, steel, base - 10, 58, h - 32, z - 25, 3, x);
    box(g, wood, 28, h - 32, d - 54, -w / 2 + 50, (h - 32) / 2, 0, 4);
    box(g, wood, w - base - 100, h * 0.45, 24, -base / 2, h * 0.67, -z + 68, 2);
  } else if (v === "o-meeting") {
    box(g, wood, w, 46, d, 0, h - 23, 0, 21);
    for (const s of [-1, 1]) {
      const x = s * w * 0.301;
      box(g, steel, 87, h - 68, d * 0.51, x, (h - 24) / 2, 0, 14);
      box(g, steel, 264, 22, d * 0.747, x, 11, 0, 9);
      box(g, steel, 211, 12, 84, w * 0.174 * s, h - 4, 0, 5);
    }
    box(g, steel, w * 0.605, 93, 115, 0, h - 93, 0, 4);
  } else return null;
  return g;
}

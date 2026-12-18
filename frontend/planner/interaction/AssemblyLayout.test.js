import test from "node:test";
import assert from "node:assert/strict";
import { HARD_FURNITURE_LIBRARY } from "../catalog/HardFurnitureCatalog.js";
import { assemblies, detachModule, kitchenRuns, moduleKind, moveAssembly, placeModule, sofaArms } from "./AssemblyLayout.js";
import { findCollisions } from "./CollisionController.js";
import { migrateScene, toLegacyObject } from "../persistence/migrations.js";
import { serializeScene } from "../persistence/SceneSerializer.js";

const room = { width: 6000, length: 5000, height: 2600 };
function moduleAt(variant, props = {}) {
  const part = HARD_FURNITURE_LIBRARY.find(item => item.variant === variant);
  assert.ok(part, variant);
  return { x: 3000, y: 0, z: 2500, rotationY: 0, ...part,
    section: part.category, countertopType: part.countertop, ...props };
}

function add(parts, variant) {
  const item = moduleAt(variant, { id: variant + parts.length });
  const result = placeModule(item, parts, room, parts.at(-1).id);
  assert.ok(result, variant);
  parts.push(result);
  return result;
}

test("both corner directions join a sink and perpendicular base, including after a rotated reload", () => {
  for (const sign of [-1, 1]) {
    const sink = moduleAt("k-sink");
    const parts = [sink];
    const corner = add(parts, sign === 1 ? "k-corner-base" : "k-corner-base-left");
    const drawers = add(parts, "k-base-drawers");
    assert.equal(corner.x, sink.x + sign * (sink.width + corner.width) / 2);
    assert.equal(corner.z - 450, sink.z - 280);
    assert.equal(drawers.rotationY, sign === 1 ? 90 : 270);
    assert.equal(drawers.x + sign * 280, corner.x + sign * 450);
    assert.equal(drawers.z - drawers.width / 2, corner.z + 450);
    assert.equal(kitchenRuns(parts).get(sink.id).length, 1);
    const group = assemblies(parts).get(drawers.id);
    assert.equal(group.length, 3);
    const moved = moveAssembly(group, { ...drawers, rotationY: 45, x: 900 }, parts, room);
    assert.ok(moved.every(part => !findCollisions(part, moved).length && part.y === 0));
    const saved = serializeScene({ roomConfig: room, objects: moved });
    const loaded = migrateScene(JSON.parse(JSON.stringify(saved))).placements.map(toLegacyObject);
    assert.equal(assemblies(loaded).get(corner.id).length, 3);
    assert.equal(assemblies(parts.filter(p => p !== corner)).get(sink.id).length, 1);
  }
});

test("dragging to the open return turns a straight base without pulling the corner along", () => {
  const parts = [moduleAt("k-sink")];
  const corner = add(parts, "k-corner-base");
  const loose = moduleAt("k-base-drawers", { z: 4250 });
  const target = { ...loose, x: corner.x + 150, z: corner.z + 810 };
  const [snapped] = moveAssembly([loose], target, [...parts, loose], room, true, true);
  assert.equal(snapped.rotationY, 90);
  assert.equal(assemblies([...parts, snapped]).get(loose.id).length, 3);
  assert.equal(placeModule(moduleAt("k-base-drawers", {depth: 610}), [corner], room), null);
});

test("a tall unit terminates the worktop without breaking the kitchen group", () => {
  const parts = [moduleAt("k-sink")];
  const tall = add(parts, "k-tall-pantry");
  add(parts, "k-base-drawers");
  assert.equal(assemblies(parts).get(tall.id).length, 3);
  assert.equal(kitchenRuns(parts).get(parts[0].id).length, 1);
  assert.ok(!kitchenRuns(parts).has(tall.id));
});

test("a wall row keeps backs flush across depths, clamps to ceiling and moves between walls", () => {
  const first = moduleAt("k-wall-hinged", { z: 170 });
  const parts = [first];
  const second = add(parts, "k-wall-open");
  assert.equal(second.z, second.depth / 2);
  assert.equal(second.y, first.y);
  const turned = moveAssembly(parts, { ...second, rotationY: 90, y: 2300 }, parts, room);
  for (const p of turned) {
    assert.equal(p.x + p.depth / 2, room.width);
    assert.equal(p.y, room.height - first.height);
  }
  assert.equal(assemblies(turned).get(first.id).length, 2);
  const loose = detachModule(second, parts, room);
  assert.equal(loose.z, second.z);
  assert.equal(assemblies([loose, first]).get(first.id).length, 1);
  const [back] = moveAssembly([loose], { ...loose, y: 1450 }, [first, loose], room);
  assert.equal(back.y, first.y);
  const obstacle = moduleAt("k-tall-pantry", { x: first.x, z: 280 });
  assert.equal(moveAssembly(parts, second, [...parts, obstacle], room), null);
});

test("only modular sofas dock, removing inner armrests and restoring them on detach", () => {
  for (const side of ["left","right"]) {
    const sofa = moduleAt("l-sofa-double");
    const parts = [sofa];
    add(parts, "l-sofa-corner-" + side);
    const seat = add(parts, "l-sofa-module");
    assert.equal(assemblies(parts).get(seat.id).length, 3);
    assert.equal(sofaArms(sofa, parts)[side], false);
    assert.equal(sofaArms(seat, parts)[side], true);
    assert.equal(sofaArms(sofa, [sofa])[side], true);
    assert.equal(moduleKind({ ...sofa, variant: "" }), null);
    assert.equal(placeModule({ ...seat, depth: 800 }, parts, room), null);
  }
});

test("wardrobes, shelving and workstations join only within their compatible families", () => {
  for (const [a,b] of [["w-single","w-double"],["w-open","w-sliding"],["l-bookcase","o-bookcase"],
    ["o-desk","o-pedestal"],["o-pedestal","o-desk"]]) {
    const first = moduleAt(a);
    const parts = [first];
    const second = add(parts, b);
    assert.equal(second.z + second.depth / 2, first.z + first.depth / 2);
    assert.equal(assemblies(parts).get(first.id).length, 2);
    const moved = moveAssembly(parts, { ...second, y: 1200, x: 1300 }, parts, room);
    assert.ok(moved.every(item => item.y === 0));
    assert.equal(assemblies(moved).get(first.id).length, 2);
  }
  for (const [a,b] of [["o-desk","o-file"],["w-single","w-open"],["o-pedestal","o-meeting"],
    ["o-desk","o-desk"],["l-sofa-module","w-single"],["l-bookcase","w-linen"],["k-sink","k-wall-hinged"]]) {
    assert.equal(placeModule(moduleAt(a), [moduleAt(b)], room, b), null);
  }
});

test("a fast group drag stops the entire row when the leading unit meets an obstacle", () => {
  const parts = [moduleAt("w-single", { x: 1200 })];
  const end = add(parts, "w-double");
  const obstacle = moduleAt("o-pedestal", { x: 3500 });
  const moved = moveAssembly(parts, { ...end, x: 5000 }, [...parts, obstacle], room, true, true);
  assert.equal(moved[1].x + end.width / 2, obstacle.x - obstacle.width / 2);
  assert.equal(assemblies(moved).get(end.id).length, 2);
});

test("a matching worktop ends where cabinet finishes change", () => {
  const left = moduleAt("k-base-hinged", { id: "a", countertopType: "matching", texture: "ash" });
  const right = { ...left, id: "b", x: left.x + left.width };
  assert.equal(kitchenRuns([left, right]).get(left.id).length, 2);
  right.texture = "walnut";
  assert.equal(kitchenRuns([left, right]).get(left.id).length, 1);
  left.countertopType = right.countertopType = "travertine";
  assert.equal(kitchenRuns([left, right]).get(left.id).length, 2);
});

test("freestanding lounge sofas keep both arms near modular sections", () => {
  for (const id of ["l-luna", "l-chester"]) {
    const sofa = moduleAt(id);
    assert.equal(moduleKind(sofa), null);
    assert.equal(sofaArms(sofa, [sofa, moduleAt("l-sofa-double")]), null);
  }
});

test("sofa and bed designs keep their geometry IDs and selected finishes on reload", () => {
  const objects = [
    moduleAt("l-luna", { texture: "leather_espresso" }),
    moduleAt("l-chester", { texture: "boucle" }),
    moduleAt("b-kyoto", { texture: "mdf_clay" }),
    moduleAt("b-aurora", { texture: "fabric_petrol" }),
  ];
  const payload = JSON.parse(JSON.stringify(serializeScene({ roomConfig: room, objects })));
  const loaded = migrateScene(payload).placements.map(toLegacyObject);
  const design = ({ type, section, variant, texture, width, depth, height }) =>
    [type, section, variant, texture, width, depth, height];
  assert.deepEqual(loaded.map(design), objects.map(design));
});

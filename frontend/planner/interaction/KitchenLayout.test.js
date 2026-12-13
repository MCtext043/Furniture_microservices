import test from "node:test";
import assert from "node:assert/strict";
import { detachModule, isKitchenBase, kitchenRuns, moveAssembly, placeModule } from "./AssemblyLayout.js";
import { findCollisions } from "./CollisionController.js";
import { serializeScene } from "../persistence/SceneSerializer.js";
import { migrateScene, toLegacyObject } from "../persistence/migrations.js";
import { quantitiesFromScene } from "../pricing/SpreadsheetPricing.js";

const room = { width: 4000, length: 3000, height: 2600 };
const sink = {
  id: "sink", section: "kitchen", type: "cabinet", variant: "k-sink", countertopType: "skif",
  width: 800, depth: 560, height: 850, x: 1500, y: 0, z: 1200, rotationY: 0,
};
const base = { ...sink, id: "base", variant: "k-base-drawers", drawers: 3, width: 600, x: 2200 };
const third = { ...base, id: "third", x: 2800 };

test("drag captures a small gap or overlap and aligns the fronts of unequal depths", () => {
  for (const gap of [-52, 70]) {
    const deep = { ...base, depth: 900, width: 900, variant: "k-base-deep" };
    const [result] = moveAssembly([deep], { ...deep, x: 2350 + gap, z: 1070 }, [sink, deep], room);
    assert.deepEqual([result.x, result.y, result.z], [2350, 0, 1030]);
    assert.equal(result.z + result.depth / 2, sink.z + sink.depth / 2);
    assert.equal(kitchenRuns([result, sink]).get("sink").length, 2);
  }
});

test("incompatible finishes, heights and orientations stay independent", () => {
  for (const changes of [{ height: 870 }, { rotationY: 180 }, { countertopType: "compact" }, { y: 850 }]) {
    assert.equal(kitchenRuns([sink, { ...base, ...changes }]).get("sink").length, 1);
  }
  for (const changes of [{ section: "living" }, { variant: "k-wall-hinged" }, { type: "wardrobe" },
    { variant: "k-island" }, { type: "appliance_oven" }, { modelAssetKey: "custom" }]) {
    assert.equal(isKitchenBase({ ...base, ...changes }), false);
  }
  const [outside] = moveAssembly([base], { ...base, x: 2301 }, [sink, base], room);
  assert.equal(outside.x, 2301);
});

test("a dragged base never lands on top of a neighbor or snaps into occupied space", () => {
  assert.equal(moveAssembly([base], { ...base, x: 1550 }, [sink, base], room), null);
  const obstacle = { ...base, id: "table", type: "table" };
  assert.equal(moveAssembly([base], base, [sink, base, obstacle], room), null);
  assert.equal(placeModule(base, [{ ...sink, x: 400, z: 280 }], { ...room, width: 800, length: 560 }), null);
});

test("adding uses a free end and respects rotation of the selected cabinet", () => {
  const wall = { ...sink, x: 3600 };
  assert.equal(placeModule(base, [wall], room, wall.id).x, 2900);
  const turned = { ...sink, rotationY: 90 };
  const joined = placeModule(base, [turned], room, turned.id);
  assert.equal(joined.rotationY, 90);
  assert.equal(joined.x, turned.x);
  assert.equal(Math.abs(joined.z - turned.z), 700);
});

test("a joined row moves rigidly at the wall and rotates around its selected member", () => {
  const objects = [base, third, sink];
  const run = kitchenRuns(objects).get(base.id);
  assert.deepEqual(run.map(part => part.id), ["sink", "base", "third"]);
  const moved = moveAssembly(run, { ...base, x: 3900 }, objects, room);
  assert.deepEqual(moved.map(part => part.x), [2400, 3100, 3700]);
  assert.equal(moveAssembly(run, base, objects, { ...room, width: 1900 }), null);
  for (const rotationY of [15, 45, 90, 180, 270, 345]) {
    const rotated = moveAssembly(run, { ...base, rotationY }, objects, room);
    assert.equal(kitchenRuns(rotated).get(base.id).length, 3);
    assert.ok(rotated.every(item => !findCollisions(item, rotated).length));
    assert.deepEqual([rotated[1].x, rotated[1].z], [base.x, base.z]);
  }
});

test("detaching a middle module splits the row and dragging back restores it", () => {
  const original = [sink, base, third];
  const loose = detachModule(base, original, room);
  const split = [sink, loose, third];
  assert.ok(split.every(part => kitchenRuns(split).get(part.id).length === 1));
  assert.equal(kitchenRuns([sink, third]).get(sink.id).length, 1);
  const [restored] = moveAssembly([loose], { ...loose, z: 1220 }, split, room);
  assert.deepEqual(restored, base);
  assert.equal(kitchenRuns([sink, restored, third]).get(base.id).length, 3);
});

test("the scene round trip preserves individual pricing and the rotated row", () => {
  const objects = moveAssembly([sink, base], { ...base, rotationY: 30 }, [sink, base], room);
  const saved = serializeScene({ roomConfig: room, objects });
  const loaded = migrateScene(JSON.parse(JSON.stringify(saved))).placements.map(toLegacyObject);
  assert.deepEqual(loaded.map(part => part.id), ["sink", "base"]);
  assert.equal(kitchenRuns(loaded).get(sink.id).length, 2);
  assert.equal(quantitiesFromScene(loaded).countertop, 1.4);
});

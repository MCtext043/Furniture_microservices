import test from "node:test";
import assert from "node:assert/strict";
import { HARD_FURNITURE_LIBRARY, isWallMounted } from "../catalog/HardFurnitureCatalog.js";
import { collisionTop, resolvePlanarPlacement } from "./CollisionController.js";
import { moveOnWall, onWall, placeOnWall } from "./WallPlacement.js";
import { migrateScene, toLegacyObject } from "../persistence/migrations.js";
import { serializeScene } from "../persistence/SceneSerializer.js";

const room = { width: 4000, length: 3000, height: 2600 };
const upper = {
  ...HARD_FURNITURE_LIBRARY.find(item => item.id === "k-wall-hinged"),
  section: "kitchen", x: 2000, z: 1500, rotationY: 0,
};
const base = { ...upper, variant: "k-base-hinged", id: "lower", y: 0, depth: 560, height: 850, z: 280 };

test("only catalog wall furniture and wall fixtures get free elevation", () => {
  for (const id of ["k-wall-corner", "k-wall-open", "l-wall-cabinet", "ba-mirror", "o-wall", "b-overbed"]) {
    assert.ok(isWallMounted(HARD_FURNITURE_LIBRARY.find(item => item.id === id)), id);
  }
  for (const type of ["bathroom_mirror", "appliance_hood", "bathroom_sink"]) assert.ok(isWallMounted({ type }));
  for (const type of ["sofa", "bed", "chair", "wardrobe", "table", "appliance_fridge"]) {
    assert.equal(isWallMounted({ ...upper, type }), false);
  }
  assert.equal(isWallMounted({ ...base, y: 900 }), false);
  assert.equal(onWall(base, room), null);
  assert.ok(isWallMounted({ ...upper, variant: "", y: 0 }));
});

test("cabinet starts at catalog height and moves in both directions above a countertop", () => {
  const mounted = placeOnWall(upper, [base], room);
  assert.deepEqual([mounted.x, mounted.y, mounted.z], [2000, 1400, 170]);
  const moved = moveOnWall({ ...mounted, x: 2250, y: 1100, z: 900 }, [base], room, true);
  assert.deepEqual([moved.x, moved.y, moved.z], [2250, 1100, 170]);
  assert.equal(moveOnWall({ ...moved, y: 700 }, [base], room), null);
  assert.equal(moveOnWall({ ...moved, y: 825 }, [base], room, true).y, 850);
  assert.equal(moveOnWall({ ...moved, y: 3000 }, [base], room).y, 1880);
  assert.equal(moveOnWall({ ...moved, x: -40, y: -50 }, [base], room).y, 0);
});

test("all four walls face into the room and stay attached after resize", () => {
  for (const [rotationY, x, z] of [[0, 400, 170], [90, 3830, 400], [180, 400, 2830], [270, 170, 400]]) {
    const mounted = onWall({ ...upper, rotationY, x: -100, z: -100 }, room);
    assert.deepEqual([mounted.x, mounted.z, mounted.y], [x, z, 1400]);
  }
  const right = onWall({ ...upper, rotationY: 90 }, room);
  assert.equal(onWall(right, { ...room, width: 3200 }).x, 3030);
  assert.equal(onWall({ ...right, width: 3200 }, room), null);
  assert.equal(onWall({ ...upper, height: 2800 }, room), null);
});

test("additional cabinets use an open space at the same elevation, without overlapping", () => {
  const mounted = onWall(upper, room);
  const next = placeOnWall({ ...upper, id: "second" }, [mounted], room);
  assert.equal(next.y, mounted.y);
  assert.equal(Math.abs(next.x - mounted.x), upper.width);
  assert.equal(moveOnWall({ ...next, x: mounted.x }, [mounted], room), null);
  const blocked = { ...base, width: room.width, height: room.height };
  assert.equal(placeOnWall(upper, [blocked], room), null);
});

test("the mixer blocks a low cabinet above the sink but not beside it", () => {
  const sink = { ...base, variant: "k-sink" };
  const low = { ...upper, y: 950 };
  assert.equal(moveOnWall(low, [sink], room), null);
  assert.equal(moveOnWall({ ...low, x: 2550 }, [sink], room).y, 950);
  assert.equal(moveOnWall({ ...low, y: 1120 }, [sink], room, true).y, 1140);
});

test("floor items can move under a wall unit, but cannot intersect it or land on top", () => {
  const cabinet = onWall(upper, room);
  assert.equal(resolvePlanarPlacement(base, [cabinet], room).y, 0);
  assert.equal(resolvePlanarPlacement({ ...base, height: 1600 }, [cabinet], room), null);
  const load = { ...base, id: "load", height: 180 };
  assert.equal(resolvePlanarPlacement(load, [base, cabinet], room), null);
});

test("wall, offset and custom height survive scene serialization", () => {
  const item = onWall({ ...upper, rotationY: 270, z: 975, y: 1712 }, room);
  const payload = serializeScene({ roomConfig: room, objects: [item] });
  const restored = toLegacyObject(migrateScene(payload).placements[0]);
  assert.ok(isWallMounted(restored));
  assert.deepEqual([restored.x, restored.y, restored.z, restored.rotationY], [170, 1712, 975, 270]);
});

test("the corner sink and its mixer are inside the rear arm, clear of the door cutout", () => {
  const corner = { ...base, variant: "k-special-sink-corner", width: 900, depth: 900, x: 2000, z: 450 };
  const above = { ...upper, width: 100, x: 2170, z: 170 };
  assert.equal(collisionTop(corner, above), 1140);
  assert.equal(collisionTop(corner, { ...above, x: 1890 }), 855);
  assert.equal(moveOnWall({ ...above, y: 920 }, [corner], room), null);
});

test("mirrors and fitted taps count towards the clearance for overhead furniture", () => {
  for (const [variant, height] of [["w-dressing-table", 900], ["b-vanity", 760]]) {
    const table = { ...base, variant, height, section: "wardrobe" };
    assert.equal(moveOnWall({ ...upper, y: 1000 }, [table], room), null);
    assert.ok(moveOnWall({ ...upper, y: 1550 }, [table], room));
    assert.equal(resolvePlanarPlacement(table, [], { ...room, height: 1000 }), null);
  }
  const sink = { ...upper, type: "bathroom_sink", variant: "", depth: 480, height: 180, y: 2600 };
  const clamped = onWall(sink, room);
  assert.equal(collisionTop(clamped, null), room.height);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  dragOnFloor, findFreeFloorPlacement, intersectsOriented, resolvePlanarPlacement, restoreFloorPlacements,
} from "./CollisionController.js";

const room = { width: 6000, length: 5000, height: 2800 };
const sofa = { id: "sofa", type: "sofa", width: 2200, height: 900, depth: 900, x: 1600, y: 0, z: 2400 };
const cabinet = { id: "cabinet", type: "cabinet", width: 900, height: 900, depth: 500, x: 3550, y: 0, z: 2400 };

test("even one millimetre of overlap cannot lift a floor item", () => {
  for (const type of ["sofa", "armchair", "bed", "wardrobe", "cabinet", "chair", "table", "shelf", "appliance_washer"]) {
    const item = { ...sofa, type, y: cabinet.height };
    assert.equal(resolvePlanarPlacement({ ...item, x: 2000 }, [cabinet], room).y, 0);
    assert.equal(resolvePlanarPlacement({ ...item, x: 2001 }, [cabinet], room), null);
    assert.equal(resolvePlanarPlacement({ ...item, x: 3550 }, [cabinet], room), null);
  }
});

test("a fast drag stops at the near face and can slide along it or back away", () => {
  const narrow = { ...cabinet, x: 3000, width: 100 };
  const target = { ...sofa, x: 4700, z: 2550 };
  assert.equal(intersectsOriented(target, narrow), false);
  const stopped = dragOnFloor(sofa, target, [sofa, narrow], room);
  assert.deepEqual(stopped, { ...sofa, x: 1850, z: 2550 });
  assert.deepEqual(dragOnFloor(stopped, sofa, [stopped, narrow], room), sofa);
});

test("rotated obstacles and overhead clearance use actual footprints and heights", () => {
  const angled = { ...cabinet, rotationY: 45 };
  const result = dragOnFloor(sofa, { ...sofa, x: cabinet.x }, [angled], room);
  assert.equal(result.y, 0);
  assert.equal(intersectsOriented(result, angled), false);
  assert.ok(result.x > sofa.x && result.x < cabinet.x);
  const wall = { ...cabinet, variant: "k-wall-hinged", y: 1400 };
  const target = { ...sofa, x: cabinet.x };
  assert.deepEqual(dragOnFloor(sofa, target, [wall], room), target);
});

test("adding and duplicating find a free position without changing the existing item", () => {
  const copy = { ...sofa, id: "copy", x: 1700, z: 2500 };
  const result = findFreeFloorPlacement(copy, [sofa, cabinet], room);
  assert.equal(result.y, 0);
  assert.equal(result.z, 3300);
  assert.equal(intersectsOriented(result, sofa), false);
  const full = { ...cabinet, width: room.width, depth: room.length, x: 3000, z: 2500 };
  assert.equal(findFreeFloorPlacement(copy, [full], room), null);
});

test("loading an old suspended sofa finds a free spot and leaves mounted cabinets alone", () => {
  const lifted = { ...sofa, x: 2150, y: cabinet.height };
  const wall = { ...cabinet, id: "wall", variant: "k-wall-hinged", y: 1400 };
  const items = [lifted, cabinet, wall];
  assert.deepEqual(restoreFloorPlacements(items, room), { moved: 1, unplaced: 0 });
  assert.deepEqual(lifted, { ...sofa, x: 2000 });
  assert.equal(wall.y, 1400);
  assert.deepEqual(restoreFloorPlacements(items, room), { moved: 0, unplaced: 0 });
});

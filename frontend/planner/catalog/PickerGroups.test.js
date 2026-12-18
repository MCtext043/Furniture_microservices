import test from "node:test";
import assert from "node:assert/strict";
import { HARD_FURNITURE_LIBRARY } from "./HardFurnitureCatalog.js";
import { kitchenGroups, pickerGroup } from "./PickerGroups.js";

test("kitchen filters distinguish real appliances from housings and prioritize corners", () => {
  for (const [variant, type, group] of [
    ["k-base-hinged", "cabinet", "Нижние"],
    ["k-wall-open", "shelf", "Верхние"],
    ["k-wall-corner-900", "cabinet", "Угловые"],
    ["k-special-corner-drawer", "cabinet", "Угловые"],
    ["k-tall-pullout", "cabinet", "Пеналы"],
    ["k-tall-oven", "wardrobe", "Пеналы"],
    ["k-peninsula", "cabinet", "Острова"],
    ["k-special-island-seating", "cabinet", "Острова"],
    ["", "wardrobe", "Пеналы"],
    ["", "appliance_oven", "Техника"],
  ]) assert.equal(pickerGroup({ section: "kitchen", type, variant }), group, variant || type);
});

test("every library item has a category and all kitchen families are reachable", () => {
  const groups = new Set();
  for (const item of HARD_FURNITURE_LIBRARY) {
    const group = pickerGroup({ ...item, section: item.category });
    assert.ok(group, item.variant);
    if (item.category === "kitchen") groups.add(group);
  }
  // Standalone appliances live in the static picker, outside the parametric library.
  assert.deepEqual(groups, new Set(kitchenGroups.filter(name => name !== "Техника")));
});

test("category names and corner shapes stay local to the selected room", () => {
  assert.equal(pickerGroup({ section: "office", type: "table", variant: "o-corner-desk" }), "Столы");
  assert.equal(pickerGroup({ section: "wardrobe", type: "wardrobe_corner", variant: "w-corner" }), "Шкафы");
  assert.equal(pickerGroup({ section: "bathroom", type: "appliance_washer" }), "Техника");
  assert.equal(pickerGroup({ section: "living", type: "sofa", variant: "l-sofa-corner-right" }), "Диваны");
});

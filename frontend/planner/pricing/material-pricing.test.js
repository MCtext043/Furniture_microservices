import test from "node:test";
import assert from "node:assert/strict";
import { FurnitureRegistry } from "../furniture/FurnitureRegistry.js";
import { registerKitchenDefinitions } from "../furniture/definitions/kitchen.js";
import { registerWardrobeDefinition } from "../furniture/definitions/wardrobe.js";
import { estimateSpreadsheetPrices, quantitiesFromScene } from "./SpreadsheetPricing.js";
import { boardPartsFromBom, estimateMaterialCosts } from "./MaterialPricing.js";

const registry = new FurnitureRegistry();
registerKitchenDefinitions(registry);
const production = registry.get("kitchen.base_cabinet").buildBom({ configuration: {
  width: 600, depth: 560, height: 850, shelfCount: 1, drawerCount: 0, doorCount: 1, plinthHeight: 100,
} });
const parts = production.parts.map((part) => ({
  name: part.id, role: part.role, width: part.dimensions.width, height: part.dimensions.height,
  quantity: part.quantity || 1, edgeBanding: part.edgeBanding,
}));

test("finished facades are not charged again as LDSP or its edge banding", () => {
  const board = boardPartsFromBom({ parts });
  assert.equal(board.length, parts.length - 1);
  const cost = estimateMaterialCosts({ parts });
  assert.equal(cost.boardAreaM2, 1.574328);
  assert.ok(Math.abs(cost.edgeMeters - 3.376) < 1e-9);
  assert.equal(cost.procurementCost, 5646);
});

test("cutting quote counts only board sheets and retains real front edges", () => {
  const cost = estimateMaterialCosts({ parts, cutting: { total_sheets: 2, sheet_width: 2800, sheet_height: 2070 } });
  assert.equal(cost.sheets, 2);
  assert.equal(cost.materialCost, 37094);
  assert.equal(cost.edgeCost, 608);
  assert.equal(cost.procurementCost, 37702);
});

test("untagged or unbanded parts add no invented edge cost", () => {
  const cost = estimateMaterialCosts({ parts: [{ name: "Опора", width: 500, height: 500, quantity: 1, edgeBanding: {} }] });
  assert.equal(cost.edgeMeters, 0);
  assert.equal(cost.procurementCost, 800);
});

test("a 1200×700×2100 wardrobe stays below the reported 150000 rubles after removing duplicate facade charges", () => {
  registerWardrobeDefinition(registry);
  const configuration = { width: 1200, depth: 700, height: 2100, bodyThickness: 18, doorCount: 2, doorMode: "hinged", sections: [] };
  const bom = registry.get("wardrobe.system").buildBom({ configuration });
  const wardrobeParts = bom.parts.map((part) => ({
    name: part.id, role: part.role, width: part.dimensions.width, height: part.dimensions.height,
    quantity: part.quantity || 1, edgeBanding: part.edgeBanding,
  }));
  const cost = estimateMaterialCosts({ parts: wardrobeParts, cutting: { total_sheets: 2, sheet_width: 2800, sheet_height: 2070 } });
  const quantities = quantitiesFromScene([{ type: "wardrobe.system", ...configuration }], { parts: wardrobeParts });
  const prices = estimateSpreadsheetPrices({ procurementCost: cost.procurementCost, quantities });
  assert.equal(cost.procurementCost, 38829);
  assert.equal(prices.find((row) => row.key === "comfort").price, 106591);
  assert.ok(prices.every((row) => row.price < 150000));
});

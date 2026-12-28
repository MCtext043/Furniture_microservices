import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SPREADSHEET_PRICING, explainSpreadsheetPrice, estimateSpreadsheetPrices } from "./SpreadsheetPricing.js";

const photoQuantities = { facade1M2: 8.8, facade2M2: 2.5, facade3M2: 0, hinges: 40, guides: 5, countertop: 1, backsplash: 1 };

test("explains every term of the price shown in the supplied spreadsheet photo", () => {
  const report = explainSpreadsheetPrice({ procurementCost: 54190, quantities: photoQuantities, tierKey: "standard" });
  assert.deepEqual(report.lines.map((line) => line.total), [10560, 3000, 0, 2000, 2500, 4000, 4000]);
  assert.equal(report.assemblyCost, 26060);
  assert.equal(report.primeCost, 80250);
  assert.equal(report.coefficient, 2);
  assert.equal(report.markedUpCost, 160500);
  assert.equal(report.beforeTax, 164500);
  assert.equal(report.taxCoefficient, 1);
  assert.equal(report.price, 164500);
  assert.equal(report.price, estimateSpreadsheetPrices({ procurementCost: 54190, quantities: photoQuantities })[0].price);
});

test("uses the saved tier prices and coefficients, including the final 1.02 factor", () => {
  const config = structuredClone(DEFAULT_SPREADSHEET_PRICING);
  config.packaging = 1200;
  config.delivery = 3500;
  config.tiers[1].prices.hinges = 60;
  const report = explainSpreadsheetPrice({ procurementCost: 10000, quantities: { hinges: 2 }, config, tierKey: "comfort" });
  assert.equal(report.lines.find((line) => line.key === "hinges").total, 120);
  assert.equal(report.primeCost, 10120);
  assert.equal(report.beforeTax, 24940);
  assert.equal(report.taxCoefficient, 1.02);
  assert.equal(report.price, 25438.8);
  assert.equal(report.price, estimateSpreadsheetPrices({ procurementCost: 10000, quantities: { hinges: 2 }, config })[1].price);
});

test("does not invent missing quantities or a missing tier", () => {
  const report = explainSpreadsheetPrice({ procurementCost: 1000, quantities: {}, tierKey: "luxury" });
  assert.equal(report.lines.length, 7);
  assert.ok(report.lines.every((line) => line.quantity === 0 && line.total === 0));
  assert.equal(report.assemblyCost, 0);
  assert.throws(() => explainSpreadsheetPrice({ tierKey: "unknown" }), /комплектац/i);
});

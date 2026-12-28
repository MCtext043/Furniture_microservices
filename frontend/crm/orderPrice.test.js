import test from "node:test";
import assert from "node:assert/strict";
import { selectedOrderPrice } from "./orderPrice.js";

test("manual order price takes precedence, including zero", () => {
  assert.equal(selectedOrderPrice({ price_admin: 85000, selected_tier: "comfort", price_comfort: 106591 }), 85000);
  assert.equal(selectedOrderPrice({ price_admin: 0, price_standard: 100 }), 0);
});
test("clearing manual price restores the automatic calculation", () => {
  assert.equal(selectedOrderPrice({ price_admin: null, selected_tier: "comfort", price_comfort: 106591 }), 106591);
});

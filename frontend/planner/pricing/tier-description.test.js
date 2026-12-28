import test from "node:test";
import assert from "node:assert/strict";
import { tierDescription } from "./TierDescription.js";

test("saved description and bullet points replace defaults, including empty text", () => {
  assert.deepEqual(tierDescription({ description: "Моя комплектация", specs: ["Другие петли"] }, { description: "Старое", specs: ["Blum"] }), { description: "Моя комплектация", specs: ["Другие петли"] });
  assert.deepEqual(tierDescription({ description: "", specs: [] }), { description: "", specs: [] });
});

test("old settings retain the existing card descriptions", () => {
  assert.deepEqual(tierDescription({}, { description: "Премиум", specs: ["ABS"] }), { description: "Премиум", specs: ["ABS"] });
});

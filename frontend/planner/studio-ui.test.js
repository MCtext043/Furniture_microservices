import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("studio offers 3D without a top-view action", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes('data-studio-action="perspective"'));
  assert.ok(!html.includes('data-studio-action="top"'));
});

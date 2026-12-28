import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canEnterStaffPanel } from "./staffAccess.js";

test("CRM-only, assembler and calendar staff can enter without catalog or cutting access", () => {
  for (const roles of [["admin", "crm:orders:write"], ["admin", "calendar:read", "crm:assembler_price:read", "assets:write"], ["admin", "calendar:read"], ["admin"]]) {
    assert.equal(canEnterStaffPanel(roles), true);
    assert.ok(!roles.includes("catalog:write") && !roles.includes("cutting:run"));
  }
});

test("customers cannot enter and privileged staff still can", () => {
  for (const roles of [[], ["user"], ["catalog:write"]]) assert.equal(canEnterStaffPanel(roles), false);
  for (const roles of [["superadmin"], ["*"]]) assert.equal(canEnterStaffPanel(roles), true);
});

test("login and panel boot use the same access policy", () => {
  const source = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const login = source.slice(source.indexOf("async function loginCustomer()"), source.indexOf("async function registerCustomer()"));
  assert.match(login, /APP_MODE === "admin" && !canAccessAdminPanel\(\)/);
  assert.match(source, /return canEnterStaffPanel\(state.roles\)/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { staffSections, applyStaffSections } from "./staffAccess.js";

test("each staff permission exposes only its section", () => {
  for (const [permission, section] of [["catalog:write", "catalog-admin"], ["planner:write", "planner"], ["cutting:run", "cutting"], ["calendar:read", "calendar"], ["crm:orders:status", "crm"]]) {
    const visible = staffSections(["admin", permission]);
    assert.ok(visible.includes(section));
    assert.ok(!visible.includes("staff-admin"));
    assert.ok(!visible.includes(section === "planner" ? "crm" : "planner"));
  }
  assert.deepEqual(staffSections(["admin"]), []);
  assert.deepEqual(staffSections(["user"]), []);
});

test("assembler sees calendar and order files, superadmin sees everything", () => {
  assert.deepEqual(staffSections(["admin", "calendar:read", "crm:assembler_price:read", "assets:write"]), ["calendar", "crm"]);
  assert.equal(staffSections(["superadmin"]).length, 8);
});

test("switching accounts hides forbidden sections and matching menu links", () => {
  const sections = ["calendar", "crm", "planner", "staff-admin"].map((id) => ({ id, hidden: false, classList: { toggle(_name, hidden) { sections.find((item) => item.id === id).hidden = hidden; } } }));
  const links = sections.map((section) => ({ getAttribute: () => `#${section.id}`, closest: () => section }));
  const document = { querySelectorAll: (selector) => selector.startsWith("#adminContent") ? sections : links };
  applyStaffSections(document, ["superadmin"]);
  applyStaffSections(document, ["admin", "calendar:read"]);
  assert.deepEqual(sections.filter((section) => !section.hidden).map((section) => section.id), ["calendar"]);
});

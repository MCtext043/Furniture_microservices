export function canEnterStaffPanel(roles = []) {
  return roles.some((role) => ["admin", "superadmin", "*"].includes(role));
}

export function staffSections(roles = []) {
  if (!canEnterStaffPanel(roles)) return [];
  const permissions = {
    "delivery-admin": ["catalog:write"],
    "pricing-admin": [],
    "catalog-admin": ["catalog:write"],
    calendar: ["calendar:read"],
    crm: ["crm:orders:write", "crm:orders:status", "crm:orders:delete", "crm:dicts:write", "assets:write", "crm:assembler_price:read"],
    cutting: ["cutting:run"],
    planner: ["planner:write"],
    "staff-admin": [],
  };
  return Object.keys(permissions).filter((section) => roles.some((role) => ["superadmin", "*", ...permissions[section]].includes(role)));
}

export function applyStaffSections(document, roles) {
  const visible = staffSections(roles);
  document.getElementById?.("adminNoSections")?.classList.toggle("d-none", !canEnterStaffPanel(roles) || visible.length > 0);
  for (const section of document.querySelectorAll("#adminContent main > section")) {
    section.classList.toggle("d-none", !visible.includes(section.id));
  }
  for (const link of document.querySelectorAll('#nav a[href^="#"]')) {
    link.closest("li")?.classList.toggle("d-none", !visible.includes(link.getAttribute("href").slice(1)));
  }
  return visible;
}

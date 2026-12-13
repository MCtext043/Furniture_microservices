import { cornerSide } from "../catalog/HardFurnitureCatalog.js";

export const EMBEDDABLE_APPLIANCES = new Set([
  "appliance_oven", "appliance_microwave", "appliance_dishwasher",
  "appliance_fridge", "appliance_hood_builtin", "appliance_washer",
]);

export function washerNicheHeight(height) {
  return Math.min(height * .59, 910);
}

export function canEmbedAppliance(appliance, host) {
  if (!EMBEDDABLE_APPLIANCES.has(appliance?.type) || !host || host.embeddedAppliance) return false;
  if (appliance.type === "appliance_washer") {
    return host.section === "bathroom" && host.variant === "ba-laundry" && host.type === "wardrobe" &&
      appliance.width <= host.width - 50 && appliance.height <= washerNicheHeight(host.height) - 10 &&
      appliance.depth <= host.depth;
  }
  if (!['cabinet', 'wardrobe'].includes(host.type) || host.section !== 'kitchen') return false;
  if (host.variant?.includes("sink") || cornerSide(host)) return false;
  const tall = host.type === 'wardrobe' || Number(host.height) >= 1500;
  if (appliance.type === 'appliance_fridge' && !tall) return false;
  if (appliance.type === 'appliance_dishwasher' && tall) return false;
  if (appliance.type === 'appliance_hood_builtin' && (tall || Number(host.depth) > 400)) return false;
  const heightAllowance = appliance.type === 'appliance_dishwasher' ? 15 : tall ? 80 : 35;
  return Number(appliance.width) <= Number(host.width) + 10 &&
    Number(appliance.depth) <= Number(host.depth) + 60 &&
    Number(appliance.height) <= Number(host.height) - heightAllowance;
}

export function findEmbeddableHost(appliance, hosts) {
  return (hosts || []).filter((host) => canEmbedAppliance(appliance, host)).find((host) => {
    const radians = (Number(host.rotationY) || 0) * Math.PI / 180;
    const dx = Number(appliance.x) - Number(host.x);
    const dz = Number(appliance.z) - Number(host.z);
    const localX = dx * Math.cos(radians) + dz * Math.sin(radians);
    const localZ = -dx * Math.sin(radians) + dz * Math.cos(radians);
    return Math.abs(localX) <= Number(host.width) / 2 && Math.abs(localZ) <= Number(host.depth) / 2;
  }) || null;
}

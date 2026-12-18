import { sofa, bed, taskChair } from "./Upholstery.js";
import { applianceModel } from "./ApplianceModels.js";
import { storageModel } from "./StorageModels.js";
import { kitchenUnit } from "./KitchenUnits.js";
import { tableModel } from "./TableModels.js";
import { bathroomModel } from "./BathroomModels.js";

// Both the editor and its thumbnails pass the normalized catalog item here.
// Legacy scenes lacking a variant retain their original category semantics.
export function buildCatalogModel(item, w, h, d, materials) {
  let group;
  if (item.type.startsWith("appliance_")) group = applianceModel(item.type, w, h, d);
  else if (item.type === "sofa") group = sofa(item, materials);
  else if (item.type === "bed") group = bed(item, materials);
  else if (item.type === "chair" && item.section === "office") group = taskChair(item, materials);
  else if (item.type === "table") group = tableModel(item, materials);
  else {
    if (item.section === "bathroom") group = bathroomModel(item, materials);
    if (item.section === "kitchen") group = kitchenUnit(item, materials);
    // The first demo stored Chef as an unclassified freestanding cabinet.
    if (!item.variant && item.type === "cabinet" && item.name === "Остров Chef")
      group = kitchenUnit({ ...item, variant: "k-island", drawers: 6 }, materials);
    if (!group && !item.embeddedAppliance) group = storageModel(item, materials);
  }
  if (!group) return window.Texture3D.buildFurnitureGroup(item, w, h, d, materials);
  group.userData.furnitureVariant = item.variant || item.type;
  return group;
}

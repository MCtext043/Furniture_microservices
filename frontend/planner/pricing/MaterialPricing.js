const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const FINISHED_ROLES = new Set(["facade", "countertop", "backsplash"]);

export function boardPartsFromBom(bom = { parts: [] }) {
  return (bom.parts || []).filter((part) => !FINISHED_ROLES.has(String(part.role || "").toLowerCase()));
}

function bandedMeters(part) {
  const bands = part.edgeBanding || {};
  const width = positive(part.width);
  const height = positive(part.height);
  const count = positive(part.quantity);
  return count * (
    (positive(bands.front) ? width : 0) +
    (positive(bands.back) ? width : 0) +
    (positive(bands.left) ? height : 0) +
    (positive(bands.right) ? height : 0)
  ) / 1000;
}

export function estimateMaterialCosts({ parts = [], cutting = null, sheetWidth = 2800, sheetHeight = 2070, boardPricePerM2 = 3200, edgePricePerM = 180 } = {}) {
  const board = boardPartsFromBom({ parts });
  const boardAreaM2 = board.reduce((sum, part) => sum + positive(part.width) * positive(part.height) * positive(part.quantity) * (positive(part.cost_multiplier) || 1) / 1_000_000, 0);
  const edgeMeters = board.reduce((sum, part) => sum + bandedMeters(part), 0);
  const sheets = positive(cutting?.total_sheets);
  const width = positive(cutting?.sheet_width) || positive(sheetWidth);
  const height = positive(cutting?.sheet_height) || positive(sheetHeight);
  const material = (sheets ? sheets * width * height / 1_000_000 : boardAreaM2) * positive(boardPricePerM2);
  const edge = edgeMeters * positive(edgePricePerM);
  return {
    boardAreaM2, edgeMeters, sheets, fromCutting: sheets > 0,
    materialCost: Math.round(material), edgeCost: Math.round(edge), procurementCost: Math.round(material + edge),
  };
}

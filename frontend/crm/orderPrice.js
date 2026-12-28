export function selectedOrderPrice(order) {
  return order.price_admin ?? order[`price_${order.selected_tier || "standard"}`];
}

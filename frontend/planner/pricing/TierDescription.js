export function tierDescription(tier = {}, fallback = {}) {
  return { description: tier.description ?? fallback.description ?? "", specs: tier.specs ?? fallback.specs ?? [] };
}

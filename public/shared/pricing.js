// Price and profit rules, used by both the screen and the server so they can't disagree. Money is in cents.
export const DEFAULT_FEES = { listing: 20, transactionPct: 6.5, processingPct: 3, processingFixed: 25, adsPct: 0 };
export const DEFAULT_RULE = { mode: 'profit', profit: 700, markup: 100, ending: 99 };

const clamp = (v, lo, hi, dflt) => (Number.isFinite(+v) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, +v)) : dflt);
export function cleanFees(f = {}) {
  return {
    listing: Math.round(clamp(f.listing, 0, 500, DEFAULT_FEES.listing)),
    transactionPct: clamp(f.transactionPct, 0, 30, DEFAULT_FEES.transactionPct),
    processingPct: clamp(f.processingPct, 0, 20, DEFAULT_FEES.processingPct),
    processingFixed: Math.round(clamp(f.processingFixed, 0, 500, DEFAULT_FEES.processingFixed)),
    adsPct: clamp(f.adsPct, 0, 30, DEFAULT_FEES.adsPct),
  };
}
export function cleanRule(r = {}) {
  return {
    mode: r.mode === 'markup' ? 'markup' : 'profit',
    profit: Math.round(clamp(r.profit, 0, 100000, DEFAULT_RULE.profit)),
    markup: clamp(r.markup, 0, 1000, DEFAULT_RULE.markup),
    ending: [99, 0].includes(+r.ending) ? +r.ending : -1,
  };
}

// Round up to the next price with the chosen ending (.99 or .00). -1 keeps the exact cent.
function roundUp(cents, ending) {
  if (ending < 0) return Math.ceil(cents);
  return Math.ceil((Math.ceil(cents) - ending) / 100) * 100 + ending;
}

// The buyer pays shipping at cost, and Etsy takes its percentages on price plus shipping.
export function profitFor(price, cost, ship, fees) {
  const paid = price + ship;
  const parts = {
    listing: fees.listing,
    transaction: Math.round((paid * fees.transactionPct) / 100),
    processing: Math.round((paid * fees.processingPct) / 100) + fees.processingFixed,
    ads: Math.round((paid * fees.adsPct) / 100),
  };
  const feeTotal = parts.listing + parts.transaction + parts.processing + parts.ads;
  return { price, cost, ship, fees: parts, feeTotal, profit: paid - cost - ship - feeTotal };
}

const pctOf = (fees) => Math.min(0.9, (fees.transactionPct + fees.processingPct + fees.adsPct) / 100);

// The price the rule gives for one size.
export function rulePrice(product, cost, rule, fees) {
  if (rule.mode === 'markup') return roundUp(cost * (1 + rule.markup / 100), rule.ending);
  const paid = (rule.profit + cost + product.ship + fees.listing + fees.processingFixed) / (1 - pctOf(fees));
  return roundUp(paid - product.ship, rule.ending);
}

// Each size gets its own price from the rule. A typed price applies to the first size, and bigger
// sizes add their extra making cost plus the fees on it, in whole dollars.
export function priceTable(product, sizes, rule, fees, override) {
  return product.sizes.filter((s) => sizes.includes(s.name)).map((s) => {
    const extra = Math.ceil((s.cost - product.sizes[0].cost) / (1 - pctOf(fees)) / 100) * 100;
    const price = override > 0 ? Math.round(override) + extra : rulePrice(product, s.cost, rule, fees);
    return { size: s.name, ...profitFor(price, s.cost, product.ship, fees) };
  });
}
export const money = (c) => `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toFixed(2)}`;

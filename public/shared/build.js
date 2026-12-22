// Turns the visitor's choices into one finished listing per ticked product.
import { PRODUCTS } from './catalog.js';
import { DESIGNS } from './art.js';
import { cleanFees, cleanRule, priceTable } from './pricing.js';
import { buildTitle, buildTags, buildDescription, checkListing } from './listing.js';

const pick = (all, chosen) => {
  const got = all.map((x) => x.name).filter((n) => Array.isArray(chosen) && chosen.includes(n));
  return got.length ? got : all.map((x) => x.name);
};

export function buildListings(choice = {}) {
  const design = DESIGNS.find((d) => d.id === choice.design) || DESIGNS[0];
  const fees = cleanFees(choice.fees), rule = cleanRule(choice.rule);
  return PRODUCTS.filter((p) => choice.products?.includes(p.id)).map((product) => {
    const opts = choice.options?.[product.id] || {};
    const colors = pick(product.colors, opts.colors), sizes = pick(product.sizes, opts.sizes);
    const prices = priceTable(product, sizes, rule, fees, Math.min(1000000, +choice.overrides?.[product.id] || 0));
    const listing = {
      key: `${design.id}:${product.id}`, design: design.id, product: product.id,
      name: `${design.title} ${product.name}`,
      title: buildTitle(design, product), tags: buildTags(design, product),
      description: buildDescription(design, product, colors, sizes),
      colors, sizes, prices,
    };
    listing.checks = checkListing(listing);
    return listing;
  });
}

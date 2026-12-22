// Titles, tags and descriptions from fixed templates (no AI), checked against Etsy's published limits.
export const LIMITS = { title: 140, tags: 13, tag: 20 };
const TITLE_BAD = /[^\p{L}\p{Nd}\p{P}\p{Sm}\p{Zs}©®™]/u;
const TAG_BAD = /[^\p{L}\p{Nd}\p{Zs}\-'©®™]/u;
const ONCE = ['%', ':', '&', '+'];

export function buildTitle(design, product) {
  const parts = [`${design.title} ${product.noun}`, design.phrase, ...product.hooks];
  let title = '';
  for (const part of parts) {
    const next = title ? `${title}, ${part}` : part;
    if (next.length <= LIMITS.title) title = next;
  }
  return title.slice(0, LIMITS.title);
}

export function buildTags(design, product) {
  const out = [];
  // Alternate between words about the art and words about the item.
  const a = design.tags, b = product.tags, c = [`${design.short} ${product.noun}`, ...design.extra];
  const pool = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) pool.push(a[i], b[i]);
  for (const raw of [...pool, ...c]) {
    const tag = (raw || '').toLowerCase().trim();
    if (tag && tag.length <= LIMITS.tag && !TAG_BAD.test(tag) && !out.includes(tag)) out.push(tag);
    if (out.length === LIMITS.tags) break;
  }
  return out;
}

export function buildDescription(design, product, colors, sizes) {
  return [
    `${design.title}: ${design.blurb}`,
    '',
    product.details,
    `Colors: ${colors.join(', ')}`,
    `Sizes: ${sizes.join(', ')}`,
    `Care: ${product.care}`,
    '',
    'Made to order by our print partner, so please allow a few business days before it ships.',
    'Original artwork by Kettle Moth Print Co.',
  ].join('\n');
}

export function checkListing({ title, tags }) {
  const long = Math.max(0, ...tags.map((t) => t.length));
  const repeated = ONCE.filter((ch) => title.split(ch).length > 2);
  return [
    { ok: title.length > 0 && title.length <= LIMITS.title, label: `Title ${title.length} of ${LIMITS.title} characters` },
    { ok: tags.length <= LIMITS.tags, label: `${tags.length} of ${LIMITS.tags} tags` },
    { ok: long <= LIMITS.tag, label: `Longest tag ${long} of ${LIMITS.tag} characters` },
    { ok: !TITLE_BAD.test(title) && !repeated.length && !tags.some((t) => TAG_BAD.test(t)), label: 'Only characters Etsy accepts' },
  ];
}

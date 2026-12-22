// One Printify interface, two versions: simulated (default) and real (only when PRINTIFY_TOKEN is set).
// Real mode follows developers.printify.com. It creates products, and changes or deletes ONLY products it
// created itself (the "ledger"). It has no code for orders or publishing, and a guard refuses those paths.

const LEDGER = 'printify:ledger';
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');

export function simulatedPrintify({ visitor, delay }) {
  return {
    mode: 'simulated',
    async ensureProduct(listing, hash) {
      const have = visitor.printify[listing.key];
      if (have?.hash === hash) return { action: 'unchanged', id: have.id };
      await delay();
      const id = have?.id || newId();
      visitor.printify[listing.key] = { id, hash };
      return { action: have ? 'updated' : 'created', id };
    },
  };
}

// How to find each product in Printify's catalog. PRINTIFY_CATALOG (JSON) can pin exact ids instead.
const MATCH = {
  shirt: (b) => b.brand === 'Gildan' && String(b.model) === '5000',
  mug: (b) => /mug/i.test(b.title) && /11\s?oz/i.test(b.title) && /ceramic|white/i.test(b.title),
  tote: (b) => /tote/i.test(b.title) && /canvas|cotton/i.test(b.title),
  poster: (b) => /poster/i.test(b.title) && /matte/i.test(b.title),
};
const norm = (s) => String(s || '').toLowerCase().replace(/[″"”'\s]/g, '').replace('×', 'x');

export function realPrintify({ env, store, loadDesign }) {
  const base = env.PRINTIFY_API_BASE || 'https://api.printify.com';
  const token = env.PRINTIFY_TOKEN;

  async function call(method, path, body, ledger) {
    const owned = /^\/v1\/shops\/\d+\/products\/([A-Za-z0-9]+)\.json$/.exec(path);
    const allowed =
      (method === 'GET' && (path === '/v1/shops.json' || path.startsWith('/v1/catalog/'))) ||
      (method === 'POST' && (path === '/v1/uploads/images.json' || /^\/v1\/shops\/\d+\/products\.json$/.test(path))) ||
      (['PUT', 'DELETE'].includes(method) && owned && Object.values(ledger?.products || {}).some((p) => p.id === owned[1]));
    if (!allowed) throw new Error(`Refused: this helper may not ${method} ${path}`);
    const res = await fetch(base + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'print-shop-demo', 'Content-Type': 'application/json;charset=utf-8' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw Object.assign(new Error(`Printify answered ${res.status}`), { status: res.status });
    return res.json();
  }

  const load = async () => (await store.get(LEDGER)) || { products: {}, uploads: {} };

  async function shopId() {
    if (env.PRINTIFY_SHOP_ID) return Number(env.PRINTIFY_SHOP_ID);
    const shops = await call('GET', '/v1/shops.json');
    if (shops.length !== 1) throw new Error('Set PRINTIFY_SHOP_ID: the account does not have exactly one shop');
    return shops[0].id;
  }

  async function catalog(productId) {
    const pinned = JSON.parse(env.PRINTIFY_CATALOG || '{}')[productId] || {};
    let { blueprint_id, print_provider_id } = pinned;
    if (!blueprint_id) {
      blueprint_id = (await call('GET', '/v1/catalog/blueprints.json')).find(MATCH[productId])?.id;
      if (!blueprint_id) throw new Error(`No catalog match for ${productId}; set PRINTIFY_CATALOG`);
    }
    print_provider_id ||= (await call('GET', `/v1/catalog/blueprints/${blueprint_id}/print_providers.json`))[0]?.id;
    const { variants } = await call('GET', `/v1/catalog/blueprints/${blueprint_id}/print_providers/${print_provider_id}/variants.json`);
    return { blueprint_id, print_provider_id, variants };
  }

  async function payload(listing, cat, imageId) {
    const wanted = (v) => {
      const size = listing.prices.find((p) => norm(p.size) === norm(v.options?.size) || (listing.sizes.length === 1 && !v.options?.size));
      const color = !v.options?.color || listing.colors.length === 1 && ['poster', 'mug'].includes(listing.product)
        || listing.colors.some((c) => norm(c) === norm(v.options.color));
      return size && color ? size : null;
    };
    const variants = cat.variants.map((v) => {
      const hit = wanted(v);
      return { id: v.id, price: hit ? hit.price : listing.prices[0].price, is_enabled: !!hit };
    });
    if (!variants.some((v) => v.is_enabled)) throw new Error(`Printify has none of the chosen sizes and colors for ${listing.product}`);
    return {
      title: listing.title, description: listing.description.replace(/\n/g, '<br>'), tags: listing.tags,
      blueprint_id: cat.blueprint_id, print_provider_id: cat.print_provider_id, variants,
      print_areas: [{
        variant_ids: variants.map((v) => v.id),
        placeholders: [{ position: 'front', images: [{ id: imageId, x: 0.5, y: 0.5, scale: 0.9, angle: 0 }] }],
      }],
    };
  }

  return {
    mode: 'real',
    // One record for the whole account, so no number of visitors or presses can create a second copy.
    ensureProduct(listing, hash) {
      return store.withLock(LEDGER, async () => {
        const ledger = await load();
        const have = ledger.products[listing.key];
        if (have?.hash === hash) return { action: 'unchanged', id: have.id };
        const shop = await shopId();
        if (!ledger.uploads[listing.design]) {
          const up = await call('POST', '/v1/uploads/images.json', { file_name: `${listing.design}.png`, contents: await loadDesign(listing.design) });
          ledger.uploads[listing.design] = up.id;
          await store.set(LEDGER, ledger);
        }
        const body = await payload(listing, await catalog(listing.product), ledger.uploads[listing.design]);
        let action = 'created', id;
        if (have && have.shop === shop) {
          try {
            await call('PUT', `/v1/shops/${shop}/products/${have.id}.json`, body, ledger);
            action = 'updated'; id = have.id;
          } catch (err) {
            if (err.status !== 404) throw err; // deleted by hand in Printify: make it again
          }
        }
        id ||= (await call('POST', `/v1/shops/${shop}/products.json`, body)).id;
        ledger.products[listing.key] = { id, hash, shop };
        await store.set(LEDGER, ledger);
        return { action, id };
      });
    },
    // Not used by any button. Refuses anything this helper did not create.
    deleteProduct(productId) {
      return store.withLock(LEDGER, async () => {
        const ledger = await load();
        const entry = Object.entries(ledger.products).find(([, p]) => p.id === productId);
        if (!entry) throw new Error('Refused: this helper did not create that product');
        await call('DELETE', `/v1/shops/${entry[1].shop}/products/${productId}.json`, undefined, ledger);
        delete ledger.products[entry[0]];
        await store.set(LEDGER, ledger);
      });
    },
    request: call,
  };
}

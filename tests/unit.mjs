// Real-mode Printify connector against a local mock (never the real service), plus the price and listing rules.
import http from 'node:http';
import assert from 'node:assert/strict';
import { createApp } from '../src/worker.js';
import { memoryStore } from '../src/store.js';
import { realPrintify } from '../src/printify.js';
import { buildListings } from '../public/shared/build.js';
import { DESIGNS } from '../public/shared/art.js';
import { PRODUCTS } from '../public/shared/catalog.js';
import { profitFor, DEFAULT_FEES } from '../public/shared/pricing.js';

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok', name); };

const seen = [];
const products = new Map();
let n = 0;
const mock = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    const body = raw ? JSON.parse(raw) : null;
    seen.push({ method: req.method, path: req.url, headers: req.headers, body });
    const send = (data, status = 200) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    let m;
    if (req.url === '/v1/shops.json') return send([{ id: 77 }]);
    if (req.url === '/v1/catalog/blueprints.json') return send([
      { id: 6, brand: 'Gildan', model: '5000', title: 'Unisex Heavy Cotton Tee' }, { id: 68, brand: 'x', title: 'Ceramic Mug 11oz' },
      { id: 90, brand: 'x', title: 'Cotton Canvas Tote Bag' }, { id: 282, brand: 'x', title: 'Matte Vertical Posters' }]);
    if (/print_providers\.json$/.test(req.url)) return send([{ id: 3 }]);
    if ((m = /blueprints\/(\d+)\/.*variants\.json$/.exec(req.url))) {
      const id = { 6: 'shirt', 68: 'mug', 90: 'tote', 282: 'poster' }[m[1]];
      const p = PRODUCTS.find((x) => x.id === id);
      let v = 100;
      return send({ variants: p.colors.flatMap((c) => p.sizes.map((s) => ({ id: v++, options: { color: c.name, size: s.name.replace(/"/g, '″') } }))) });
    }
    if (req.url === '/v1/uploads/images.json') return send({ id: 'img' + ++n });
    if (req.url === '/v1/shops/77/products.json' && req.method === 'POST') { const id = 'prod' + ++n; products.set(id, body); return send({ id }); }
    if ((m = /^\/v1\/shops\/77\/products\/(\w+)\.json$/.exec(req.url))) {
      if (!products.has(m[1])) return send({}, 404);
      if (req.method === 'DELETE') products.delete(m[1]); else products.set(m[1], body);
      return send({ id: m[1] });
    }
    send({}, 404);
  });
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
const env = { PRINTIFY_TOKEN: 'test-token', PRINTIFY_API_BASE: `http://127.0.0.1:${mock.address().port}`, SIM_DELAY_MS: '0', ASSETS: { fetch: async () => new Response(new Uint8Array([1, 2, 3])) } };
const creates = () => seen.filter((r) => r.method === 'POST' && r.path.endsWith('/products.json')).length;
const puts = () => seen.filter((r) => r.method === 'PUT').length;

function visitorFor(app) {
  let cookie = '';
  const call = async (path, body) => {
    const res = await app(new Request('http://localhost' + path, { method: body ? 'POST' : 'GET', headers: { Cookie: cookie }, body: body && JSON.stringify(body) }), env, {});
    cookie ||= (res.headers.get('Set-Cookie') || '').split(';')[0];
    const text = await res.text();
    return res.headers.get('Content-Type').includes('ndjson') ? JSON.parse(text.trim().split('\n').at(-1)).state : JSON.parse(text);
  };
  return call;
}
const choice = { design: 'tide', products: ['shirt', 'mug', 'tote', 'poster'] };

await test('every listing for every design passes the Etsy limits', () => {
  for (const d of DESIGNS) for (const l of buildListings({ design: d.id, products: PRODUCTS.map((p) => p.id) })) {
    assert.ok(l.checks.every((c) => c.ok), `${l.key} ${JSON.stringify(l.checks)}`);
    assert.equal(l.tags.length, 13, l.key);
    assert.equal(new Set(l.tags).size, 13, l.key);
  }
});
await test('profit rule reaches the target after fees, for every size', () => {
  for (const l of buildListings({ ...choice, rule: { mode: 'profit', profit: 700, ending: 99 } })) for (const r of l.prices) {
    assert.ok(r.profit >= 700 && r.profit < 800, `${l.key} ${r.size} ${r.profit}`);
    assert.equal(r.price % 100, 99);
  }
  assert.deepEqual(profitFor(2000, 1000, 500, DEFAULT_FEES).fees, { listing: 20, transaction: 163, processing: 100, ads: 0 });
});
await test('real mode creates once, updates the same product, never orders', async () => {
  const call = visitorFor(createApp({ store: memoryStore() }));
  assert.equal((await call('/api/state')).mode.printify, 'real');
  const [a] = await Promise.all([call('/api/publish', choice), call('/api/publish', choice)]);
  assert.equal(creates(), 4);
  assert.equal(puts(), 0);
  assert.ok(a.listings.every((l) => l.status === 'live'));
  await call('/api/publish', { ...choice, rule: { mode: 'profit', profit: 900, ending: 99 } });
  assert.equal(creates(), 4);
  assert.equal(puts(), 4);
  await call('/api/order', {});
  assert.ok(seen.every((r) => !/order|publish/.test(r.path)));
  assert.ok(seen.every((r) => r.headers.authorization === 'Bearer test-token' && r.headers['user-agent']));
  const shirt = seen.find((r) => r.body?.blueprint_id === 6).body;
  assert.equal(shirt.variants.filter((v) => v.is_enabled).length, 20);
  assert.equal(shirt.print_areas[0].placeholders[0].position, 'front');
  assert.ok(seen.find((r) => r.body?.blueprint_id === 282).body.variants.every((v) => v.is_enabled));
});
await test('a second visitor, and a reset, do not create more products', async () => {
  const store = memoryStore();
  const before = creates();
  const one = visitorFor(createApp({ store })); await one('/api/state'); await one('/api/publish', choice);
  await one('/api/reset', {}); await one('/api/publish', choice);
  const two = visitorFor(createApp({ store })); await two('/api/state'); await two('/api/publish', choice);
  assert.equal(creates() - before, 4);
});
await test('it will not change or delete a product it did not create', async () => {
  products.set('theirs', {});
  const store = memoryStore();
  const c = realPrintify({ env, store, loadDesign: async () => '' });
  const before = seen.length;
  await assert.rejects(c.deleteProduct('theirs'), /did not create/);
  for (const [m, p] of [['DELETE', '/v1/shops/77/products/theirs.json'], ['PUT', '/v1/shops/77/products/theirs.json'],
    ['POST', '/v1/shops/77/orders.json'], ['POST', '/v1/shops/77/products/theirs/publish.json']]) await assert.rejects(c.request(m, p, {}, { products: {} }), /Refused/);
  assert.equal(seen.length, before);
  assert.ok(products.has('theirs'));
  const [listing] = buildListings({ design: 'owl', products: ['mug'] });
  const { id } = await c.ensureProduct(listing, 'h1');
  await c.deleteProduct(id);
  assert.ok(!products.has(id) && products.has('theirs'));
});
mock.close();
console.log(`${passed} unit tests passed`);

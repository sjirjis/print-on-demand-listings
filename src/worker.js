// Standard fetch handler (Request in, Response out). Web APIs only, so it can run on Cloudflare Workers.
import { buildListings } from '../public/shared/build.js';
import { money } from '../public/shared/pricing.js';
import { memoryStore } from './store.js';
import { simulatedPrintify, realPrintify } from './printify.js';
import { simulatedEtsy } from './sim-etsy.js';

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
export const cookieSid = (req) => /(?:^|;\s*)ks=([0-9a-f-]{36})/.exec(req.headers.get('Cookie') || '')?.[1];
const fresh = () => ({ printify: {}, etsy: {}, listings: {}, orders: [], log: [], failMode: false, nextEtsy: 1, nextOrder: 1001 });
const defaultStore = memoryStore();
const BUYERS = [['Sample buyer A.', 'Madison, WI'], ['Sample buyer B.', 'Tucson, AZ'], ['Sample buyer C.', 'Portland, ME'], ['Sample buyer D.', 'Boise, ID']];

async function sha(value) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function addLog(visitor, emit, entry) {
  const e = { at: Date.now(), level: 'info', ...entry };
  visitor.log.push(e);
  visitor.log.splice(0, visitor.log.length - 120);
  emit?.({ log: e });
}

async function deliver({ visitor, listing, printify, etsy, emit }) {
  const rec = (visitor.listings[listing.key] ||= { key: listing.key });
  const hash = await sha([listing.title, listing.tags, listing.description, listing.colors, listing.prices.map((p) => [p.size, p.price])]);
  const photoHash = await sha([listing.design, listing.colors]);
  Object.assign(rec, { listing, status: 'working', error: '' });
  const step = (who, msg, level = 'info', since) => addLog(visitor, emit, { who, msg, level, ms: since ? Date.now() - since : undefined });
  const range = [...new Set([listing.prices[0].price, listing.prices.at(-1).price])].map(money).join(' to ');
  let at = 'Printify';
  try {
    let t = Date.now();
    const p = await printify.ensureProduct(listing, hash);
    rec.printifyId = p.id;
    step('Printify', p.action === 'unchanged' ? `${listing.name}: already up to date, no second product made` : `${listing.name}: product ${p.action}`, p.action === 'unchanged' ? 'skip' : 'good', t);

    at = 'Etsy';
    const draft = visitor.etsy[listing.key];
    const needsDraft = draft?.hash !== hash, needsPhotos = draft?.photoHash !== photoHash;
    if (needsDraft) {
      t = Date.now();
      const d = await etsy.saveDraft(listing, hash, etsy.willFail());
      step('Etsy', `${listing.name}: draft listing ${d.action} at ${range}`, 'good', t);
    } else {
      step('Etsy', `${listing.name}: draft already matches, left alone`, 'skip');
    }
    rec.etsyId = visitor.etsy[listing.key].id;
    if (needsPhotos) {
      t = Date.now();
      const n = await etsy.attachPhotos(listing, photoHash);
      step('Etsy', `${listing.name}: ${n} ${n === 1 ? 'photo' : 'photos'} attached`, 'good', t);
    }
    rec.status = 'live';
    rec.savedAt = Date.now();
  } catch (err) {
    console.error(err.message);
    rec.status = 'failed';
    rec.error = err.message;
    step(at, `${listing.name}: ${err.message}. Kept in the failed list.`, 'bad');
  }
}

async function order({ visitor, emit, delay }) {
  const live = Object.values(visitor.listings).filter((r) => visitor.etsy[r.key]);
  if (!live.length) return false;
  const n = visitor.nextOrder++;
  const rec = live[(n - 1001) % live.length];
  const [buyer, city] = BUYERS[(n - 1001) % BUYERS.length];
  const price = rec.listing.prices[Math.min(1, rec.listing.prices.length - 1)];
  const o = { no: n, key: rec.key, name: rec.listing.name, buyer, city, size: price.size, color: rec.listing.colors[0], price: price.price, profit: price.profit, stage: 0, times: [], tracking: '' };
  visitor.orders.unshift(o);
  visitor.orders.splice(5);
  const stages = [
    ['Etsy', `Order ${n} from ${buyer} (${city}): ${o.name}, ${o.color}, ${o.size}`],
    ['Printify', `Order ${n} sent to the printer`],
    ['Printify', `Order ${n} is being printed`],
    ['Printify', `Order ${n} shipped, tracking SIM-${n}-${String(n * 7919).padStart(8, '0')}`],
    ['Etsy', `Order ${n} marked shipped and tracking added for the buyer`],
  ];
  for (let i = 0; i < stages.length; i++) {
    if (i) await delay(3);
    o.stage = i + 1;
    o.times.push(Date.now());
    if (i === 3) o.tracking = stages[i][1].split('tracking ')[1];
    addLog(visitor, emit, { who: stages[i][0], msg: stages[i][1], level: 'good', sim: true });
    emit({ order: o });
  }
  return true;
}

export function createApp({ store = defaultStore, newSid } = {}) {
  return async function handle(request, env, ctx) {
    const url = new URL(request.url);
    const real = !!env.PRINTIFY_TOKEN;
    const delayMs = Number(env.SIM_DELAY_MS ?? 250);
    const delay = (times = 1) => new Promise((r) => setTimeout(r, delayMs * times));

    let sid = cookieSid(request), setCookie;
    let visitor = sid && (await store.get(`visitor:${sid}`));
    if (!visitor) {
      if (!(request.method === 'GET' && url.pathname === '/api/state')) return json({ error: 'Your demo session ended. Reload the page.' }, 401);
      sid = newSid?.(request) || crypto.randomUUID();
      visitor = fresh();
      await store.set(`visitor:${sid}`, visitor);
      setCookie = `ks=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${url.protocol === 'https:' ? '; Secure' : ''}`;
    }
    const view = (v) => ({
      listings: Object.values(v.listings), orders: v.orders, log: v.log, failMode: v.failMode, drafts: Object.keys(v.etsy).length,
      mode: { printify: real ? 'real' : 'simulated', etsy: 'simulated' },
      links: { home: env.HOMEPAGE_URL || 'http://localhost:4310/', upwork: env.UPWORK_URL || 'https://www.upwork.com/freelancers/~01fefd062f114e8558' },
    });
    if (request.method === 'GET' && url.pathname === '/api/state') return json(view(visitor), 200, setCookie ? { 'Set-Cookie': setCookie } : {});
    if (request.method !== 'POST') return json({ error: 'Not found' }, 404);
    const origin = request.headers.get('Origin');
    if (origin && new URL(origin).host !== url.host) return json({ error: 'Not allowed' }, 403);
    const text = await request.text();
    if (text.length > 10000) return json({ error: 'Too much data' }, 413);
    let body = {};
    try { body = JSON.parse(text || '{}') || {}; } catch { return json({ error: 'Bad request' }, 400); }

    const key = `visitor:${sid}`;
    // Every change waits its turn, then reads the latest copy.
    const change = (fn) => store.withLock(key, async () => {
      const v = (await store.get(key)) || fresh();
      const result = await fn(v);
      await store.set(key, v);
      return result ?? v;
    });
    const stream = (fn) => {
      const { readable, writable } = new TransformStream();
      const writer = writable.getWriter();
      const enc = new TextEncoder();
      const emit = (e) => { writer.write(enc.encode(JSON.stringify(e) + '\n')).catch(() => {}); };
      const work = change(async (v) => { await fn(v, emit); emit({ done: true, state: view(v) }); })
        .catch((err) => { console.error(err); emit({ done: true, error: 'Something went wrong in the demo.' }); })
        .finally(() => writer.close().catch(() => {}));
      ctx?.waitUntil?.(work);
      return new Response(readable, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
    };
    const connectors = (v) => ({
      etsy: simulatedEtsy({ visitor: v, delay }),
      printify: real
        ? realPrintify({
          env, store,
          loadDesign: async (id) => {
            const res = await env.ASSETS.fetch(new Request(new URL(`/designs/${id}.png`, url)));
            return base64(new Uint8Array(await res.arrayBuffer()));
          },
        })
        : simulatedPrintify({ visitor: v, delay }),
    });

    switch (url.pathname) {
      case '/api/publish': {
        const listings = buildListings(body);
        if (!listings.length) return json({ error: 'Tick at least one product.' }, 400);
        if (listings.some((l) => l.checks.some((c) => !c.ok))) return json({ error: 'A listing breaks an Etsy limit.' }, 400);
        return stream(async (v, emit) => {
          const c = connectors(v);
          addLog(v, emit, { who: 'Helper', msg: `Publishing ${listings.length} ${listings.length === 1 ? 'listing' : 'listings'}` });
          for (const listing of listings) await deliver({ visitor: v, listing, emit, ...c });
        });
      }
      case '/api/retry':
        return stream(async (v, emit) => {
          const c = connectors(v);
          const failed = Object.values(v.listings).filter((r) => r.status === 'failed');
          addLog(v, emit, { who: 'Helper', msg: `Retrying ${failed.length} failed only` });
          for (const rec of failed) await deliver({ visitor: v, listing: rec.listing, emit, ...c });
        });
      case '/api/order': {
        if (!Object.keys(visitor.etsy).length) return json({ error: 'Create a listing first.' }, 400);
        return stream(async (v, emit) => { await order({ visitor: v, emit, delay }); });
      }
      case '/api/fail':
        return json(view(await change((v) => {
          v.failMode = !!body.on;
          addLog(v, null, { who: 'Helper', level: body.on ? 'bad' : 'info', msg: body.on ? 'Test switch ON: simulated Etsy will fail on some listings' : 'Test switch OFF: simulated Etsy is healthy again' });
        })));
      case '/api/reset':
        // Clears this visitor's copy only. In real mode the record of products we made is kept.
        return json(view(await change((v) => { Object.assign(v, fresh()); })));
      default:
        return json({ error: 'Not found' }, 404);
    }
  };
}

const app = createApp();
export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await app(request, env, ctx);
    } catch (err) {
      console.error(err);
      return json({ error: 'Something went wrong in the demo. Try again.' }, 500);
    }
  },
};

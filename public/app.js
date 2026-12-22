import { PRODUCTS, productById } from './shared/catalog.js';
import { DESIGNS, artSvg, mockupSvg, designById } from './shared/art.js';
import { buildListings } from './shared/build.js';
import { money } from './shared/pricing.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clock = (at) => new Date(at).toLocaleTimeString('en-US', { hour12: false }) + '.' + String(at % 1000).padStart(3, '0').slice(0, 1);
const STORE = 'kettle-moth-choice';
const initial = () => ({ design: 'tide', products: ['shirt', 'mug', 'tote'], options: {}, overrides: {} });
let choice = initial();
try { choice = { ...choice, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch { /* start fresh */ }
let state = { listings: [], orders: [], log: [], mode: { printify: 'simulated' } };
let busy = false;

function readRules() {
  const cents = (id) => Math.round(parseFloat($(id).value) * 100);
  const num = (id) => parseFloat($(id).value);
  choice.rule = { mode: $('input[name=mode]:checked').value, profit: cents('#profit'), markup: num('#markup'), ending: +$('#ending').value };
  choice.fees = { listing: cents('#f-listing'), transactionPct: num('#f-transactionPct'), processingPct: num('#f-processingPct'), processingFixed: cents('#f-processingFixed'), adsPct: num('#f-adsPct') };
  for (const bag of [choice.rule, choice.fees]) for (const k of Object.keys(bag)) if (Number.isNaN(bag[k])) delete bag[k];
}
function writeRules() {
  const r = choice.rule || {}, f = choice.fees || {};
  $(`input[name=mode][value=${r.mode === 'markup' ? 'markup' : 'profit'}]`).checked = true;
  if (r.profit >= 0) $('#profit').value = r.profit / 100;
  if (r.markup >= 0) $('#markup').value = r.markup;
  if (r.ending !== undefined) $('#ending').value = r.ending;
  for (const [k, v] of Object.entries(f)) $(`#f-${k}`).value = ['listing', 'processingFixed'].includes(k) ? (v / 100).toFixed(2) : v;
}
const save = () => localStorage.setItem(STORE, JSON.stringify(choice));
const optionsFor = (p) => ({ colors: p.colors.map((c) => c.name), sizes: p.sizes.map((s) => s.name), ...choice.options[p.id] });
const hexOf = (p, name) => p.colors.find((c) => c.name === name).hex;
const mock = (productId, designId, color) => {
  const p = productById(productId);
  return mockupSvg(productId, hexOf(p, color), designId, `${designById(designId).title} on a ${color} ${p.name}`);
};

function drawDesigns() {
  $('#designs').innerHTML = DESIGNS.map((d) => `<label class="design"><input type="radio" name="design" value="${d.id}" ${d.id === choice.design ? 'checked' : ''}>${artSvg(d.id)}<span>${d.title}</span></label>`).join('');
}

// Product cards are built once per change of ticks or design; typing only refreshes the numbers.
function drawProducts() {
  $('#products').innerHTML = PRODUCTS.map((p) => {
    const on = choice.products.includes(p.id), o = optionsFor(p);
    const color = o.colors[0] || p.colors[0].name;
    const chip = (kind, value, checked, extra = '') => `<label class="chip">${extra}<input type="checkbox" data-kind="${kind}" data-product="${p.id}" value="${esc(value)}" ${checked ? 'checked' : ''}><span>${esc(value)}</span></label>`;
    return `<article class="product ${on ? 'on' : ''}" data-id="${p.id}">
      <label class="tick"><input type="checkbox" data-kind="product" value="${p.id}" ${on ? 'checked' : ''}><b>${p.name}</b></label>
      <div class="mock">${mock(p.id, choice.design, color)}</div>
      ${on ? `<div class="chips" role="group" aria-label="${p.name} colors">${p.colors.map((c) => chip('colors', c.name, o.colors.includes(c.name), `<i style="background:${c.hex}"></i>`)).join('')}</div>
      <div class="chips" role="group" aria-label="${p.name} sizes">${p.sizes.map((s) => chip('sizes', s.name, o.sizes.includes(s.name))).join('')}</div>
      <label class="price">Your price, $<input type="number" min="0" step="0.5" data-kind="price" data-product="${p.id}" value="${choice.overrides[p.id] ? (choice.overrides[p.id] / 100).toFixed(2) : ''}"></label>
      <div class="nums" data-nums="${p.id}"></div>` : '<p class="fine">Tick to add this product.</p>'}
    </article>`;
  }).join('');
  drawNumbers();
}

function drawNumbers() {
  readRules();
  const listings = buildListings(choice);
  for (const l of listings) {
    const box = $(`[data-nums="${l.product}"]`);
    if (!box) continue;
    const first = l.prices[0];
    box.innerHTML = `<dl><div><dt>Price</dt><dd>${money(first.price)}</dd></div><div><dt>Making</dt><dd>${money(first.cost)}</dd></div><div><dt>Etsy fees</dt><dd>${money(first.feeTotal)}</dd></div><div class="profit ${first.profit < 0 ? 'loss' : ''}"><dt>${first.profit < 0 ? 'Loss' : 'You keep'}</dt><dd>${money(first.profit)}</dd></div></dl>
      ${l.prices.length > 1 ? `<details><summary>Every size</summary><table><tr><th>Size</th><th>Price</th><th>Making</th><th>Keep</th></tr>${l.prices.map((r) => `<tr><td>${esc(r.size)}</td><td>${money(r.price)}</td><td>${money(r.cost)}</td><td>${money(r.profit)}</td></tr>`).join('')}</table></details>` : `<p class="fine">Size ${esc(first.size)}</p>`}`;
    const input = $(`input[data-kind=price][data-product="${l.product}"]`);
    input.placeholder = `auto ${(first.price / 100).toFixed(2)}`;
  }
  const open = new Set([...document.querySelectorAll('#listings details[open]')].map((d) => d.dataset.key));
  $('#listings').innerHTML = listings.length ? listings.map((l) => `<article class="listing">
      <div class="thumb">${mock(l.product, l.design, l.colors[0])}</div>
      <div><p class="ltitle">${esc(l.title)}</p>
      <p class="tags">${l.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</p>
      <ul class="checks">${l.checks.map((c) => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '&#10003;' : '&#10007;'} ${c.label}</li>`).join('')}</ul>
      <details data-key="${l.key}" ${open.has(l.key) ? 'open' : ''}><summary>Read the description</summary><pre>${esc(l.description)}</pre></details></div>
    </article>`).join('') : '<p class="empty">Tick a product above to see its listing.</p>';
  $('#publishBtn').textContent = listings.length === 1 ? 'Create 1 listing' : `Create all ${listings.length || ''} listings`;
  $('#publishBtn').disabled = busy || !listings.length;
  save();
}

function drawState() {
  const live = state.listings.filter((r) => r.status === 'live');
  const failed = state.listings.filter((r) => r.status === 'failed');
  $('#failSwitch').checked = !!state.failMode;
  $('#failed').innerHTML = failed.length ? `<div class="failbox"><h3>Failed list: ${failed.length} waiting</h3><ul>${failed.map((r) => `<li><b>${esc(r.listing.name)}</b> ${esc(r.error)}</li>`).join('')}</ul>
    <p>${state.failMode ? 'Etsy is still set to fail. Turn the switch off, then retry.' : 'Etsy is back. Retry sends only these.'}</p><button id="retryBtn" class="btn btn-go" type="button" ${busy ? 'disabled' : ''}>Retry ${failed.length} failed</button></div>` : '';
  $('#published').innerHTML = live.length ? `<h3>Draft listings on Etsy <span class="sim">Simulated</span></h3><p class="fine">${state.drafts} ${state.drafts === 1 ? 'draft' : 'drafts'} in this demo shop, one per design and product.</p><ul class="drafts">${live.map((r) => {
    const l = r.listing, low = l.prices[0].price, high = l.prices.at(-1).price;
    return `<li data-key="${r.key}"><div class="photos">${l.colors.map((c) => mock(l.product, l.design, c)).join('')}</div><p class="ltitle">${esc(l.name)}</p><p class="dprice">${money(low)}${high !== low ? ` to ${money(high)}` : ''}</p><p class="fine">Draft ${r.etsyId} &middot; ${l.colors.length} ${l.colors.length === 1 ? 'photo' : 'photos'} &middot; saved ${clock(r.savedAt).slice(0, 8)}</p></li>`;
  }).join('')}</ul>` : '';
  const can = state.drafts > 0;
  $('#orderBtn').disabled = busy || !can;
  $('#orderHint').hidden = can;
  drawOrders();
  drawLog();
}

const STAGES = ['Ordered on Etsy', 'Sent to Printify', 'Printing', 'Shipped', 'Buyer has tracking'];
function drawOrders() {
  $('#orders').innerHTML = state.orders.map((o) => `<article class="order">
    <h3>Order ${o.no} <span class="sim">Simulated</span></h3>
    <p>${esc(o.name)}, ${esc(o.color)}, ${esc(o.size)} for ${esc(o.buyer)} in ${esc(o.city)}. Paid ${money(o.price)}, you keep ${money(o.profit)}.</p>
    <ol class="track">${STAGES.map((s, i) => `<li class="${o.stage > i ? 'done' : ''}"><b>${s}</b><small>${o.times[i] ? clock(o.times[i]).slice(0, 8) : 'waiting'}</small></li>`).join('')}</ol>
    ${o.tracking ? `<p class="trk">Tracking number: <code>${o.tracking}</code> (made up)</p>` : ''}
  </article>`).join('');
}

function drawLog() {
  const n = state.log.length;
  $('#count').hidden = !n;
  $('#count').textContent = n;
  $('#log').innerHTML = n ? [...state.log].reverse().map((e) => `<li class="${e.level}"><time>${clock(e.at)}${e.ms !== undefined ? ` &middot; took ${e.ms} ms` : ''}</time><span class="who">${esc(e.who)}${e.who !== 'Helper' && (e.sim || e.who === 'Etsy' || state.mode.printify !== 'real') ? ' (simulated)' : ''}</span><p>${esc(e.msg)}</p></li>`).join('') : '<li class="info"><p>Nothing yet. Press "Create all listings".</p></li>';
}

function panel(open, focus) {
  $('#panel').hidden = !open;
  document.body.classList.toggle('panel-open', open);
  $('#panelBtn').setAttribute('aria-expanded', open);
  if (focus) (open ? $('#panelClose') : $('#panelBtn')).focus();
}

async function post(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  if (res.status === 401) { await load(); throw new Error('The demo restarted. Please press again.'); }
  if (!res.ok) throw new Error((await res.json()).error);
  return res;
}

async function run(path, body, working, finished) {
  if (busy) return;
  busy = true;
  $('#status').textContent = working;
  $('#publishBtn').disabled = $('#orderBtn').disabled = true;
  panel(true);
  const show = () => { if (innerWidth < 1100) $(path === '/api/order' ? '#orders' : '#status').scrollIntoView({ block: 'start' }); };
  show();
  try {
    const res = await post(path, body);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (buf + value).split('\n');
      buf = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const msg = JSON.parse(line);
        if (msg.log) { state.log.push(msg.log); drawLog(); }
        if (msg.order) { state.orders = [msg.order, ...state.orders.filter((o) => o.no !== msg.order.no)]; drawOrders(); }
        if (msg.error) throw new Error(msg.error);
        if (msg.state) state = msg.state;
      }
    }
    $('#status').textContent = finished();
  } catch (err) {
    $('#status').textContent = err.message;
  }
  busy = false;
  drawState();
  drawNumbers();
  show();
}

const summary = () => {
  const failed = state.listings.filter((r) => r.status === 'failed').length;
  const last = state.log.slice(state.log.map((e) => e.who).lastIndexOf('Helper') + 1);
  if (failed) return `${failed} waiting in the failed list. The rest went through.`;
  if (last.length && last.every((e) => e.level === 'skip')) return 'Already up to date. Nothing was duplicated.';
  return 'Done. Your drafts are below.';
};

async function load() {
  state = await (await fetch('/api/state')).json();
  $('#homeLink').href = state.links.home;
  $('#upworkLink').href = state.links.upwork;
  if (state.mode.printify === 'real') {
    $('#simPrintify').textContent = 'Printify: real account, products only';
    $('#panelNote').textContent = 'Printify is a real account (products only, never orders). Etsy and orders are simulated.';
    $('#howMode').textContent = 'Etsy and orders are stand-ins. Printify is a real account where only products are created.';
  }
  drawState();
}

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.name === 'design') { choice.design = t.value; drawProducts(); return; }
  const { kind, product } = t.dataset;
  if (kind === 'product') {
    choice.products = PRODUCTS.map((p) => p.id).filter((id) => (id === t.value ? t.checked : choice.products.includes(id)));
    drawProducts();
    $(`input[data-kind=product][value=${t.value}]`).focus();
  } else if (kind === 'colors' || kind === 'sizes') {
    const o = optionsFor(productById(product));
    const next = t.checked ? [...o[kind], t.value] : o[kind].filter((v) => v !== t.value);
    if (!next.length) { t.checked = true; return; } // keep at least one
    const order = productById(product)[kind].map((x) => x.name);
    choice.options[product] = { ...o, [kind]: order.filter((v) => next.includes(v)) };
    drawProducts();
    [...document.querySelectorAll(`input[data-kind=${kind}][data-product=${product}]`)].find((i) => i.value === t.value).focus();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.dataset.kind === 'price') choice.overrides[e.target.dataset.product] = Math.round(parseFloat(e.target.value) * 100) || 0;
  if (e.target.dataset.kind === 'price' || e.target.closest('#rules')) drawNumbers();
});
$('#rules').addEventListener('submit', (e) => e.preventDefault());
$('#publishBtn').addEventListener('click', () => { readRules(); run('/api/publish', choice, 'Creating your listings...', summary); });
$('#failed').addEventListener('click', (e) => { if (e.target.id === 'retryBtn') run('/api/retry', {}, 'Retrying the failed ones...', summary); });
$('#orderBtn').addEventListener('click', () => run('/api/order', {}, 'An order is on its way...', () => 'Order shipped. See it under "A sale comes in".'));
$('#failSwitch').addEventListener('change', async (e) => {
  try { state = await (await post('/api/fail', { on: e.target.checked })).json(); drawState(); } catch (err) { $('#status').textContent = err.message; }
});
$('#resetBtn').addEventListener('click', async () => {
  try { state = await (await post('/api/reset')).json(); } catch { await load(); }
  localStorage.removeItem(STORE);
  choice = initial();
  $('#rules').reset();
  drawDesigns(); drawProducts(); drawState(); panel(false);
  $('#status').textContent = 'Demo reset.';
  scrollTo(0, 0);
});
$('#panelBtn').addEventListener('click', () => panel($('#panel').hidden, true));
$('#panelClose').addEventListener('click', () => panel(false, true));
$('#howLink').addEventListener('click', () => { $('#how details').open = true; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#panel').hidden) panel(false, true); });

writeRules();
drawDesigns();
drawProducts();
load();

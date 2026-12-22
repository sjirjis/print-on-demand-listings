// Every visitor action in a real browser, against its own copy of the server on port 4340.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const CLOUD = process.argv.includes('cloud'); // Cloudflare's local runtime instead of Node
const LIVE = !!process.env.TEST_URL; // check the published site
const BASE = (process.env.TEST_URL || 'http://localhost:4340').replace(/\/$/, '');
const HOME = LIVE || CLOUD ? 'https://steven-portfolio.steven-cc4.workers.dev/' : 'http://localhost:4310/';
const shots = fileURLToPath(new URL('../screenshots/', import.meta.url));
if (!LIVE) try { await fetch(BASE); console.error('Port 4340 is busy. Stop the running demo first.'); process.exit(1); } catch { /* free */ }
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const server = LIVE ? null : spawn(process.execPath, CLOUD ? [wrangler, 'dev', '--port', '4340', '--log-level', 'warn', '--var', 'SIM_DELAY_MS:60'] : [fileURLToPath(new URL('../server.mjs', import.meta.url))], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, PRINTIFY_TOKEN: '', SIM_DELAY_MS: '60' }, stdio: 'inherit' });
let browser, passed = 0;
const step = async (name, fn) => { await fn(); passed++; console.log('ok', name); };
const errors = [];

try {
  for (let i = 0; i < 300; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  browser = await chromium.launch().catch(() => chromium.launch({ channel: 'msedge' }));
  const open = async (width, height) => {
    const ctx = await browser.newContext({ viewport: { width, height } });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE);
    await page.waitForSelector('#log li', { state: 'attached' });
    return page;
  };
  const page = await open(1440, 900);
  const status = async (re) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#status').textContent), re.source);
  const state = () => page.evaluate(() => fetch('/api/state').then((r) => r.json()));
  const noSideScroll = async (p) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sideways scrolling');

  await step('links, labels and pre-filled choices', async () => {
    assert.equal(await page.getAttribute('#homeLink', 'href'), HOME);
    assert.equal(await page.getAttribute('#upworkLink', 'href'), 'https://www.upwork.com/freelancers/~01fefd062f114e8558');
    assert.match(await page.textContent('.sims'), /Printify: simulated.*Etsy: simulated/);
    assert.equal(await page.locator('.listing').count(), 3);
    await noSideScroll(page);
    await page.screenshot({ path: shots + 'desktop.png', fullPage: true });
  });
  await step('pick a design, tick products, sizes, colors and price rules', async () => {
    await page.getByText('Night Owl Coffee', { exact: true }).first().click();
    assert.match(await page.locator('.ltitle').first().textContent(), /^Night Owl Coffee Shirt/);
    await page.check('input[data-kind=product][value=poster]');
    assert.equal(await page.locator('.listing').count(), 4);
    const shirt = page.locator('.product[data-id=shirt]');
    const before = await shirt.locator('.nums dd').first().textContent();
    await page.fill('#profit', '10');
    assert.notEqual(await shirt.locator('.nums dd').first().textContent(), before);
    await page.check('input[name=mode][value=markup]');
    assert.equal(await shirt.locator('.nums dd').first().textContent(), '$19.99');
    await page.check('input[name=mode][value=profit]');
    await page.click('#fees summary');
    const kept = await shirt.locator('.nums dd').nth(2).textContent();
    await page.fill('#f-adsPct', '15');
    assert.notEqual(await shirt.locator('.nums dd').nth(2).textContent(), kept);
    await page.fill('#f-adsPct', '0');
    await shirt.locator('.chip', { hasText: 'Sand' }).click();
    await shirt.locator('.chip', { hasText: '2XL' }).click();
    assert.match(await page.locator('.listing pre').first().textContent(), /Colors: White, Navy, Black\nSizes: S, M, L, XL\n/);
    assert.equal(await page.locator('.checks .no').count(), 0);
    assert.equal(await page.locator('.checks .ok').count(), 16);
  });
  await step('create all listings, with timed steps in the panel', async () => {
    await page.click('#publishBtn');
    await status(/Done/);
    assert.equal(await page.locator('.drafts li').count(), 4);
    const log = await page.textContent('#log');
    await page.locator('#h4').evaluate((el) => scrollTo(0, el.offsetTop - 80));
    await page.screenshot({ path: shots + 'panel.png' });
    for (const re of [/product created/, /draft listing created/, /photos? attached/, /took \d+ ms/]) assert.match(log, re);
  });
  await step('pressing twice never makes duplicates', async () => {
    const ids = (await state()).listings.map((l) => l.printifyId + l.etsyId).join();
    await page.click('#publishBtn');
    await status(/Already up to date/);
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('kettle-moth-choice')); const go = () => fetch('/api/publish', { method: 'POST', body: JSON.stringify(c) }).then((r) => r.text()); return Promise.all([go(), go()]); });
    const s = await state();
    assert.equal(s.drafts, 4);
    assert.equal(s.listings.map((l) => l.printifyId + l.etsyId).join(), ids);
  });
  await step('a new price updates the same listings', async () => {
    const ids = (await state()).listings.map((l) => l.etsyId).join();
    await page.fill('input[data-kind=price][data-product=mug]', '24.5');
    await page.click('#publishBtn');
    await status(/Done/);
    const s = await state();
    assert.equal(s.drafts, 4);
    assert.equal(s.listings.map((l) => l.etsyId).join(), ids);
    assert.match(await page.locator('.drafts li[data-key="owl:mug"] .dprice').textContent(), /^\$24\.50/);
  });
  await step('Etsy failure: failed list, then Retry delivers only those', async () => {
    await page.getByText('Slow Tides', { exact: true }).first().click();
    await page.check('#failSwitch');
    await page.click('#publishBtn');
    await status(/failed list/);
    assert.equal(await page.locator('.failbox li').count(), 2);
    assert.equal((await state()).drafts, 6);
    await page.uncheck('#failSwitch');
    await page.waitForSelector('text=Etsy is back');
    const from = (await state()).log.length;
    await page.click('#retryBtn');
    await status(/Done/);
    const s = await state();
    const after = s.log.slice(from);
    assert.equal(after.filter((e) => /draft listing created/.test(e.msg)).length, 2);
    assert.equal(after.filter((e) => /product created/.test(e.msg)).length, 0);
    assert.equal(s.drafts, 8);
    assert.equal(await page.locator('.failbox').count(), 0);
  });
  await step('a sample order goes through to shipped with tracking', async () => {
    await page.click('#orderBtn');
    await status(/shipped/);
    assert.equal(await page.locator('.track li.done').count(), 5);
    assert.match(await page.textContent('.trk'), /SIM-1001-\d+/);
    await page.locator('#orders').scrollIntoViewIfNeeded();
  });
  await step('a second visitor sees none of it', async () => {
    const other = await open(390, 844);
    assert.equal(await other.locator('.drafts li').count(), 0);
    assert.ok(await other.isDisabled('#orderBtn'));
    await noSideScroll(other);
    await other.screenshot({ path: shots + 'mobile.png', fullPage: true });
    await step('phone: publish, fail, order, no sideways scrolling', async () => {
      await other.check('#failSwitch');
      await other.click('#publishBtn');
      await other.waitForSelector('.failbox');
      await noSideScroll(other);
      await other.screenshot({ path: shots + 'mobile-failed.png' });
      await other.click('#orderBtn');
      await other.waitForSelector('.track li.done:nth-child(5)');
      await noSideScroll(other);
      await other.screenshot({ path: shots + 'mobile-order.png' });
    });
  });
  await step('keyboard and reset', async () => {
    await page.focus('#panelClose');
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#panel'));
    await page.focus('#publishBtn');
    await page.keyboard.press('Enter');
    await status(/Done|up to date/);
    await page.click('#resetBtn');
    await status(/Demo reset/);
    assert.equal(await page.locator('.drafts li').count(), 0);
    assert.equal((await state()).drafts, 0);
    await page.click('#howLink');
    assert.ok(await page.isVisible('.how li >> nth=0'));
  });
  assert.deepEqual(errors, []);
  console.log(`${passed} browser checks passed, no console errors`);
} catch (err) {
  console.error(err, errors);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server?.kill();
}

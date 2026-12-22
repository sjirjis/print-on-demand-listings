// Renders each design to a print-size PNG, used only by the real Printify mode.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { DESIGNS } from '../public/shared/art.js';

const root = new URL('../public/', import.meta.url);
const font = readFileSync(new URL('vendor/bricolage-grotesque-latin-800-normal.woff2', root)).toString('base64');
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'msedge' }));
const page = await browser.newPage({ viewport: { width: 3000, height: 3000 } });
for (const d of DESIGNS) {
  await page.setContent(`<style>@font-face{font-family:'Bricolage Grotesque';font-weight:800;src:url(data:font/woff2;base64,${font})}body{margin:0}svg{display:block}</style><svg width="3000" height="3000" viewBox="0 0 400 400">${d.svg}</svg>`);
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ omitBackground: true });
  writeFileSync(new URL(`designs/${d.id}.png`, root), png);
  console.log(d.id, Math.round(png.length / 1024), 'KB');
}
await browser.close();

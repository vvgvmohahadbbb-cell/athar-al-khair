#!/usr/bin/env node
/** يلتقط صورًا حقيقية من اللعبة بأحجام هواتف. */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..', 'dist');
const OUT = '/downloads/shots';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--no-sandbox']
});

const errors = [];
async function session(w, h, tag) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(tag + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push(tag + ' pageerror: ' + e.message));
  await page.goto(base, { waitUntil: 'load', timeout: 40000 });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 60000 });
  await page.screenshot({ path: `${OUT}/${tag}-00-menu.png` });
  await page.click('#btn-new');
  await page.waitForSelector('#screen-create:not(.hidden)', { timeout: 8000 });
  await page.screenshot({ path: `${OUT}/${tag}-01-create.png` });
  await page.click('#btn-create-start');
  await page.waitForSelector('#hud:not(.hidden)', { timeout: 10000 });
  await page.waitForTimeout(1500);
  await page.click('#btn-tutorial-skip').catch(() => {});
  await page.waitForTimeout(1200);

  // 1) شارع على مستوى الأرض مع شخصيات
  await page.evaluate(() => { window.__ATHAR__.teleport('market'); window.__ATHAR__.setCamera(2.6, 0.22, 7.2); });
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${OUT}/${tag}-02-street-market.png` });

  await page.evaluate(() => { window.__ATHAR__.teleport('mosque'); window.__ATHAR__.setCamera(2.2, 0.2, 7.6); });
  await page.waitForTimeout(2400);
  await page.screenshot({ path: `${OUT}/${tag}-03-street-mosque.png` });

  // 2) مقارنة حي منخفض النور وحي عالي النور في صورة واحدة
  await page.evaluate(() => window.__ATHAR__.setLights({
    mosque: 96, park: 92, school: 88, market: 6, residential: 4, care: 7
  }));
  await page.evaluate(() => window.__ATHAR__.enterCity());
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${OUT}/${tag}-04-light-compare.png` });

  // 3) صورة مدينة واسعة
  await page.evaluate(() => window.__ATHAR__.setLights({
    mosque: 78, park: 70, school: 62, market: 45, residential: 38, care: 55
  }));
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/${tag}-05-city-wide.png` });

  // 4) موقف مفتوح
  await page.evaluate(() => window.__ATHAR__.exitCity());
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const ids = window.__ATHAR__.npcIdsWithSituation();
    if (ids[0]) window.__ATHAR__.gotoNpc(ids[0]);
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__ATHAR__.openNearest());
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${tag}-06-dialog.png` });
  await page.evaluate(() => { const b = document.querySelector('#dialog-choices .choice.good'); if (b) b.click(); });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/${tag}-07-result.png` });
  await page.close();
}

await session(844, 390, 'phone390');
await session(568, 320, 'phone320');
await browser.close();
server.close();
console.log(errors.length ? 'أخطاء:\n' + errors.join('\n') : 'لا أخطاء في الكونسول');
console.log(fs.readdirSync(OUT).sort().join('\n'));

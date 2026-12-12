import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = '/downloads/build/athar-al-khair/dist';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
page.on('console', (m) => console.log('[' + m.type() + ']', m.text()));
page.on('pageerror', (e) => console.log('[pageerror]', e.message, '\n', (e.stack||'').split('\n').slice(0,6).join('\n')));
await page.goto(base, { waitUntil: 'load' });
await page.waitForTimeout(12000);
const st = await page.evaluate(() => ({
  menu: !document.getElementById('screen-menu').classList.contains('hidden'),
  loading: !document.getElementById('screen-loading').classList.contains('hidden'),
  loadText: document.getElementById('load-text').textContent,
  hasDebug: !!window.__ATHAR__
}));
console.log('STATE', JSON.stringify(st));
await page.screenshot({ path: '/downloads/shots/debug.png' });
await browser.close(); server.close();

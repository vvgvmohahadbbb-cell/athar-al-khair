import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/downloads/build/athar-al-khair/dist'; const OUT='/downloads/final';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
await page.click('#btn-create-start');
await page.waitForTimeout(4500);
const skip = await page.$('#btn-tutorial-skip'); if (skip) await skip.click().catch(()=>{});
await page.evaluate(()=>{ window.__ATHAR__.setTime(0.5); });
await page.addStyleTag({content:'#hud,.hud-stats,.hud-tools,.action-bar,#toast,.tutorial,.neighborhood-panel,.city-panel,#btn-city-view,#btn-interact,.fab,.top-actions{display:none !important;}'});
await page.waitForTimeout(1500);
const shots = [
  ['city-overview', ()=>{ window.__ATHAR__.enterCity(); }],
  ['city-plaza', ()=>{ window.__ATHAR__.exitCity(); window.__ATHAR__.place(0, 16); window.__ATHAR__.setCamera(3.14, 0.05, 5.1); }],
  ['city-market', ()=>{ window.__ATHAR__.place(30, 16); window.__ATHAR__.setCamera(3.14, 0.05, 5.1); }],
  ['city-mosque', ()=>{ window.__ATHAR__.place(-30, 4); window.__ATHAR__.setCamera(3.14, 0.05, 5.1); }],
  ['city-school', ()=>{ window.__ATHAR__.place(30, -20); window.__ATHAR__.setCamera(3.14, 0.05, 5.1); }]
];
for (const [name, fn] of shots) {
  await page.evaluate(fn);
  await page.waitForTimeout(name === 'city-overview' ? 3200 : 1400);
  await page.screenshot({path:`${OUT}/${name}.png`});
}
console.log(JSON.stringify(await page.evaluate(()=>window.__ATHAR__.renderInfo())));
console.log(errs.length?'ERR '+errs.slice(0,4).join(' | '):'no console errors');
await browser.close(); server.close();

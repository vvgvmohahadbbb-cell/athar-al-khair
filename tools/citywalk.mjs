import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/downloads/build/athar-al-khair/dist'; const OUT='/downloads/final';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:430,height:800},deviceScaleFactor:1});
const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
await page.click('#btn-create-start');
await page.waitForTimeout(4000);
const skip = await page.$('#btn-tutorial-skip'); if (skip) { await skip.click().catch(()=>{}); }
await page.waitForTimeout(1200);
const info = await page.evaluate(()=>{ const A=window.__ATHAR__; return {archs:(A.state.npcArchs||null), day:A.debugInfo().day, ok:!!A}; });
console.log(JSON.stringify(info));
const targets = [['abdulrahman','elder'],['amina','woman'],['abusaad','merchant'],['samir','laborer'],['yusuf','young'],['adam','child']];
for (const [id,tag] of targets) {
  const ok = await page.evaluate((n)=>{ const A=window.__ATHAR__; A.setCamera(0.6,0.22,4.6); return A.gotoNpc(n); }, id);
  await page.waitForTimeout(1300);
  await page.screenshot({path:`${OUT}/city-${tag}.png`});
  console.log(id, ok);
}
console.log(errs.length?'ERR '+errs.slice(0,3).join(' | '):'no console errors');
await browser.close(); server.close();

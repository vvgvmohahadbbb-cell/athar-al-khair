import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/downloads/build/athar-al-khair/dist'; const OUT='/downloads/final16';
fs.mkdirSync(OUT,{recursive:true});
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
const CLEAN='#hud,#tutorial,#toasts,#vignette,#screen-cityview,#stick-base,#stick-knob,.hud-stats,.hud-tools,.cityview-bar,.city-list,.city-detail,#btn-interact,.action-bar,.neighborhood-panel,.top-actions,.fab{display:none !important;}';
const shots=[
  ['city-overview', ()=>{ window.__ATHAR__.enterCity(); }, 3400],
  ['street-plaza',  ()=>{ window.__ATHAR__.exitCity(); window.__ATHAR__.place(0, 20); window.__ATHAR__.setCamera(3.14, 0.06, 5.1); }, 1500],
  ['street-market', ()=>{ window.__ATHAR__.place(6, -6); window.__ATHAR__.setCamera(2.2, 0.05, 5.1); }, 1400],
  ['street-school', ()=>{ window.__ATHAR__.place(46, -18); window.__ATHAR__.setCamera(3.14, 0.05, 5.1); }, 1400],
  ['street-gate',   ()=>{ window.__ATHAR__.place(0, 50); window.__ATHAR__.setCamera(0.0, 0.03, 5.1); }, 1400],
  ['street-wall',   ()=>{ window.__ATHAR__.place(60, 44); window.__ATHAR__.setCamera(1.6, 0.05, 5.1); }, 1400],
  ['inside-mosque', ()=>{ window.__ATHAR__.place(-46, -40); window.__ATHAR__.setCamera(0, 0.02, 3.1); }, 1600],
  ['inside-school', ()=>{ window.__ATHAR__.place(52.4, -38.4); window.__ATHAR__.setCamera(0, 0.02, 2.9); }, 1600]
];
for (const vp of [{width:390,height:844},{width:320,height:568}]) {
  const tag = vp.width;
  const page=await browser.newPage({viewport:vp,deviceScaleFactor:1});
  const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await page.goto(base,{waitUntil:'load'});
  await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
  await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
  await page.click('#btn-create-start');
  await page.waitForTimeout(4600);
  const skip=await page.$('#btn-tutorial-skip'); if(skip) await skip.click().catch(()=>{});
  await page.evaluate(()=>{ window.__ATHAR__.setTime(0.42); });
  await page.addStyleTag({content:CLEAN});
  await page.waitForTimeout(1400);
  for (const [name,fn,wait] of shots) {
    await page.evaluate(fn);
    await page.waitForTimeout(wait);
    await page.screenshot({path:`${OUT}/${tag}-${name}.png`});
  }
  console.log(tag, JSON.stringify(await page.evaluate(()=>window.__ATHAR__.renderInfo())));
  console.log(tag, errs.length?'ERR '+errs.slice(0,4).join(' | '):'no console errors');
  await page.close();
}
await browser.close(); server.close();

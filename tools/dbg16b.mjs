import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/downloads/build/athar-al-khair/dist'; const OUT='/downloads/final16';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:300,height:520}});
page.on('pageerror',e=>console.log('PAGEERROR',e.message));
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)'); await page.click('#btn-create-start');
await page.waitForTimeout(4600);
const skip=await page.$('#btn-tutorial-skip'); if(skip) await skip.click().catch(()=>{});
await page.evaluate(()=>{ window.__ATHAR__.setTime(0.42); });
await page.addStyleTag({content:'#hud,#tutorial,#toasts,#vignette,#screen-cityview,#labels,#stick-base,#stick-knob,.hud-stats,.hud-tools,[class*="banner"]{display:none !important;}'});
await page.waitForTimeout(900);
const cases=[
 ['mos-a', -46, -43, 0, 3.0],
 ['mos-b', -46, -37.5, 3.14, 3.0],
 ['sch-a', 52.4, -41.5, 0, 2.6],
];
for (const [n,x,z,yaw,dist] of cases) {
  await page.evaluate(([x,z,yaw,dist])=>{ const A=window.__ATHAR__; A.place(x,z); A.setCamera(yaw,0.02,dist); }, [x,z,yaw,dist]);
  await page.waitForTimeout(1200);
  const info = await page.evaluate(()=>{ const A=window.__ATHAR__; return {p:A.playerPos(), d:A.debugInfo()}; });
  console.log(n, JSON.stringify(info));
  await page.screenshot({path:`${OUT}/dbg-${n}.png`});
}
await browser.close(); server.close();

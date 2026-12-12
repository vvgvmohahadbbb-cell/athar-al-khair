import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/downloads/build/athar-al-khair/dist'; const OUT='/downloads/final';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:900,height:900},deviceScaleFactor:2});
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
await page.click('#btn-viewer-create'); await page.waitForSelector('#screen-viewer:not(.hidden)');
await page.waitForTimeout(1800);
const views = [['side',[2.2,1.3,0.1]],['back',[0.1,1.3,-2.2]],['threeq',[1.6,1.6,1.6]],['above',[0.4,2.6,0.9]]];
for (const [name,pos] of views) {
  await page.evaluate((p)=>{
    const pv=window.__PREVIEW__;
    pv.dragging=true; // يوقف الدوران التلقائي
    pv.camera.position.set(p[0],p[1],p[2]);
    pv.camera.lookAt(0,1.0,0);
  }, pos);
  await page.waitForTimeout(700);
  await page.locator('.viewer-stage').screenshot({path:`${OUT}/zoom-${name}.png`});
}
console.log('closeups done');
await browser.close(); server.close();

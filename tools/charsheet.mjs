import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/downloads/build/athar-al-khair/dist'; const OUT='/downloads/final';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:520,height:760},deviceScaleFactor:1});
const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
await page.click('#btn-viewer-create'); await page.waitForSelector('#screen-viewer:not(.hidden)');
await page.addStyleTag({content:'.viewer-stage{height:620px !important;width:440px !important;min-height:620px !important;}'});
await page.waitForTimeout(800);
const FRAME={child:[2.75,0.62]};
const archs = process.argv[2] ? process.argv[2].split(',') : ['player','elder','young','woman','child','merchant','laborer'];
for (const a of archs) {
  const [r,y] = FRAME[a] || [4.05,0.98];
  await page.evaluate(([x,rr,yy])=>{ window.__PREVIEW__.showArch(x); window.__PREVIEW__.frame(rr,yy); window.__PREVIEW__._resize(); }, [a,r,y]);
  await page.waitForTimeout(700);
  for (const ang of ['front','back','left','right','top']) {
    await page.click(`#screen-viewer [data-angle="${ang}"]`);
    await page.evaluate(()=>window.__PREVIEW__._resize());
    await page.waitForTimeout(180);
    await page.locator('.viewer-stage').screenshot({path:`${OUT}/sheet-${a}-${ang}.png`});
  }
  // إطار مشي: أمامي وجانبي
  await page.click('#screen-viewer [data-angle="front"]');
  await page.evaluate(()=>{ window.__PREVIEW__.setWalk(true); });
  await page.waitForTimeout(260);
  await page.locator('.viewer-stage').screenshot({path:`${OUT}/sheet-${a}-walk.png`});
  await page.click('#screen-viewer [data-angle="left"]');
  await page.waitForTimeout(180);
  await page.locator('.viewer-stage').screenshot({path:`${OUT}/sheet-${a}-walkside.png`});
  await page.evaluate(()=>window.__PREVIEW__.setWalk(false));
}
console.log(errs.length?'ERR '+errs.slice(0,3).join(' | '):'no console errors');
await browser.close(); server.close();

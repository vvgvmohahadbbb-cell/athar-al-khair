import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = '/downloads/build/athar-al-khair/dist';
const OUT = '/downloads/shots2'; fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml' };
const server = http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox'] });
const errs=[];
async function run(w,h,tag){
  const page = await browser.newPage({ viewport:{width:w,height:h} });
  page.on('pageerror', e=>errs.push(tag+': '+e.message));
  await page.goto(base,{waitUntil:'load'});
  await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
  await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
  await page.click('#btn-create-start'); await page.waitForSelector('#hud:not(.hidden)');
  await page.waitForTimeout(1200);
  await page.click('#btn-tutorial-skip').catch(()=>{});
  await page.evaluate(()=>window.__ATHAR__.setLights({mosque:72,market:66,school:62,residential:60,park:76,care:64}));
  // 1) اللاعب من الأمام (وجهه نحو الكاميرا) في الحديقة المفتوحة
  await page.evaluate(()=>{ window.__ATHAR__.teleport('park'); window.__ATHAR__.place(0,34); window.__ATHAR__.setCamera(0.2,0.05,2.7); window.__ATHAR__.faceCamera(); });
  await page.waitForTimeout(1600);
  await page.evaluate(()=>window.__ATHAR__.faceCamera());
  await page.waitForTimeout(500);
  await page.screenshot({path:`${OUT}/${tag}-A-player-face.png`});
  // 2) مشهد شارع مفتوح
  await page.evaluate(()=>{ window.__ATHAR__.place(0,34); window.__ATHAR__.setCamera(2.6,0.2,6.4); });
  await page.waitForTimeout(2000);
  await page.screenshot({path:`${OUT}/${tag}-B-street.png`});
  // 3) بورتريه شخصيتين
  const ids=['salim','noor'];
  for(let i=0;i<2;i++){
    await page.evaluate((id)=>{
      window.__ATHAR__.hidePlayer(true);
      window.__ATHAR__.place(0,30); window.__ATHAR__.setCamera(0,0.04,6.2);
      window.__ATHAR__.placeNpc(id,0,33.4); window.__ATHAR__.faceNpc(id,0.15);
    },ids[i]);
    await page.waitForTimeout(1500);
    await page.screenshot({path:`${OUT}/${tag}-C${i+1}-${ids[i]}.png`});
    await page.evaluate(()=>window.__ATHAR__.hidePlayer(false));
  }
  await page.close();
}
await run(844,390,'p390');
await run(568,320,'p320');
await browser.close(); server.close();
console.log(errs.length?'ERR '+errs.slice(0,3).join(' | '):'no console errors');

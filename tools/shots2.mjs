import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = '/downloads/build/athar-al-khair/dist';
const OUT = '/downloads/shots2'; fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml' };
const server = http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox'] });
const errs = [];
async function run(w,h,tag){
  const page = await browser.newPage({ viewport:{width:w,height:h} });
  page.on('pageerror', e=>errs.push(tag+': '+e.message));
  page.on('console', m=>{ if(m.type()==='error') errs.push(tag+': '+m.text()); });
  await page.goto(base,{waitUntil:'load'});
  await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
  await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
  await page.click('#btn-create-start'); await page.waitForSelector('#hud:not(.hidden)');
  await page.waitForTimeout(1200);
  await page.click('#btn-tutorial-skip').catch(()=>{});
  // نور متوسط لشارع مقروء
  await page.evaluate(()=>window.__ATHAR__.setLights({mosque:70,market:64,school:60,residential:58,park:74,care:62}));
  await page.waitForTimeout(900);
  // 1) اللاعب عن قرب
  await page.evaluate(()=>{ window.__ATHAR__.place(0,4); window.__ATHAR__.setCamera(2.9,0.06,2.6); });
  await page.waitForTimeout(1400);
  await page.screenshot({path:`${OUT}/${tag}-player-close.png`});
  // 2) مشهد شارع
  await page.evaluate(()=>{ window.__ATHAR__.teleport('residential'); window.__ATHAR__.setCamera(2.5,0.16,5.4); });
  await page.waitForTimeout(2200);
  await page.screenshot({path:`${OUT}/${tag}-street.png`});
  // 3) شخصيتان مختلفتان عن قرب
  const ids = await page.evaluate(()=>['salim','jana']);
  for (let i=0;i<ids.length;i++){
    await page.evaluate((id)=>{
      const p = window.__ATHAR__.npcPos(id);
      if (p) { window.__ATHAR__.place(p.x, p.z + 0.2); window.__ATHAR__.hidePlayer(true); window.__ATHAR__.setCamera(Math.PI, 0.02, 2.4); }
    }, ids[i]);
    await page.waitForTimeout(1500);
    await page.screenshot({path:`${OUT}/${tag}-npc${i+1}-${ids[i]}.png`});
    await page.evaluate(()=>window.__ATHAR__.hidePlayer(false));
  }
  await page.close();
}
await run(844,390,'p390');
await run(568,320,'p320');
await browser.close(); server.close();
console.log(errs.length? 'ERR '+errs.slice(0,3).join(' | ') : 'no console errors');
console.log(fs.readdirSync(OUT).sort().join('\n'));

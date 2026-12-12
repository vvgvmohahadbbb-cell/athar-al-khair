import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = '/downloads/build/athar-al-khair/dist';
const OUT = '/downloads/final'; fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml' };
const server = http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox'] });
const errs=[];
async function run(w,h,tag){
  const page = await browser.newPage({ viewport:{width:w,height:h} });
  page.on('pageerror', e=>errs.push(tag+': '+e.message));
  page.on('console', m=>{ if(m.type()==='error') errs.push(tag+': '+m.text()); });
  await page.goto(base,{waitUntil:'load'});
  await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
  await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
  await page.click('#btn-create-start'); await page.waitForSelector('#hud:not(.hidden)');
  await page.waitForTimeout(1400);
  await page.click('#btn-tutorial-skip').catch(()=>{});
  // فرق نور حاد: نصف المدينة مضيء ونصفها باهت
  await page.evaluate(()=>window.__ATHAR__.setLights({mosque:94, park:88, school:80, market:9, residential:4, care:12}));
  await page.waitForTimeout(5200); // حتى تختفي التنبيهات
  // 1) المدينة واسعة
  await page.evaluate(()=>window.__ATHAR__.enterCity());
  await page.waitForTimeout(3000);
  await page.screenshot({path:`${OUT}/${tag}-1-city-wide.png`});
  // 2) شارع في حي مضيء
  await page.evaluate(()=>{ window.__ATHAR__.exitCity(); });
  await page.waitForTimeout(1600);
  await page.evaluate(()=>{ window.__ATHAR__.teleport('mosque'); window.__ATHAR__.setCamera(2.4,0.17,6.2); });
  await page.waitForTimeout(4200);
  await page.screenshot({path:`${OUT}/${tag}-2-street-lit.png`});
  // 3) نفس الشارع في حي باهت (الحد الأدنى للظلام)
  await page.evaluate(()=>{ window.__ATHAR__.teleport('residential'); window.__ATHAR__.setCamera(2.4,0.17,6.2); });
  await page.waitForTimeout(4200);
  await page.screenshot({path:`${OUT}/${tag}-3-street-dim.png`});
  // 4) اللاعب عن قرب من الأمام في شارع مفتوح
  await page.evaluate(()=>{ window.__ATHAR__.teleport('market'); window.__ATHAR__.place(-23,4); window.__ATHAR__.setCamera(0.1,0.05,2.9); });
  await page.waitForTimeout(1200);
  await page.evaluate(()=>window.__ATHAR__.faceCamera());
  await page.waitForTimeout(3800);
  await page.screenshot({path:`${OUT}/${tag}-4-player.png`});
  await page.close();
}
await run(844,390,'p390');
await run(568,320,'p320');
await browser.close(); server.close();
console.log(errs.length?'ERR '+errs.slice(0,3).join(' | '):'no console errors');
console.log(fs.readdirSync(OUT).sort().join('\n'));

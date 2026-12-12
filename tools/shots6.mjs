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
const page = await browser.newPage({ viewport:{width:844,height:390} });
page.on('pageerror', e=>errs.push('pageerror: '+e.message));
page.on('console', m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
await page.click('#btn-create-start'); await page.waitForSelector('#hud:not(.hidden)');
await page.waitForTimeout(1400);
await page.click('#btn-tutorial-skip').catch(()=>{});
await page.evaluate(()=>window.__ATHAR__.setLights({mosque:92, park:86, school:78, market:14, residential:8, care:20}));
await page.waitForTimeout(5000);
// المدينة من فوق: هل بقيت فراغات
await page.evaluate(()=>window.__ATHAR__.enterCity());
await page.waitForTimeout(2600);
await page.screenshot({path:`${OUT}/p390-city-fill.png`});
await page.evaluate(()=>window.__ATHAR__.exitCity());
await page.waitForTimeout(1400);
// خارج السور: الحقول
await page.evaluate(()=>{ window.__ATHAR__.place(0,-62); window.__ATHAR__.setCamera(0.15,0.30,8.5); });
await page.waitForTimeout(2400);
await page.screenshot({path:`${OUT}/p390-fields.png`});
// زاوية المدينة
await page.evaluate(()=>{ window.__ATHAR__.place(-56,46); window.__ATHAR__.setCamera(2.3,0.22,7.0); });
await page.waitForTimeout(2400);
await page.screenshot({path:`${OUT}/p390-corner.png`});
// اللاعب في حي مضيء (لون الأرض)
await page.evaluate(()=>{ window.__ATHAR__.teleport('mosque'); window.__ATHAR__.place(-23,4); window.__ATHAR__.setCamera(0.1,0.05,3.0); });
await page.waitForTimeout(1200);
await page.evaluate(()=>window.__ATHAR__.faceCamera());
await page.waitForTimeout(2600);
await page.screenshot({path:`${OUT}/p390-player-lit.png`});
// قياس: استدعاءات الرسم والمثلثات + زمن الإطار على مُصيّر برمجي
const info = await page.evaluate(()=>window.__ATHAR__.renderInfo());
const perf = await page.evaluate(()=>new Promise((res)=>{
  const t=[]; let last=performance.now(); const end=last+4000;
  function tick(){ const n=performance.now(); t.push(n-last); last=n; if(n<end) requestAnimationFrame(tick); else {
    t.sort((a,b)=>a-b); const avg=t.reduce((a,b)=>a+b,0)/t.length;
    res({frames:t.length, avgMs:+avg.toFixed(2), p95Ms:+t[Math.floor(t.length*0.95)].toFixed(2), fps:+(1000/avg).toFixed(1)});
  }}
  requestAnimationFrame(tick);
}));
console.log('RENDER '+JSON.stringify(info));
console.log('PERF '+JSON.stringify(perf));
await page.close(); await browser.close(); server.close();
console.log(errs.length?'ERR '+errs.slice(0,3).join(' | '):'no console errors');

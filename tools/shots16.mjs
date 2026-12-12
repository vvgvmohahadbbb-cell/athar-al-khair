import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/downloads/build/athar-al-khair/dist'; const OUT='/downloads/final16';
const W=Number(process.argv[2]||390), H=Number(process.argv[3]||844);
const ONLY=process.argv[4]||'';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:W,height:H}});
const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)'); await page.click('#btn-create-start');
await page.waitForTimeout(4500);
const skip=await page.$('#btn-tutorial-skip'); if(skip) await skip.click().catch(()=>{});
await page.evaluate(()=>{ window.__ATHAR__.setTime(0.40); window.__ATHAR__.setQuality('medium'); });
await page.addStyleTag({content:'#hud,#tutorial,#toasts,#vignette,#screen-cityview,#labels,#stick-base,#stick-knob,.hud-stats,.hud-tools,[class*="banner"],.namelabel{display:none !important;}'});
await page.waitForTimeout(1500);
const S={
 'overview': [()=>{ const A=window.__ATHAR__; A.setFov(80); A.setFog(330,780); A.hidePlayer(true); A.hideClouds(true); A.lookFrom(0,140,142,0,0,26); }, 2200],
 'gate-in':  [()=>{ const A=window.__ATHAR__; A.setFov(68); A.setFog(400,1000); A.hidePlayer(true); A.hideClouds(true); A.lookFrom(0,3.4,33,0,5.2,63); }, 1500],
 'gate-out': [()=>{ const A=window.__ATHAR__; A.setFov(68); A.setFog(400,1000); A.hideClouds(true); A.lookFrom(0,3.4,92,0,5.2,63); }, 1500],
 'gate-obl': [()=>{ const A=window.__ATHAR__; A.setFov(70); A.setFog(400,1000); A.hideClouds(true); A.lookFrom(17,5.5,47,0,4.2,63); }, 1500],
 'mosque':   [()=>{ const A=window.__ATHAR__; A.setFov(78); A.setFog(500,1200); A.hidePlayer(true); A.hideClouds(true); A.setFov(80); A.lookFrom(-46,6.4,-36.8,-46,0.2,-42.6); }, 1600],
 'school':   [()=>{ const A=window.__ATHAR__; A.setFov(100); A.setFog(500,1200); A.hidePlayer(true); A.hideClouds(true); A.lookFrom(47.7,4.2,-35.0,53.4,1.1,-42.8); }, 1600],
 'street':   [()=>{ const A=window.__ATHAR__; A.clearLook(); A.setFov(58); A.setFog(150,330); A.hidePlayer(false); A.hideClouds(false); A.place(-4,16); A.setCamera(2.6,0.06,5.1); }, 1700]
};
const D={
 'ov2': [()=>{ const A=window.__ATHAR__; A.setFov(80); A.setFog(330,780); A.hidePlayer(true); A.hideClouds(true); A.place(0,0); A.lookFrom(0,140,142,0,0,26); }, 2200],
 'gate-open2':[()=>{ const A=window.__ATHAR__; A.setFov(72); A.setFog(400,1000); A.hideClouds(true); A.hidePlayer(true); A.place(0,57); A.lookFrom(4.6,3.4,50,0,3.6,68); }, 2400],
 'gate-open': [()=>{ const A=window.__ATHAR__; A.setFov(68); A.setFog(400,1000); A.hideClouds(true); A.hidePlayer(true); A.openGate(true); A.setFov(62); A.lookFrom(11,4.4,34,0,4.6,63); }, 2400],
 'gate-thru': [()=>{ const A=window.__ATHAR__; A.setFov(70); A.setFog(400,1000); A.hideClouds(true); A.hidePlayer(true); A.place(0,72); A.lookFrom(0,2.4,76,0,3.4,60); }, 2200],
 'dbg-plan': [()=>{ const A=window.__ATHAR__; A.setFov(60); A.setFog(500,1200); A.hidePlayer(true); A.lookFrom(0,72,34,0,0,62); }, 1800],
 'dbg-obl':  [()=>{ const A=window.__ATHAR__; A.setFov(70); A.setFog(400,1000); A.lookFrom(16,5.5,50,0,4,63); }, 1600],
 'dbg-eye':  [()=>{ const A=window.__ATHAR__; A.setFov(64); A.setFog(400,1000); A.lookFrom(0,1.9,56,0,4.2,63.5); }, 1600]
};
Object.assign(S,D);
const order = ONLY ? ONLY.split(',') : Object.keys(S);
for (const name of order) {
  const [fn,wait]=S[name];
  await page.evaluate(fn); await page.waitForTimeout(wait);
  await page.screenshot({path:`${OUT}/${W}-${name}.png`});
  console.log('shot',W,name);
}
console.log(W, JSON.stringify(await page.evaluate(()=>window.__ATHAR__.renderInfo())));
console.log(W, errs.length?'ERR '+errs.slice(0,3).join(' | '):'no console errors');
await browser.close(); server.close();

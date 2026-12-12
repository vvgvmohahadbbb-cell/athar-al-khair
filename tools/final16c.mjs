import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/downloads/build/athar-al-khair/dist'; const OUT='/downloads/final16';
const W=Number(process.argv[2]||390), H=Number(process.argv[3]||844), SET=process.argv[4]||'all';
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
await page.waitForTimeout(4600);
const skip=await page.$('#btn-tutorial-skip'); if(skip) await skip.click().catch(()=>{});
await page.evaluate(()=>{ window.__ATHAR__.setTime(0.42); window.__ATHAR__.setQuality('medium'); });
await page.addStyleTag({content:'#hud,#tutorial,#toasts,#vignette,#screen-cityview,#labels,#stick-base,#stick-knob,.hud-stats,.hud-tools,[class*="banner"],.namelabel{display:none !important;}'});
await page.waitForTimeout(1200);
const S={
 'city-overview': [()=>{ window.__ATHAR__.enterCity(); }, 4600],
 'gate':          [()=>{ window.__ATHAR__.exitCity(); }, 2600],
 'gate2':         [()=>{ window.__ATHAR__.place(0, 55); window.__ATHAR__.setCamera(3.14, 0.10, 5.1); }, 1700],
 'plaza':         [()=>{ window.__ATHAR__.place(-6, 14); window.__ATHAR__.setCamera(2.5, 0.05, 5.1); }, 1600],
 'market':        [()=>{ window.__ATHAR__.place(6, -8); window.__ATHAR__.setCamera(2.0, 0.05, 5.1); }, 1600],
 'mosque':        [()=>{ window.__ATHAR__.place(-46, -40.5); window.__ATHAR__.setCamera(0, 0.02, 3.0); }, 1600],
 'school':        [()=>{ window.__ATHAR__.place(52.4, -41.2); window.__ATHAR__.setCamera(0, 0.02, 2.4); }, 1600],
 'mosque-out':    [()=>{ window.__ATHAR__.place(-46, -32); window.__ATHAR__.setCamera(0, 0.06, 5.6); }, 1600]
};
const order = SET==='all' ? ['city-overview','gate','gate2','plaza','market','mosque','school']
  : SET==='small' ? ['city-overview','gate','gate2','mosque','school']
  : SET.split(',');
for (const name of order) {
  const [fn,wait]=S[name];
  await page.evaluate(fn); await page.waitForTimeout(wait);
  await page.screenshot({path:`${OUT}/${W}-${name}.png`});
  console.log('shot',W,name);
}
console.log(W, JSON.stringify(await page.evaluate(()=>window.__ATHAR__.renderInfo())));
console.log(W, errs.length?'ERR '+errs.slice(0,3).join(' | '):'no console errors');
await browser.close(); server.close();

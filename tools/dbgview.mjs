import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = '/downloads/build/athar-al-khair/dist';
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml' };
const server = http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox'] });
const page = await browser.newPage({ viewport:{width:844,height:390} });
page.on('pageerror', e=>console.log('PAGEERR', e.message));
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await page.click('#btn-new'); await page.waitForSelector('#screen-create:not(.hidden)');
await page.click('#btn-viewer-create');
await page.waitForSelector('#screen-viewer:not(.hidden)');
await page.waitForTimeout(2000);
const info = await page.evaluate(()=>{
  const p = window.__PREVIEW__;
  if (!p) return {no:'preview'};
  const cv = p.canvas;
  return {
    canvas:{w:cv.clientWidth,h:cv.clientHeight,aw:cv.width,ah:cv.height},
    hasChar: !!p.char,
    children: p.pivot ? p.pivot.children.length : -1,
    charPos: p.char ? p.char.group.position.toArray() : null,
    charVisible: p.char ? p.char.group.visible : null,
    charMeshes: p.char ? (()=>{let n=0;p.char.group.traverse(o=>{if(o.isMesh)n++});return n;})() : -1,
    cam: p.camera.position.toArray(),
    rect: cv.getBoundingClientRect().toJSON()
  };
});
console.log(JSON.stringify(info,null,1));
await page.screenshot({path:'/downloads/final/dbg-view.png'});
await browser.close(); server.close();

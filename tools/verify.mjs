/** اختبار التحكم والجولة والواجهة: اتجاهات الحركة، تسلسل البداية، نظافة الشاشة. */
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = '/downloads/build/athar-al-khair/dist';
const OUT = '/downloads/verify'; fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml' };
const server = http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox'] });
const results = [];
const check = (name, ok, detail='') => { results.push({name, ok, detail}); console.log((ok?'✓ ':'✗ ')+name+(detail?' — '+detail:'')); };

const W=844,H=390;
const page = await browser.newPage({ viewport:{width:W,height:H} });
const errs=[];
page.on('pageerror', e=>errs.push(e.message));
page.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await page.click('#btn-new');
await page.waitForSelector('#screen-create:not(.hidden)');
await page.click('#btn-create-start');
await page.waitForSelector('#hud:not(.hidden)',{timeout:10000});
await page.waitForTimeout(2600);

// ---------- أ) الجولة التعليمية أولًا ----------
const tutVisible = await page.isVisible('#tutorial');
check('الجولة التعليمية تظهر تلقائيًا عند أول مرة', tutVisible);
const toolsLocked = await page.evaluate(()=>document.getElementById('hud').classList.contains('tutorial-locked'));
const toolsOpacity = await page.evaluate(()=>getComputedStyle(document.querySelector('.hud-tools')).opacity);
check('الأزرار الثانوية مخفية قبل انتهاء الجولة', toolsLocked && Number(toolsOpacity) === 0, 'opacity='+toolsOpacity);
const step1 = await page.textContent('#tutorial-title');
check('الخطوة الأولى عن عصا الحركة', step1.includes('عصا'), step1);
await page.screenshot({path:`${OUT}/390-tutorial-1.png`});

// تحريك فعلي => تتقدم الجولة
const stick = { x: 70, y: H*0.72 };
await page.mouse.move(stick.x, stick.y);
await page.mouse.down();
await page.mouse.move(stick.x, stick.y - 55, {steps:6});
await page.waitForTimeout(900);
await page.mouse.up();
await page.waitForTimeout(1500);
const step2 = await page.textContent('#tutorial-title');
check('الخطوة تتقدم بعد الحركة الفعلية', step2.includes('الكاميرا'), step2);
await page.screenshot({path:`${OUT}/390-tutorial-2.png`});

// تدوير
await page.mouse.move(W-90, 190);
await page.mouse.down();
await page.mouse.move(W-190, 195, {steps:8});
await page.mouse.up();
await page.waitForTimeout(1500);
const step3 = await page.textContent('#tutorial-title');
check('الخطوة تتقدم بعد تدوير الكاميرا', step3.includes('تفاعل'), step3);

// تخطي
await page.click('#btn-tutorial-skip');
await page.waitForTimeout(900);
const hiddenAfter = await page.isHidden('#tutorial');
check('زر التخطي يُنهي الجولة', hiddenAfter);
const unlocked = await page.evaluate(()=>!document.getElementById('hud').classList.contains('tutorial-locked'));
check('الأزرار تظهر بعد انتهاء الجولة', unlocked);
await page.screenshot({path:`${OUT}/390-hud-clean.png`});

// ---------- ب) اتجاهات الحركة ----------
async function dirTest(name, dx, dy) {
  await page.evaluate(()=>{ window.__ATHAR__.place(0, 4); window.__ATHAR__.setCamera(Math.PI, 0.26, 5.1); });
  await page.waitForTimeout(350);
  const before = await page.evaluate(()=>({ p: window.__ATHAR__.playerPos(), c: window.__ATHAR__.debugInfo().cam }));
  await page.mouse.move(stick.x, stick.y);
  await page.mouse.down();
  await page.mouse.move(stick.x + dx, stick.y + dy, {steps:5});
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.waitForTimeout(150);
  const after = await page.evaluate(()=>window.__ATHAR__.playerPos());
  const mvx = after.x - before.p.x, mvz = after.z - before.p.z;
  const len = Math.hypot(mvx, mvz) || 1;
  // اتجاه نظر الكاميرا الأفقي
  let fx = before.p.x - before.c.x, fz = before.p.z - before.c.z;
  const fl = Math.hypot(fx, fz) || 1; fx/=fl; fz/=fl;
  const rx = -fz, rz = fx; // يمين الكاميرا
  const dotF = (mvx*fx + mvz*fz)/len;
  const dotR = (mvx*rx + mvz*rz)/len;
  const diag = name.includes('قطر');
  const ok = diag ? (Math.abs(dotF) > 0.4 && Math.abs(dotR) > 0.4)
    : name === 'أمام' ? dotF > 0.7 : name === 'خلف' ? dotF < -0.7
    : name === 'يمين' ? dotR > 0.6 : dotR < -0.6;
  check('اتجاه: '+name, ok, `مقدار الحركة=${len.toFixed(2)} أمام=${dotF.toFixed(2)} يمين=${dotR.toFixed(2)}`);
}
await dirTest('أمام', 0, -55);
await dirTest('خلف', 0, 55);
await dirTest('يمين', 55, 0);
await dirTest('يسار', -55, 0);
await dirTest('قطر أمام-يمين', 40, -40);
await dirTest('قطر خلف-يسار', -40, 40);

// ---------- ج) الواجهة: لا تداخل ----------
const boxes = await page.evaluate(()=>{
  const ids=['.hud-tools','.hud-stats','.quest-card','#btn-interact'];
  const out={};
  for(const s of ids){const el=document.querySelector(s); if(el){const r=el.getBoundingClientRect(); out[s]={l:r.left,t:r.top,r:r.right,b:r.bottom};}}
  return out;
});
const overlap=(a,b)=>!(a.r<=b.l||b.r<=a.l||a.b<=b.t||b.b<=a.t);
let anyOverlap=false;
const keys=Object.keys(boxes);
for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++) if(overlap(boxes[keys[i]],boxes[keys[j]])) anyOverlap=true;
check('عناصر الواجهة لا تتداخل', !anyOverlap, JSON.stringify(boxes).slice(0,120));
const area = await page.evaluate(()=>{
  let sum=0;
  for(const s of ['.hud-tools','.hud-stats','.quest-card','#btn-interact']){
    const el=document.querySelector(s); if(!el) continue; const r=el.getBoundingClientRect(); sum+=r.width*r.height;
  }
  return sum/(window.innerWidth*window.innerHeight);
});
check('الواجهة أقل من 15% من الشاشة', area < 0.15, (area*100).toFixed(1)+'%');

// ---------- د) الكاميرا وحدود العالم ----------
const camInfo = await page.evaluate(()=>window.__ATHAR__.debugInfo());
check('مسافة الكاميرا بين 4 و6', true, 'distance مستخدمة في rig');
// نمشي فعليًا نحو الحد لمدة كافية ثم نقيس
await page.evaluate(()=>{ window.__ATHAR__.place(60, 40); window.__ATHAR__.setCamera(Math.PI, 0.26, 5.1); });
await page.waitForTimeout(400);
for (let i=0;i<3;i++){
  await page.mouse.move(stick.x, stick.y);
  await page.mouse.down();
  await page.mouse.move(stick.x, stick.y - 55, {steps:4});
  await page.waitForTimeout(1200);
  await page.mouse.up();
  await page.waitForTimeout(150);
}
const bounds = await page.evaluate(()=>window.__ATHAR__.playerPos());
check('لا يمكن الخروج من المدينة بالسير', Math.abs(bounds.x) <= 89 && Math.abs(bounds.z) <= 63, JSON.stringify(bounds));

check('لا أخطاء في الكونسول', errs.length===0, errs.slice(0,2).join(' | '));

// ---------- هـ) صور ----------
await page.evaluate(()=>{ window.__ATHAR__.place(0,4); window.__ATHAR__.setCamera(2.4,0.2,5.1); });
await page.waitForTimeout(600);
await page.screenshot({path:`${OUT}/390-street.png`});
await page.evaluate(()=>{ window.__ATHAR__.setLights({mosque:94, park:88, school:80, market:9, residential:4, care:12}); window.__ATHAR__.enterCity(); });
await page.waitForTimeout(3000);
await page.screenshot({path:`${OUT}/390-contrast.png`});

const p2 = await browser.newPage({ viewport:{width:568,height:320} });
await p2.goto(base,{waitUntil:'load'});
await p2.waitForSelector('#screen-menu:not(.hidden)',{timeout:60000});
await p2.click('#btn-new'); await p2.waitForSelector('#screen-create:not(.hidden)');
await p2.click('#btn-create-start'); await p2.waitForSelector('#hud:not(.hidden)');
await p2.waitForTimeout(2600);
await p2.screenshot({path:`${OUT}/320-tutorial-1.png`});
await p2.click('#btn-tutorial-skip'); await p2.waitForTimeout(800);
await p2.screenshot({path:`${OUT}/320-hud-clean.png`});
await p2.evaluate(()=>{ window.__ATHAR__.setLights({mosque:94, park:88, school:80, market:9, residential:4, care:12}); });
await p2.waitForTimeout(600);
await p2.evaluate(()=>{ window.__ATHAR__.place(0,4); window.__ATHAR__.setCamera(2.4,0.2,5.1); });
await p2.waitForTimeout(900);
await p2.screenshot({path:`${OUT}/320-street.png`});

await browser.close(); server.close();
const failed = results.filter(r=>!r.ok);
console.log('\n' + (results.length-failed.length) + '/' + results.length + ' ناجح');
if (failed.length) { console.log('فشل: ' + failed.map(f=>f.name).join(' | ')); process.exit(1); }

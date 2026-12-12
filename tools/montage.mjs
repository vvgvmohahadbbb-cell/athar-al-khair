import { chromium } from 'playwright';
import fs from 'node:fs/promises';
const OUT='/downloads/final';
const archs=['player','elder','young','woman','child','merchant','laborer'];
const angles=['front','back','left','right','top','walk','walkside'];
const browser=await chromium.launch({args:['--no-sandbox']});
for (const a of archs){
  const html=`<html><body style="margin:0;background:#101a24;display:flex">${angles.map(g=>`<div style="position:relative"><img src="file://${OUT}/sheet-${a}-${g}.png" height="420"><div style="position:absolute;bottom:6px;left:8px;color:#e6eef6;font:15px sans-serif;text-shadow:0 1px 3px #000">${g}</div></div>`).join('')}</body></html>`;
  await fs.writeFile('/tmp/m.html',html);
  const p=await browser.newPage({viewport:{width:300*angles.length,height:440}});
  await p.goto('file:///tmp/m.html'); await p.waitForTimeout(250);
  await p.screenshot({path:`${OUT}/chars-${a}.png`}); await p.close();
}
const html2=`<html><body style="margin:0;background:#101a24;display:flex;align-items:flex-end">${archs.map(a=>`<div style="position:relative"><img src="file://${OUT}/sheet-${a}-front.png" height="430"><div style="position:absolute;bottom:6px;left:8px;color:#e6eef6;font:15px sans-serif;text-shadow:0 1px 3px #000">${a}</div></div>`).join('')}</body></html>`;
await fs.writeFile('/tmp/m2.html',html2);
const p=await browser.newPage({viewport:{width:250*archs.length,height:450}});
await p.goto('file:///tmp/m2.html'); await p.waitForTimeout(250);
await p.screenshot({path:`${OUT}/chars-all-front.png`}); await p.close();
await browser.close();
console.log('montages done');

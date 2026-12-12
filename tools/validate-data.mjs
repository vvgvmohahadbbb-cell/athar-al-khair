#!/usr/bin/env node
/** فحص ملفات البيانات: البنية، المراجع، عدد المواقف والقصص، تغطية القيم. */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8'));

let errors = 0;
const fail = (m) => { console.error('FAIL ' + m); errors++; };
const ok = (m) => console.log('OK ' + m);

const sit = read('situations.json');
const quotes = read('quotes.json');
const npcs = read('npcs.json');
const ach = read('achievements.json');
const proj = read('projects.json');

const NB = ['mosque', 'market', 'residential', 'park', 'school', 'care'];
const VIRTUES = ['truth', 'trust', 'parents', 'anger', 'reconcile', 'neighbor', 'mercy_animal', 'humility',
  'promise', 'charity', 'cooperation', 'apology', 'backbiting', 'modesty', 'harm_road', 'gratitude',
  'forgiveness', 'guest', 'elders', 'secrets'];

const quoteKeys = new Set(quotes.quotes.map((q) => q.key));
const quoteIds = new Set(quotes.quotes.map((q) => q.id));
const npcIds = new Set(npcs.npcs.map((n) => n.id));
const sitIds = new Set(sit.situations.map((s) => s.id));

if (sit.situations.length < 60) fail(`عدد المواقف ${sit.situations.length} أقل من 60`); else ok(`عدد المواقف ${sit.situations.length}`);
for (const nb of NB) {
  const n = sit.situations.filter((s) => s.neighborhood === nb).length;
  if (n < 10) fail(`الحي ${nb} فيه ${n} مواقف فقط`); else ok(`الحي ${nb}: ${n} مواقف`);
}
const storyByNb = {};
for (const st of sit.stories) storyByNb[st.neighborhood] = (storyByNb[st.neighborhood] || 0) + 1;
for (const nb of NB) {
  if ((storyByNb[nb] || 0) < 3) fail(`الحي ${nb} فيه ${storyByNb[nb] || 0} قصص فقط`);
  else ok(`الحي ${nb}: ${storyByNb[nb]} قصص متسلسلة`);
}

const seen = new Set();
for (const s of sit.situations) {
  if (seen.has(s.id)) fail(`معرّف مكرر: ${s.id}`);
  seen.add(s.id);
  if (!NB.includes(s.neighborhood)) fail(`${s.id}: حي غير معروف`);
  if (!npcIds.has(s.npc)) fail(`${s.id}: شخصية غير موجودة ${s.npc}`);
  if (!s.title || !s.text) fail(`${s.id}: نص ناقص`);
  if (!Array.isArray(s.choices) || s.choices.length !== 3) { fail(`${s.id}: يجب 3 خيارات`); continue; }
  const types = s.choices.map((c) => c.type).sort().join(',');
  if (types !== 'good,ignore,wrong') fail(`${s.id}: أنواع الخيارات ${types}`);
  for (const c of s.choices) {
    if (!c.text) fail(`${s.id}: خيار بلا نص`);
    if (typeof c.neighborhoodLight !== 'number') fail(`${s.id}: أثر الحي غير رقمي`);
    if (typeof c.goodEnergy !== 'number') fail(`${s.id}: طاقة الخير غير رقمية`);
    if (typeof c.affectedMood !== 'number') fail(`${s.id}: أثر المتأثر غير رقمي`);
    if (!quoteKeys.has(c.quoteKey)) fail(`${s.id}: مفتاح عبارة غير موجود ${c.quoteKey}`);
    if (c.type === 'wrong') {
      if (!c.repair || !c.repair.label) fail(`${s.id}: خيار الغلط بلا إصلاح`);
      else if (!quoteKeys.has(c.repair.quoteKey)) fail(`${s.id}: مفتاح إصلاح غير موجود`);
      else if (!(c.repair.light > Math.abs(c.neighborhoodLight))) fail(`${s.id}: نور الإصلاح ليس أكبر من أثر الغلط`);
    }
  }
  const req = s.require || {};
  if (req.afterSituation && !sitIds.has(req.afterSituation)) fail(`${s.id}: موقف سابق غير موجود ${req.afterSituation}`);
}
ok('بنية المواقف والخيارات والمراجع سليمة');

const virtues = new Set(sit.situations.map((s) => s.virtue));
const missingV = VIRTUES.filter((v) => !virtues.has(v));
if (missingV.length) fail(`قيم غير مغطاة: ${missingV.join(', ')}`); else ok('القيم العشرون كلها مغطاة');

for (const st of sit.stories) {
  if (!st.steps || st.steps.length < 2) fail(`قصة ${st.id} أقل من خطوتين`);
  for (const sid of st.steps) if (!sitIds.has(sid)) fail(`قصة ${st.id}: خطوة مفقودة ${sid}`);
}
ok('القصص المتسلسلة مترابطة');

// النصوص الدينية: كل آية بعلامة سورة وآية، وكل حديث بمصدر وراوٍ
let quran = 0, hadith = 0, wisdom = 0;
for (const q of quotes.quotes) {
  if (!q.text || !q.source) fail(`عبارة ناقصة ${q.id}`);
  if (q.type === 'quran') {
    quran++;
    if (!/سورة .*الآية \d+/.test(q.source)) fail(`${q.id}: مصدر الآية غير مكتمل`);
  } else if (q.type === 'hadith') {
    hadith++;
    if (!/(البخاري|مسلم|الترمذي|أبي داود|داود|النسائي|ابن ماجه)/.test(q.source)) fail(`${q.id}: مصدر الحديث غير مذكور`);
    if (!/عن /.test(q.source)) fail(`${q.id}: راوي الحديث غير مذكور`);
  } else if (q.type === 'wisdom') {
    wisdom++;
    if (!/غير منسوبة/.test(q.source)) fail(`${q.id}: الحكمة منسوبة لغير مصدرها`);
  } else fail(`${q.id}: نوع غير معروف`);
}
ok(`العبارات: ${quran} آية، ${hadith} حديثًا، ${wisdom} حكمة`);
if (!quotes.meta.reviewRequired) fail('يجب أن يكون meta.reviewRequired = true');

// الشخصيات
if (npcs.npcs.length < 30) fail(`عدد الشخصيات ${npcs.npcs.length} أقل من 30`); else ok(`عدد الشخصيات ${npcs.npcs.length}`);
for (const n of npcs.npcs) {
  if (!n.relationships || !n.relationships.length) fail(`${n.id}: بلا علاقات`);
  if (!n.routine || n.routine.length < 2) fail(`${n.id}: بلا روتين`);
  for (const r of n.relationships) if (!npcIds.has(r.id)) fail(`${n.id}: علاقة بشخصية غير موجودة ${r.id}`);
  for (const seg of n.routine) if (!seg.waypoint) fail(`${n.id}: نقطة تنقل ناقصة`);
}
const wps = new Set();
for (const n of npcs.npcs) for (const seg of n.routine) wps.add(seg.waypoint);
ok(`نقاط التنقل المستخدمة: ${wps.size}`);

// الإنجازات والمشاريع
if (ach.achievements.length < 25) fail('الإنجازات أقل من 25'); else ok(`عدد الإنجازات ${ach.achievements.length}`);
if (proj.projects.length < 10) fail('المشاريع أقل من 10'); else ok(`عدد المشاريع ${proj.projects.length}`);
for (const p of proj.projects) if (!NB.includes(p.neighborhood)) fail(`مشروع ${p.id}: حي غير معروف`);

if (errors) { console.error(`\nفشل الفحص: ${errors} خطأ`); process.exit(1); }
console.log('\nكل فحوص البيانات نجحت.');

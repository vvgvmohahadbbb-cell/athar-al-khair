#!/usr/bin/env node
/** اختبارات منطق: الأثر، الطاقة، التوبة، المهمة اليومية، الحفظ، الإنجازات، المشاريع. */
import { defaultState, migrate, SAVE_VERSION } from '../src/save.js';
import { buildChain, chainTotal, mulberry32 } from '../src/chains.js';
import {
  applyChoice, applyRepair, markDailyDone, dailyStatus, dateKey, daysBetween,
  checkAchievements, buyProject, weeklySummary, registerChain, levelInfo, allAbove, countStories
} from '../src/progress.js';

let pass = 0, failed = 0;
const eq = (a, b, m) => { if (a === b) { pass++; } else { failed++; console.error(`✗ ${m}: expected ${b}, got ${a}`); } };
const ok = (c, m) => { if (c) pass++; else { failed++; console.error('✗ ' + m); } };

// ---- الحفظ والترحيل ----
const s0 = defaultState();
eq(Object.keys(s0.neighborhoods).length, 6, 'ستة أحياء');
eq(s0.version, SAVE_VERSION, 'رقم النسخة');
ok(Object.values(s0.neighborhoods).every((v) => v === 12), 'نور ابتدائي منخفض');

const old = migrate({ version: 1, achievements: ['a-first', 'a-good10'], energy: 40 });
eq(old.version, SAVE_VERSION, 'ترحيل النسخة');
ok(old.achievements['a-first'] > 0, 'ترحيل الإنجازات من مصفوفة إلى كائن');
eq(old.energy, 40, 'الاحتفاظ بالطاقة');
const broken = migrate({ energy: 'abc', neighborhoods: { mosque: 500 }, settings: { quality: 'x' } });
eq(broken.energy, 0, 'قيمة تالفة تعود للافتراضي');
eq(broken.neighborhoods.mosque, 100, 'حد النور الأعلى');
eq(broken.settings.quality, 'auto', 'جودة غير معروفة تعود تلقائي');
ok(migrate(null).energy === 0, 'حفظ فارغ لا يكسر اللعبة');

// ---- الأثر ----
const graph = {
  a: [{ id: 'b', type: 'جار' }, { id: 'c', type: 'صديق' }],
  b: [{ id: 'a', type: 'جار' }, { id: 'd', type: 'زميل' }],
  c: [{ id: 'a', type: 'صديق' }, { id: 'e', type: 'قريب' }],
  d: [{ id: 'f', type: 'جار' }],
  e: [{ id: 'f', type: 'جار' }],
  f: []
};
const c1 = buildChain({ graph, startNpcId: 'a', type: 'good', seed: 42 });
const c2 = buildChain({ graph, startNpcId: 'a', type: 'good', seed: 42 });
eq(JSON.stringify(c1), JSON.stringify(c2), 'نفس البذرة تعطي نفس السلسلة');
ok(c1.length > 0, 'السلسلة تنتشر عبر العلاقات');
ok(c1.every((h) => h.depth >= 1), 'عمق الحلقات صحيح');
ok(c1.every((h, i) => i === 0 || h.depth >= c1[i - 1].depth), 'الحلقات مرتبة بالعمق');
ok(c1.every((h) => h.amount > 0 && h.amount <= 1), 'مقدار الأثر متناقص وموجب');
const cBad = buildChain({ graph, startNpcId: 'a', type: 'bad', seed: 42 });
ok(cBad.length <= c1.length, 'الأثر السلبي أبطأ من الخير');
ok(chainTotal(c1) > 0, 'مجموع الأثر موجب');
ok(buildChain({ graph, startNpcId: 'f', type: 'good', seed: 7 }).length === 0, 'شخصية بلا علاقات لا تنشر أثرًا');
const rnd = mulberry32(5);
ok(rnd() >= 0 && rnd() < 1, 'مولّد البذرة في المجال');

// ---- الطاقة والأحياء ----
const st = defaultState();
const sitGood = { id: 'x-1', neighborhood: 'mosque', npc: 'a' };
const good = { type: 'good', neighborhoodLight: 4, goodEnergy: 3, affectedMood: 2, quoteKey: 'truth' };
const wrong = { type: 'wrong', neighborhoodLight: -5, goodEnergy: -3, affectedMood: -3, quoteKey: 'lying', repair: { light: 6, goodEnergy: 4, quoteKey: 'repentance' } };
const light0 = st.neighborhoods.mosque;
let r = applyChoice(st, sitGood, good, new Date('2026-05-10T10:00:00'));
eq(st.energy, 3, 'طاقة الخير ترتفع بالخير');
eq(st.neighborhoods.mosque, light0 + 4, 'نور الحي يرتفع بمقدار أثر الخير');
eq(st.mood.a, 52, 'مزاج المتأثر يتحسن');
ok(st.daily.doneToday, 'الخير يكمل مهمة اليوم');
eq(st.daily.streak, 1, 'أول يوم في السلسلة');

const lightBeforeWrong = st.neighborhoods.mosque;
r = applyChoice(st, sitGood, wrong, new Date('2026-05-10T11:00:00'));
eq(st.energy, 0, 'الطاقة تنخفض بالغلط');
eq(st.neighborhoods.mosque, lightBeforeWrong - 5, 'نور الحي ينخفض بأثر الغلط');
ok(st.pendingRepairs['x-1'], 'الغلط يفتح باب الإصلاح');
ok(st.shadow > 0, 'الغلط يزيد ظلّ التباطؤ');
ok(r.needsRepair, 'النتيجة تُخبر الواجهة بوجود إصلاح');

// ---- التوبة ----
const beforeRepair = st.neighborhoods.mosque;
const rep = applyRepair(st, sitGood, wrong.repair, new Date('2026-05-10T12:00:00'));
ok(st.neighborhoods.mosque > beforeRepair, 'الإصلاح يعيد النور');
ok(rep.lightDelta > 5, 'الإصلاح الصادق أكبر من أثر الغلط');
ok(!st.pendingRepairs['x-1'], 'الإصلاح يُغلق الموقف');
eq(st.stats.repairs, 1, 'عدد الإصلاحات');

// ---- المهمة اليومية والسلسلة ----
const d = defaultState();
markDailyDone(d, new Date('2026-05-10T09:00:00'));
markDailyDone(d, new Date('2026-05-10T20:00:00'));
eq(d.daily.streak, 1, 'لا تُحسب السلسلة مرتين في اليوم');
markDailyDone(d, new Date('2026-05-11T09:00:00'));
eq(d.daily.streak, 2, 'اليوم التالي يزيد السلسلة');
eq(daysBetween('2026-05-11', '2026-05-14'), 3, 'فرق الأيام');
eq(daysBetween('2026-05-14', '2026-05-11'), -3, 'الساعة رجعت للخلف');
eq(daysBetween('2026-02-28', '2026-03-01'), 1, 'عبور الشهر');
eq(daysBetween('2024-02-28', '2024-03-01'), 2, 'سنة كبيسة');
markDailyDone(d, new Date('2026-05-14T09:00:00'));
eq(d.daily.streak, 1, 'الغياب يصفّر السلسلة بلا عقوبة');
markDailyDone(d, new Date('2026-05-13T09:00:00'));
eq(d.daily.streak, 1, 'ساعة رجعت لا تكسر السلسلة');
eq(dailyStatus(d, new Date('2026-05-13T10:00:00')).done, true, 'حالة اليوم');
eq(dateKey(new Date(2026, 0, 5)), '2026-01-05', 'صيغة التاريخ المحلي');

// ---- الإنجازات ----
const aSt = defaultState();
const achievements = [
  { id: 'a-first', condition: { type: 'choices', value: 1 } },
  { id: 'a-good10', condition: { type: 'goodChoices', value: 10 } },
  { id: 'a-energy50', condition: { type: 'energy', value: 50 } }
];
applyChoice(aSt, sitGood, good, new Date());
let un = checkAchievements(aSt, achievements, []);
eq(un.length, 1, 'إنجاز واحد يُفتح بعد أول موقف');
eq(un[0].id, 'a-first', 'الإنجاز الصحيح');
eq(checkAchievements(aSt, achievements, []).length, 0, 'لا يُفتح الإنجاز مرتين');
aSt.energy = 60;
eq(checkAchievements(aSt, achievements, []).length, 1, 'إنجاز الطاقة');

// ---- المشاريع ----
const pSt = defaultState();
const proj = { id: 'p1', neighborhood: 'park', cost: 50, light: 10 };
eq(buyProject(pSt, proj).reason, 'energy', 'مشروع بلا طاقة كافية يُرفض');
pSt.energy = 100;
const parkBefore = pSt.neighborhoods.park;
eq(buyProject(pSt, proj).ok, true, 'المشروع يُنفَّذ');
eq(pSt.energy, 50, 'الطاقة تُخصم');
eq(pSt.neighborhoods.park, parkBefore + 10, 'نور الحي يرتفع بالمشروع');
eq(buyProject(pSt, proj).reason, 'done', 'لا يُشترى المشروع مرتين');

// ---- السجل والحصيلة ----
const wSt = defaultState();
const now = new Date('2026-05-10T12:00:00');
registerChain(wSt, { id: 'e1', ts: now.getTime(), type: 'good', neighborhood: 'park', hops: [{}, {}, {}] }, now);
registerChain(wSt, { id: 'e2', ts: now.getTime() - 86400000, type: 'bad', neighborhood: 'park', hops: [{}] }, now);
registerChain(wSt, { id: 'e3', ts: now.getTime() - 30 * 86400000, type: 'good', neighborhood: 'market', hops: [{}] }, now);
eq(wSt.stats.longestChain, 3, 'أطول سلسلة');
eq(wSt.stats.chainsGood, 2, 'عدد سلاسل الخير');
const wk = weeklySummary(wSt, now);
eq(wk.total, 2, 'الحصيلة تحسب آخر سبعة أيام فقط');
eq(wk.longest, 3, 'أطول سلسلة في الأسبوع');
eq(wk.topNeighborhood, 'park', 'أكثر حي تأثرًا');
eq(wSt.chainLog.length, 3, 'السجل يحتفظ بالأحداث');

// ---- المستويات والقيم ----
eq(levelInfo(0).level, 1, 'أول مستوى');
eq(levelInfo(25).level, 2, 'المستوى الثاني');
eq(levelInfo(9999).level, 10, 'أعلى مستوى');
ok(allAbove({ neighborhoods: { mosque: 100, market: 100, residential: 100, park: 100, school: 100, care: 100 } }, 100), 'اكتمال المدينة');
ok(!allAbove(defaultState(), 100), 'المدينة لا تكتمل في البداية');
const stories = [{ id: 's1', steps: ['a', 'b'] }, { id: 's2', steps: ['c', 'd'] }];
eq(countStories({ completed: { a: 1, b: 1 } }, stories), 1, 'عدّ القصص المكتملة');

console.log(`\n${pass} اختبارًا ناجحًا، ${failed} فاشلًا`);
if (failed) process.exit(1);

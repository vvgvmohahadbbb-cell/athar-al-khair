/**
 * التقدم: طاقة الخير، نور الأحياء، التوبة، المهمة اليومية، الإنجازات، المشاريع.
 * منطق خالص بلا رسم أو DOM حتى يمكن اختباره.
 */
import { NEIGHBORHOODS } from './save.js';

export const ENERGY_MAX = 999;
export const LEVELS = [
  { min: 0, title: 'بداية الطريق' },
  { min: 25, title: 'قلب حاضر' },
  { min: 60, title: 'يد تعين' },
  { min: 110, title: 'جار خيّر' },
  { min: 180, title: 'أثر طيّب' },
  { min: 270, title: 'مصلح بين الناس' },
  { min: 380, title: 'من أهل الحي' },
  { min: 520, title: 'ركيزة المدينة' },
  { min: 700, title: 'نور يمشي' },
  { min: 900, title: 'أثر الخير' }
];

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function levelInfo(energy) {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (energy >= LEVELS[i].min) idx = i;
  const cur = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
  return {
    level: idx + 1,
    title: cur.title,
    next: next ? next.min : null,
    progress: next ? clamp((energy - cur.min) / (next.min - cur.min), 0, 1) : 1
  };
}

/** تاريخ محلي بصيغة YYYY-MM-DD (يتعامل مع تغيير المنطقة الزمنية بلا انفجار). */
export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(k) {
  if (typeof k !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** فرق الأيام بين تاريخين محليين. سالب يعني أن ساعة الجهاز رجعت للخلف. */
export function daysBetween(fromKey, toKey) {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  if (a == null || b == null) return null;
  return Math.round((b - a) / 86400000);
}

export function syncDaily(state, now = new Date()) {
  const today = dateKey(now);
  if (!state.daily.lastDate) {
    state.daily.doneToday = false;
    return state.daily;
  }
  const diff = daysBetween(state.daily.lastDate, today);
  if (diff === null) return state.daily;
  if (diff < 0) {
    // تغيّر المنطقة الزمنية أو رجعت الساعة: لا نعاقب، ونُبقي السلسلة.
    return state.daily;
  }
  if (diff === 0) return state.daily;
  if (diff > 1) state.daily.streak = 0;
  state.daily.doneToday = false;
  return state.daily;
}

export function dailyStatus(state, now = new Date()) {
  syncDaily(state, now);
  return { done: !!state.daily.doneToday, streak: state.daily.streak, totalDays: state.daily.totalDays };
}

export function markDailyDone(state, now = new Date()) {
  const today = dateKey(now);
  if (state.daily.doneToday && state.daily.lastDate === today) return false;
  const diff = state.daily.lastDate ? daysBetween(state.daily.lastDate, today) : null;
  if (state.daily.lastDate === today) {
    // نفس اليوم: لا نزيد السلسلة مرتين
  } else if (diff === 1 || diff === null) {
    state.daily.streak += 1;
  } else if (diff !== null && diff < 0) {
    // ساعة رجعت: نُبقي السلسلة كما هي
    state.daily.streak = Math.max(1, state.daily.streak);
  } else {
    state.daily.streak = 1;
  }
  state.daily.lastDate = today;
  state.daily.doneToday = true;
  state.daily.totalDays += 1;
  return true;
}

function ensureShadow(state) {
  if (typeof state.shadow !== 'number') state.shadow = 0;
  return state.shadow;
}

/**
 * تطبيق خيار على الحالة. يرجع ملخصًا لما تغيّر ليُعرض في الواجهة.
 */
export function applyChoice(state, situation, choice, now = new Date()) {
  ensureShadow(state);
  const type = choice.type;
  const nb = situation.neighborhood;
  const before = {
    energy: state.energy,
    light: state.neighborhoods[nb] ?? 0,
    mood: state.mood[situation.npc] ?? 50
  };
  const shadow = ensureShadow(state);
  const damp = type === 'good' ? 1 - 0.3 * shadow : 1;
  const lightDelta = (choice.neighborhoodLight || 0) * damp;
  const energyDelta = (choice.goodEnergy || 0) * (type === 'good' ? 1 : 1);

  state.energy = clamp(state.energy + energyDelta, 0, ENERGY_MAX);
  state.neighborhoods[nb] = clamp((state.neighborhoods[nb] ?? 0) + lightDelta, 0, 100);
  const moodDelta = (choice.affectedMood || 0) * (type === 'good' ? damp : 1);
  state.mood[situation.npc] = clamp((state.mood[situation.npc] ?? 50) + moodDelta, 0, 100);
  state.completed[situation.id] = (state.completed[situation.id] || 0) + 1;

  if (type === 'good') {
    state.stats.goodChoices += 1;
    state.shadow = clamp(shadow - 0.12, 0, 1);
    markDailyDone(state, now);
  } else if (type === 'ignore') {
    state.stats.ignoreChoices += 1;
  } else {
    state.stats.wrongChoices += 1;
    state.shadow = clamp(shadow + 0.18, 0, 1);
    state.pendingRepairs[situation.id] = true;
  }

  return {
    type,
    energyDelta: Math.round((state.energy - before.energy) * 10) / 10,
    lightDelta: Math.round((state.neighborhoods[nb] - before.light) * 10) / 10,
    moodDelta: Math.round((state.mood[situation.npc] - before.mood) * 10) / 10,
    shadow: state.shadow,
    needsRepair: type === 'wrong'
  };
}

/** التوبة والإصلاح: نور أكبر من الغلط الأصلي، بلا توبيخ. */
export function applyRepair(state, situation, repair, now = new Date()) {
  ensureShadow(state);
  const nb = situation.neighborhood;
  const light = (repair.light || 5) * (1 - 0.15 * state.shadow);
  const energy = repair.goodEnergy || 4;
  state.energy = clamp(state.energy + energy, 0, ENERGY_MAX);
  state.neighborhoods[nb] = clamp((state.neighborhoods[nb] ?? 0) + light, 0, 100);
  state.mood[situation.npc] = clamp((state.mood[situation.npc] ?? 50) + 4, 0, 100);
  state.stats.repairs += 1;
  state.shadow = clamp(state.shadow - 0.3, 0, 1);
  delete state.pendingRepairs[situation.id];
  state.completed[situation.id] = (state.completed[situation.id] || 0) + 1;
  markDailyDone(state, now);
  return { lightDelta: Math.round(light * 10) / 10, energyDelta: energy };
}

export function registerChain(state, entry, now = new Date()) {
  state.chainLog.push(entry);
  if (state.chainLog.length > 200) state.chainLog.splice(0, state.chainLog.length - 200);
  const depth = entry.hops ? entry.hops.length : 0;
  if (depth > state.stats.longestChain) state.stats.longestChain = depth;
  if (entry.type === 'good') state.stats.chainsGood += 1;
  else state.stats.chainsBad += 1;
  const week = state.week;
  const today = dateKey(now);
  if (!week.startDate) week.startDate = today;
  week.chains += 1;
  if (depth > week.longest) week.longest = depth;
  const nb = entry.neighborhood;
  if (nb) {
    week.perNeighborhood = week.perNeighborhood || {};
    week.perNeighborhood[nb] = (week.perNeighborhood[nb] || 0) + 1;
    let top = nb;
    let best = 0;
    for (const k of Object.keys(week.perNeighborhood)) {
      if (week.perNeighborhood[k] > best) { best = week.perNeighborhood[k]; top = k; }
    }
    week.topNeighborhood = top;
  }
}

export function weeklySummary(state, now = new Date()) {
  const cutoff = now.getTime() - 7 * 86400000;
  const recent = state.chainLog.filter((e) => (e.ts || 0) >= cutoff);
  const good = recent.filter((e) => e.type === 'good');
  const bad = recent.filter((e) => e.type === 'bad');
  let longest = 0;
  let longestEntry = null;
  const perNb = {};
  for (const e of recent) {
    const d = e.hops ? e.hops.length : 0;
    if (d > longest) { longest = d; longestEntry = e; }
    if (e.neighborhood) perNb[e.neighborhood] = (perNb[e.neighborhood] || 0) + 1;
  }
  let top = null;
  let topCount = 0;
  for (const k of Object.keys(perNb)) {
    if (perNb[k] > topCount) { topCount = perNb[k]; top = k; }
  }
  return {
    total: recent.length,
    good: good.length,
    bad: bad.length,
    longest,
    longestEntry,
    topNeighborhood: top,
    topCount,
    perNeighborhood: perNb
  };
}

export function neighborhoodAverage(state) {
  let sum = 0;
  for (const id of NEIGHBORHOODS) sum += state.neighborhoods[id] ?? 0;
  return sum / NEIGHBORHOODS.length;
}

export function allAbove(state, value) {
  return NEIGHBORHOODS.every((id) => (state.neighborhoods[id] ?? 0) >= value);
}

export function countStories(state, stories) {
  let n = 0;
  for (const st of stories) {
    if (!st.steps || !st.steps.length) continue;
    if (st.steps.every((sid) => state.completed[sid])) n += 1;
  }
  return n;
}

export function buyProject(state, project) {
  if (state.projects[project.id]) return { ok: false, reason: 'done' };
  if (state.energy < project.cost) return { ok: false, reason: 'energy' };
  state.energy = clamp(state.energy - project.cost, 0, ENERGY_MAX);
  state.projects[project.id] = Date.now();
  state.neighborhoods[project.neighborhood] = clamp((state.neighborhoods[project.neighborhood] ?? 0) + project.light, 0, 100);
  return { ok: true };
}

function metric(state, type, stories) {
  switch (type) {
    case 'choices': return state.stats.goodChoices + state.stats.ignoreChoices + state.stats.wrongChoices;
    case 'goodChoices': return state.stats.goodChoices;
    case 'chainLength': return state.stats.longestChain;
    case 'repairs': return state.stats.repairs;
    case 'neighborhoodLight': return Math.max(...NEIGHBORHOODS.map((id) => state.neighborhoods[id] ?? 0));
    case 'allNeighborhoodsLight': return Math.min(...NEIGHBORHOODS.map((id) => state.neighborhoods[id] ?? 0));
    case 'energy': return state.energy;
    case 'streak': return state.daily.streak;
    case 'projects': return Object.keys(state.projects).length;
    case 'stories': return countStories(state, stories || []);
    case 'neighborhoodsVisited': return (state.stats.neighborhoodsVisited || []).length;
    case 'cityView': return state.stats.cityViewOpened ? 1 : 0;
    case 'quotesRead': return state.stats.quotesRead;
    case 'weeklySummary': return state.stats.weeklySummarySeen ? 1 : 0;
    default: return 0;
  }
}

/** يرجع الإنجازات الجديدة فقط. */
export function checkAchievements(state, achievements, stories) {
  const unlocked = [];
  for (const a of achievements) {
    if (state.achievements[a.id]) continue;
    const v = metric(state, a.condition.type, stories);
    if (v >= a.condition.value) {
      state.achievements[a.id] = Date.now();
      unlocked.push(a);
    }
  }
  return unlocked;
}

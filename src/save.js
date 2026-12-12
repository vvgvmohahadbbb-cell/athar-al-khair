/**
 * الحفظ: IndexedDB مع بديل localStorage، ورقم نسخة للترحيل،
 * ونسخة احتياطية تُستعاد لو تلف الملف.
 */
export const SAVE_VERSION = 3;
const DB_NAME = 'athar-al-khair';
const STORE = 'saves';
const KEY = 'main';
const BACKUP = 'main-backup';
const LS_KEY = 'athar-save-v3';
const LS_BACKUP = 'athar-save-backup';

export const NEIGHBORHOODS = ['mosque', 'market', 'residential', 'park', 'school', 'care'];

export function defaultState() {
  const nb = {};
  for (const id of NEIGHBORHOODS) nb[id] = 12; // البداية: نور ابتدائي منخفض
  return {
    version: SAVE_VERSION,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    seed: Math.floor(Math.random() * 1e9),
    player: {
      name: 'محمد',
      appearance: { cloth: '#ece2c8', accent: '#8b4a2b', hair: '#e6dcc2', scarf: false, skin: 1 }
    },
    energy: 0,
    neighborhoods: nb,
    mood: {},
    completed: {},
    pendingRepairs: {},
    chainLog: [],
    achievements: {},
    projects: {},
    daily: { lastDate: null, streak: 0, doneToday: false, totalDays: 0 },
    stats: {
      goodChoices: 0, ignoreChoices: 0, wrongChoices: 0, repairs: 0,
      longestChain: 0, chainsGood: 0, chainsBad: 0, quotesRead: 0,
      neighborhoodsVisited: [], cityViewOpened: false, weeklySummarySeen: false,
      storiesDone: [], playSeconds: 0
    },
    week: { startDate: null, chains: 0, longest: 0, topNeighborhood: null },
    settings: {
      quality: 'auto', volume: 0.7, muted: false, buttonScale: 1,
      cameraSensitivity: 1, reduceMotion: false, largeFont: false, highContrast: false, invertCamera: false
    },
    playerPos: { x: 0, z: 6 },
    tutorialStep: 0,
    tutorialDone: false,
    endingSeen: false
  };
}

const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** ترحيل أي نسخة قديمة إلى النسخة الحالية، وملء أي حقل ناقص. */
export function migrate(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const s = base;
  const v = num(raw.version, 1);
  s.version = SAVE_VERSION;
  s.createdAt = num(raw.createdAt, base.createdAt);
  s.updatedAt = num(raw.updatedAt, Date.now());
  s.seed = num(raw.seed, base.seed);
  if (raw.player && typeof raw.player === 'object') {
    s.player.name = typeof raw.player.name === 'string' && raw.player.name.trim() ? raw.player.name.slice(0, 16) : base.player.name;
    const a = raw.player.appearance || {};
    s.player.appearance = {
      cloth: typeof a.cloth === 'string' ? a.cloth : base.player.appearance.cloth,
      accent: typeof a.accent === 'string' ? a.accent : base.player.appearance.accent,
      hair: typeof a.hair === 'string' ? a.hair : base.player.appearance.hair,
      scarf: !!a.scarf,
      skin: num(a.skin, 1)
    };
  }
  s.energy = clamp(num(raw.energy, 0), 0, 9999);
  if (raw.neighborhoods && typeof raw.neighborhoods === 'object') {
    for (const id of NEIGHBORHOODS) s.neighborhoods[id] = clamp(num(raw.neighborhoods[id], 12), 0, 100);
  }
  if (raw.mood && typeof raw.mood === 'object') {
    for (const k of Object.keys(raw.mood)) s.mood[k] = clamp(num(raw.mood[k], 50), 0, 100);
  }
  if (raw.completed && typeof raw.completed === 'object') {
    for (const k of Object.keys(raw.completed)) s.completed[k] = Math.max(1, Math.floor(num(raw.completed[k], 1)));
  }
  if (raw.pendingRepairs && typeof raw.pendingRepairs === 'object') {
    for (const k of Object.keys(raw.pendingRepairs)) if (raw.pendingRepairs[k]) s.pendingRepairs[k] = true;
  }
  if (Array.isArray(raw.chainLog)) {
    s.chainLog = raw.chainLog.filter((e) => e && typeof e === 'object' && typeof e.id === 'string').slice(-200);
  }
  if (raw.achievements && typeof raw.achievements === 'object') {
    for (const k of Object.keys(raw.achievements)) s.achievements[k] = num(raw.achievements[k], Date.now());
  }
  if (raw.projects && typeof raw.projects === 'object') {
    for (const k of Object.keys(raw.projects)) s.projects[k] = num(raw.projects[k], Date.now());
  }
  if (raw.daily && typeof raw.daily === 'object') {
    s.daily.lastDate = typeof raw.daily.lastDate === 'string' ? raw.daily.lastDate : null;
    s.daily.streak = Math.max(0, Math.floor(num(raw.daily.streak, 0)));
    s.daily.doneToday = !!raw.daily.doneToday;
    s.daily.totalDays = Math.max(0, Math.floor(num(raw.daily.totalDays, 0)));
  }
  if (raw.stats && typeof raw.stats === 'object') {
    for (const k of Object.keys(base.stats)) {
      if (Array.isArray(base.stats[k])) {
        s.stats[k] = Array.isArray(raw.stats[k]) ? raw.stats[k].filter((x) => typeof x === 'string') : [];
      } else if (typeof base.stats[k] === 'boolean') {
        s.stats[k] = !!raw.stats[k];
      } else {
        s.stats[k] = num(raw.stats[k], 0);
      }
    }
  }
  if (raw.week && typeof raw.week === 'object') {
    s.week.startDate = typeof raw.week.startDate === 'string' ? raw.week.startDate : null;
    s.week.chains = num(raw.week.chains, 0);
    s.week.longest = num(raw.week.longest, 0);
    s.week.topNeighborhood = typeof raw.week.topNeighborhood === 'string' ? raw.week.topNeighborhood : null;
  }
  if (raw.settings && typeof raw.settings === 'object') {
    const st = raw.settings;
    s.settings.quality = ['auto', 'low', 'medium', 'high'].includes(st.quality) ? st.quality : 'auto';
    s.settings.volume = clamp(num(st.volume, 0.7), 0, 1);
    s.settings.muted = !!st.muted;
    s.settings.buttonScale = clamp(num(st.buttonScale, 1), 1, 1.4);
    s.settings.cameraSensitivity = clamp(num(st.cameraSensitivity, 1), 0.5, 2);
    s.settings.reduceMotion = !!st.reduceMotion;
    s.settings.largeFont = !!st.largeFont;
    s.settings.highContrast = !!st.highContrast;
    s.settings.invertCamera = !!st.invertCamera;
  }
  if (raw.playerPos && typeof raw.playerPos === 'object') {
    s.playerPos = { x: num(raw.playerPos.x, 0), z: num(raw.playerPos.z, 6) };
  }
  s.tutorialStep = clamp(Math.floor(num(raw.tutorialStep, 0)), 0, 4);
  s.tutorialDone = !!raw.tutorialDone;
  s.endingSeen = !!raw.endingSeen;
  // ترحيل 1 -> 2: كانت الإنجازات مصفوفة، صارت كائنًا بتاريخ
  if (v === 1 && Array.isArray(raw.achievements)) {
    s.achievements = {};
    for (const id of raw.achievements) s.achievements[id] = Date.now();
  }
  // ترحيل 2 -> 3: إضافة الإعدادات الجديدة وقائمة الإصلاحات
  if (v < 3) {
    if (!s.pendingRepairs) s.pendingRepairs = {};
    s.settings.cameraSensitivity = s.settings.cameraSensitivity || 1;
  }
  return s;
}

export class SaveManager {
  constructor() {
    this.db = null;
    this.mode = 'none';
    this.lastError = null;
  }

  async init() {
    if (typeof indexedDB !== 'undefined') {
      try {
        this.db = await new Promise((resolve, reject) => {
          const req = indexedDB.open(DB_NAME, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
          req.onblocked = () => reject(new Error('indexeddb blocked'));
        });
        this.mode = 'idb';
        return this.mode;
      } catch (e) {
        this.lastError = e;
        this.db = null;
      }
    }
    this.mode = typeof localStorage !== 'undefined' ? 'local' : 'none';
    return this.mode;
  }

  async _idbGet(key) {
    if (!this.db) return null;
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch (e) {
        this.lastError = e;
        resolve(null);
      }
    });
  }

  async _idbSet(key, value) {
    if (!this.db) return false;
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => { this.lastError = tx.error; resolve(false); };
      } catch (e) {
        this.lastError = e;
        resolve(false);
      }
    });
  }

  _lsGet(key) {
    try { return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null; } catch { return null; }
  }

  _lsSet(key, value) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(key, value); return true; } catch { return false; }
  }

  async _readRaw(key) {
    if (this.mode === 'idb') {
      const v = await this._idbGet(key);
      return v == null ? null : v;
    }
    return this._lsGet(key === KEY ? LS_KEY : LS_BACKUP);
  }

  async _writeRaw(key, value) {
    if (this.mode === 'idb') return this._idbSet(key, value);
    return this._lsSet(key === KEY ? LS_KEY : LS_BACKUP, value);
  }

  /** يقرأ الحفظ، ويستعيد النسخة الاحتياطية لو تلف الأساسي. */
  async load() {
    const parse = (raw) => {
      if (raw == null) return null;
      if (typeof raw === 'string') {
        if (!raw.trim()) return null;
        return JSON.parse(raw);
      }
      return raw;
    };
    let raw = null;
    try {
      raw = await this._readRaw(KEY);
      const obj = parse(raw);
      if (obj) return migrate(obj);
    } catch (e) {
      this.lastError = e;
    }
    try {
      const backup = await this._readRaw(BACKUP);
      const obj = parse(backup);
      if (obj) {
        const fixed = migrate(obj);
        await this._writeRaw(KEY, fixed);
        return fixed;
      }
    } catch (e) {
      this.lastError = e;
    }
    return null;
  }

  async save(state) {
    state.updatedAt = Date.now();
    state.version = SAVE_VERSION;
    try {
      const prev = await this._readRaw(KEY);
      if (prev != null) await this._writeRaw(BACKUP, prev);
    } catch { /* النسخة الاحتياطية اختيارية */ }
    try {
      return await this._writeRaw(KEY, state);
    } catch (e) {
      this.lastError = e;
      return false;
    }
  }

  async clear() {
    try {
      if (this.mode === 'idb') {
        await this._idbSet(KEY, null);
        await this._idbSet(BACKUP, null);
      } else {
        this._lsSet(LS_KEY, '');
        this._lsSet(LS_BACKUP, '');
      }
      return true;
    } catch {
      return false;
    }
  }
}

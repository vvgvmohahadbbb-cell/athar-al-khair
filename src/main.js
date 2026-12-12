/**
 * أثر الخير — نقطة البداية: تربط المدينة والشخصيات والمواقف والأثر والواجهة والحفظ.
 */
import * as THREE from 'three';
import situationsData from '../data/situations.json';
import quotesData from '../data/quotes.json';
import npcsData from '../data/npcs.json';
import achievementsData from '../data/achievements.json';
import projectsData from '../data/projects.json';

import { SaveManager, defaultState, NEIGHBORHOODS } from './save.js';
import { World, NB_INFO } from './world.js';
import { CharacterManager } from './characters.js';
import { SituationManager } from './situations.js';
import { Effects } from './effects.js';
import { AudioEngine } from './audio.js';
import { CameraRig } from './camera.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { resolveQuality, applySettings, detectDeviceQuality } from './settings.js';
import {
  applyChoice, applyRepair, registerChain, checkAchievements, buyProject,
  weeklySummary, allAbove, levelInfo, dailyStatus, countStories, syncDaily, dateKey
} from './progress.js';
import { buildChain, ChainRunner } from './chains.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const data = situationsData;
const quotes = quotesData;
const npcs = npcsData.npcs;
const achievements = achievementsData.achievements;
const projects = projectsData.projects;

const NB_NAME = (id) => data.neighborhoods[id] || '';
const NPC_NAME = (id) => {
  if (id === 'player') return state && state.player ? state.player.name : 'أنت';
  const n = npcs.find((x) => x.id === id);
  return n ? n.name : id;
};
const NPC_MAP = new Map(npcs.map((n) => [n.id, n]));

let state = defaultState();
let saver = null;
let ui = null;
let renderer, scene, camera, world, chars, sitMgr, effects, audio, rig, input;
let mode = 'loading'; // loading | menu | create | game | city
let running = false;
let lastT = 0;
let elapsed = 0;
let currentInteract = null;
let activeSituation = null;
let lastEntry = null;
let chainRunner = null;
let autoQuality = 'medium';
let fpsAcc = 0;
let fpsFrames = 0;
let qualityChecks = 0;
let composer = null;
let bloomPass = null;
let saveTimer = 0;
let dirty = false;
let endingShown = false;
let camIntro = null;

function setMode(m) {
  mode = m;
  if (input) input.setEnabled(m === 'game');
  if (ui) ui.setInteract(false);
}

function setPostFX(on) {
  if (!on) { composer = null; bloomPass = null; return; }
  if (composer || !renderer || !scene || !camera) return;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.13, 0.34, 0.9);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  composer.setSize(window.innerWidth, window.innerHeight);
}

function applyQuality() {
  const preset = resolveQuality(state.settings, autoQuality);
  const q = state.settings.quality === 'auto' ? autoQuality : state.settings.quality;
  setPostFX(q === 'high');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatio));
  renderer.shadowMap.enabled = !!preset.shadows;
  world.qualityPreset = preset;
  world.setQuality(q);
  effects.setParticleScale(preset.particles);
  chars.setQuality(q);
  if (camera) {
    camera.far = preset.viewDistance + 220;
    camera.updateProjectionMatrix();
  }
}

function syncWorldFromState(instant = false) {
  for (const id of NEIGHBORHOODS) world.setLight(id, state.neighborhoods[id] ?? 0, instant);
  for (const id of Object.keys(state.mood)) {
    if (NPC_MAP.has(id)) chars.setMood(id, state.mood[id]);
  }
  for (const id of Object.keys(state.projects)) {
    const p = projects.find((x) => x.id === id);
    if (p) world.applyProject(p.visual, p.neighborhood);
  }
}

function updateHud() {
  const daily = dailyStatus(state);
  const lvl = levelInfo(state.energy);
  ui.setHud({ energy: state.energy, streak: daily.streak, questDone: daily.done, level: lvl.title });
}

async function save(force = false) {
  if (!saver) return;
  if (!force && !dirty) return;
  state.playerPos = { x: chars.player ? chars.player.position.x : 0, z: chars.player ? chars.player.position.z : 6 };
  dirty = false;
  await saver.save(state);
}

// ============ الإقلاع ============
async function boot() {
  ui = new UI({ data, quotes, state });
  ui.setLoading(6, 'جارٍ تجهيز الحفظ…');
  saver = new SaveManager();
  const saveMode = await saver.init();
  const loaded = await saver.load();
  if (loaded) {
    state = loaded;
    ui.state = state;
    ui.setContinueEnabled(true);
  } else {
    ui.setContinueEnabled(false);
  }
  applySettings(state.settings);
  autoQuality = detectDeviceQuality();

  ui.setLoading(16, 'جارٍ تجهيز الشاشة…');
  const canvas = document.getElementById('scene');
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
    preserveDrawingBuffer: false
  });
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 420);
  camera.position.set(0, 8, 14);

  ui.setLoading(26, 'جارٍ بناء المدينة…');
  world = new World(scene, renderer, { quality: autoQuality, seed: state.seed });
  await nextFrame();
  world.build();
  ui.setLoading(58, 'جارٍ إحضار الناس…');
  await nextFrame();

  chars = new CharacterManager({ scene, world, npcs, quality: autoQuality });
  chars.build();
  ui.setLoading(72, 'جارٍ ترتيب المواقف…');
  await nextFrame();

  effects = new Effects(scene, { reduceMotion: state.settings.reduceMotion, particleScale: 1 });
  audio = new AudioEngine({ volume: state.settings.volume, muted: state.settings.muted });
  rig = new CameraRig(camera, world, { sensitivity: state.settings.cameraSensitivity, reduceMotion: state.settings.reduceMotion, invert: state.settings.invertCamera });
  sitMgr = new SituationManager({ scene, world, characters: chars, data, quotes, state });
  chainRunner = new ChainRunner({ onHop: onChainHop, onDone: onChainDone });

  input = new Input({
    canvas,
    cameraRig: rig,
    stickBase: document.getElementById('stick-base'),
    stickKnob: document.getElementById('stick-knob'),
    onTap: handleTap,
    onInteract: () => {},
    onRotate: () => { if (ui.tutorialNotify) ui.tutorialNotify('rotate'); }
  });

  wireUi();
  applyQuality();
  syncWorldFromState(true);
  world.setLight = world.setLight.bind(world);

  ui.setLoading(92, 'لحظة…');
  await nextFrame();
  ui.setLoading(100, 'جاهز');
  setMode('menu');
  ui.showScreen('menu');
  running = true;
  lastT = performance.now();
  requestAnimationFrame(loop);

  // أول لمسة تُشغّل الصوت (سياسة المتصفح)
  const kick = () => { audio.init(); document.removeEventListener('pointerdown', kick); };
  document.addEventListener('pointerdown', kick);
  void saveMode;
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

// ============ الواجهة ============
function wireUi() {
  ui.on('newGame', () => {
    const appearance = {
      name: 'محمد', cloth: '#ece2c8', accent: '#8b4a2b', hair: '#e6dcc2', scarf: false, skin: 1
    };
    ui.openCreate(appearance);
    setMode('create');
    ui._createAppearance = appearance;
  });

  ui.on('continueGame', () => startGame(false));

  document.getElementById('btn-create-start').addEventListener('click', () => {
    const a = ui._createAppearance || {};
    const fresh = defaultState();
    fresh.player.name = (document.getElementById('input-name').value || 'محمد').slice(0, 16);
    fresh.player.appearance = { cloth: a.cloth, accent: a.accent, hair: a.hair, scarf: !!a.scarf, skin: a.skin ?? 1 };
    fresh.settings = { ...state.settings };
    fresh.seed = Math.floor(Math.random() * 1e9);
    state = fresh;
    ui.state = state;
    startGame(true);
  });

  ui.on('settingsChanged', (s) => {
    state.settings = { ...state.settings, ...s };
    applySettings(state.settings);
    audio.setVolume(state.settings.volume);
    audio.setMuted(state.settings.muted);
    effects.setReduceMotion(state.settings.reduceMotion);
    rig.setReduceMotion(state.settings.reduceMotion);
    rig.setSensitivity(state.settings.cameraSensitivity);
    applyQuality();
    dirty = true;
    save(true);
  });

  ui.on('closeSettings', () => {
    if (mode === 'game') { ui.showScreen('game'); setMode('game'); }
    else if (mode === 'menu') { ui.showScreen('menu'); }
    else ui.showScreen('menu');
  });

  ui.on('resetGame', async () => {
    const ok = window.confirm('سيُحذف كل تقدمك في المدينة نهائيًا. هل تريد إعادة الضبط؟');
    if (!ok) return;
    await saver.clear();
    state = defaultState();
    ui.state = state;
    ui.setContinueEnabled(false);
    syncWorldFromState(true);
    ui.hideOverlays();
    ui.showScreen('menu');
    setMode('menu');
    ui.toast('أُعيد ضبط اللعبة. ابدأ من جديد.');
  });

  ui.on('replayTutorial', () => {
    ui.showScreen(mode === 'game' ? 'game' : 'menu');
    ui.startTutorial();
  });

  ui.on('tutorialDone', (skipped) => {
    ui.el.hud.classList.remove('tutorial-locked');
    state.tutorialDone = true;
    state.tutorialStep = 4;
    if (!skipped) ui.toast('بالتوفيق. المدينة بين يديك.');
    dirty = true;
    save(true);
  });

  ui.on('interact', () => {
    if (currentInteract) openSituation(currentInteract);
  });

  ui.on('choose', (index) => {
    if (!activeSituation) return;
    const situation = sitMgr.byId.get(activeSituation.id);
    if (!situation) return;
    const choice = situation.choices[index];
    resolveChoice(situation, choice);
  });

  ui.on('repair', (situationId) => {
    const situation = sitMgr.byId.get(situationId);
    if (!situation) return;
    const wrong = situation.choices.find((c) => c.type === 'wrong');
    const repair = wrong && wrong.repair ? wrong.repair : { light: 6, goodEnergy: 4, quoteKey: 'repentance' };
    const res = applyRepair(state, situation, repair);
    const q = sitMgr.quoteForRepair(situation);
    const ch = chars.get(situation.npc);
    if (ch) {
      ch.setMood(state.mood[situation.npc] ?? 60);
      ch.playAnim('happy', 2.2);
      effects.burst(ch.position, 'good', 22);
      effects.ring(ch.position, 'good');
    }
    effects.shake(0.2);
    audio.chime(true);
    world.setLight(situation.neighborhood, state.neighborhoods[situation.neighborhood]);
    ui.showResult({
      line: `أصلحت ما أفسدت. +${res.lightDelta} نور في ${NB_NAME(situation.neighborhood)} و+${res.energyDelta} طاقة خير.`,
      quote: q.text, source: q.source, type: 'good'
    });
    sitMgr.refresh();
    afterProgress(true);
  });

  ui.on('closeDialog', () => {
    ui.closeDialog();
    if (mode === 'game') setMode('game');
    sitMgr.refresh();
  });

  ui.on('dialogDone', () => {
    ui.closeDialog();
    if (mode === 'game') setMode('game');
    sitMgr.refresh();
  });

  ui.on('dialogSeeChain', () => {
    ui.closeDialog();
    setMode('game');
    openLog(lastEntry ? lastEntry.id : null);
  });

  ui.on('openCityView', () => enterCityView());
  ui.on('exitCityView', () => exitCityView());
  ui.on('citySelect', (id) => showCityDetail(id));
  ui.on('cityTeleport', (id) => teleportTo(id));

  ui.on('openLog', () => openLog(null));
  ui.on('closeLog', () => {
    ui.hideOverlays();
    if (mode === 'game') setMode('game');
  });
  ui.on('openAchievements', () => { ui.openAchievements(achievements); });
  ui.on('closeAchievements', () => ui.hideOverlays());
  ui.on('openProjects', () => { ui.openProjects(projects, state.energy); });
  ui.on('closeProjects', () => ui.hideOverlays());
  ui.on('buyProject', (id) => {
    const p = projects.find((x) => x.id === id);
    if (!p) return;
    const res = buyProject(state, p);
    if (!res.ok) { ui.toast(res.reason === 'energy' ? 'طاقة الخير لا تكفي بعد.' : 'المشروع مكتمل.', 'bad'); return; }
    world.applyProject(p.visual, p.neighborhood);
    world.setLight(p.neighborhood, state.neighborhoods[p.neighborhood]);
    effects.shake(0.25);
    audio.bell();
    ui.openProjects(projects, state.energy);
    updateHud();
    ui.toast(`تم: ${p.title} — +${p.light} نور في ${NB_NAME(p.neighborhood)}`, 'good');
    afterProgress(true);
  });
  ui.on('openWeekly', () => {
    state.stats.weeklySummarySeen = true;
    ui.openWeekly(weeklySummary(state), NB_NAME);
    afterProgress(false);
  });
  ui.on('closeWeekly', () => ui.hideOverlays());

  ui.on('openPause', () => {
    const lvl = levelInfo(state.energy);
    const st = state.stats;
    ui.pauseStats(`${lvl.title} · طاقة ${Math.round(state.energy)} · خير ${st.goodChoices} · تجاهل ${st.ignoreChoices} · غلط ${st.wrongChoices} · إصلاح ${st.repairs}`);
    ui.openPause();
    input.setEnabled(false);
  });
  ui.on('resume', () => { ui.closePause(); setMode('game'); });
  ui.on('backToMenu', () => {
    save(true);
    ui.closePause();
    ui.hideOverlays();
    ui.showScreen('menu');
    ui.setContinueEnabled(true);
    setMode('menu');
  });
  ui.on('screenChanged', (s) => {
    if (s === 'menu' || s === 'create') input.setEnabled(false);
  });
}

// ============ اللعب ============
function startGame(isNew) {
  if (!chars.player) {
    chars.createPlayer(state.player.appearance || defaultState().player.appearance);
  }
  const p = state.playerPos;
  if (p && typeof p.x === 'number') chars.player.position.set(p.x, 0, p.z);
  else chars.player.position.set(0, 0, 6);
  syncDaily(state);
  syncWorldFromState(true);
  sitMgr.state = state;
  sitMgr.refresh();
  updateHud();
  ui.hideOverlays();
  ui.showScreen('game');
  setMode('game');
  input.setEnabled(true);
  if (!state.tutorialDone) startTutorialFlow();
  bringFirstSituationNear();
  if (isNew) {
    camIntro = { t: 0, dur: 1.9, fromD: 10.5, fromP: 0.52 };
    ui.toast('مرحبًا ' + state.player.name + '. المدينة كلها أمامك، والقرار لك.');
    save(true);
  }
  checkEnding();
}

function startTutorialFlow() {
  ui.el.hud.classList.add('tutorial-locked');
  ui.startTutorial();
}

/** يضع أول شخصية لها موقف قريبة من نقطة البداية. */
function bringFirstSituationNear() {
  if (!chars.player) return;
  const ids = [...sitMgr.available.keys()];
  if (!ids.length) return;
  const id = ids[0];
  const ch = chars.get(id);
  if (!ch) return;
  const p = chars.player.position;
  ch.position.set(p.x + 1.5, 0, p.z - 4.2);
  ch.target = null;
  ch.facing = Math.atan2(p.x - ch.position.x, p.z - ch.position.z);
}

function openSituation(it) {
  if (!it || !it.situation) return;
  activeSituation = { id: it.situation.id, npc: it.npcId };
  const payload = sitMgr.payload(it.situation, NPC_MAP.get(it.npcId), it.isRepair);
  ui.openDialog(payload);
  setMode('dialog');
  if (ui.tutorialNotify) ui.tutorialNotify('interact');
  setTimeout(() => ui.refreshTutorialSpot && ui.refreshTutorialSpot(), 60);
  const ch = chars.get(it.npcId);
  if (ch) { ch.faceTo(chars.player.position.x, chars.player.position.z); ch.playAnim('talk', 2.4); }
  audio.tap();
}

function resolveChoice(situation, choice) {
  const res = applyChoice(state, situation, choice);
  const q = sitMgr.quoteFor(situation, choice);
  const ch = chars.get(situation.npc);
  if (ch) {
    ch.setMood(state.mood[situation.npc] ?? 50);
    ch.playAnim(choice.type === 'good' ? 'happy' : choice.type === 'wrong' ? 'sad' : 'idle', 2.4);
  }
  if (choice.type === 'good') {
    effects.burst(ch ? ch.position : chars.player.position, 'good', 20);
    effects.ring(ch ? ch.position : chars.player.position, 'good');
    effects.shake(0.25);
    audio.chime(true);
  } else if (choice.type === 'wrong') {
    effects.burst(ch ? ch.position : chars.player.position, 'bad', 16);
    effects.shake(0.45);
    audio.softWrong();
  }
  world.setLight(situation.neighborhood, state.neighborhoods[situation.neighborhood]);

  const line = choice.type === 'good'
    ? `خير. +${res.lightDelta} نور في ${NB_NAME(situation.neighborhood)} و+${res.energyDelta} طاقة.`
    : choice.type === 'wrong'
      ? `غلط. ${res.lightDelta} نور في ${NB_NAME(situation.neighborhood)}. باب الإصلاح مفتوح.`
      : 'تجاهلت. لم يتغير شيء بعد، والموقف يعود إن أردت.';
  ui.showResult({ line, quote: q.text, source: q.source, type: choice.type });
  if (ui.tutorialNotify) ui.tutorialNotify('choose');

  // سلسلة الأثر
  const seed = hashSeed(situation.id + '|' + choice.type + '|' + (state.completed[situation.id] || 0) + '|' + state.seed);
  const graph = {};
  for (const n of npcs) graph[n.id] = n.relationships;
  const type = choice.type === 'good' ? 'good' : 'bad';
  const hops = choice.type === 'ignore' ? [] : buildChain({
    graph,
    startNpcId: situation.npc,
    type,
    seed,
    strength: choice.type === 'good' ? 0.9 : 0.8,
    maxDepth: 8
  });
  lastEntry = {
    id: 'chain-' + Date.now().toString(36),
    ts: Date.now(),
    situationId: situation.id,
    title: situation.title,
    type: choice.type === 'good' ? 'good' : 'bad',
    neighborhood: situation.neighborhood,
    startNpc: situation.npc,
    hops
  };
  if (choice.type !== 'ignore') {
    chainRunner.start(hops, { speed: state.settings.reduceMotion ? 2.2 : 1 });
    audio.chime(choice.type === 'good');
  } else {
    onChainDone([]);
  }
  sitMgr.refresh();
  updateHud();
}

function onChainHop(hop, index) {
  const to = chars.get(hop.npcId);
  const from = chars.get(hop.viaId);
  if (to) {
    const mood = state.mood[hop.npcId] ?? 50;
    const delta = lastEntry && lastEntry.type === 'bad' ? -6 : 6;
    state.mood[hop.npcId] = Math.max(0, Math.min(100, mood + delta * hop.amount * 3));
    to.setMood(state.mood[hop.npcId]);
    to.playAnim(lastEntry && lastEntry.type === 'bad' ? 'sad' : 'happy', 1.6);
  }
  if (to && from) effects.link(from.position, to.position, lastEntry && lastEntry.type === 'bad' ? 'bad' : 'good', 2.2);
  if (to) effects.burst(to.position, lastEntry && lastEntry.type === 'bad' ? 'bad' : 'good', 8);
  if (index % 2 === 0) audio.chime(!(lastEntry && lastEntry.type === 'bad'));
}

function onChainDone() {
  if (!lastEntry) return;
  const entry = lastEntry;
  if (entry.hops.length || entry.type === 'bad') {
    registerChain(state, entry);
  }
  // نور إضافي من انتشار الخير
  if (entry.type === 'good' && entry.hops.length) {
    const bonus = Math.min(4, entry.hops.length * 0.6);
    state.neighborhoods[entry.neighborhood] = Math.min(100, (state.neighborhoods[entry.neighborhood] || 0) + bonus);
    world.setLight(entry.neighborhood, state.neighborhoods[entry.neighborhood]);
  }
  afterProgress(true);
}

function afterProgress(doSave) {
  const newly = checkAchievements(state, achievements, data.stories);
  for (const a of newly) {
    ui.achievementPopup(a);
    audio.bell();
  }
  if (newly.length) ui.toast('إنجاز جديد: ' + newly.map((a) => a.title).join('، '), 'good');
  updateHud();
  if (doSave) { dirty = true; save(true); }
  checkEnding();
}

function checkEnding() {
  if (endingShown || !state || !chars || !chars.player) return;
  if (allAbove(state, 100) && !state.endingSeen) {
    endingShown = true;
    state.endingSeen = true;
    enterCityView();
    for (const id of NEIGHBORHOODS) {
      const info = NB_INFO[id];
      effects.burst(new THREE.Vector3(info.cx, 0, info.cz), 'good', 40);
    }
    audio.bell();
    ui.openDialog({
      kind: 'ending',
      title: 'مدينة مكتملة النور',
      npcName: '', neighborhood: 'المدينة كلها', virtue: '',
      text: 'نور كل حي بلغ تمامه. المدينة تتنفس، والنوافذ مضيئة، والورود نابتة في كل زاوية. أثرك لم يعد عملًا واحدًا، صار مدينة. والحياة تستمر: مواقف جديدة تنتظرك، وباب الخير لا يُغلق.',
      choices: []
    });
    save(true);
  }
}

function openLog(focusId) {
  ui.openLog(state.chainLog, NPC_NAME, NB_NAME);
  if (focusId) {
    const items = ui.el.chainList.querySelectorAll('.chain-item');
    const idx = [...state.chainLog].reverse().findIndex((e) => e.id === focusId);
    if (idx >= 0 && items[idx]) items[idx].click();
  }
}

// ============ المدينة من فوق ============
function enterCityView() {
  setMode('city');
  ui.setHudVisible(false);
  const vig = document.getElementById('vignette');
  if (vig) vig.style.opacity = '0.25';
  const preset = resolveQuality(state.settings, autoQuality);
  world.setFogRange(215, 560);
  void preset;
  rig.setCityView(true, chars.player ? chars.player.position : null);
  ui.openCityView(data.neighborhoods, NB_INFO, state);
  state.stats.cityViewOpened = true;
  afterProgress(false);
}

function exitCityView() {
  ui.setHudVisible(true);
  const vig = document.getElementById('vignette');
  if (vig) vig.style.opacity = '1';
  const preset = resolveQuality(state.settings, autoQuality);
  world.setFogRange(preset.fogNear, preset.viewDistance);
  rig.setCityView(false);
  ui.hideOverlays();
  setMode('game');
  if (chars.player) rig.update(0.016, chars.player.position, {});
}

function showCityDetail(id) {
  const entries = state.chainLog.filter((e) => e.neighborhood === id).length;
  const npcCount = npcs.filter((n) => n.neighborhood === id).length;
  ui.cityDetail(id, state, data.neighborhoods, entries, npcCount);
}

function teleportTo(id) {
  const info = NB_INFO[id];
  if (!info || !chars.player) return;
  chars.player.position.set(info.cx, 0, info.cz + 4);
  world.clampToCity(chars.player.position);
  world.resolveCollision(chars.player.position);
  rig.setCityView(false);
  ui.hideOverlays();
  setMode('game');
  ui.toast('انتقلت إلى ' + NB_NAME(id));
  if (!state.stats.neighborhoodsVisited.includes(id)) {
    state.stats.neighborhoodsVisited.push(id);
    afterProgress(true);
  }
}

// ============ اللمس ============
function handleTap(x, y) {
  if (mode === 'city') {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const nb = world.pickNeighborhood(ray);
    if (nb) {
      showCityDetail(nb);
      const cards = ui.el.cityList.querySelectorAll('.city-card');
      cards.forEach((c) => c.classList.toggle('active', c.dataset.nb === nb));
    }
    return;
  }
  if (mode !== 'game') return;
  if (currentInteract) { openSituation(currentInteract); return; }
  ui.toast('اقترب من شخصية تحمل علامة (!) لتتفاعل معها.');
}

// ============ الحلقة ============
function loop(now) {
  if (!running) return;
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
  lastT = now;
  elapsed += dt;

  // قياس الأداء أول 4 ثوانٍ ثم خفض الجودة تلقائيًا عند الضعف
  fpsAcc += dt;
  fpsFrames++;
  if (fpsAcc > 1.5 && qualityChecks < 3) {
    const fps = fpsFrames / fpsAcc;
    fpsAcc = 0;
    fpsFrames = 0;
    qualityChecks++;
    if (state.settings.quality === 'auto') {
      if (fps < 25 && autoQuality !== 'low') {
        autoQuality = 'low';
        applyQuality();
        ui.toast('خفّضنا جودة الرسم لتبقى اللعبة سلسة على جهازك.');
      } else if (fps > 52 && autoQuality === 'low' && qualityChecks > 2) {
        autoQuality = 'medium';
        applyQuality();
      }
    }
  }

  if (mode === 'game' || mode === 'dialog' || mode === 'city') {
    if (chars.player) {
      const mv = input.move;
      const mag = Math.hypot(mv.x, mv.y);
      if (mag > 0.08 && mode === 'game') {
        const yaw = rig.yaw;
        // الكاميرا تقف في اتجاه (sin yaw, cos yaw) من اللاعب، فنظرها إلى الأمام هو عكسه
        const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const dir = new THREE.Vector3()
          .addScaledVector(fwd, -mv.y)
          .addScaledVector(right, mv.x);
        if (dir.lengthSq() > 0.0001) {
          dir.normalize();
          const sp = 4.4 * Math.min(1, mag);
          chars.player.position.addScaledVector(dir, sp * dt);
          world.clampToCity(chars.player.position);
          world.resolveCollision(chars.player.position);
          chars.player.facing = Math.atan2(dir.x, dir.z);
          chars.player.moving = true;
          audio.step();
          if (ui.tutorialNotify) ui.tutorialNotify('move');
        }
      } else {
        chars.player.moving = false;
      }
    }
    const hour = new Date().getHours();
    chars.update(dt, elapsed, chars.player ? chars.player.position : null, hour);
    world.followShadow(chars.player ? chars.player.position : new THREE.Vector3(), resolveQuality(state.settings, autoQuality).shadows);
    world.update(dt, elapsed, chars.player ? chars.player.position : null);
    sitMgr.update(dt, elapsed, chars.player ? chars.player.position : null);
    effects.update(dt);
    if (mode === 'game' && chars.player) {
      currentInteract = sitMgr.interactable(chars.player.position);
      if (currentInteract) {
        ui.setInteract(true, currentInteract.isRepair ? 'إصلاح' : 'تفاعل');
        if (Math.random() < 0.01) audio.bird();
      } else {
        ui.setInteract(false);
      }
      // تسجيل زيارة الحي
      const nb = world.neighborhoodAt(chars.player.position);
      if (nb && !state.stats.neighborhoodsVisited.includes(nb)) {
        state.stats.neighborhoodsVisited.push(nb);
        if (state.stats.neighborhoodsVisited.length === 6) afterProgress(true);
      }
      state.stats.playSeconds += dt;
      saveTimer += dt;
      if (saveTimer > 20) { saveTimer = 0; save(true); }
    }
    if (mode === 'city') currentInteract = null;
  } else {
    // القائمة: كاميرا هادئة تدور حول المدينة
    world.update(dt, elapsed, null);
    effects.update(dt);
    if (chars && chars.player) chars.update(dt, elapsed, chars.player.position, new Date().getHours());
  }

  if (camIntro) {
    camIntro.t += dt / camIntro.dur;
    const k = Math.min(1, camIntro.t);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    rig.distance = camIntro.fromD + (5.1 - camIntro.fromD) * e;
    rig.pitch = camIntro.fromP + (0.26 - camIntro.fromP) * e;
    if (k >= 1) camIntro = null;
  }
  updateNameLabels();
  chainRunner.update(dt);
  if (rig) {
    const shakeOff = effects.shakeOffset(dt);
    rig.setShakeOffset(shakeOff);
    rig.update(dt, chars && chars.player ? chars.player.position : new THREE.Vector3(0, 0, 6), { elapsed });
  }
  if (world.sky) world.sky.position.copy(camera.position);
  if (composer) composer.render(); else renderer.render(scene, camera);
}

const _v3 = new THREE.Vector3();
/** يضع اسم كل شخصية فوق رأسها كعنصر HTML. */
function updateNameLabels() {
  if (!ui || !chars || !camera) return;
  const show = mode === 'game';
  const list = [];
  if (show && chars.player) {
    const p = chars.player.position;
    _v3.set(p.x, p.y + 2.05, p.z).project(camera);
    if (_v3.z < 1) {
      list.push({
        text: state.player.name,
        player: true,
        x: (_v3.x * 0.5 + 0.5) * window.innerWidth,
        y: (-_v3.y * 0.5 + 0.5) * window.innerHeight
      });
    }
  }
  if (show) {
    for (const ch of chars.chars.values()) {
      if (!ch.group.visible || !ch.npc) continue;
      const d = ch.position.distanceTo(chars.player.position);
      if (d > 26) continue;
      _v3.set(ch.position.x, ch.position.y + 2.0, ch.position.z).project(camera);
      if (_v3.z > 1) continue;
      list.push({
        text: ch.npc.name,
        x: (_v3.x * 0.5 + 0.5) * window.innerWidth,
        y: (-_v3.y * 0.5 + 0.5) * window.innerHeight,
        opacity: d > 18 ? Math.max(0, 1 - (d - 18) / 8) : 1
      });
    }
  }
  ui.updateLabels(list);
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ============ إيقاف/استئناف ============
function onVisibility() {
  if (document.hidden) {
    running = false;
    audio.suspend();
    save(true);
  } else {
    if (!running) {
      running = true;
      lastT = performance.now();
      requestAnimationFrame(loop);
    }
    audio.resume();
  }
}

function onResize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  if (composer) composer.setSize(w, h);
}

document.addEventListener('visibilitychange', onVisibility);
window.addEventListener('pagehide', () => save(true));
window.addEventListener('beforeunload', () => save(true));
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 250));


// منفذ تشخيصي للاختبار الآلي والمراجعة اليدوية (لا يؤثر على اللعب)
window.__ATHAR__ = {
  get state() { return state; },
  get mode() { return mode; },
  get energy() { return state.energy; },
  get lights() { return { ...state.neighborhoods }; },
  get chains() { return state.chainLog.length; },
  situationsAvailable() { return sitMgr ? sitMgr.available.size : 0; },
  npcIdsWithSituation() { return sitMgr ? [...sitMgr.available.keys()] : []; },
  gotoNpc(id) {
    const ch = chars.get(id);
    if (!ch || !chars.player) return false;
    chars.player.position.set(ch.position.x + 1.3, 0, ch.position.z + 1.3);
    return true;
  },
  openNearest() { if (currentInteract) { openSituation(currentInteract); return true; } return false; },
  choose(i) {
    if (!activeSituation) return false;
    const s = sitMgr.byId.get(activeSituation.id);
    resolveChoice(s, s.choices[i]);
    return true;
  },
  repairNow(id) { ui._emit('repair', id); return true; },
  saveNow() { return save(true); },
  setLight(id, v) { world.setLight(id, v, true); state.neighborhoods[id] = v; },
  setLights(map) { for (const k of Object.keys(map)) { world.setLight(k, map[k], true); state.neighborhoods[k] = map[k]; } },
  enterCity() { enterCityView(); },
  exitCity() { exitCityView(); },
  teleport(id) { teleportTo(id); },
  place(x, z) { if (chars.player) { chars.player.position.set(x, 0, z); world.clampToCity(chars.player.position); world.resolveCollision(chars.player.position); } },
  setCamera(yaw, pitch, dist) { rig.yaw = yaw; rig.pitch = pitch; rig.distance = dist; },
  hidePlayer(v) { if (chars.player) chars.player.group.visible = !v; },
  setQuality(q) { state.settings.quality = q; applyQuality(); },
  setTime(t) { world.timeOfDay = t; },
  setFov(v) { camera.fov = v; camera.updateProjectionMatrix(); },
  setFog(near, far) { world.setFogRange(near, far); },
  lookFrom(px, py, pz, tx, ty, tz) { rig.freeLook = { p: new THREE.Vector3(px, py, pz), t: new THREE.Vector3(tx, ty, tz) }; },
  clearLook() { rig.freeLook = null; },
  hideClouds(v) { if (world.cloudMesh) world.cloudMesh.visible = !v; },
  openGate(v) { world.gateForce = !!v; },
  renderInfo() {
    const i = renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : -1 };
  },
  setMood(id, v) { const c = chars.get(id) || chars.player; if (c) c.setMood(v); },
  anim(name, dur) { if (chars.player) chars.player.playAnim(name, dur || 3); },
  placeNpc(id, x, z) { const c = chars.get(id); if (c) { c.position.set(x, 0, z); c.target = null; } },
  faceNpc(id, a) { const c = chars.get(id); if (c) c.facing = a; },
  faceCamera() { if (chars.player) chars.player.facing = rig.yaw; },
  npcPos(id) { const c = chars.get(id); return c ? { x: c.position.x, z: c.position.z } : null; },
  playerPos() { return chars.player ? { x: chars.player.position.x, z: chars.player.position.z } : null; },
  debugInfo() {
    return {
      cam: { x: +camera.position.x.toFixed(1), y: +camera.position.y.toFixed(1), z: +camera.position.z.toFixed(1) },
      mode, rigMode: rig.mode,
      fog: scene.fog ? { near: scene.fog.near, far: scene.fog.far, color: scene.fog.color.getHexString() } : null,
      avgLight: +world.avgLight.toFixed(1), day: +world.dayFactor.toFixed(2),
      far: camera.far, lights: { ...world.lights }, quality: state.settings.quality
    };
  }
};

boot().catch((e) => {
  console.error('فشل الإقلاع', e);
  const t = document.getElementById('load-text');
  if (t) t.textContent = 'حدث خطأ أثناء التحميل. أعد تحميل الصفحة.';
});

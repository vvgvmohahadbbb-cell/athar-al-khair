/**
 * الواجهة: RTL كاملة، شاشات اللعبة، الحوار، سجل الأثر، الإنجازات، المشاريع، الإعدادات.
 */
import { CharacterPreview } from './preview.js';

const $ = (id) => document.getElementById(id);

const TYPE_LABEL = { good: 'خير', ignore: 'تجاهل', wrong: 'غلط' };
const TYPE_MARK = { good: '✓', ignore: '–', wrong: '✕' };

export class UI {
  constructor({ data, quotes, state }) {
    this.data = data;
    this.quotes = quotes;
    this.state = state;
    this.callbacks = {};
    this.chainTimers = [];
    this.toastTimer = null;
    this.achTimer = null;
    this.tutorialIndex = 0;
    this.tutorialSteps = [
      { t: 'عصا الحركة', d: 'هذه عصا الحركة. المس النصف الأيسر من الشاشة وحرّك إصبعك لتمشي.', target: 'stick', wait: 'move' },
      { t: 'تدوير الكاميرا', d: 'اسحب في النصف الأيمن من الشاشة لتدوير الكاميرا حول شخصيتك.', target: 'look', wait: 'rotate' },
      { t: 'تفاعل مع الناس', d: 'اقترب من شخصية تحمل علامة (!) فيظهر زر «تفاعل». اضغطه.', target: 'interact', wait: 'interact' },
      { t: 'اختر الخير', d: 'اختر «خير» وشاهد الأثر ينتقل في المدينة.', target: 'dialog', wait: 'choose' }
    ];
    this._cache();
    this._bindStatic();
  }

  _cache() {
    this.el = {
      hud: $('hud'), energy: $('hud-energy'), streak: $('hud-streak'), quest: $('hud-quest'),
      questChip: $('hud-quest-chip'), energyChip: $('hud-energy-chip'), streakChip: $('hud-streak-chip'),
      controls: $('controls'), interact: $('btn-interact'),
      dialog: $('dialog'), dTitle: $('dialog-title'), dMeta: $('dialog-meta'), dText: $('dialog-text'),
      dChoices: $('dialog-choices'), dResult: $('dialog-result'), dResultLine: $('dialog-result-line'),
      dQuote: $('dialog-quote'), dSource: $('dialog-source'), dDone: $('dialog-done'), dSeeChain: $('dialog-see-chain'),
      toasts: $('toasts'), achPop: $('ach-pop'), achPopTitle: $('ach-pop-title'), achPopDesc: $('ach-pop-desc'),
      tutorial: $('tutorial'), tutTitle: $('tutorial-title'), tutText: $('tutorial-text'), tutDots: $('tutorial-dots'),
      loadBar: $('load-bar'), loadText: $('load-text'),
      cityList: $('city-list'), cityDetail: $('city-detail'),
      chainList: $('chain-list'), chainDetail: $('chain-detail'),
      achList: $('ach-list'), achCount: $('ach-count'),
      projList: $('proj-list'), weekly: $('weekly-content'),
      pauseStats: $('pause-stats')
    };
  }

  on(name, fn) { this.callbacks[name] = fn; }
  _emit(name, ...args) { if (this.callbacks[name]) this.callbacks[name](...args); }

  _bindStatic() {
    // معاينة الشخصية 3D
    this.preview = null;
    this._viewerReturn = 'menu';
    const openViewer = (from) => {
      const app = (this.state && this.state.player && this.state.player.appearance) || this._createAppearance;
      if (!app) return;
      this._viewerReturn = from;
      if (!this.preview) { this.preview = new CharacterPreview($('viewer-canvas')); window.__PREVIEW__ = this.preview; }
      this.showScreen('viewer');
      requestAnimationFrame(() => this.preview.show(app));
    };
    if ($('btn-viewer-create')) $('btn-viewer-create').addEventListener('click', () => openViewer('create'));
    if ($('btn-viewer-settings')) $('btn-viewer-settings').addEventListener('click', () => openViewer('settings'));
    if ($('btn-viewer-pause')) $('btn-viewer-pause').addEventListener('click', () => openViewer('pause'));
    if ($('btn-viewer-close')) {
      $('btn-viewer-close').addEventListener('click', () => {
        if (this.preview) this.preview.hide();
        this.showScreen(this._viewerReturn);
      });
    }
    document.querySelectorAll('#screen-viewer [data-angle]').forEach((b) => {
      b.addEventListener('click', () => { if (this.preview) this.preview.setAngle(b.dataset.angle); });
    });
    $('btn-new').addEventListener('click', () => this._emit('newGame'));
    $('btn-continue').addEventListener('click', () => this._emit('continueGame'));
    $('btn-settings').addEventListener('click', () => this.openSettings());
    $('btn-about').addEventListener('click', () => this.showScreen('about'));
    $('btn-about-close').addEventListener('click', () => this.showScreen(this.state && this.state.player ? 'game' : 'menu'));
    $('btn-settings-close').addEventListener('click', () => this._emit('closeSettings'));
    $('btn-tutorial-again').addEventListener('click', () => this._emit('replayTutorial'));
    $('btn-reset').addEventListener('click', () => this._emit('resetGame'));
    $('btn-cityview').addEventListener('click', () => this._emit('openCityView'));
    $('btn-projects').addEventListener('click', () => this._emit('openProjects'));
    $('btn-achievements').addEventListener('click', () => this._emit('openAchievements'));
    $('btn-log').addEventListener('click', () => this._emit('openLog'));
    $('btn-menu').addEventListener('click', () => this._emit('openPause'));
    $('btn-resume').addEventListener('click', () => this._emit('resume'));
    $('btn-pause-settings').addEventListener('click', () => this.openSettings());
    $('btn-pause-about').addEventListener('click', () => this.showScreen('about'));
    $('btn-pause-menu').addEventListener('click', () => this._emit('backToMenu'));
    $('btn-cityview-exit').addEventListener('click', () => this._emit('exitCityView'));
    $('btn-chain-close').addEventListener('click', () => this._emit('closeLog'));
    $('btn-ach-close').addEventListener('click', () => this._emit('closeAchievements'));
    $('btn-proj-close').addEventListener('click', () => this._emit('closeProjects'));
    $('btn-weekly').addEventListener('click', () => this._emit('openWeekly'));
    $('btn-weekly-close').addEventListener('click', () => this._emit('closeWeekly'));
    $('dialog-close').addEventListener('click', () => this._emit('closeDialog'));
    $('dialog-done').addEventListener('click', () => this._emit('dialogDone'));
    $('dialog-see-chain').addEventListener('click', () => this._emit('dialogSeeChain'));
    $('btn-interact').addEventListener('click', () => this._emit('interact'));
    $('btn-tutorial-next').addEventListener('click', () => this._nextTutorial());
    const qt = $('quest-toggle');
    if (qt) qt.addEventListener('click', () => $('quest-card').classList.toggle('collapsed'));
    for (const id of ['btn-cityview', 'btn-projects', 'btn-achievements', 'btn-log', 'btn-menu']) {
      const el = $(id);
      if (!el) continue;
      let timer = null;
      el.addEventListener('pointerdown', () => { timer = setTimeout(() => this.toast(el.dataset.label || ''), 480); });
      const stop = () => { if (timer) clearTimeout(timer); };
      el.addEventListener('pointerup', stop);
      el.addEventListener('pointerleave', stop);
      el.addEventListener('pointercancel', stop);
    }
    $('btn-tutorial-skip').addEventListener('click', () => this.endTutorial(true));
  }

  // ============ الشاشات ============
  showScreen(name) {
    const screens = ['loading', 'menu', 'create', 'settings', 'about', 'viewer', 'game'];
    for (const s of screens) {
      const el = $('screen-' + s);
      if (el) el.classList.toggle('hidden', s !== name);
    }
    if (name === 'game') {
      this.el.hud.classList.remove('hidden');
      this.el.controls.classList.remove('hidden');
    } else if (name !== 'loading') {
      this.el.hud.classList.add('hidden');
      this.el.controls.classList.add('hidden');
    }
    this._emit('screenChanged', name);
  }

  hideOverlays() {
    for (const id of ['dialog', 'screen-cityview', 'screen-chain', 'screen-achievements', 'screen-projects', 'screen-weekly', 'screen-pause']) {
      const el = $(id);
      if (el) el.classList.add('hidden');
    }
    this.clearChainTimers();
  }

  setLoading(pct, text) {
    if (this.el.loadBar) this.el.loadBar.style.width = Math.max(2, Math.min(100, pct)) + '%';
    if (text && this.el.loadText) this.el.loadText.textContent = text;
  }

  // ============ الشريط ============
  setHud({ energy, streak, questDone, level }) {
    if (this.el.energy) this.el.energy.textContent = Math.round(energy);
    if (this.el.streak) this.el.streak.textContent = streak;
    if (this.el.quest) this.el.quest.textContent = questDone ? 'تمّ خير اليوم ✓' : 'اعمل خيرًا واحدًا اليوم';
    if (this.el.questChip) this.el.questChip.classList.toggle('done', !!questDone);
    const qc = document.getElementById('quest-card');
    if (qc) qc.classList.toggle('done', !!questDone);
    if (this.el.energyChip && level) this.el.energyChip.title = 'طاقة الخير — ' + level;
  }

  /** تسميات أسماء الشخصيات: عناصر HTML توضع فوق رؤوسهم. */
  updateLabels(items) {
    const host = document.getElementById('labels');
    if (!host) return;
    if (!this._labelPool) this._labelPool = [];
    let used = 0;
    for (const it of items) {
      let el = this._labelPool[used];
      if (!el) {
        el = document.createElement('div');
        el.className = 'namelabel';
        host.appendChild(el);
        this._labelPool.push(el);
      }
      if (el._text !== it.text) { el.textContent = it.text; el._text = it.text; }
      el.classList.toggle('player', !!it.player);
      el.style.display = 'block';
      el.style.left = it.x.toFixed(1) + 'px';
      el.style.top = it.y.toFixed(1) + 'px';
      el.style.opacity = it.opacity != null ? String(it.opacity) : '1';
      used++;
    }
    for (let i = used; i < this._labelPool.length; i++) this._labelPool[i].style.display = 'none';
  }

  setHudVisible(v) {
    if (this.el.hud) this.el.hud.classList.toggle('hidden', !v);
  }

  setInteract(show, label = 'تفاعل') {
    if (!this.el.interact) return;
    this.el.interact.classList.toggle('hidden', !show);
    if (label) this.el.interact.textContent = label;
  }

  // ============ الحوار ============
  openDialog(payload) {
    this.hideOverlays();
    const el = this.el;
    el.dTitle.textContent = payload.title;
    el.dMeta.textContent = [payload.npcName, payload.npcJob, payload.neighborhood, payload.virtue].filter(Boolean).join(' · ');
    el.dText.textContent = payload.text;
    el.dChoices.innerHTML = '';
    el.dResult.classList.add('hidden');
    el.dChoices.classList.remove('hidden');
    el.dialog.classList.remove('hidden');

    if (payload.kind === 'repair') {
      const b = document.createElement('button');
      b.className = 'choice good';
      b.innerHTML = `<span class="badge">✓</span><span>${payload.repairLabel}</span>`;
      b.addEventListener('click', () => this._emit('repair', payload.id));
      el.dChoices.appendChild(b);
      const skip = document.createElement('button');
      skip.className = 'choice ignore';
      skip.innerHTML = `<span class="badge">–</span><span>ليس الآن</span>`;
      skip.addEventListener('click', () => this._emit('closeDialog'));
      el.dChoices.appendChild(skip);
      return;
    }

    if (payload.kind === 'ending') {
      const b = document.createElement('button');
      b.className = 'choice good';
      b.innerHTML = '<span class="badge">★</span><span>تابع اللعب</span>';
      b.addEventListener('click', () => this._emit('closeDialog'));
      el.dChoices.appendChild(b);
      return;
    }

    payload.choices.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = 'choice ' + c.type;
      b.innerHTML = `<span class="badge">${TYPE_MARK[c.type] || ''}</span><span>${c.text}</span>`;
      b.addEventListener('click', () => this._emit('choose', i));
      el.dChoices.appendChild(b);
    });
  }

  showResult({ line, quote, source, type }) {
    const el = this.el;
    el.dChoices.classList.add('hidden');
    el.dResult.classList.remove('hidden');
    el.dResultLine.textContent = line;
    el.dResultLine.style.color = type === 'good' ? '#9fe0b8' : type === 'wrong' ? '#e8a8a8' : '#d7dde5';
    el.dQuote.textContent = quote || '';
    el.dSource.textContent = source || '';
    el.dQuote.style.display = quote ? '' : 'none';
    el.dSource.style.display = source ? '' : 'none';
    el.dSeeChain.style.display = type === 'ignore' ? 'none' : '';
  }

  closeDialog() { this.el.dialog.classList.add('hidden'); }

  // ============ الإعدادات ============
  openSettings() {
    const s = this.state.settings;
    $('sel-quality').value = s.quality;
    $('rng-volume').value = Math.round(s.volume * 100);
    $('chk-mute').checked = s.muted;
    $('rng-buttons').value = Math.round(s.buttonScale * 100);
    $('rng-camera').value = Math.round(s.cameraSensitivity * 100);
    $('chk-motion').checked = s.reduceMotion;
    $('chk-font').checked = s.largeFont;
    $('chk-contrast').checked = s.highContrast;
    this.showScreen('settings');
    if (!this._settingsBound) {
      this._settingsBound = true;
      const emit = () => this._emit('settingsChanged', {
        quality: $('sel-quality').value,
        volume: Number($('rng-volume').value) / 100,
        muted: $('chk-mute').checked,
        buttonScale: Number($('rng-buttons').value) / 100,
        cameraSensitivity: Number($('rng-camera').value) / 100,
        reduceMotion: $('chk-motion').checked,
        largeFont: $('chk-font').checked,
        highContrast: $('chk-contrast').checked
      });
      for (const id of ['sel-quality', 'rng-volume', 'chk-mute', 'rng-buttons', 'rng-camera', 'chk-motion', 'chk-font', 'chk-contrast']) {
        $(id).addEventListener('input', emit);
        $(id).addEventListener('change', emit);
      }
    }
  }

  // ============ إنشاء الشخصية ============
  openCreate(appearance) {
    const cloths = ['#8fb4d6', '#d9a0a0', '#a8c98f', '#c9a7c7', '#e0c48f', '#9fc4c4', '#b3b3d9'];
    const accents = ['#2f4a63', '#7a3a3a', '#3f5b31', '#5d4a6b', '#8a6a34', '#3f5a5a', '#4a4a6b'];
    const hairs = ['#221a16', '#3a2a1e', '#5a4a3a', '#d8d8d8', '#7a5a3a'];
    const build = (host, list, key) => {
      host.innerHTML = '';
      list.forEach((c) => {
        const b = document.createElement('button');
        b.className = 'swatch' + (appearance[key] === c ? ' active' : '');
        b.style.background = c;
        b.setAttribute('aria-label', 'لون ' + c);
        b.addEventListener('click', () => {
          appearance[key] = c;
          host.querySelectorAll('.swatch').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          this.drawAvatar(appearance);
        });
        host.appendChild(b);
      });
    };
    build($('sw-cloth'), cloths, 'cloth');
    build($('sw-accent'), accents, 'accent');
    build($('sw-hair'), hairs, 'hair');
    $('chk-scarf').checked = !!appearance.scarf;
    $('chk-scarf').onchange = () => { appearance.scarf = $('chk-scarf').checked; this.drawAvatar(appearance); };
    $('input-name').value = appearance.name || 'محمد';
    $('input-name').oninput = () => { appearance.name = $('input-name').value.slice(0, 16); };
    this.drawAvatar(appearance);
    this.showScreen('create');
  }

  drawAvatar(a) {
    const cv = $('avatar-preview');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#16283b';
    ctx.fillRect(0, 0, W, H);
    const cx = W / 2;
    const u = 14;
    const skin = ['#f2d3b3', '#e3bb99', '#c99b78'][a.skin | 0] || '#f2d3b3';
    // ظل
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(cx, H - 22, 46, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // أرجل
    ctx.fillStyle = a.accent;
    ctx.fillRect(cx - 20, H - 74, 16, 52);
    ctx.fillRect(cx + 4, H - 74, 16, 52);
    // جسم
    ctx.fillStyle = a.cloth;
    ctx.fillRect(cx - 26, H - 148, 52, 78);
    // ذراعان
    ctx.fillStyle = a.cloth;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(cx - 40, H - 144, 14, 62);
    ctx.fillRect(cx + 26, H - 144, 14, 62);
    ctx.globalAlpha = 1;
    // يدين
    ctx.fillStyle = skin;
    ctx.fillRect(cx - 40, H - 84, 14, 14);
    ctx.fillRect(cx + 26, H - 84, 14, 14);
    // رأس
    ctx.fillStyle = skin;
    ctx.fillRect(cx - 22, H - 200, 44, 44);
    // شعر أو غطاء
    ctx.fillStyle = a.scarf ? a.accent : a.hair;
    ctx.fillRect(cx - 24, H - 206, 48, 12);
    if (a.scarf) {
      ctx.fillRect(cx - 26, H - 198, 8, 40);
      ctx.fillRect(cx + 18, H - 198, 8, 40);
    }
    // بلا ملامح وجه (قيد ديني): الرأس كتلة مجردة
    void u;
  }

  // ============ الإنجازات ============
  openAchievements(list) {
    const host = this.el.achList;
    host.innerHTML = '';
    let done = 0;
    for (const a of list) {
      const got = !!this.state.achievements[a.id];
      if (got) done++;
      const d = document.createElement('div');
      d.className = 'ach' + (got ? ' done' : '');
      d.innerHTML = `<div class="t">${got ? '★' : '☆'} ${a.title}</div><div class="d">${a.description}</div>`;
      host.appendChild(d);
    }
    this.el.achCount.textContent = `${done} / ${list.length}`;
    $('screen-achievements').classList.remove('hidden');
  }

  // ============ المشاريع ============
  openProjects(projects, energy) {
    const host = this.el.projList;
    host.innerHTML = '';
    for (const p of projects) {
      const done = !!this.state.projects[p.id];
      const affordable = energy >= p.cost;
      const row = document.createElement('div');
      row.className = 'proj' + (done ? ' done' : '');
      row.innerHTML = `<div class="info"><b>${p.title}</b><span>${this.data.neighborhoods[p.neighborhood] || ''} — ${p.description}</span></div>
        <div class="cost">${done ? 'مكتمل ✓' : p.cost + ' طاقة'}</div>`;
      if (!done) {
        const b = document.createElement('button');
        b.className = 'btn small' + (affordable ? ' primary' : '');
        b.textContent = affordable ? 'نفّذ' : 'طاقة ناقصة';
        b.disabled = !affordable;
        b.addEventListener('click', () => this._emit('buyProject', p.id));
        row.appendChild(b);
      }
      host.appendChild(row);
    }
    $('screen-projects').classList.remove('hidden');
  }

  // ============ سجل الأثر ============
  openLog(log, npcName, nbName) {
    const host = this.el.chainList;
    host.innerHTML = '';
    this.el.chainDetail.innerHTML = '<p class="muted">اختر حدثًا من القائمة لترى كيف انتقل أثره خطوة بخطوة.</p>';
    if (!log.length) {
      host.innerHTML = '<p class="muted">لم يصنع أثرًا بعد. ابدأ من أول موقف تراه.</p>';
    }
    [...log].reverse().forEach((e) => {
      const b = document.createElement('button');
      b.className = 'chain-item';
      const d = new Date(e.ts || Date.now());
      const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      b.innerHTML = `<div>${e.title || 'قرار'} <span class="tag">${e.type === 'good' ? 'خير' : e.type === 'bad' ? 'غلط' : 'تجاهل'}</span></div>
        <div class="tag">${time} · ${nbName(e.neighborhood) || ''} · ${(e.hops || []).length} حلقة</div>`;
      b.addEventListener('click', () => {
        host.querySelectorAll('.chain-item').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        this.renderChain(e, npcName, nbName);
      });
      host.appendChild(b);
    });
    $('screen-chain').classList.remove('hidden');
  }

  clearChainTimers() {
    for (const t of this.chainTimers) clearTimeout(t);
    this.chainTimers = [];
  }

  renderChain(entry, npcName, nbName) {
    this.clearChainTimers();
    const host = this.el.chainDetail;
    host.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'hop' + (entry.type === 'bad' ? ' bad' : '');
    head.innerHTML = `<div class="who">${entry.title || 'القرار'}</div>
      <div class="rel">${npcName(entry.startNpc) || ''} · ${nbName(entry.neighborhood) || ''}</div>`;
    host.appendChild(head);
    const hops = entry.hops || [];
    hops.forEach((h, i) => {
      const t = setTimeout(() => {
        const d = document.createElement('div');
        d.className = 'hop' + (entry.type === 'bad' ? ' bad' : '');
        d.innerHTML = `<div class="who">${npcName(h.npcId) || h.npcId}</div>
          <div class="rel">عبر ${h.relation || 'علاقة'} مع ${npcName(h.viaId) || ''} · حلقة ${h.depth} · مقدار ${Math.round((h.amount || 0) * 100)}%</div>`;
        host.appendChild(d);
        host.scrollTop = host.scrollHeight;
      }, i * 420);
      this.chainTimers.push(t);
    });
    const t2 = setTimeout(() => {
      const tail = document.createElement('p');
      tail.className = 'muted small';
      tail.textContent = `انتقل الأثر عبر ${hops.length} حلقة. ${entry.type === 'bad' ? 'الأثر السلبي أبطأ ويحتاج إصلاحًا.' : 'نور الحي ارتفع.'}`;
      host.appendChild(tail);
      host.scrollTop = host.scrollHeight;
    }, hops.length * 420 + 250);
    this.chainTimers.push(t2);
  }

  // ============ شوف المدينة ============
  openCityView(neighborhoods, nbInfo, state) {
    const host = this.el.cityList;
    host.innerHTML = '';
    for (const [id, name] of Object.entries(neighborhoods)) {
      const v = Math.round(state.neighborhoods[id] || 0);
      const b = document.createElement('button');
      b.className = 'city-card';
      b.dataset.nb = id;
      b.innerHTML = `<div>${name}</div><div class="small muted">نور ${v}</div><div class="bar"><i style="width:${v}%"></i></div>`;
      b.addEventListener('click', () => {
        host.querySelectorAll('.city-card').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        this._emit('citySelect', id);
      });
      host.appendChild(b);
    }
    this.el.cityDetail.classList.add('hidden');
    $('screen-cityview').classList.remove('hidden');
    void nbInfo;
  }

  cityDetail(id, state, neighborhoods, entries, npcCount) {
    const host = this.el.cityDetail;
    const v = Math.round(state.neighborhoods[id] || 0);
    const moodText = v > 70 ? 'الناس فرحون، الورود نابتة، والنوافذ مضيئة' : v > 40 ? 'الحي هادئ، فيه بعض الحركة والخير' : v > 15 ? 'الحي باهت، الناس متعبون' : 'الحي رمادي، النوافذ مطفأة والطرق مهملة';
    host.innerHTML = `<h4 style="margin:0 0 4px">${neighborhoods[id]}</h4>
      <p class="small" style="margin:0 0 6px">نور الحي: <strong>${v}</strong> من 100 — ${moodText}</p>
      <p class="small muted" style="margin:0 0 6px">شخصيات الحي: ${npcCount} · أحداث أثر فيه: ${entries}</p>
      <div class="panel-actions" style="margin-top:6px">
        <button class="btn small primary" id="btn-teleport">انتقل إلى هنا</button>
      </div>`;
    host.classList.remove('hidden');
    const b = $('btn-teleport');
    if (b) b.addEventListener('click', () => this._emit('cityTeleport', id));
  }

  // ============ حصيلة الأسبوع ============
  openWeekly(sum, nbName) {
    const host = this.el.weekly;
    const rows = [
      ['عدد سلاسل الأثر', sum.total],
      ['سلاسل خير', sum.good],
      ['سلاسل غلط', sum.bad],
      ['أطول سلسلة', sum.longest + ' حلقة'],
      ['أكثر حي تأثرًا', sum.topNeighborhood ? nbName(sum.topNeighborhood) : '—']
    ];
    host.innerHTML = rows.map(([k, v]) => `<div class="setting"><span>${k}</span><strong>${v}</strong></div>`).join('') +
      `<p class="muted small">الحصيلة تُحسب من سجل الأثر لآخر سبعة أيام. لا عقوبة على الغياب، ولا ضغط نفسي.</p>`;
    $('screen-weekly').classList.remove('hidden');
  }

  // ============ الجولة التعليمية ============
  startTutorial() {
    this.tutorialIndex = 0;
    this.el.tutorial.classList.remove('hidden');
    this._renderTutorial();
  }

  _targetRect(target) {
    const w = window.innerWidth, h = window.innerHeight;
    if (target === 'stick') return { left: 0, top: h * 0.44, width: w * 0.44, height: h * 0.56 };
    if (target === 'look') return { left: w * 0.44, top: h * 0.22, width: w * 0.56, height: h * 0.5 };
    if (target === 'interact') {
      const r = this.el.interact.getBoundingClientRect();
      return { left: r.left - 12, top: r.top - 12, width: r.width + 24, height: r.height + 24 };
    }
    if (target === 'dialog') {
      const card = document.querySelector('#dialog .dialog-card');
      if (card) {
        const r = card.getBoundingClientRect();
        return { left: r.left - 8, top: r.top - 8, width: r.width + 16, height: r.height + 16 };
      }
    }
    return null;
  }

  refreshTutorialSpot() {
    if (this.el.tutorial.classList.contains('hidden')) return;
    const step = this.tutorialSteps[this.tutorialIndex];
    const spot = document.getElementById('tut-spot');
    if (!spot || !step) return;
    const r = this._targetRect(step.target);
    if (!r) { spot.style.display = 'none'; return; }
    spot.style.display = 'block';
    spot.style.left = r.left + 'px';
    spot.style.top = r.top + 'px';
    spot.style.width = r.width + 'px';
    spot.style.height = r.height + 'px';
  }

  _renderTutorial() {
    const step = this.tutorialSteps[this.tutorialIndex];
    this.el.tutTitle.textContent = step.t;
    this.el.tutText.textContent = step.d;
    this.el.tutDots.innerHTML = this.tutorialSteps.map((_, i) => `<i class="${i === this.tutorialIndex ? 'on' : ''}"></i>`).join('');
    const next = document.getElementById('btn-tutorial-next');
    next.textContent = this.tutorialIndex === this.tutorialSteps.length - 1 ? 'تمام' : 'التالي';
    next.disabled = true;
    this.el.tutorial.classList.toggle('step-dialog', step.target === 'dialog');
    this.refreshTutorialSpot();
  }

  tutorialNotify(type) {
    if (this.el.tutorial.classList.contains('hidden')) return;
    const step = this.tutorialSteps[this.tutorialIndex];
    if (!step || step.wait !== type) return;
    const next = document.getElementById('btn-tutorial-next');
    if (next.disabled) {
      next.disabled = false;
      if (type !== 'choose') {
        setTimeout(() => {
          if (!this.el.tutorial.classList.contains('hidden')) this._nextTutorial();
        }, 1100);
      }
    }
    this.refreshTutorialSpot();
  }

  _nextTutorial() {
    if (this.tutorialIndex >= this.tutorialSteps.length - 1) { this.endTutorial(false); return; }
    this.tutorialIndex++;
    this._renderTutorial();
  }

  endTutorial(skipped) {
    this.el.tutorial.classList.add('hidden');
    const spot = document.getElementById('tut-spot');
    if (spot) spot.style.display = 'none';
    this._emit('tutorialDone', skipped);
  }

  // ============ التنبيهات ============
  toast(msg, type = '') {
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.textContent = msg;
    this.el.toasts.appendChild(t);
    setTimeout(() => t.remove(), 2600);
    if (this.el.toasts.children.length > 3) this.el.toasts.firstChild.remove();
  }

  achievementPopup(a) {
    this.el.achPopTitle.textContent = a.title;
    this.el.achPopDesc.textContent = a.description;
    this.el.achPop.classList.remove('hidden');
    clearTimeout(this.achTimer);
    this.achTimer = setTimeout(() => this.el.achPop.classList.add('hidden'), 3200);
  }

  pauseStats(text) {
    if (this.el.pauseStats) this.el.pauseStats.textContent = text;
  }

  openPause() { $('screen-pause').classList.remove('hidden'); }
  closePause() { $('screen-pause').classList.add('hidden'); }

  setContinueEnabled(v) {
    const b = $('btn-continue');
    if (b) b.disabled = !v;
  }
}

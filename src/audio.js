/**
 * الصوت: كل المؤثرات تُولَّد برمجيًا بـ Web Audio. لا موسيقى إطلاقًا.
 * خطوات، رياح، طيور، ماء، جرس لطيف عند الإنجاز، ونغمة هادئة منخفضة عند الغلط.
 */
export class AudioEngine {
  constructor({ volume = 0.7, muted = false } = {}) {
    this.volume = volume;
    this.muted = muted;
    this.ctx = null;
    this.master = null;
    this.ambience = null;
    this.ready = false;
    this.lastStep = 0;
    this.birdAt = 0;
  }

  /** يجب أن يُستدعى بعد لمسة المستخدم الأولى. */
  async init() {
    if (this.ready) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      this._buildAmbience();
      this.ready = true;
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return true;
    } catch {
      return false;
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
  }

  _noiseBuffer(seconds = 2) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.2;
    }
    return buf;
  }

  _buildAmbience() {
    if (!this.ctx) return;
    // رياح هادئة: ضجيج مفلتر مع تذبذب بطيء
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(4);
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.06;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.03;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    lfo.start();
    this.ambience = { src, gain };
  }

  _env(dur = 0.2, peak = 0.3) {
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }

  step() {
    if (!this.ready || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStep < 0.24) return;
    this.lastStep = now;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(0.12);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 260 + Math.random() * 120;
    f.Q.value = 1.1;
    const g = this._env(0.1, 0.14);
    src.connect(f).connect(g).connect(this.master);
    src.start();
    src.stop(now + 0.14);
  }

  /** جرس لطيف عند الإنجاز: ثلاث نغمات صاعدة. */
  bell() {
    if (!this.ready || this.muted) return;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = this._env(1.4, 0.16);
      const t = this.ctx.currentTime + i * 0.12;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 1.5);
    });
  }

  /** صوت انتشار الأثر: نغمة هوائية ناعمة. */
  chime(up = true) {
    if (!this.ready || this.muted) return;
    const o = this.ctx.createOscillator();
    o.type = 'triangle';
    const t = this.ctx.currentTime;
    o.frequency.setValueAtTime(up ? 392 : 294, t);
    o.frequency.exponentialRampToValueAtTime(up ? 587 : 196, t + 0.5);
    const g = this._env(0.6, 0.1);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.65);
  }

  /** صوت هادئ منخفض للغلط، بلا قسوة. */
  softWrong() {
    if (!this.ready || this.muted) return;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    const t = this.ctx.currentTime;
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(146, t + 0.7);
    const g = this._env(0.8, 0.12);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 700;
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.85);
  }

  water() {
    if (!this.ready || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(0.8);
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1400;
    const g = this._env(0.7, 0.07);
    src.connect(f).connect(g).connect(this.master);
    src.start();
    src.stop(this.ctx.currentTime + 0.75);
  }

  bird() {
    if (!this.ready || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.birdAt < 1.6) return;
    this.birdAt = now;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    const base = 1500 + Math.random() * 900;
    o.frequency.setValueAtTime(base, now);
    o.frequency.exponentialRampToValueAtTime(base * 1.4, now + 0.06);
    o.frequency.exponentialRampToValueAtTime(base * 0.9, now + 0.14);
    const g = this._env(0.16, 0.05);
    o.connect(g).connect(this.master);
    o.start(now);
    o.stop(now + 0.2);
  }

  tap() {
    if (!this.ready || this.muted) return;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = 660;
    const g = this._env(0.1, 0.06);
    o.connect(g).connect(this.master);
    o.start();
    o.stop(this.ctx.currentTime + 0.12);
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  dispose() {
    if (this.ambience && this.ambience.src) { try { this.ambience.src.stop(); } catch { /* تجاهل */ } }
    if (this.ctx) { this.ctx.close(); this.ctx = null; this.ready = false; }
  }
}

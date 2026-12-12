/**
 * اللمس: عصا تحكم افتراضية على اليسار، سحب لتدوير الكاميرا على اليمين، ولمسة للتفاعل.
 * يعتمد Pointer Events لدعم اللمس المتعدد.
 */
export class Input {
  constructor({ canvas, cameraRig, stickBase, stickKnob, onTap, onInteract, onRotate }) {
    this.canvas = canvas;
    this.cameraRig = cameraRig;
    this.stickBase = stickBase;
    this.stickKnob = stickKnob;
    this.onTap = onTap || (() => {});
    this.onInteract = onInteract || (() => {});
    this.onRotate = onRotate || (() => {});
    this.move = { x: 0, y: 0 };
    this.pointers = new Map();
    this.stickId = null;
    this.lookId = null;
    this.stickOrigin = { x: 0, y: 0 };
    this.enabled = false;
    this.radius = 58;
    this._bind();
  }

  _bind() {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => this._down(e), { passive: false });
    el.addEventListener('pointermove', (e) => this._move(e), { passive: false });
    el.addEventListener('pointerup', (e) => this._up(e));
    el.addEventListener('pointercancel', (e) => this._up(e));
    el.addEventListener('pointerleave', (e) => this._up(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  setEnabled(v) {
    this.enabled = v;
    if (!v) this.reset();
  }

  reset() {
    this.pointers.clear();
    this.stickId = null;
    this.lookId = null;
    this.move.x = 0;
    this.move.y = 0;
    this.stickBase.classList.add('hidden');
  }

  _down(e) {
    if (!this.enabled) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.pointers.set(e.pointerId, { x, y, sx: x, sy: y, t: performance.now(), moved: 0 });
    const leftZone = x < rect.width * 0.45;
    if (leftZone && this.stickId === null) {
      this.stickId = e.pointerId;
      this.stickOrigin = { x, y };
      this.stickBase.style.left = x + 'px';
      this.stickBase.style.top = y + 'px';
      this.stickBase.classList.remove('hidden');
      this.stickKnob.style.transform = 'translate(-50%, -50%)';
    } else if (this.lookId === null) {
      this.lookId = e.pointerId;
    }
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* بعض المتصفحات لا تدعم */ }
    e.preventDefault();
  }

  _move(e) {
    if (!this.enabled) return;
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dx = x - p.x;
    const dy = y - p.y;
    p.moved += Math.hypot(dx, dy);
    p.x = x;
    p.y = y;
    if (e.pointerId === this.stickId) {
      let ox = x - this.stickOrigin.x;
      let oy = y - this.stickOrigin.y;
      const d = Math.hypot(ox, oy);
      if (d > this.radius) {
        ox = (ox / d) * this.radius;
        oy = (oy / d) * this.radius;
      }
      this.move.x = ox / this.radius;
      this.move.y = oy / this.radius;
      this.stickKnob.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;
    } else if (e.pointerId === this.lookId) {
      this.cameraRig.rotate(dx, dy);
      if (Math.abs(dx) > 2) this.onRotate();
    }
    e.preventDefault();
  }

  _up(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dt = performance.now() - p.t;
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.move.x = 0;
      this.move.y = 0;
      this.stickBase.classList.add('hidden');
      this.stickKnob.style.transform = 'translate(-50%, -50%)';
    }
    if (e.pointerId === this.lookId) this.lookId = null;
    if (p.moved < 12 && dt < 400) this.onTap(p.x, p.y);
    this.pointers.delete(e.pointerId);
  }
}

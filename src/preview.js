/**
 * معاينة الشخصية ثلاثية الأبعاد: منصة دوّارة بمشهد مستقل، خمس زوايا جاهزة
 * (أمام، خلف، يمين، يسار، أعلى) وسحب حر بالإصبع أو الماوس.
 */
import * as THREE from 'three';
import { Character } from './characters.js';

const ANGLES = {
  front: { az: 0, el: 0.18 },
  back: { az: Math.PI, el: 0.18 },
  right: { az: Math.PI / 2, el: 0.16 },
  left: { az: -Math.PI / 2, el: 0.16 },
  top: { az: 0.5, el: 1.02 }
};

export class CharacterPreview {
  constructor(canvas) {
    this.canvas = canvas;
    this.angle = 'front';
    this.az = ANGLES.front.az;
    this.el = ANGLES.front.el;
    this.dragging = false;
    this.running = false;
    this.char = null;
    this.appearance = null;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputColorSpace' in this.renderer) this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);

    // إضاءة الاستوديو: مفتاح دافئ، ملء بارد، ومحيط
    this.scene.add(new THREE.HemisphereLight(0xdfeaf5, 0x6f6a5c, 1.15));
    const key = new THREE.DirectionalLight(0xffe9c4, 2.1);
    key.position.set(3.4, 6.2, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -3;
    key.shadow.camera.right = 3;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -3;
    key.shadow.bias = -0.0012;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x9fc0dd, 0.65);
    fill.position.set(-4, 3, -3.2);
    this.scene.add(fill);

    // منصة دوّارة
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.14, 40),
      new THREE.MeshLambertMaterial({ color: '#b9b2a1' })
    );
    base.position.y = -0.07;
    base.receiveShadow = true;
    this.scene.add(base);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.1, 0.1, 40),
      new THREE.MeshLambertMaterial({ color: '#8d8778' })
    );
    rim.position.y = -0.16;
    rim.receiveShadow = true;
    this.scene.add(rim);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    this._bindDrag();
    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  _resize() {
    const w = this.canvas.clientWidth || 320;
    const h = this.canvas.clientHeight || 320;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this._placeCamera();
  }

  _placeCamera() {
    const r = this.camR || 3.3;
    const ly = this.lookY || 1.0;
    const y = ly + Math.sin(this.el) * r;
    const flat = Math.cos(this.el) * r;
    this.camera.position.set(Math.sin(this.az) * flat, Math.max(0.55, y), Math.cos(this.az) * flat);
    this.camera.lookAt(0, this.lookY || 1.0, 0);
  }

  _bindDrag() {
    const cv = this.canvas;
    let last = null;
    const down = (e) => {
      this.dragging = true;
      last = { x: e.clientX, y: e.clientY };
      if (cv.setPointerCapture && e.pointerId != null) {
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* تجاهل */ }
      }
    };
    const move = (e) => {
      if (!this.dragging || !last) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      this.az -= dx * 0.011;
      this.el = Math.max(-0.35, Math.min(1.25, this.el + dy * 0.008));
      this._placeCamera();
    };
    const up = () => { this.dragging = false; last = null; };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', up);
  }

  setAngle(name) {
    const a = ANGLES[name] || ANGLES.front;
    this.angle = name;
    this.az = a.az;
    this.el = a.el;
    this._placeCamera();
  }

  _buildCharacter(appearance) {
    if (this.char) {
      this.pivot.remove(this.char.group);
      this.char = null;
    }
    this._mount(new Character({ appearance, isPlayer: true }));
  }

  _mount(ch) {
    this.char = ch;
    // الشخصية تُبنى بإزاحة ساحة اللعب، فنصفّرها هنا لتقف على المنصة
    ch.group.position.set(0, 0, 0);
    ch.group.rotation.set(0, 0, 0);
    if ('facing' in ch) ch.facing = 0;
    ch.group.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    this.pivot.add(ch.group);
  }

  show(appearance) {
    this.appearance = appearance;
    this._buildCharacter(appearance);
    this._resize();
    this.setAngle('front');
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      this._loop();
    }
  }

  /** تحديث الشكل أثناء تغيير الألوان دون إغلاق المعاينة */
  refresh(appearance) {
    this.appearance = appearance;
    this._buildCharacter(appearance);
  }

  _loop = () => {
    if (!this.running) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    if (this.char && this.char.update) this.char.update(dt, this.t || 0);
    if (!this.dragging && !this.lockRotation) this.pivot.rotation.y += dt * 0.12;
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this._loop);
  };

  /** إطار الكاميرا (للاختبار): نصف القطر وارتفاع النظر */
  frame(r, y) {
    this.camR = r;
    this.lookY = y == null ? 1.0 : y;
    this._placeCamera();
  }

  /** وقفة المشي (للاختبار) */
  setWalk(v) {
    if (this.char) this.char.moving = !!v;
  }

  /** معاينة شخصية من قوالب المدينة (للاختبار فقط) */
  showArch(arch) {
    if (this.char) { this.pivot.remove(this.char.group); this.char = null; }
    this._mount(new Character({ npc: { id: 'preview', age: 30, appearance: { arch, height: arch === 'child' ? 0.62 : 1 } }, isPlayer: false }));
    this.lockRotation = true;
    this._resize();
    this.setAngle('front');
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      this._loop();
    }
  }

  hide() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  dispose() {
    this.hide();
    this.renderer.dispose();
  }
}

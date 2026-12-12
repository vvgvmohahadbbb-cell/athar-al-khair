/**
 * المدينة: بناء مكعبات مدموجة لكل حي، ونور لكل حي يتحكم بالألوان والإضاءة والنبات.
 */
import * as THREE from 'three';
import { NEIGHBORHOODS } from './save.js';

export const NB_INFO = {
  mosque: { name: 'حي المسجد', cx: -46, cz: -30, ground: '#b8ad97' },
  market: { name: 'حي السوق', cx: 0, cz: -30, ground: '#b3a68f' },
  school: { name: 'حي المدرسة', cx: 46, cz: -30, ground: '#a8ab97' },
  residential: { name: 'الحي السكني', cx: -46, cz: 30, ground: '#a9a596' },
  park: { name: 'الحديقة', cx: 0, cz: 30, ground: '#7d9464' },
  care: { name: 'دار الرعاية', cx: 46, cz: 30, ground: '#b0a894' }
};

const ZONE_W = 38;
const ZONE_D = 30;
const WP_OFFSETS = [[0, 0], [-10, -3], [10, 3], [0, 5]];
const WP_NAMES = {
  mosque: ['mosque_court', 'mosque_gate', 'mosque_side', 'mosque_plaza'],
  market: ['market_center', 'market_stalls', 'market_arcade', 'market_exit'],
  residential: ['home_street', 'home_corner', 'home_alley', 'home_yard'],
  park: ['park_fountain', 'park_bench', 'park_lawn', 'park_gate'],
  school: ['school_yard', 'school_gate', 'school_hall', 'school_field'],
  care: ['care_door', 'care_garden', 'care_lounge', 'care_street']
};

const FACE_SHADE = { top: 1.0, px: 0.9, nx: 0.82, pz: 0.94, nz: 0.86, bottom: 0.62 };

/** يبني هندسة مكعبات مدموجة بألوان رؤوس. */
export class VoxBuilder {
  constructor(jitterFn = null) {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.jitter = jitterFn;
  }

  _quad(a, b, c, d, n, color, shade, ao) {
    // AO مدمج: كل رأس يُظلَّل حسب ارتفاعه داخل المكعب (أسفل أغمق)
    const verts = [a, b, c, a, c, d];
    const aos = ao ? [ao[0], ao[1], ao[2], ao[0], ao[2], ao[3]] : [1, 1, 1, 1, 1, 1];
    for (let i = 0; i < 6; i++) {
      const v = verts[i];
      const f = shade * aos[i];
      this.pos.push(v[0], v[1], v[2]);
      this.nor.push(n[0], n[1], n[2]);
      this.col.push(color.r * f, color.g * f, color.b * f);
    }
  }

  /** رباعية باتجاه مضمون: تُصحَّح اللفّة آليًا حسب العمود */
  _quadV(a, b, c, d, n, color, shade) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) { const t = b; b = d; d = t; }
    this._quad(a, b, c, d, n, color, shade, [1, 1, 1, 1]);
  }

  /** مكعب بحواف مشطوفة (Chamfer) وظلال ناعمة: شكل أنعم من المكعب الحاد */
  sbox(x, y, z, sx, sy, sz, color, chamfer = 0.09, opts = {}) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const c = Math.max(0.02, Math.min(chamfer, Math.min(hx, hy, hz) * 0.42));
    const ix = hx - c, iy = hy - c, iz = hz - c;
    let col = color;
    if (!opts.flat) col = color.clone().multiplyScalar(1 + (this.jitter ? this.jitter() : 0) * 0.6);
    const sh = (n) => 0.74 + 0.26 * (n[1] * 0.5 + 0.5) + Math.abs(n[0]) * 0.05 + Math.abs(n[2]) * 0.03;
    const V = (ax, ay, az) => [x + ax, y + ay, z + az];
    const top = [V(-ix, hy, iz), V(ix, hy, iz), V(ix, hy, -iz), V(-ix, hy, -iz)];
    const bot = [V(-ix, -hy, -iz), V(ix, -hy, -iz), V(ix, -hy, iz), V(-ix, -hy, iz)];
    const px = [V(hx, -iy, iz), V(hx, iy, iz), V(hx, iy, -iz), V(hx, -iy, -iz)];
    const nx = [V(-hx, -iy, -iz), V(-hx, iy, -iz), V(-hx, iy, iz), V(-hx, -iy, iz)];
    const pz = [V(-ix, -iy, hz), V(ix, -iy, hz), V(ix, iy, hz), V(-ix, iy, hz)];
    const nz = [V(ix, -iy, -hz), V(-ix, -iy, -hz), V(-ix, iy, -hz), V(ix, iy, -hz)];
    for (const pair of [[top, [0, 1, 0]], [bot, [0, -1, 0]], [px, [1, 0, 0]], [nx, [-1, 0, 0]], [pz, [0, 0, 1]], [nz, [0, 0, -1]]]) {
      const q = pair[0]; const n = pair[1];
      this._quadV(q[0], q[1], q[2], q[3], n, col, sh(n));
    }
    const L = Math.SQRT1_2;
    const edge = (a, b, c2, d2, n) => this._quadV(a, b, c2, d2, n, col, sh(n));
    for (const sxx of [-1, 1]) {
      for (const szz of [-1, 1]) {
        edge(V(sxx * hx, iy, szz * iz), V(sxx * hx, -iy, szz * iz), V(sxx * ix, -hy, szz * iz), V(sxx * ix, hy, szz * iz), [sxx * L, L, 0]);
        edge(V(sxx * ix, hy, szz * iz), V(sxx * ix, hy, -szz * iz), V(sxx * hx, iy, -szz * iz), V(sxx * hx, iy, szz * iz), [sxx * L, L, 0]);
        edge(V(sxx * ix, -hy, szz * iz), V(sxx * ix, -hy, -szz * iz), V(sxx * hx, -iy, -szz * iz), V(sxx * hx, -iy, szz * iz), [sxx * L, -L, 0]);
      }
      for (const syy of [-1, 1]) {
        edge(V(sxx * hx, syy * iy, iz), V(sxx * hx, syy * iy, -iz), V(sxx * ix, syy * iy, -hz), V(sxx * ix, syy * iy, hz), [sxx * L, 0, L]);
        edge(V(sxx * hx, syy * iy, -iz), V(sxx * hx, syy * iy, iz), V(sxx * ix, syy * hy, iz), V(sxx * ix, syy * hy, -iz), [sxx * L, syy * L, 0]);
      }
    }
    for (const szz of [-1, 1]) {
      for (const syy of [-1, 1]) {
        edge(V(ix, syy * iy, szz * hz), V(-ix, syy * iy, szz * hz), V(-ix, syy * hy, szz * iz), V(ix, syy * hy, szz * iz), [0, syy * L, szz * L]);
      }
    }
    const K = 1 / Math.sqrt(3);
    const tri = (a, b, c2, n) => this._quadV(a, b, c2, c2, n, col, sh(n));
    for (const sxx of [-1, 1]) for (const syy of [-1, 1]) for (const szz of [-1, 1]) {
      tri(V(sxx * hx, syy * iy, szz * iz), V(sxx * ix, syy * hy, szz * iz), V(sxx * ix, syy * iy, szz * hz), [sxx * K, syy * K, szz * K]);
    }
    return this;
  }

  /** مكعب: المركز (x,y,z) والنصف أبعاد (sx,sy,sz). */
  box(x, y, z, sx, sy, sz, color, opts = {}) {
    const x0 = x - sx / 2, x1 = x + sx / 2;
    const y0 = y - sy / 2, y1 = y + sy / 2;
    const z0 = z - sz / 2, z1 = z + sz / 2;
    // تفاوت لوني خفيف لكل مكعب حتى لا يبدو السطح مصمتًا (±4%)
    let col = color;
    if (!opts.flat) {
      const j = 1 + (this.jitter ? this.jitter() : 0);
      col = color.clone().multiplyScalar(j);
    }
    // AO: أسفل المكعب أغمق (0.80) وأعلاه فاتح (1.02)
    const aoT = opts.noAO ? 1.02 : 1.02;
    const aoB = opts.noAO ? 1 : 0.80;
    const top = [aoT, aoT, aoT, aoT];
    const bottom = [aoB, aoB, aoB, aoB];
    const side = (h0, h1) => [h0, h1, h1, h0];
    this._quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, FACE_SHADE.top, top);
    this._quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, FACE_SHADE.bottom, bottom);
    this._quad([x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [1, 0, 0], col, FACE_SHADE.px, side(aoB, aoT));
    this._quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [-1, 0, 0], col, FACE_SHADE.nx, side(aoB, aoT));
    this._quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, FACE_SHADE.pz, side(aoB, aoT));
    this._quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, FACE_SHADE.nz, side(aoB, aoT));
    return this;
  }

  cylinder(x, y, z, r, h, segs, color) {
    // أسطوانة تقريبية من صناديق رقيقة حول المحور
    const n = Math.max(6, segs);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      this.box(px, y, pz, (Math.PI * 2 * r) / n * 1.2, h, 0.16, color);
    }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const C = (hex) => new THREE.Color(hex);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];


// ألوان القرية من لوحة التصميم: طين، حجر، خشب، قماش
const MUD = {
  wall: '#d8b98c', wall2: '#cfae86', wall3: '#e2cfa8', dark: '#b8935f',
  stone: '#c9c2b0', stone2: '#b4ad9c', stone3: '#d5cec0',
  wood: '#8a6440', wood2: '#6b4a2e', wood3: '#a9784a',
  cloth: '#efe6d0', cloth2: '#d9b98c', cloth3: '#c9a06a',
  leaf: '#6f7f4f', leaf2: '#55693c', leaf3: '#7f8f5a', trunk: '#6d5138',
  clay: '#b5714f', clay2: '#9a5b3f', glow: '#ffd98a'
};

export class World {
  constructor(scene, renderer, { quality = 'medium', seed = 1 } = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.quality = quality;
    this.rand = (() => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    this.lights = {};
    this.targets = {};
    this.zoneMeshes = {};
    this.zoneMaterials = {};
    this.windowMaterials = {};
    this.waypoints = {};
    this.treeData = [];
    this.flowerData = {};
    this.flags = [];
    this.doors = [];
    this.waterMeshes = [];
    this.projectGroups = {};
    this.boxes = [];
    this.footprints = [];
    this.rain = null;
    this.timeOfDay = 0.3;
    this.avgLight = 8;
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  // ============ البناء ============
  build() {
    this._buildGround();
    for (const id of NEIGHBORHOODS) this._buildZone(id);
    this._buildTrees();
    this._buildFlowers();
    this._buildRain();
    this._buildClouds();
    this._buildLights();
    this.setLight = this.setLight.bind(this);
    this._applyAllLight(true);
  }

  _buildGround() {
    const b = new VoxBuilder();
    // الأرض تمتد إلى الأفق: لا حافة مرئية ولا سقوط
    b.box(0, -0.6, 0, 520, 1.2, 520, C('#6b7a55'));
    b.box(0, -0.35, 0, 300, 0.7, 300, C('#71805c'));
    // المدينة: رصف فاتح يغلب المشهد، والأسفلت شرائط ضيقة فقط
    b.box(0, -0.22, 0, 196, 0.46, 146, C('#a8a294'));
    const pave = ['#a8a294', '#ada797', '#a29c8e', '#b0aa9a', '#a49e90'];
    // بلاط الرصف: شبكة فواصل خفيفة + مربعات بدرجات متقاربة (لا سطح مستوٍ)
    const grout = C('#827c6f');
    for (let x = -96; x <= 96; x += 3.4) b.box(x, 0.012, 0, 0.12, 0.02, 144, grout);
    for (let z = -70; z <= 70; z += 3.4) b.box(0, 0.012, z, 194, 0.02, 0.12, grout);
    for (let x = -94; x <= 94; x += 6.8) {
      for (let z = -68; z <= 68; z += 6.8) {
        if (Math.abs(z) < 8.4) continue;
        if (Math.abs(Math.abs(x) - 23) < 6.6) continue;
        if (Math.random() < 0.3) continue;
        b.box(x + 1.7, 0.014, z + 1.7, 6.4, 0.02, 6.4, C(pave[(Math.abs(x + z) / 6.8 | 0) % 5]).multiplyScalar(0.96 + Math.random() * 0.1));
      }
    }
    // الشارع الأفقي الرئيسي (ضيق) والشارعان الرأسيان
    b.box(0, -0.16, 0, 190, 0.14, 15, C('#6d7780'));
    b.box(-23, -0.16, 0, 11, 0.14, 140, C('#6d7780'));
    b.box(23, -0.16, 0, 11, 0.14, 140, C('#6d7780'));
    // حواف الأرصفة (Curbs) على جانبي كل شارع
    const curb = C('#c2bcae');
    for (const z of [-7.6, 7.6]) b.box(0, 0.06, z, 190, 0.24, 0.55, curb);
    for (const x of [-28.7, -17.3, 17.3, 28.7]) b.box(x, 0.06, 0, 0.55, 0.24, 140, curb);
    // أرصفة حول كل حي بحافة بارزة
    for (const id of NEIGHBORHOODS) {
      const z = NB_INFO[id];
      b.box(z.cx, 0.02, z.cz, ZONE_W + 7, 0.26, ZONE_D + 7, C('#8f8b80'));
      b.box(z.cx, 0.1, z.cz, ZONE_W + 5, 0.2, ZONE_D + 5, C('#a5a094'));
      b.box(z.cx, 0.16, z.cz, ZONE_W, 0.18, ZONE_D, C(z.ground));
      const gbase = C(z.ground);
      for (let gx = -ZONE_W / 2 + 3; gx < ZONE_W / 2; gx += 3.4) {
        b.box(z.cx + gx, 0.262, z.cz, 0.1, 0.02, ZONE_D, gbase.clone().multiplyScalar(0.92));
      }
      for (let gz = -ZONE_D / 2 + 3; gz < ZONE_D / 2; gz += 3.4) {
        b.box(z.cx, 0.262, z.cz + gz, ZONE_W, 0.02, 0.1, gbase.clone().multiplyScalar(0.92));
      }
      for (let i = 0; i < 26; i++) {
        const px = z.cx + (Math.random() - 0.5) * (ZONE_W - 4);
        const pz = z.cz + (Math.random() - 0.5) * (ZONE_D - 4);
        const k = 0.94 + Math.random() * 0.12;
        b.box(px, 0.263, pz, 2 + Math.random() * 3, 0.02, 2 + Math.random() * 3, gbase.clone().multiplyScalar(k));
      }
    }
    // خطوط الطريق وممرات المشاة
    for (let x = -70; x <= 70; x += 7) b.box(x, -0.06, 0, 3.2, 0.08, 0.4, C('#e8e0c4'));
    for (let z = -50; z <= 50; z += 7) {
      b.box(-23, -0.06, z, 0.4, 0.08, 3.2, C('#e8e0c4'));
      b.box(23, -0.06, z, 0.4, 0.08, 3.2, C('#e8e0c4'));
    }
    for (const x of [-23, 23]) {
      for (let i = 0; i < 5; i++) b.box(x, -0.05, -3.4 + i * 1.7, 5.4, 0.09, 0.62, C('#efe8cf'));
    }
    // ممرات مشاة عند تقاطع الشارع الأفقي
    for (const x of [-23, 23]) {
      for (let i = 0; i < 6; i++) b.box(x - 3.6 + i * 1.44, -0.05, 9.2, 0.7, 0.09, 3.2, C('#efe8cf'));
    }
    // جزيرة وسطية وأثاث الشارع (لا طريق فارغ)
    for (let x = -62; x <= 62; x += 11) {
      if (Math.abs(Math.abs(x) - 23) < 6) continue;
      b.box(x, 0.2, 0, 4.6, 0.3, 2.4, C('#93a37c'));
      b.box(x, 0.55, 0, 3.4, 0.5, 1.5, C('#6d9a5c'));
      if (Math.abs(x) % 22 < 11) b.box(x + 2.4, 0.75, 0, 0.9, 1.4, 0.9, C('#5f8f4f'));
    }
    for (let x = -58; x <= 58; x += 13) {
      if (Math.abs(Math.abs(x) - 23) < 7) continue;
      for (const z of [-13.2, 13.2]) {
        b.box(x, 0.05, z, 4, 0.1, 2.2, C('#8d8878'));
        b.box(x, 0.62, z, 3.6, 0.9, 1.8, C(pick(['#8a6f6f', '#5d7180', '#7f8b78', '#a08050', '#6f7f8f'])));
        b.box(x - 0.1, 1.25, z, 2, 0.66, 1.62, C('#9fb3bd'));
      }
    }
    for (let z = -40; z <= 40; z += 16) {
      for (const x of [-29, 29]) {
        b.box(x, 1.5, z, 0.16, 3, 0.16, C('#7a8288'));
        b.box(x, 2.6, z, 1.2, 0.6, 0.12, C('#2f6f9f'));
      }
    }
    // سور المدينة وبابها
    this._buildCityWall(b);
    // طريق ترابي خارج الباب
    b.box(0, 0.03, 71, 10, 0.1, 24, C('#bfae8c'));
    for (let z = 62; z <= 82; z += 3.4) b.box(0, 0.1, z, 9.4, 0.03, 0.14, C('#a2926f'));
    for (const sx of [-1, 1]) {
      b.box(sx * 5.6, 1.9, 68, 0.2, 3.8, 0.2, C('#5d666d'));
      b.box(sx * 5.6, 3.9, 68, 0.7, 0.28, 0.7, C('#3f474d'));
    }
    b.box(4.6, 0.7, 66, 0.5, 1.4, 0.5, C('#cfc3a6'));
    b.box(4.6, 1.5, 66, 0.7, 0.3, 0.7, C('#b8ab8c'));
    // ===== حقول وبساتين خارج السور: تملأ الفراغ بين السور والتلال =====
    const soil = C('#9c8560');
    for (let i = 0; i < 30; i++) {
      const side = i % 4;
      const along = -82 + Math.random() * 164;
      let fx; let fz;
      if (side === 0) { fx = along; fz = -80 - Math.random() * 28; }
      else if (side === 1) { fx = along; fz = 80 + Math.random() * 28; }
      else if (side === 2) { fx = -102 - Math.random() * 26; fz = along; }
      else { fx = 102 + Math.random() * 26; fz = along; }
      const w = 13 + Math.random() * 11;
      const d = 9 + Math.random() * 9;
      b.box(fx, 0.05, fz, w, 0.12, d, soil);
      const cropC = C(['#6f8f4a', '#7d9a52', '#a9a24e', '#8f7f4a', '#7b9455'][i % 5]);
      for (let r = 0; r < 6; r++) {
        b.box(fx, 0.2, fz - d / 2 + 1 + r * (d / 7), w - 1.8, 0.28, 0.6, cropC);
      }
      if (i % 3 === 0) {
        b.box(fx + w * 0.3, 0.2, fz + d * 0.34, 3.9, 0.4, 3.7, C('#cfc3a6'));
        b.box(fx + w * 0.3, 1.15, fz + d * 0.34, 3.2, 2.1, 3, C('#ded0ab'));
        b.box(fx + w * 0.3, 2.45, fz + d * 0.34, 3.9, 0.45, 3.7, C('#c07a54'));
        b.box(fx + w * 0.3, 2.75, fz + d * 0.34, 2.2, 0.2, 2.0, C('#d89a70'));
        b.box(fx + w * 0.3, 0.95, fz + d * 0.34 + 1.55, 1.0, 1.8, 0.12, C('#8a5f3a'));
      } else if (i % 3 === 1) {
        b.box(fx - w * 0.32, 2.3, fz, 0.42, 4.6, 0.42, C('#7a6446'));
        for (let k = 0; k < 4; k++) {
          b.box(fx - w * 0.32, 4.8 - k * 0.12, fz, 3.8 - k * 0.8, 0.3, 3.8 - k * 0.8, C('#5f8f4f'));
        }
      }
    }
    // زوايا المدينة وبطون الأحياء: حدائق صغيرة وأثاث (لا فراغ)
    const corners = [[-64, -52], [64, -52], [-64, 52], [64, 52], [0, -52], [0, 52], [-8, 10], [8, -10], [-40, 10], [40, -10]];
    for (let ci = 0; ci < corners.length; ci++) {
      const [gx, gz] = corners[ci];
      b.box(gx, 0.05, gz, 9, 0.12, 7, C('#7f9163'));
      b.box(gx, 0.13, gz, 8.2, 0.1, 6.2, C('#8aa06b'));
      for (const [hx, hz] of [[-4.1, -3.1], [4.1, -3.1], [-4.1, 3.1], [4.1, 3.1]]) {
        b.box(gx + hx, 0.42, gz + hz, 0.8, 0.85, 0.8, C('#5f8f4f'));
      }
      b.box(gx - 2.4, 1.5, gz + 1.6, 0.3, 3, 0.3, C('#7a6446'));
      for (let k = 0; k < 3; k++) b.box(gx - 2.4, 3.0 - k * 0.12, gz + 1.6, 2.8 - k * 0.6, 0.28, 2.8 - k * 0.6, C('#5f8f4f'));
      // مقعد
      b.sbox(gx + 2.2, 0.55, gz - 1.4, 2.2, 0.16, 0.7, C('#8a6a44'), 0.05);
      b.box(gx + 2.2, 0.3, gz - 1.4, 0.24, 0.5, 0.6, C('#6b5133'));
      // عربة صغيرة
      if (ci % 2 === 0) {
        b.box(gx + 1.4, 0.75, gz + 2.2, 1.8, 0.7, 1.1, C('#9a7b52'));
        b.box(gx + 1.4, 1.2, gz + 2.2, 1.9, 0.18, 1.2, C('#c9a06a'));
        b.box(gx + 0.5, 0.35, gz + 2.2, 0.5, 0.7, 0.5, C('#4a4038'));
        b.box(gx + 2.3, 0.35, gz + 2.2, 0.5, 0.7, 0.5, C('#4a4038'));
      }
    }
    // أثاث على الأرصفة: صناديق وبراميل وجرار على جانبي الشارع
    for (let x = -58; x <= 58; x += 9) {
      if (Math.abs(Math.abs(x) - 23) < 8) continue;
      const zs = [9.4, -9.4];
      for (let zi = 0; zi < 2; zi++) {
        const z = zs[zi];
        const seed = Math.abs(Math.round(x)) + zi * 7;
        if (seed % 3 === 0) {
          b.box(x, 0.55, z, 0.9, 0.9, 0.9, C('#a8834f'));
          b.box(x + 0.95, 0.4, z + 0.2, 0.7, 0.6, 0.7, C('#93713f'));
        } else if (seed % 3 === 1) {
          b.sbox(x, 0.62, z, 0.8, 1.1, 0.8, C('#6f8a92'), 0.1);
          b.box(x, 1.2, z, 0.9, 0.14, 0.9, C('#5a727a'));
          b.box(x + 1.0, 0.6, z, 0.7, 1.0, 0.7, C('#7d949c'));
        } else {
          b.box(x, 0.5, z, 1.6, 0.9, 0.8, C('#8a6a44'));
          b.box(x, 1.0, z, 1.7, 0.14, 0.9, C('#6b5133'));
        }
      }
    }
    // أكشاك صغيرة ومزروعات في الساحة بين الأحياء
    for (const [kx, kz] of [[-8, 20], [8, -20], [-36, 12], [36, -12], [-8, -22], [8, 22]]) {
      b.sbox(kx, 0.9, kz, 2.6, 1.8, 2.0, C('#c9b48c'), 0.12);
      b.box(kx, 1.95, kz + 0.1, 3.1, 0.2, 2.4, C('#c96f5a'));
      b.box(kx, 2.15, kz + 1.2, 3.1, 0.7, 0.12, C('#e9c46a'));
      b.box(kx, 1.15, kz + 1.05, 1.8, 0.8, 0.14, C('#6b4a2e'));
      b.box(kx - 1.9, 0.45, kz + 1.4, 0.8, 0.9, 0.8, C('#a8834f'));
      b.box(kx + 1.9, 0.4, kz + 1.3, 0.7, 0.8, 0.7, C('#8fb4d6'));
    }
    for (const [px, pz] of [[-13, 22], [13, -22], [-13, -22], [13, 22], [-42, -12], [42, 12], [-42, 12], [42, -12]]) {
      b.sbox(px, 0.35, pz, 3.4, 0.6, 1.6, C('#b0a894'), 0.1);
      b.box(px, 0.72, pz, 3.0, 0.3, 1.2, C('#7f6a4a'));
      for (let k = 0; k < 3; k++) b.box(px - 1.1 + k * 1.1, 1.0, pz, 0.7, 0.6, 0.7, C('#5f8f4f'));
    }
    // حبال غسيل بين البيوت القريبة من الشارع
    for (const [lx, lz] of [[-38, 13], [34, -13], [-14, 13], [12, -13]]) {
      b.box(lx - 3.2, 2.6, lz, 0.16, 2.6, 0.16, C('#7a6446'));
      b.box(lx + 3.2, 2.6, lz, 0.16, 2.6, 0.16, C('#7a6446'));
      b.box(lx, 3.7, lz, 6.6, 0.05, 0.05, C('#d9d2c2'));
      for (let k = 0; k < 5; k++) {
        b.box(lx - 2.6 + k * 1.3, 3.25, lz, 0.85, 0.9, 0.04, C(['#e8e0cc', '#c96f5a', '#8fb4d6', '#e9c46a', '#a8c98f'][k % 5]));
      }
    }

    // تلال وغابة بعيدة تمتد للأفق
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2;
      const r = 168 + Math.random() * 80;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 6 + Math.random() * 10;
      const base = C(i % 3 === 0 ? '#9dab8d' : i % 3 === 1 ? '#a7b296' : '#b0b89f');
      b.box(x, h / 2, z, 20 + Math.random() * 28, h, 20 + Math.random() * 28, base);
      b.box(x, h + 0.6, z, 13 + Math.random() * 15, 1.2, 13 + Math.random() * 15, base.clone().multiplyScalar(1.06));
    }
    this.groundMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(b.build(), this.groundMat);
    mesh.receiveShadow = true;
    mesh.name = 'ground';
    this.group.add(mesh);
  }

  _building(b, win, x, z, w, d, h, color, floors, opts = {}) {
    const wall = color || C(MUD.wall);
    const wall2 = wall.clone().multiplyScalar(1.06);
    const dark = wall.clone().multiplyScalar(0.8);
    const wood = C(MUD.wood), wood2 = C(MUD.wood2), wood3 = C(MUD.wood3);
    // ظل تلامس مع الأرض
    b.box(x, 0.05, z, w + 0.8, 0.1, d + 0.8, C('#b39c78'));
    // قاعدة حجرية
    b.sbox(x, 0.30, z, w + 0.28, 0.60, d + 0.28, C(MUD.stone2), 0.1);
    // جسم طيني بحواف مشطوفة
    b.sbox(x, h / 2 + 0.32, z, w, h, d, wall, 0.26);
    // شريط علوي أفتح
    b.sbox(x, h + 0.2, z, w + 0.24, 0.3, d + 0.24, wall2, 0.08);
    // سور السطح المسنن
    const cn = Math.max(3, Math.round(w / 1.5));
    for (let i = 0; i < cn; i++) {
      const cxx = x - w / 2 + (w / (cn - 1)) * i;
      for (const sz of [1, -1]) b.box(cxx, h + 0.6, z + sz * (d / 2 - 0.15), 0.8, 0.52, 0.44, wall2);
    }
    const cnz = Math.max(2, Math.round(d / 1.7));
    for (let i = 0; i < cnz; i++) {
      const czz = z - d / 2 + (d / (cnz - 1 || 1)) * i;
      for (const sx of [1, -1]) b.box(x + sx * (w / 2 - 0.15), h + 0.6, czz, 0.44, 0.52, 0.8, wall2);
    }
    // أطراف عوارض خشبية بارزة تحت السطح
    const beams = Math.max(3, Math.round(w / 2.4));
    for (let i = 0; i < beams; i++) {
      const bx = x - w / 2 + 0.9 + (i * (w - 1.8)) / Math.max(1, beams - 1);
      for (const sz of [1, -1]) b.box(bx, h - 0.3, z + sz * (d / 2 + 0.1), 0.2, 0.2, 0.42, wood);
    }
    // باب خشبي بعتبة
    const doorX = opts.doorX != null ? x + opts.doorX : x;
    b.box(doorX, 1.2, z + d / 2 + 0.05, 1.6, 2.4, 0.16, wall2);
    b.box(doorX, 1.1, z + d / 2 + 0.13, 1.2, 2.1, 0.08, wood2);
    b.box(doorX, 1.95, z + d / 2 + 0.16, 1.3, 0.12, 0.06, wood);
    b.box(doorX, 2.5, z + d / 2 + 0.16, 2.0, 0.2, 0.34, wood2);
    // نوافذ صغيرة بعمق وأبواب خشبية مفتوحة قليلًا
    const rows = Math.max(1, floors | 0 || 1);
    for (let f = 0; f < rows; f++) {
      const wy = 2.0 + (f * (h - 2.0)) / rows;
      if (wy > h - 0.8) break;
      const cols = Math.max(1, Math.floor(w / 3.4));
      for (let i = 0; i < cols; i++) {
        const wx = x - w / 2 + (w / cols) * (i + 0.5);
        if (f === 0 && Math.abs(wx - doorX) < 1.6) continue;
        for (const sz of [1, -1]) {
          const zz = z + sz * (d / 2 + 0.01);
          b.box(wx, wy, zz, 1.1, 1.2, 0.22, dark);
          b.box(wx, wy, zz + sz * 0.09, 0.78, 0.88, 0.08, wood2);
          win.box(wx, wy, zz + sz * 0.11, 0.56, 0.66, 0.06, C(MUD.glow));
          b.box(wx, wy + 0.68, zz + sz * 0.1, 1.34, 0.14, 0.34, wood);
        }
      }
    }
    // سلّم خارجي (بيت من طابقين)
    if (opts.stairs) {
      const sx2 = x + w / 2 - 0.6;
      for (let i = 0; i < 7; i++) {
        b.box(sx2, 0.35 + i * 0.34, z + d / 2 + 0.9 - i * 0.42, 1.5, 0.34, 0.5, C(MUD.stone2));
      }
      b.box(sx2, h * 0.55, z + d / 2 + 0.6, 0.16, h * 0.9, 0.16, wood);
    }
    // فناء بسور منخفض
    if (opts.courtyard) {
      const cw = w + 3.2, cd = 4.2;
      for (const sz of [1]) {
        b.box(x, 0.85, z + d / 2 + cd, cw, 1.7, 0.4, wall.clone().multiplyScalar(0.94));
        b.box(x - cw / 2, 0.85, z + d / 2 + cd / 2, 0.4, 1.7, cd, wall.clone().multiplyScalar(0.94));
        b.box(x + cw / 2, 0.85, z + d / 2 + cd / 2, 0.4, 1.7, cd, wall.clone().multiplyScalar(0.94));
      }
      b.box(x - cw / 2 + 1.2, 0.85, z + d / 2 + cd, 1.6, 1.7, 0.42, wood2);
    }
    // مظلة قماشية (دكان)
    if (opts.awning) {
      const aw = w * 0.8;
      for (let i = 0; i < 6; i++) {
        b.box(x - aw / 2 + (aw / 6) * (i + 0.5), 2.75, z + d / 2 + 0.85, aw / 6, 0.1, 1.7, C(i % 2 ? MUD.cloth2 : MUD.cloth));
      }
      for (const dx of [-aw / 2 + 0.2, aw / 2 - 0.2]) b.box(x + dx, 1.4, z + d / 2 + 1.6, 0.16, 2.8, 0.16, wood);
      b.box(x, 1.05, z + d / 2 + 0.75, w * 0.72, 0.18, 0.9, wood3);   // منضدة
      b.box(x, 0.62, z + d / 2 + 0.75, w * 0.66, 0.9, 0.7, wood2);
    }
    // قباب صغيرة اختيارية
    if (opts.dome) {
      b.box(x, h + 0.75, z, w * 0.4, 0.35, d * 0.4, wall2);
      b.box(x, h + 1.15, z, w * 0.3, 0.5, d * 0.3, C(MUD.wall3));
      b.box(x, h + 1.55, z, w * 0.16, 0.35, d * 0.16, wall2);
    }
    this.boxes.push(new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, h + 1, z + d / 2)));
    this.footprints.push({ x, z, w, d });
  }

  // ============ جسم مجوّف: جدران بدل صندوق مصمت ============
  /** يبني مبنى له جدران بسماكة وفتحة باب، وأرضية وسقف، ويسجّل مصدّات الجدران فقط */
  _hollowShell(b, win, o) {
    const x = o.x, z = o.z, w = o.w, d = o.d, h = o.h;
    const t = o.t != null ? o.t : 0.9;
    const wall = o.wall || C(MUD.wall);
    const wall2 = o.wall2 || wall.clone().multiplyScalar(1.06);
    const wood = C(MUD.wood), wood2 = C(MUD.wood2), wood3 = C(MUD.wood3);
    const doorW = o.doorW != null ? o.doorW : 2.6;
    const doorH = o.doorH != null ? o.doorH : 3.2;
    const doorX = x + (o.doorX || 0);
    const hw = w / 2, hd = d / 2;
    const yb = 0.06;
    // أرضية داخلية مرصوفة
    b.box(x, 0.03, z, w - t, 0.06, d - t, C(MUD.stone3));
    for (let gx = -hw + t + 1.1; gx < hw - t; gx += 2.2) b.box(x + gx, 0.062, z, 0.07, 0.02, d - t, C(MUD.stone2));
    for (let gz = -hd + t + 1.1; gz < hd - t; gz += 2.2) b.box(x, 0.062, z + gz, w - t, 0.02, 0.07, C(MUD.stone2));
    // قاعدة حجرية على المحيط فقط
    const ring = (cx, cz, sx, sz) => b.sbox(cx, 0.30, cz, sx, 0.60, sz, C(MUD.stone2), 0.08);
    ring(x, z + hd - t / 2, w + 0.3, t + 0.3);
    ring(x, z - hd + t / 2, w + 0.3, t + 0.3);
    ring(x - hw + t / 2, z, t + 0.3, d - t);
    ring(x + hw - t / 2, z, t + 0.3, d - t);
    // الجدران: أمامي بفتحة باب وعتب، وخلفي، وجانبان
    const front = z + hd - t / 2;
    const lw = (doorX - doorW / 2) - (x - hw);
    const rw = (x + hw) - (doorX + doorW / 2);
    if (lw > 0.2) b.sbox(x - hw + lw / 2, h / 2 + yb, front, lw, h, t, wall, 0.2);
    if (rw > 0.2) b.sbox(x + hw - rw / 2, h / 2 + yb, front, rw, h, t, wall, 0.2);
    b.box(doorX, doorH + (h - doorH) / 2 + yb, front, doorW, h - doorH, t, wall);
    b.sbox(x, h / 2 + yb, z - hd + t / 2, w, h, t, wall, 0.2);
    b.sbox(x - hw + t / 2, h / 2 + yb, z, t, h, d - 2 * t, wall, 0.2);
    b.sbox(x + hw - t / 2, h / 2 + yb, z, t, h, d - 2 * t, wall, 0.2);
    // سقف يغلق الداخل
    b.box(x, h + 0.24 + yb, z, w + 0.5, 0.44, d + 0.5, wall2);
    // إطار خشبي للباب
    for (const sx of [-1, 1]) {
      b.box(doorX + sx * (doorW / 2 + 0.14), doorH / 2 + yb, front + t / 2 + 0.04, 0.28, doorH, t + 0.14, wood2);
    }
    b.box(doorX, doorH + 0.16 + yb, front + t / 2 + 0.04, doorW + 0.7, 0.32, t + 0.16, wood);
    // لوحا الباب مفتوحان إلى الداخل
    const leafD = Math.min(doorW - 0.5, 2.4);
    const leafZ = front - t / 2 - leafD / 2;
    for (const sx of [-1, 1]) {
      const px = doorX + sx * (doorW / 2 - 0.12);
      b.box(px, doorH / 2 + yb, leafZ, 0.18, doorH - 0.16, leafD, wood2);
      b.box(px, doorH * 0.66 + yb, leafZ, 0.24, 0.16, leafD - 0.2, wood3);
      b.box(px, doorH * 0.3 + yb, leafZ, 0.24, 0.16, leafD - 0.2, wood3);
    }
    // عتبة الباب
    b.box(doorX, 0.09, front + t / 2 + 0.1, doorW + 0.2, 0.18, t + 0.3, C(MUD.stone2));
    // مصدّات: الجدران فقط، الباب مفتوح
    const push = (cx, cz, sx, sz) => this.boxes.push(new THREE.Box3(
      new THREE.Vector3(cx - sx / 2, 0, cz - sz / 2),
      new THREE.Vector3(cx + sx / 2, h + 1, cz + sz / 2)));
    this.footprints.push({ x, z, w, d });
    if (lw > 0.2) push(x - hw + lw / 2, front, lw, t);
    if (rw > 0.2) push(x + hw - rw / 2, front, rw, t);
    push(x, z - hd + t / 2, w, t);
    push(x - hw + t / 2, z, t, d);
    push(x + hw - t / 2, z, t, d);
    return { yb, backZ: z - hd + t, frontZ: front - t / 2, innerW: w - 2 * t, innerD: d - 2 * t };
  }

  /** قنديل داخلي مضيء */
  _hangLamp(b, win, x, z, y) {
    b.box(x, y + 0.7, z, 0.06, 1.4, 0.06, C(MUD.wood2));
    b.box(x, y + 0.12, z, 0.5, 0.12, 0.5, C(MUD.wood3));
    b.box(x, y - 0.12, z, 0.34, 0.3, 0.34, C(MUD.glow));
    win.box(x, y - 0.14, z, 0.42, 0.4, 0.42, C(MUD.glow));
  }

  /** ضوء داخلي واحد للغرفة (بلا ظلال، تكلفة صغيرة) */
  _roomLight(x, y, z, intensity = 16, dist = 20) {
    const l = new THREE.PointLight(0xffd2a0, intensity, dist, 2);
    l.position.set(x, y, z);
    this.group.add(l);
    (this.roomLights || (this.roomLights = [])).push(l);
  }

  _buildZone(id) {
    const info = NB_INFO[id];
    const b = new VoxBuilder(() => (Math.random() - 0.5) * 0.08);
    const win = new VoxBuilder();
    const cx = info.cx, cz = info.cz;

    WP_NAMES[id].forEach((name, i) => {
      const [ox, oz] = WP_OFFSETS[i];
      this.waypoints[name] = new THREE.Vector3(cx + ox, 0, cz + oz);
    });

    if (id === 'park') this._buildPark(b, win, cx, cz, id);
    else if (id === 'mosque') this._buildMosque(b, win, cx, cz, id);
    else if (id === 'market') this._buildMarket(b, win, cx, cz, id);
    else if (id === 'school') this._buildSchool(b, win, cx, cz, id);
    else if (id === 'care') this._buildCare(b, win, cx, cz, id);
    else this._buildHouses(b, win, cx, cz, id);

    const geo = b.build();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.userData.uSat = { value: 0.45 };
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSat = mat.userData.uSat;
      shader.fragmentShader = 'uniform float uSat;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#ifdef USE_COLOR
          float _lum = dot(vColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb *= mix(vec3(_lum), vColor.rgb, uSat);
        #endif`
      );
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.neighborhood = id;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.zoneMeshes[id] = mesh;
    this.zoneMaterials[id] = mat;

    const winMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const winMesh = new THREE.Mesh(win.build(), winMat);
    winMesh.userData.neighborhood = id;
    this.group.add(winMesh);
    this.windowMaterials[id] = winMat;

    // أعلام متحركة
    for (const [fx, fz] of [[cx - ZONE_W / 2 + 2, cz - ZONE_D / 2 + 2], [cx + ZONE_W / 2 - 2, cz + ZONE_D / 2 - 2]]) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5, 0.18), new THREE.MeshLambertMaterial({ color: '#9aa3a8' }));
      pole.position.set(fx, 2.7, fz);
      this.group.add(pole);
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.08), new THREE.MeshLambertMaterial({ color: pick(['#d9a34a', '#6f9ec4', '#a9c48f']) }));
      cloth.position.set(fx + 0.85, 4.7, fz);
      this.group.add(cloth);
      this.flags.push(cloth);
    }
  }

  // ============ سور المدينة وبابها ============
  _buildCityWall(b) {
    const wall = C('#e6d2a8'), wall2 = C(MUD.wall3), wallD = C('#d6bd92');
    const stone = C(MUD.stone2), stone2 = C(MUD.stone);
    const wood = C(MUD.wood), wood2 = C(MUD.wood2);
    const glow = new VoxBuilder();
    const H = 7.6, T = 1.9;
    const X = 88, Z = 62;                 // الوجه الداخلي للسور
    const run = (cx, cz, sx, sz, along, outX, outZ) => {
      b.box(cx, 0.6, cz, sx + (outZ ? 0.5 : 0), 1.2, sz + (outX ? 0.5 : 0), stone);
      b.sbox(cx, H / 2 + 0.6, cz, sx, H, sz, wall, 0.16);
      b.box(cx, H + 0.72, cz, sx + 0.22, 0.24, sz + 0.22, wall2);
      const n = Math.max(2, Math.round(along / 3.2));
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n - 0.5;
        if (sx > sz) b.box(cx + f * (sx - 1.0), H + 1.12, cz, 1.15, 0.66, sz * 0.66, wall2);
        else b.box(cx, H + 1.12, cz + f * (sz - 1.0), sx * 0.66, 0.66, 1.15, wall2);
      }
      const m = Math.max(1, Math.round(along / 9.6));
      for (let i = 0; i < m; i++) {
        const f = (i + 0.5) / m - 0.5;
        if (sx > sz) b.box(cx + f * (sx - 2.4), H / 2, cz + outZ * (sz / 2 + 0.36), 1.3, H - 1.4, 0.72, wallD);
        else b.box(cx + outX * (sx / 2 + 0.36), H / 2, cz + f * (sz - 2.4), 0.72, H - 1.4, 1.3, wallD);
      }
    };
    const gate = 4.6;
    const L1 = X + T - gate;
    run(-(X + T + gate) / 2, Z + T / 2, L1, T, L1, 0, -1);
    run((X + T + gate) / 2, Z + T / 2, L1, T, L1, 0, -1);
    run(0, -(Z + T / 2), 2 * (X + T), T, 2 * (X + T), 0, 1);
    run(X + T / 2, 0, T, 2 * Z, 2 * Z, -1, 0);
    run(-(X + T / 2), 0, T, 2 * Z, 2 * Z, 1, 0);
    // أبراج الأركان
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const tx = sx * (X + T / 2), tz = sz * (Z + T / 2);
      b.box(tx, 0.7, tz, 5.2, 1.4, 5.2, stone);
      b.sbox(tx, (H + 1.4) / 2 + 0.7, tz, 4.6, H + 1.4, 4.6, wall, 0.18);
      b.box(tx, H + 2.25, tz, 5.1, 0.3, 5.1, wall2);
      for (let i = -1; i <= 1; i++) {
        b.box(tx + i * 1.5, H + 2.65, tz - 2.1, 0.9, 0.6, 0.9, wall2);
        b.box(tx + i * 1.5, H + 2.65, tz + 2.1, 0.9, 0.6, 0.9, wall2);
        b.box(tx - 2.1, H + 2.65, tz + i * 1.5, 0.9, 0.6, 0.9, wall2);
        b.box(tx + 2.1, H + 2.65, tz + i * 1.5, 0.9, 0.6, 0.9, wall2);
      }
    }
    // برجا الباب
    for (const sx of [-1, 1]) {
      const tx = sx * (gate + 1.9), tz = Z + T / 2;
      b.box(tx, 0.7, tz, 4.8, 1.4, 5.2, stone);
      b.sbox(tx, (H + 2.4) / 2 + 0.7, tz, 4.2, H + 2.4, 4.6, wall2, 0.18);
      b.box(tx, H + 3.3, tz, 4.7, 0.3, 5.1, wall2);
      for (let i = -1; i <= 1; i++) {
        b.box(tx + i * 1.4, H + 3.7, tz - 2.0, 0.9, 0.6, 0.9, wall2);
        b.box(tx + i * 1.4, H + 3.7, tz + 2.0, 0.9, 0.6, 0.9, wall2);
      }
      glow.box(tx, 6.4, tz + 2.32, 0.8, 1.2, 0.08, C(MUD.glow));
      glow.box(tx, 6.4, tz - 2.32, 0.8, 1.2, 0.08, C(MUD.glow));
    }
    // عتب حجري فوق الباب وعتبة تحته
    b.box(0, H + 0.9, Z + T / 2, gate * 2 + 0.8, 1.1, T + 0.5, stone2);
    b.box(0, H - 0.5, Z + T / 2, gate * 2 + 1.6, 0.5, T + 0.6, stone);
    b.box(0, 0.14, Z + T / 2, gate * 2, 0.28, T + 1.4, stone2);
    // لوحا الباب: يفتحان تلقائيًا عند الاقتراب
    this.gateInfo = { x: 0, z: Z + T / 2, halfW: gate + 2.5 };
    this.gateOpen = 0;
    this.gateLeaves = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * gate, 0, Z + T / 2);
      const lb = new VoxBuilder();
      const leafW = gate - 0.5;
      lb.box(-sx * leafW / 2, 2.9, 0, leafW, 5.8, 0.26, C(MUD.wood2));
      for (const ly of [1.5, 2.9, 4.3]) lb.box(-sx * leafW / 2, ly, 0, leafW - 0.3, 0.22, 0.34, C(MUD.wood));
      lb.box(-sx * (leafW - 0.25), 2.9, 0, 0.18, 5.6, 0.34, C('#4a3a28'));
      lb.box(-sx * 0.2, 2.9, 0, 0.16, 5.6, 0.32, C('#4a3a28'));
      const leafMesh = new THREE.Mesh(lb.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
      pivot.add(leafMesh);
      pivot.userData.dir = sx;
      this.group.add(pivot);
      this.gateLeaves.push(pivot);
    }
    // أعمدة إنارة عند الباب
    this._lamp(b, -gate - 3.2, Z - 2.4, 'residential');
    this._lamp(b, gate + 3.2, Z - 2.4, 'residential');
    const gm = new THREE.Mesh(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.group.add(gm);
  }

  _buildMosque(b, win, cx, cz, id) {
    const bx = cx, bz = cz - 11;
    const wall = C(MUD.wall), wall2 = C(MUD.wall3), wood = C(MUD.wood), wood2 = C(MUD.wood2), wood3 = C(MUD.wood3);
    // صحن مرصوف
    b.box(cx, 0.16, cz + 3.4, 30, 0.2, 16.5, C(MUD.stone3));
    for (let i = -7; i <= 7; i++) b.box(cx + i * 2.1, 0.26, cz + 3.4, 0.08, 0.02, 16, C(MUD.stone2));
    // قاعة الصلاة: جدران مجوّفة يمكن الدخول إليها
    const hall = this._hollowShell(b, win, { x: bx, z: bz, w: 16.5, d: 11.5, h: 6.6, wall, wall2, doorW: 3.0, doorH: 3.6, t: 0.9 });
    b.box(bx, 7.1, bz, 17.0, 0.4, 12.0, wall2);
    // شرفات مسننة حول السطح
    for (let i = 0; i < 11; i++) {
      const cxx = bx - 7.6 + i * 1.52;
      for (const sz of [1, -1]) b.box(cxx, 7.6, bz + sz * 5.5, 0.8, 0.5, 0.44, wall2);
    }
    // قبة
    b.box(bx, 7.6, bz, 6.6, 0.4, 6.6, wall2);
    b.box(bx, 8.1, bz, 5.6, 0.6, 5.6, C(MUD.wall));
    b.box(bx, 8.85, bz, 4.6, 0.9, 4.6, C(MUD.wall3));
    b.box(bx, 9.55, bz, 3.4, 0.5, 3.4, C(MUD.wall));
    b.box(bx, 9.95, bz, 1.8, 0.35, 1.8, C(MUD.stone));
    // مئذنة قصيرة
    b.box(bx - 8.2, 6.0, bz - 4.2, 2.4, 12.0, 2.4, wall);
    b.box(bx - 8.2, 12.2, bz - 4.2, 2.9, 0.4, 2.9, wall2);
    b.box(bx - 8.2, 12.9, bz - 4.2, 2.1, 1.0, 2.1, C(MUD.wall3));
    b.box(bx - 8.2, 13.6, bz - 4.2, 1.2, 0.5, 1.2, C(MUD.wall));
    // إطار الباب المقوّس الحجري (الفتحة مفتوحة للمرور)
    for (const sx of [-1, 1]) b.box(bx + sx * 1.75, 2.0, bz + 5.9, 0.5, 4.0, 0.42, C(MUD.stone));
    b.box(bx, 4.15, bz + 5.9, 4.0, 0.5, 0.44, C(MUD.stone));
    b.box(bx, 4.55, bz + 5.9, 2.4, 0.4, 0.4, C(MUD.stone2));
    for (let i = 0; i < 3; i++) b.box(bx - 0.8 + i * 0.8, 4.6, bz + 5.94, 0.12, 0.34, 0.06, C(MUD.wood3));
    // نوافذ مقوّسة
    for (const dx of [-4.6, 4.6]) {
      b.box(bx + dx, 4.4, bz + 5.82, 1.5, 2.1, 0.2, C(MUD.dark));
      win.box(bx + dx, 4.4, bz + 5.9, 1.0, 1.5, 0.08, C(MUD.glow));
    }
    // داخل قاعة الصلاة: محراب ومنبر وحصائر وأعمدة وقناديل
    const ibz = bz, ibx = bx;
    // محراب: تجويف مقوّس بسيط بلا نقوش ولا كتابة
    const mz = hall.backZ + 0.02;
    b.box(ibx, 1.75, mz + 0.08, 2.0, 3.5, 0.16, C(MUD.dark));
    b.box(ibx, 1.6, mz + 0.16, 1.4, 3.0, 0.1, C('#5a5244'));
    b.box(ibx, 3.25, mz + 0.16, 1.4, 0.5, 0.1, C('#5a5244'));
    for (const sx of [-1, 1]) b.box(ibx + sx * 1.12, 1.75, mz + 0.2, 0.26, 3.5, 0.26, C(MUD.stone));
    b.box(ibx, 3.62, mz + 0.2, 2.6, 0.26, 0.28, C(MUD.stone));
    b.box(ibx, 0.12, mz + 0.6, 2.6, 0.24, 1.4, C(MUD.stone2));
    // منبر خشبي بثلاث درجات على يمين المحراب
    for (let i = 0; i < 3; i++) {
      b.box(ibx + 4.2, 0.24 + i * 0.4, mz + 1.0 + i * 0.55, 1.8, 0.4, 1.6 - i * 0.3, wood);
    }
    b.box(ibx + 4.2, 1.9, mz + 2.0, 1.8, 0.16, 1.0, wood3);
    for (const sx of [-1, 1]) b.box(ibx + 4.2 + sx * 0.8, 1.05, mz + 2.4, 0.16, 1.9, 0.16, wood2);
    // حصائر مفروشة باتجاه واحد
    for (let i = 0; i < 4; i++) {
      const rz = ibz - 3.4 + i * 1.9;
      b.box(ibx, 0.27, rz, 12.4, 0.14, 1.6, C(i % 2 ? '#5f4229' : '#53381f'));
      b.box(ibx, 0.35, rz, 11.0, 0.03, 0.9, C(i % 2 ? '#7a5636' : '#6d4a2c'));
      for (const ez of [0.74, -0.74]) b.box(ibx, 0.355, rz + ez, 12.4, 0.05, 0.16, C('#e2d6ba'));
      for (const ex of [6.12, -6.12]) b.box(ibx + ex, 0.355, rz, 0.16, 0.05, 1.6, C('#e2d6ba'));
    }
    // أعمدة خشبية تحمل السقف
    for (const px of [-4.6, 4.6]) for (const pz of [-2.6, 2.6]) {
      b.box(ibx + px, 3.1, ibz + pz, 0.42, 6.2, 0.42, wood);
      b.box(ibx + px, 6.1, ibz + pz, 0.72, 0.24, 0.72, wood3);
      b.box(ibx + px, 0.22, ibz + pz, 0.72, 0.36, 0.72, C(MUD.stone2));
    }
    // قناديل معلّقة وضوء داخلي
    this._hangLamp(b, win, ibx - 2.6, ibz - 1.0, 4.9);
    this._hangLamp(b, win, ibx + 2.6, ibz - 1.0, 4.9);
    this._hangLamp(b, win, ibx, ibz + 2.4, 4.9);
    this._roomLight(ibx, 4.4, ibz, 11, 17);
    // جرار عند الباب
    this._jar(b, ibx + 3.6, ibz + 4.6, 0.9);
    this._jar(b, ibx - 3.6, ibz + 4.6, 0.8);
    // نافورة وبئر صغير
    b.box(cx, 0.34, cz + 5, 4.4, 0.44, 4.4, C(MUD.stone));
    this._water(cx, cz + 5, 3.4, 0.58);
    this._wellFrame(b, cx, cz + 5);
    this._bench(b, cx - 6.5, cz + 8); this._bench(b, cx + 6.5, cz + 8);
    this._jar(b, cx - 9, cz + 8); this._jar(b, cx - 8.2, cz + 8.6, 0.8);
    // بيوت طينية حول المسجد
    this._building(b, win, cx - 13, cz + 9, 9, 6.4, 6.2, C(MUD.wall2), 2, { stairs: true, courtyard: true });
    this._building(b, win, cx + 13, cz + 9, 9, 6.4, 7.0, C(MUD.wall3), 2, { courtyard: true, doorX: -1.4 });
    this._lamp(b, cx - 8, cz + 1, id); this._lamp(b, cx + 8, cz + 1, id); this._lamp(b, cx, cz + 9, id);
    this._washLine(b, cx - 11, cz + 6);
  }

  _buildMarket(b, win, cx, cz, id) {
    const wood = C(MUD.wood), wood2 = C(MUD.wood2), wood3 = C(MUD.wood3);
    // أرض السوق
    b.box(cx, 0.14, cz, 34, 0.2, 20, C('#cbb894'));
    for (let i = 0; i < 5; i++) {
      const x = cx - 13 + i * 6.6;
      const z = cz - 3 + (i % 2 === 0 ? 0 : 1.6);
      // منصة خشبية
      b.box(x, 0.24, z, 5.6, 0.36, 3.6, wood3);
      // أربعة أعمدة
      for (const dx of [-2.4, 2.4]) for (const dz of [-1.5, 1.5]) b.box(x + dx, 1.5, z + dz, 0.2, 2.6, 0.2, wood);
      // مظلة مخططة
      for (let k = 0; k < 6; k++) {
        b.box(x - 2.6 + (5.2 / 6) * (k + 0.5), 2.85, z, 5.2 / 6, 0.12, 3.8, C(k % 2 ? MUD.cloth2 : MUD.cloth));
      }
      b.box(x, 3.0, z - 1.95, 5.6, 0.2, 0.2, wood2);
      // منضدة عرض وخضار
      b.box(x, 0.85, z + 1.1, 4.6, 0.16, 1.1, wood);
      b.box(x, 0.55, z + 1.1, 4.2, 0.5, 0.9, wood2);
      for (let j = 0; j < 5; j++) {
        const px = x - 1.8 + j * 0.9;
        b.box(px, 1.02, z + 1.1, 0.55, 0.3, 0.6, C(['#c9772f', '#8f9a4a', '#a83f34', '#d9b64a', '#6f8f4a'][j % 5]));
      }
      this._crate(b, x + 2.0, z + 1.8);
      this._sacks(b, x - 2.2, z + 1.9);
    }
    this._building(b, win, cx - 15, cz + 10, 10, 7, 7.2, C(MUD.wall), 2, { awning: true, doorX: -1.2 });
    this._building(b, win, cx + 15, cz + 10, 10, 7, 8.4, C(MUD.wall2), 2, { stairs: true, courtyard: true });
    this._building(b, win, cx - 17, cz - 9, 8, 6, 6.4, C(MUD.wall3), 2, { courtyard: true });
    this._building(b, win, cx + 17, cz - 9, 8, 6, 6.8, C(MUD.wall), 2, { awning: true });
    this._cart(b, cx + 2, cz + 7);
    this._jar(b, cx - 20, cz + 3); this._jar(b, cx + 20, cz + 2, 0.85);
    this._barrel(b, cx - 8, cz + 8); this._basin(b, cx + 9, cz + 8);
    this._hen(b, cx - 5, cz + 7.4); this._hen(b, cx - 3.4, cz + 8.2, true);
    this._lamp(b, cx - 17, cz + 2, id); this._lamp(b, cx + 17, cz + 2, id); this._lamp(b, cx, cz - 8, id);
    this._washLine(b, cx + 6, cz + 12);
  }

  _buildSchool(b, win, cx, cz, id) {
    const wall = C(MUD.wall), wall2 = C(MUD.wall3), wood = C(MUD.wood), wood2 = C(MUD.wood2), wood3 = C(MUD.wood3);
    const bz = cz - 9;
    // باحة أمامية
    b.box(cx, 0.14, cz + 3, 30, 0.2, 18, C('#c9b78f'));
    for (let i = -6; i <= 6; i++) b.box(cx + i * 2.4, 0.24, cz + 3, 0.08, 0.02, 17, C('#bda986'));
    // غرفتان متجاورتان، لكل واحدة باب يدخل إليه
    const roomW = 11.5, gap = 1.2;
    for (const sx of [-1, 1]) {
      const rx = cx + sx * (roomW / 2 + gap / 2);
      const room = this._hollowShell(b, win, { x: rx, z: bz, w: roomW, d: 10, h: 6.0, wall, wall2, doorW: 2.4, doorH: 2.8, doorX: sx * 2.4, t: 0.9 });
      b.box(rx, 6.45, bz, roomW + 0.4, 0.4, 10.4, wall2);
      // شرفات مسننة
      for (let i = 0; i < 7; i++) {
        const cxx = rx - roomW / 2 + 0.8 + i * ((roomW - 1.6) / 6);
        for (const sz of [1, -1]) b.box(cxx, 6.9, bz + sz * 4.8, 0.7, 0.46, 0.4, wall2);
      }
      // نوافذ خارجية + ضوء داخل من النافذة
      for (const wx of [rx - 3.4, rx + 3.4]) {
        b.box(wx, 3.1, bz + 5.0, 1.5, 1.8, 0.24, wall.clone().multiplyScalar(0.8));
        b.box(wx, 3.1, bz + 5.1, 1.1, 1.4, 0.08, wood2);
        win.box(wx, 3.1, bz + 5.13, 0.8, 1.1, 0.06, C(MUD.glow));
        win.box(wx, 3.1, bz + 4.72, 0.9, 1.2, 0.06, C(MUD.glow));
        b.box(wx, 4.1, bz + 5.12, 1.7, 0.16, 0.36, wood);
      }
      // داخل الغرفة: سبورة بلا كتابة، مقاعد، رفّ، قنديل
      const bzIn = room.backZ + 0.03;
      b.box(rx, 2.7, bzIn, 3.6, 1.7, 0.12, C('#4c4a42'));
      b.box(rx, 2.7, bzIn + 0.07, 3.9, 2.0, 0.06, wood);
      b.box(rx, 1.62, bzIn + 0.14, 4.0, 0.16, 0.22, wood3);
      for (let r = 0; r < 3; r++) {
        const rz = bz + 1.0 - r * 1.9;
        b.box(rx, 0.42, rz, 6.4, 0.14, 0.9, wood3);
        for (const lx of [-2.8, 2.8]) b.box(rx + lx, 0.2, rz, 0.14, 0.42, 0.7, wood2);
        b.box(rx, 0.72, rz - 0.55, 6.2, 0.1, 0.14, wood);
        for (let k = 0; k < 3; k++) b.box(rx - 2.2 + k * 2.2, 0.06, rz + 0.9, 1.5, 0.03, 1.2, C('#a3866a'));
      }
      // رفّ كتب على الجدار الجانبي
      const shx = rx + (sx > 0 ? 1 : -1) * (roomW / 2 - 0.9);
      b.box(shx, 1.5, bz + 1.2, 0.3, 0.12, 3.2, wood);
      b.box(shx, 2.2, bz + 1.2, 0.3, 0.12, 3.2, wood);
      for (let i = 0; i < 7; i++) {
        b.box(shx, 1.72, bz + 0.1 + i * 0.44, 0.26, 0.34, 0.3, C(['#7a5c3c', '#8f6f47', '#6b5136', '#96784e'][i % 4]));
      }
      this._hangLamp(b, win, rx, bz + 0.4, 4.4);
      this._roomLight(rx, 3.8, bz + 0.6, 9, 14);
      this._jar(b, rx - (sx > 0 ? 1 : -1) * 3.4, bz + 3.6, 0.85);
    }
    // فاصل بين الغرفتين
    b.box(cx, 2.6, bz + 4.6, gap, 4.4, 1.0, wall2);
    // سور الباحة
    for (const sx of [-1, 1]) b.box(cx + sx * 14.6, 0.8, cz + 3, 0.5, 1.6, 17, wall.clone().multiplyScalar(0.95));
    b.box(cx, 0.8, cz + 11.5, 30, 1.6, 0.5, wall.clone().multiplyScalar(0.95));
    b.box(cx - 9, 0.8, cz + 11.5, 2.4, 1.6, 0.55, wood2);
    // بئر صغير في الباحة
    b.box(cx + 9, 0.4, cz + 7, 2.6, 0.7, 2.6, C(MUD.stone));
    this._wellFrame(b, cx + 9, cz + 7, 0.8);
    this._bench(b, cx - 4, cz + 7); this._bench(b, cx + 3, cz + 7);
    this._rugFrame(b, cx - 11, cz + 5);
    this._jar(b, cx + 5.6, cz + 9.4); this._jar(b, cx + 6.4, cz + 9.8, 0.8);
    this._building(b, win, cx - 18, cz + 12, 8, 6, 6.2, C(MUD.wall2), 2, { courtyard: true });
    this._building(b, win, cx + 18, cz + 12, 7.5, 6, 5.8, C(MUD.wall), 2, { stairs: true });
    this._lamp(b, cx - 11, cz + 9, id); this._lamp(b, cx + 11, cz + 9, id);
  }

  _buildCare(b, win, cx, cz, id) {
    b.box(cx, 0.05, cz - 9, 27, 0.1, 10, C('#3d4650'));
    b.box(cx, 2.9, cz - 9, 26, 5.6, 9, C('#e0d4b8'));
    b.box(cx, 0.4, cz - 9, 26.4, 0.8, 9.4, C('#c9bb98'));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(cx + sx * 12.8, 2.9, cz - 9 + sz * 4.3, 0.45, 5.6, 0.45, C('#f2ecdb'));
    b.box(cx, 5.75, cz - 9, 26.6, 0.45, 9.6, C('#c4b795'));
    b.box(cx + 8, 6.4, cz - 9, 2.2, 1.6, 2.2, C('#8fa3ad'));
    for (let i = 0; i < 6; i++) {
      win.box(cx - 10 + i * 4, 3.4, cz - 4.45, 2.2, 1.5, 0.12, C('#a8bfcc'));
      b.box(cx - 10 + i * 4, 3.4, cz - 4.52, 2.5, 1.8, 0.08, C('#f4eee0'));
    }
    b.box(cx, 1.45, cz - 4.35, 3.4, 2.9, 0.4, C('#6b5230'));
    for (let i = 0; i < 8; i++) b.box(cx + rnd(-9, 9), 0.13, cz + 6 + rnd(-5, 5), rnd(3, 6), 0.08, rnd(3, 5), C(i % 2 ? '#8b9d6e' : '#94a677'));
    b.box(cx, 0.16, cz + 6, 22, 0.12, 11, C('#8b9d6e'));
    for (let i = 0; i < 4; i++) this._bench(b, cx - 7 + i * 4.6, cz + 4);
    this._bush(b, cx - 9, cz + 8); this._bush(b, cx + 9, cz + 8); this._bush(b, cx, cz + 9);
    this._lamp(b, cx - 12, cz + 2, id); this._lamp(b, cx + 12, cz + 2, id);
    this._building(b, win, cx - 16, cz + 8, 7, 5, 6, C('#ded5c0'), 2, { roof: 'gable' });
    this._building(b, win, cx + 16, cz + 9, 6, 5, 5.5, C('#d6ccb6'), 2, { awning: '#a8c98f' });
    this._car(b, cx - 17, cz - 2, '#8a9aa8');
  }

  _buildHouses(b, win, cx, cz, id) {
    const palette = ['#d8b98c', '#cfae86', '#c9a67e', '#e2cfa8', '#d3b087', '#c49f76', '#dcc39b', '#caa980'];
    const cols = [-13.5, -4.5, 4.5, 13.5];
    for (let r = 0; r < 2; r++) {
      const z = cz + (r === 0 ? -10 : 10);
      for (let i = 0; i < cols.length; i++) {
        const idx = (i + r * 2) % palette.length;
        const h = 5.2 + ((i + r) % 3) * 1.7;
        const w = 7.4 + ((i + r) % 2) * 0.9;
        this._building(b, win, cx + cols[i], z, w, 6.4, h, C(palette[idx]), 2, {
          stairs: (i + r) % 3 === 0,
          courtyard: (i + r) % 4 === 1,
          awning: (i + r) % 5 === 2,
          doorX: ((i + r) % 2 ? 1.3 : -1.3)
        });
        // حديقة صغيرة أمام البيت
        if ((i + r) % 2 === 0) {
          b.box(cx + cols[i] + 2.6, 0.16, z + (r === 0 ? 3.6 : -3.6), 3, 0.1, 2.6, C('#7d9464'));
          this._bush(b, cx + cols[i] + 2.2, z + (r === 0 ? 3.8 : -3.8));
        }
        // سور منخفض بين البيوت
        if (i < cols.length - 1) {
          b.box(cx + (cols[i] + cols[i + 1]) / 2, 0.55, z + (r === 0 ? 3.2 : -3.2), 1.4, 1.1, 0.3, C('#b3a68a'));
        }
      }
    }
    this._lamp(b, cx - 9, cz, id); this._lamp(b, cx + 9, cz, id); this._lamp(b, cx, cz + 4, id);
    this._car(b, cx - 16.5, cz + 1, '#7f8b78'); this._car(b, cx + 16.5, cz - 1, '#8a6f6f');
    this._bench(b, cx, cz + 6);
    this._bin(b, cx - 5, cz + 6); this._bin(b, cx + 5, cz + 6);
    this._bush(b, cx - 12, cz + 5); this._bush(b, cx + 12, cz + 5);
  }

  _buildPark(b, win, cx, cz, id) {
    const greens = ['#7d9464', '#849b6a', '#76905e', '#8aa06f'];
    for (let i = 0; i < 16; i++) {
      b.box(cx + rnd(-16, 16), 0.15, cz + rnd(-13, 13), rnd(4, 9), 0.08, rnd(3, 7), C(greens[i % 4]));
    }
    b.box(cx, 0.19, cz, 34, 0.1, 4.2, C('#c9c2a8'));
    b.box(cx, 0.19, cz, 4.2, 0.1, 26, C('#c9c2a8'));
    b.box(cx, 0.35, cz, 6.6, 0.7, 6.6, C('#cfc6b0'));
    b.box(cx, 0.62, cz, 5.4, 0.3, 5.4, C('#8fb6c9'));
    b.box(cx, 1.2, cz, 0.9, 1.4, 0.9, C('#d8cfb8'));
    b.box(cx, 2, cz, 1.6, 0.3, 1.6, C('#e0d7c0'));
    this._water(cx, cz, 4.6, 0.66);
    for (const d of [[-5.6, -5.6], [5.6, -5.6], [-5.6, 5.6], [5.6, 5.6]]) this._bench(b, cx + d[0], cz + d[1]);
    for (const d of [[-13, 8], [13, 8], [-13, -8], [13, -8]]) {
      b.box(cx + d[0], 0.28, cz + d[1], 3.6, 0.45, 1.6, C('#8a6f4e'));
      for (let i = 0; i < 4; i++) b.box(cx + d[0] - 1.2 + i * 0.8, 0.55, cz + d[1], 0.34, 0.34, 0.34, C(i % 2 ? '#e8a0c0' : '#e8d070'));
    }
    b.box(cx + 14, 1.4, cz - 9, 5, 2.8, 4, C('#e3d3b0'));
    b.box(cx + 14, 3.05, cz - 9, 5.8, 0.3, 4.8, C('#c96f5a'));
    win.box(cx + 14, 1.5, cz - 6.95, 3.4, 1.2, 0.12, C('#9db4c2'));
    b.box(cx + 14, 0.75, cz - 6.6, 3.8, 0.5, 0.7, C('#b08a52'));
    b.box(cx - 12, 0.16, cz - 7, 9, 0.1, 7, C('#c2b48f'));
    b.box(cx - 15, 1.2, cz - 9, 0.2, 2.4, 0.2, C('#8a8a8a'));
    b.box(cx - 9, 1.2, cz - 9, 0.2, 2.4, 0.2, C('#8a8a8a'));
    b.box(cx - 12, 2.4, cz - 9, 6, 0.18, 0.18, C('#8a8a8a'));
    b.box(cx - 12, 1.4, cz - 9, 0.12, 1.8, 0.12, C('#6b5230'));
    this._bush(b, cx - 15, cz + 6); this._bush(b, cx + 15, cz + 6); this._bush(b, cx - 8, cz - 11);
    this._bin(b, cx - 4, cz + 7); this._bin(b, cx + 4, cz + 7);
    this._lamp(b, cx - 9, cz + 3, id); this._lamp(b, cx + 9, cz + 3, id); this._lamp(b, cx, cz - 11, id);
    this._car(b, cx - 17, cz + 11, '#7f8b78');
    this._building(b, win, cx - 17, cz - 11, 6, 5, 5.5, C('#d8c9a8'), 2, { roof: 'gable' });
  }

  _water(x, z, size, y) {
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(size, 0.16, size),
      new THREE.MeshLambertMaterial({ color: '#7fb2d6', transparent: true, opacity: 0.62 })
    );
    water.position.set(x, y, z);
    water.userData.baseY = y;
    water.userData.phase = Math.random() * 6;
    this.waterMeshes.push(water);
    this.group.add(water);
  }

  _bench(b, x, z) {
    b.box(x, 0.45, z, 2.2, 0.16, 0.7, C('#a98a5c'));
    b.box(x, 0.2, z - 0.25, 0.16, 0.4, 0.16, C('#7a6440'));
    b.box(x, 0.2, z + 0.25, 0.16, 0.4, 0.16, C('#7a6440'));
    b.box(x, 0.85, z - 0.3, 2.2, 0.5, 0.14, C('#a98a5c'));
  }

  _bush(b, x, z) {
    b.box(x, 0.45, z, 1.3, 0.9, 1.3, C('#5f8f4f'));
    b.box(x + 0.2, 0.95, z - 0.1, 0.8, 0.5, 0.8, C('#6da05a'));
  }

  _bin(b, x, z) {
    b.box(x, 0.55, z, 0.7, 1.1, 0.7, C('#5f6a72'));
    b.box(x, 1.15, z, 0.8, 0.12, 0.8, C('#465058'));
  }

  _lamp(b, x, z, id) {
    b.box(x, 1.9, z, 0.2, 3.8, 0.2, C('#5d666d'));
    b.box(x, 3.9, z, 0.7, 0.28, 0.7, C('#3f474d'));
    const glow = new VoxBuilder();
    glow.box(x, 3.62, z, 0.5, 0.28, 0.5, C('#ffe9a8'));
    const m = new THREE.Mesh(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
    m.userData.lampOf = id;
    this.group.add(m);
    (this.lampMeshes || (this.lampMeshes = [])).push(m);
  }

  _crate(b, x, z) {
    b.box(x, 0.55, z, 1.4, 1.1, 1.4, C('#b08a52'));
    b.box(x, 1.2, z, 1.5, 0.16, 1.5, C('#8f6d3e'));
  }

  _car(b, x, z, color) {
    // في القرية: عربة خشبية بدل السيارة
    void color;
    this._cart(b, x, z);
  }


  // ================= أدوات القرية الصغيرة =================
  _jar(b, x, z, s = 1) {
    const clay = C(MUD.clay), clay2 = C(MUD.clay2);
    b.sbox(x, 0.34 * s, z, 0.72 * s, 0.68 * s, 0.72 * s, clay, 0.16);
    b.sbox(x, 0.74 * s, z, 0.5 * s, 0.2 * s, 0.5 * s, clay2, 0.08);
    b.box(x, 0.86 * s, z, 0.3 * s, 0.1 * s, 0.3 * s, clay);
  }

  _sacks(b, x, z) {
    const c1 = C('#d9c9a4'), c2 = C('#c4b08a');
    for (let i = 0; i < 2; i++) {
      b.sbox(x + i * 0.9, 0.42, z + (i % 2) * 0.5, 0.9, 0.84, 0.9, i ? c1 : c2, 0.18);
      b.box(x + i * 0.9, 0.88, z + (i % 2) * 0.5, 0.36, 0.14, 0.36, C(MUD.wood2));
    }
  }

  _barrel(b, x, z) {
    const w = C(MUD.wood3), d = C(MUD.wood2);
    b.sbox(x, 0.6, z, 1.1, 1.2, 1.1, w, 0.18);
    b.box(x, 0.25, z, 1.16, 0.1, 1.16, d);
    b.box(x, 0.95, z, 1.16, 0.1, 1.16, d);
    b.box(x, 1.16, z, 0.9, 0.08, 0.9, C('#7fb2d6'));
  }

  _basin(b, x, z) {
    const st = C(MUD.stone);
    b.sbox(x, 0.34, z, 1.7, 0.68, 1.3, st, 0.14);
    b.box(x, 0.62, z, 1.3, 0.14, 0.9, C('#9aa6a0'));
  }

  _cart(b, x, z) {
    const w = C(MUD.wood3), d = C(MUD.wood2);
    b.box(x, 0.62, z, 3.0, 0.16, 1.5, w);
    b.box(x, 0.95, z - 0.7, 3.0, 0.5, 0.14, d);
    b.box(x, 0.95, z + 0.7, 3.0, 0.5, 0.14, d);
    b.box(x - 1.5, 0.95, z, 0.14, 0.5, 1.5, d);
    for (const dx of [-0.9, 0.9]) for (const dz of [-0.82, 0.82]) {
      b.box(x + dx, 0.42, z + dz, 0.9, 0.9, 0.14, C('#8a6440'));
      b.box(x + dx, 0.42, z + dz * 1.1, 0.16, 0.16, 0.1, d);
    }
    b.box(x + 1.7, 0.75, z, 1.2, 0.14, 0.14, d);
  }

  _wellFrame(b, x, z, s = 1) {
    const w = C(MUD.wood), d = C(MUD.wood2);
    for (const dx of [-1.0 * s, 1.0 * s]) b.box(x + dx, 1.0 * s, z, 0.18, 2.0 * s, 0.18, w);
    b.box(x, 2.0 * s, z, 2.3 * s, 0.16, 0.18, d);
    b.box(x, 1.55 * s, z, 0.1, 0.9 * s, 0.1, C('#c9b48a'));
    b.box(x, 1.05 * s, z, 0.42 * s, 0.4 * s, 0.42 * s, C('#8a6440'));
  }

  _rugFrame(b, x, z) {
    const w = C(MUD.wood), d = C(MUD.wood2);
    for (const dx of [-1.4, 1.4]) b.box(x + dx, 1.15, z, 0.18, 2.3, 0.18, w);
    b.box(x, 2.2, z, 3.0, 0.16, 0.16, d);
    b.box(x, 1.25, z, 2.6, 1.6, 0.08, C('#9c3f36'));
    b.box(x, 1.25, z + 0.06, 1.9, 0.9, 0.06, C('#c9a06a'));
    b.box(x, 1.25, z + 0.1, 0.9, 0.42, 0.05, C('#7e2c33'));
  }

  _washLine(b, x, z) {
    const w = C(MUD.wood);
    for (const dx of [-2.2, 2.2]) b.box(x + dx, 1.3, z, 0.16, 2.6, 0.16, w);
    b.box(x, 2.5, z, 4.4, 0.06, 0.06, C('#d9c9a4'));
    b.box(x - 1.1, 1.95, z, 1.1, 1.1, 0.06, C(MUD.cloth));
    b.box(x + 1.0, 1.9, z, 0.95, 1.2, 0.06, C('#8fa8c4'));
  }

  _hen(b, x, z, rooster = false) {
    const body = rooster ? C('#a8543a') : C('#c08a54');
    b.box(x, 0.42, z, 0.5, 0.44, 0.62, body);
    b.box(x, 0.7, z + 0.24, 0.26, 0.3, 0.26, body.clone().multiplyScalar(1.1));
    b.box(x, 0.78, z + 0.36, 0.1, 0.14, 0.12, C('#b8452f'));
    if (rooster) b.box(x, 0.82, z - 0.06, 0.16, 0.26, 0.3, C('#3f5b3f'));
    for (const dx of [-0.14, 0.14]) b.box(x + dx, 0.1, z, 0.08, 0.2, 0.08, C('#c9a06a'));
  }

  _cat(b, x, z, lying = false) {
    const c = C('#c98f5a');
    if (lying) {
      b.box(x, 0.18, z, 0.6, 0.28, 0.9, c);
      b.box(x, 0.3, z + 0.5, 0.3, 0.26, 0.28, c.clone().multiplyScalar(1.08));
    } else {
      b.box(x, 0.36, z, 0.34, 0.5, 0.62, c);
      b.box(x, 0.72, z + 0.28, 0.28, 0.28, 0.26, c.clone().multiplyScalar(1.08));
      b.box(x, 0.86, z + 0.12, 0.1, 0.2, 0.1, c);
    }
  }

  _donkey(b, x, z) {
    const c = C('#8f8377'), c2 = C('#7a6f64');
    b.box(x, 0.95, z, 0.8, 0.7, 1.7, c);
    b.box(x, 1.25, z + 0.95, 0.42, 0.9, 0.5, c);
    b.box(x, 1.5, z + 1.25, 0.34, 0.34, 0.6, c2);
    for (const dx of [-0.3, 0.3]) for (const dz of [-0.6, 0.6]) b.box(x + dx, 0.35, z + dz, 0.16, 0.7, 0.16, c2);
    b.box(x, 1.0, z - 0.95, 0.12, 0.5, 0.12, c2);
    b.box(x, 0.35, z + 1.6, 0.1, 0.3, 0.1, C(MUD.wood2));
  }

  _buildTrees() {
    let spots = [];
    for (let x = -74; x <= 74; x += 9) {
      for (const z of [-17.5, 17.5]) {
        if (Math.abs(Math.abs(x) - 23) < 5) continue;
        spots.push({ x: x + rnd(-1.2, 1.2), z: z + rnd(-1, 1), nb: 'street', s: rnd(0.85, 1.15) });
      }
    }
    const zoneCenters = NEIGHBORHOODS.map((id) => ({ id, ...NB_INFO[id] }));
    for (const z of zoneCenters) {
      const count = z.id === 'park' ? 14 : z.id === 'care' ? 8 : 5;
      for (let i = 0; i < count; i++) {
        const x = z.cx + rnd(-ZONE_W / 2 + 2, ZONE_W / 2 - 2);
        const zz = z.cz + rnd(-ZONE_D / 2 + 2, ZONE_D / 2 - 2);
        if (Math.abs(x - z.cx) < 9 && Math.abs(zz - z.cz) < 7) continue;
        spots.push({ x, z: zz, nb: z.id, s: rnd(0.8, 1.2) });
      }
    }
    const inBuilding = (x, z) => this.footprints.some((f) => Math.abs(x - f.x) < f.w / 2 + 1.4 && Math.abs(z - f.z) < f.d / 2 + 1.4);
    spots = spots.filter((sp) => !inBuilding(sp.x, sp.z));
    const oliveSpots = spots.filter((_, i) => i % 3 !== 0);
    const pineSpots = spots.filter((_, i) => i % 3 === 0);
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 2.0, 6, 1);
    const trunkMat = new THREE.MeshLambertMaterial({ color: MUD.trunk });
    const lobeGeo = new THREE.IcosahedronGeometry(1.15, 0);
    const lobeMat = new THREE.MeshLambertMaterial({ color: MUD.leaf });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    const lobes = new THREE.InstancedMesh(lobeGeo, lobeMat, oliveSpots.length * 4);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    spots.forEach((sp, i) => {
      m.makeTranslation(sp.x, 1.0 * sp.s, sp.z);
      m.scale(new THREE.Vector3(sp.s, sp.s, sp.s));
      trunks.setMatrixAt(i, m);
    });
    let li = 0;
    oliveSpots.forEach((sp) => {
      for (let k = 0; k < 4; k++) {
        const a2 = (k / 4) * Math.PI * 2 + sp.x * 0.3;
        const rr = k === 3 ? 0 : 1.0;
        v.set(sp.x + Math.cos(a2) * rr * 0.95, 2.55 * sp.s + (k === 3 ? 0.55 : 0), sp.z + Math.sin(a2) * rr * 0.95);
        q.setFromEuler(new THREE.Euler(sp.x * 0.2, sp.z * 0.3 + k, sp.x * 0.1));
        const sc = (k === 3 ? 1.25 : 1.0) * sp.s * rnd(0.9, 1.15);
        m.compose(v, q, new THREE.Vector3(sc, sc * 0.8, sc));
        lobes.setMatrixAt(li++, m);
      }
    });
    const pb = new VoxBuilder();
    for (let i = 0; i < 4; i++) {
      const w = 2.7 - i * 0.52;
      pb.box(0, 2.2 + i * 0.95, 0, w, 0.8, w, C(i % 2 ? MUD.leaf2 : MUD.leaf));
    }
    pb.box(0, 2.0, 0, 0.95, 0.9, 0.95, C(MUD.leaf2));
    const pineGeo = pb.build();
    const pineMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const pines = new THREE.InstancedMesh(pineGeo, pineMat, pineSpots.length);
    pineSpots.forEach((sp, i) => {
      q.setFromEuler(new THREE.Euler(0, sp.x * 0.4, 0));
      m.compose(new THREE.Vector3(sp.x, 0, sp.z), q, new THREE.Vector3(sp.s, sp.s * 1.05, sp.s));
      pines.setMatrixAt(i, m);
    });
    this.group.add(trunks, lobes, pines);
    this.trunkMesh = trunks;
    this.canopyMesh = lobes;
    this.pineMesh = pines;
    for (const sp of spots) this.treeData.push(sp);
  }

  _buildFlowers() {
    const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    for (const id of NEIGHBORHOODS) {
      const info = NB_INFO[id];
      const list = [];
      for (let i = 0; i < 26; i++) {
        list.push({
          x: info.cx + rnd(-ZONE_W / 2 + 1, ZONE_W / 2 - 1),
          z: info.cz + rnd(-ZONE_D / 2 + 1, ZONE_D / 2 - 1),
          c: pick(['#e8a0a0', '#e8d0a0', '#c9a0e8', '#a0e8c0'])
        });
      }
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: false, color: '#e8b0b0' }), list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const colAttr = new Float32Array(list.length * 3);
      list.forEach((f, i) => {
        const c = C(f.c);
        colAttr[i * 3] = c.r; colAttr[i * 3 + 1] = c.g; colAttr[i * 3 + 2] = c.b;
      });
      mesh.instanceColor = new THREE.InstancedBufferAttribute(colAttr, 3);
      this.group.add(mesh);
      this.flowerData[id] = { mesh, list, mat: mesh.material };
    }
  }

  _buildClouds() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshLambertMaterial({ color: '#f2f4f0', transparent: true, opacity: 0.92 });
    const clouds = new THREE.InstancedMesh(geo, mat, 26);
    clouds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cloudData = [];
    const m = new THREE.Matrix4();
    for (let i = 0; i < 26; i++) {
      const d = { x: -170 + Math.random() * 340, y: 58 + Math.random() * 26, z: -150 + Math.random() * 300, s: 6 + Math.random() * 14, sp: 0.5 + Math.random() * 0.8 };
      this.cloudData.push(d);
      m.makeScale(d.s, d.s * 0.45, d.s * 0.8);
      m.setPosition(d.x, d.y, d.z);
      clouds.setMatrixAt(i, m);
    }
    this.group.add(clouds);
    this.cloudMesh = clouds;
    this.cloudMesh = clouds;
  }

  _buildRain() {
    const count = 220;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rnd(-60, 60);
      pos[i * 3 + 1] = rnd(4, 30);
      pos[i * 3 + 2] = rnd(-45, 45);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: '#9fc4dd', size: 0.35, transparent: true, opacity: 0.55, depthWrite: false });
    const pts = new THREE.Points(g, m);
    pts.visible = false;
    this.group.add(pts);
    this.rain = { pts, count, speed: 22, active: false, nextAt: rnd(60, 140) };
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xd2e0f0, 0x9a8b6e, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffe0b0, 1.05);
    this.sun.position.set(38, 62, 26);
    this.sun.castShadow = false;
    this.scene.add(this.sun);
    // ضوء تعبئة بارد من الجهة المقابلة (ثلاثي النقاط)
    this.fill = new THREE.DirectionalLight(0x8fa8c8, 0.38);
    this.fill.position.set(-40, 30, -30);
    this.scene.add(this.fill);
    // ضوء تعبئة من الشمال حتى لا يبقى وجه السور الشمالي أسود
    this.fillN = new THREE.DirectionalLight(0xa8c0da, 0.5);
    this.fillN.position.set(-26, 44, -74);
    this.scene.add(this.fillN);
    this.ambient = new THREE.AmbientLight(0x9a9488, 0.8);
    this.scene.add(this.ambient);
  }

  /** ظل ناعم يتبع اللاعب فقط (Shadow Camera صغيرة حوله) */
  followShadow(pos, shadowsOn) {
    if (!this.sun) return;
    this.sun.castShadow = !!shadowsOn;
    if (!shadowsOn) return;
    this.sun.position.set(pos.x + 26, pos.y + 44, pos.z + 18);
    this.sun.target.position.set(pos.x, 0, pos.z);
    if (!this.sun.target.parent) this.scene.add(this.sun.target);
    const c = this.sun.shadow.camera;
    if (c) {
      c.left = -22; c.right = 22; c.top = 22; c.bottom = -22; c.near = 1; c.far = 120;
      c.updateProjectionMatrix();
    }
  }

  // ============ النور ============
  setLight(id, value, instant = false) {
    this.targets[id] = Math.max(0, Math.min(100, value));
    if (instant) {
      this.lights[id] = this.targets[id];
      this._applyLight(id);
      this._applySky();
    }
  }

  getLight(id) { return this.lights[id] ?? 0; }

  _applyAllLight(instant = false) {
    for (const id of NEIGHBORHOODS) {
      if (this.lights[id] == null) this.lights[id] = this.targets[id] ?? 8;
      this._applyLight(id);
    }
    this._applySky();
  }

  _applyLight(id) {
    const v = this.lights[id] ?? 0;
    const t = v / 100;
    const mat = this.zoneMaterials[id];
    if (mat) {
      mat.userData.uSat.value = 0.52 + 0.48 * t;
      mat.emissive = mat.emissive || new THREE.Color();
      mat.emissive.setRGB(0.07 * t, 0.06 * t, 0.04 * t);
    }
    const wm = this.windowMaterials[id];
    if (wm) wm.color.setRGB(0.34 + 1.24 * t, 0.36 + 0.94 * t, 0.42 + 0.48 * t);
    const fl = this.flowerData[id];
    if (fl) {
      const s = 0.25 + 0.95 * t;
      const m = new THREE.Matrix4();
      fl.list.forEach((f, i) => {
        m.makeTranslation(f.x, 0.18 + 0.1 * s, f.z);
        m.scale(new THREE.Vector3(s, s, s));
        fl.mesh.setMatrixAt(i, m);
      });
      fl.mesh.instanceMatrix.needsUpdate = true;
      fl.mesh.visible = t > 0.06;
    }
    if (this.lampMeshes) {
      for (const lm of this.lampMeshes) {
        if (lm.userData.lampOf === id) lm.material.color.setScalar(0.2 + 1.1 * t);
      }
    }
  }

  _applySky() {
    let sum = 0;
    for (const id of NEIGHBORHOODS) sum += this.lights[id] ?? 0;
    this.avgLight = sum / NEIGHBORHOODS.length;
    const t = this.avgLight / 100;
    const day = this.dayFactor;
    // الساحة العامة تتبع متوسط نور المدينة: لا تبقى فاتحة في حي مظلم
    if (this.groundMat) this.groundMat.color.setScalar(0.58 + 0.42 * t);
    const top = C('#4a6f95').lerp(C('#84b6dd'), t * 0.85).lerp(C('#33506e'), (1 - day) * 0.35);
    const bottom = C('#b9b39c').lerp(C('#f4f0d8'), t * 0.7).lerp(C('#8a8b7e'), (1 - day) * 0.35);
    if (!this.sunGlow) {
      const glowMat = new THREE.SpriteMaterial({
        color: '#ffe9b0', transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
      });
      this.sunGlow = new THREE.Sprite(glowMat);
      this.sunGlow.scale.set(120, 120, 1);
      this.sunGlow.renderOrder = -1;
      this.scene.add(this.sunGlow);
    }
    if (this.sunGlow) {
      const t2 = t;
      this.sunGlow.position.set(-160 + 60 * t2, 130 + 30 * t2, -190);
      this.sunGlow.material.opacity = 0.18 + 0.42 * t2;
      this.sunGlow.scale.setScalar(110 + 60 * t2);
    }
    if (!this.skyMat) {
      const geo = new THREE.SphereGeometry(320, 16, 12);
      const colors = new Float32Array(geo.attributes.position.count * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      this.skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false });
      this.sky = new THREE.Mesh(geo, this.skyMat);
      this.sky.frustumCulled = false;
      this.scene.add(this.sky);
    }
    const pos = this.sky.geometry.attributes.position;
    const col = this.sky.geometry.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 320;
      const k = Math.max(0, Math.min(1, (y + 0.25) / 0.9));
      const c = bottom.clone().lerp(top, k);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
    const fogColor = bottom.clone().lerp(top, 0.35);
    this.scene.fog = new THREE.Fog(fogColor, this.fogNear || 60, this.viewDistance || 160);
    this.scene.background = null;
    if (this.hemi) {
      this.hemi.intensity = 0.55 + 0.42 * t + 0.10 * day;
      this.hemi.color = C('#a9bccd').lerp(C('#ffdfae'), t * 0.6);
    }
    if (this.sun) {
      this.sun.intensity = 1.05 + 0.45 * t + 0.2 * day;
      this.sun.color = C('#ffd9a0').lerp(C('#fff4e0'), day);
    }
    if (this.ambient) this.ambient.intensity = 0.30 + 0.16 * t;
    if (this.fill) this.fill.intensity = 0.18 + 0.3 * (1 - t) + 0.1 * day;
  }

  // ============ الجودة ============
  setQuality(q) {
    if (this.roomLights) {
      for (const l of this.roomLights) {
        if (q === 'low') { if (l.parent) l.parent.remove(l); }
        else if (!l.parent) this.group.add(l);
      }
    }
    this.quality = q;
    const p = this.qualityPreset;
    this.viewDistance = p ? p.viewDistance : 160;
    this.fogNear = p ? p.fogNear : 60;
    if (this.sun) {
      this.sun.castShadow = !!p && p.shadows;
      if (this.sun.castShadow) {
        this.sun.shadow.mapSize.set(1024, 1024);
        this.sun.shadow.camera.left = -60;
        this.sun.shadow.camera.right = 60;
        this.sun.shadow.camera.top = 60;
        this.sun.shadow.camera.bottom = -60;
        this.sun.shadow.camera.far = 200;
        this.sun.shadow.bias = -0.0008;
      }
    }
    this._applySky();
  }

  setFogRange(near, far) {
    this.fogNear = near;
    this.viewDistance = far;
    this._applySky();
  }

  // ============ التحديث ============
  update(dt, elapsed, playerPos) {
    let changed = false;
    if (this.gateLeaves && playerPos) {
      const gi = this.gateInfo;
      const near = Math.abs(playerPos.x - gi.x) < gi.halfW && playerPos.z > gi.z - 9 && playerPos.z < gi.z + 11;
      const want = this.gateForce ? 1 : (near ? 1 : 0);
      if (Math.abs(want - this.gateOpen) > 0.002) {
        this.gateOpen += (want - this.gateOpen) * Math.min(1, dt * 3.2);
        if (Math.abs(want - this.gateOpen) < 0.004) this.gateOpen = want;
        for (const leaf of this.gateLeaves) leaf.rotation.y = -leaf.userData.dir * 1.62 * this.gateOpen;
      }
    }
    for (const id of NEIGHBORHOODS) {
      const cur = this.lights[id] ?? 0;
      const tgt = this.targets[id] ?? cur;
      if (Math.abs(tgt - cur) > 0.05) {
        this.lights[id] = cur + (tgt - cur) * Math.min(1, dt * 1.8);
        this._applyLight(id);
        changed = true;
      } else if (cur !== tgt) {
        this.lights[id] = tgt;
        this._applyLight(id);
        changed = true;
      }
    }

    this.timeOfDay = (this.timeOfDay + dt / 300) % 1;
    const ang = this.timeOfDay * Math.PI * 2;
    const day = 0.5 + 0.5 * Math.sin(ang - Math.PI / 2);
    if (Math.abs(day - this.dayFactor) > 0.004) {
      this.dayFactor = day;
      changed = true;
    }
    this.skyTimer = (this.skyTimer || 0) + dt;
    if (this.skyTimer > 0.35) {
      this.skyTimer = 0;
      this._applySky();
    }
    void changed;

    for (let i = 0; i < this.flags.length; i++) {
      const f = this.flags[i];
      f.rotation.y = Math.sin(elapsed * 2 + i) * 0.35;
      f.rotation.z = Math.sin(elapsed * 1.7 + i * 1.3) * 0.08;
    }

    for (const w of this.waterMeshes) {
      w.position.y = w.userData.baseY + Math.sin(elapsed * 1.6 + w.userData.phase) * 0.045;
      if (w.material && w.material.opacity !== undefined) {
        w.material.opacity = 0.62 + Math.sin(elapsed * 1.2 + w.userData.phase) * 0.08;
      }
    }

    if (this.canopyMesh && this.quality !== 'low' && playerPos) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const v = new THREE.Vector3();
      const s = new THREE.Vector3();
      for (let i = 0; i < this.treeData.length; i++) {
        const sp = this.treeData[i];
        const dx = sp.x - playerPos.x, dz = sp.z - playerPos.z;
        if (dx * dx + dz * dz > 3600) continue;
        const sway = Math.sin(elapsed * 0.9 + i * 0.7) * 0.035;
        e.set(sway, 0, sway * 0.6);
        q.setFromEuler(e);
        v.set(sp.x, 2.6 * sp.s, sp.z);
        s.set(sp.s, sp.s, sp.s);
        m.compose(v, q, s);
        this.canopyMesh.setMatrixAt(i, m);
        this.canopyMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (this.cloudMesh) {
      const m = new THREE.Matrix4();
      for (let i = 0; i < this.cloudData.length; i++) {
        const d = this.cloudData[i];
        d.x += d.sp * dt;
        if (d.x > 180) d.x = -180;
        m.makeScale(d.s, d.s * 0.45, d.s * 0.8);
        m.setPosition(d.x, d.y, d.z);
        this.cloudMesh.setMatrixAt(i, m);
      }
      this.cloudMesh.instanceMatrix.needsUpdate = true;
    }
    this._updateRain(dt);
  }

  _updateRain(dt) {
    if (!this.rain) return;
    const r = this.rain;
    r.nextAt -= dt;
    if (r.nextAt <= 0 && !r.active) {
      r.active = true;
      r.pts.visible = true;
      r.timer = 26 + Math.random() * 14;
      r.nextAt = 120 + Math.random() * 120;
    }
    if (!r.active) return;
    r.timer -= dt;
    const arr = r.pts.geometry.attributes.position.array;
    for (let i = 0; i < r.count; i++) {
      arr[i * 3 + 1] -= r.speed * dt;
      if (arr[i * 3 + 1] < 0.4) {
        arr[i * 3 + 1] = 26 + Math.random() * 8;
        arr[i * 3] = -60 + Math.random() * 120;
        arr[i * 3 + 2] = -45 + Math.random() * 90;
      }
    }
    r.pts.geometry.attributes.position.needsUpdate = true;
    if (r.timer <= 0) {
      r.active = false;
      r.pts.visible = false;
    }
  }

  // ============ المشاريع ============
  applyProject(visual, neighborhood) {
    if (this.projectGroups[visual]) return;
    const info = NB_INFO[neighborhood] || NB_INFO.park;
    const g = new THREE.Group();
    const b = new VoxBuilder();
    const wp = this.waypoints[WP_NAMES[neighborhood][0]] || new THREE.Vector3(info.cx, 0, info.cz);
    const x = wp.x, z = wp.z;
    switch (visual) {
      case 'build_court':
        b.box(x, 0.16, z + 2, 20, 0.1, 8, C('#e0d7bf'));
        this._bench(b, x - 4, z + 3);
        this._bench(b, x + 4, z + 3);
        for (let i = -2; i <= 2; i++) b.box(x + i * 4, 0.6, z - 2, 1.6, 0.9, 1.6, C('#7d9a6a'));
        break;
      case 'library':
        for (let i = 0; i < 3; i++) b.box(x - 3 + i * 3, 1.2, z - 3, 2.2, 2.4, 0.8, C('#8a6a44'));
        b.box(x, 0.2, z, 8, 0.12, 5, C('#c9bda4'));
        break;
      case 'market_roof':
        for (let i = 0; i < 4; i++) b.box(x - 9 + i * 6, 3.2, z, 6, 0.25, 7, C(i % 2 ? '#c96f5a' : '#e0cba0'));
        break;
      case 'market_square':
        b.box(x, 0.18, z, 22, 0.12, 9, C('#cfc3a6'));
        for (let i = 0; i < 3; i++) b.box(x - 6 + i * 6, 1, z + 2, 3, 1.6, 2.4, C('#d8cbb0'));
        break;
      case 'home_garden':
        b.box(x, 0.16, z, 16, 0.12, 8, C('#7d9464'));
        this._bench(b, x, z + 1);
        break;
      case 'home_lights':
        for (let i = -1; i <= 1; i++) this._lamp(b, x + i * 7, z + 1, neighborhood);
        break;
      case 'park_plant':
        b.box(x, 0.16, z, 20, 0.12, 10, C('#6f8f56'));
        for (let i = 0; i < 6; i++) b.box(x - 8 + i * 3, 0.4, z + 3, 0.6, 0.5, 0.6, C('#e8a0c0'));
        break;
      case 'park_fountain': {
        b.box(x, 0.3, z, 7, 0.5, 7, C('#cfc6b0'));
        b.box(x, 0.55, z, 5.6, 0.3, 5.6, C('#8fb6c9'));
        b.box(x, 1.1, z, 0.8, 1.4, 0.8, C('#cfc6b0'));
        const water = new THREE.Mesh(
          new THREE.BoxGeometry(5.2, 0.16, 5.2),
          new THREE.MeshLambertMaterial({ color: '#7fb2d6', transparent: true, opacity: 0.66 })
        );
        water.position.set(x, 0.62, z);
        water.userData.baseY = 0.62;
        water.userData.phase = 1.1;
        this.waterMeshes.push(water);
        g.add(water);
        break;
      }
      case 'school_lib':
        for (let i = 0; i < 4; i++) b.box(x - 4.5 + i * 3, 1.3, z - 2, 2.4, 2.6, 0.9, C('#8a6a44'));
        break;
      case 'school_field':
        b.box(x, 0.16, z, 22, 0.12, 12, C('#8f9a72'));
        for (const dx of [-9, 9]) {
          b.box(x + dx, 1.1, z, 0.2, 2.2, 0.2, C('#d8d8d8'));
          b.box(x + dx, 2.2, z, 0.2, 0.2, 4, C('#d8d8d8'));
        }
        break;
      case 'care_garden':
        b.box(x, 0.16, z, 18, 0.12, 9, C('#86996a'));
        this._bench(b, x - 3, z + 2);
        this._bench(b, x + 3, z + 2);
        break;
      case 'care_hall':
        b.box(x, 0.2, z, 12, 0.14, 7, C('#d5cbb4'));
        b.box(x, 0.9, z - 2, 3, 1.6, 1.6, C('#b08a52'));
        for (let i = 0; i < 3; i++) b.box(x - 3 + i * 3, 1.1, z + 2, 2, 2, 0.7, C('#8a6a44'));
        break;
      default:
        b.box(x, 0.5, z, 4, 1, 4, C('#cfc6b0'));
    }
    const mesh = new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.receiveShadow = true;
    g.add(mesh);
    this.group.add(g);
    this.projectGroups[visual] = g;
  }

  // ============ مساعدة ============
  pickNeighborhood(raycaster) {
    const list = Object.values(this.zoneMeshes);
    const hits = raycaster.intersectObjects(list, false);
    if (!hits.length) return null;
    return hits[0].object.userData.neighborhood || null;
  }

  neighborhoodAt(pos) {
    for (const id of NEIGHBORHOODS) {
      const info = NB_INFO[id];
      if (Math.abs(pos.x - info.cx) <= ZONE_W / 2 + 3 && Math.abs(pos.z - info.cz) <= ZONE_D / 2 + 3) return id;
    }
    return null;
  }

  clampToCity(v) {
    const inGate = Math.abs(v.x) <= 3.9;
    const maxZ = inGate ? 80 : 61.1;
    v.x = Math.max(-87.1, Math.min(87.1, v.x));
    v.z = Math.max(-61.1, Math.min(maxZ, v.z));
    if (v.z > 61.1) v.x = Math.max(-3.9, Math.min(3.9, v.x));
    return v;
  }

  resolveCollision(pos, radius = 0.6) {
    for (const box of this.boxes) {
      if (pos.x + radius > box.min.x && pos.x - radius < box.max.x &&
          pos.z + radius > box.min.z && pos.z - radius < box.max.z) {
        const dl = pos.x + radius - box.min.x;
        const dr = box.max.x - (pos.x - radius);
        const dt = pos.z + radius - box.min.z;
        const db = box.max.z - (pos.z - radius);
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) pos.x = box.min.x - radius;
        else if (m === dr) pos.x = box.max.x + radius;
        else if (m === dt) pos.z = box.min.z - radius;
        else pos.z = box.max.z + radius;
      }
    }
    return pos;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    this.scene.remove(this.group);
    if (this.sky) { this.sky.geometry.dispose(); this.sky.material.dispose(); this.scene.remove(this.sky); }
    if (this.hemi) this.scene.remove(this.hemi);
    if (this.sun) this.scene.remove(this.sun);
    if (this.ambient) this.scene.remove(this.ambient);
  }
}
World.prototype.dayFactor = 0.55;
World.prototype.viewDistance = 160;
World.prototype.fogNear = 60;

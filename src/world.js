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
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
  }

  _quad(a, b, c, d, n, color, shade) {
    const r = color.r * shade, g = color.g * shade, b2 = color.b * shade;
    const verts = [a, b, c, a, c, d];
    for (const v of verts) {
      this.pos.push(v[0], v[1], v[2]);
      this.nor.push(n[0], n[1], n[2]);
      this.col.push(r, g, b2);
    }
  }

  /** مكعب: المركز (x,y,z) والنصف أبعاد (sx,sy,sz). */
  box(x, y, z, sx, sy, sz, color) {
    const x0 = x - sx / 2, x1 = x + sx / 2;
    const y0 = y - sy / 2, y1 = y + sy / 2;
    const z0 = z - sz / 2, z1 = z + sz / 2;
    this._quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], color, FACE_SHADE.top);
    this._quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], color, FACE_SHADE.bottom);
    this._quad([x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [1, 0, 0], color, FACE_SHADE.px);
    this._quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [-1, 0, 0], color, FACE_SHADE.nx);
    this._quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], color, FACE_SHADE.pz);
    this._quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], color, FACE_SHADE.nz);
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
    this._buildLights();
    this.setLight = this.setLight.bind(this);
    this._applyAllLight(true);
  }

  _buildGround() {
    const b = new VoxBuilder();
    // أرضية المدينة كاملة
    b.box(0, -0.5, 0, 176, 1, 126, C('#5a636b'));
    // أرصفة حول كل حي
    for (const id of NEIGHBORHOODS) {
      const z = NB_INFO[id];
      b.box(z.cx, 0.05, z.cz, ZONE_W + 6, 0.2, ZONE_D + 6, C('#9b978c'));
      b.box(z.cx, 0.12, z.cz, ZONE_W, 0.18, ZONE_D, C(z.ground));
    }
    // خطوط الطريق الرئيسية
    for (let x = -70; x <= 70; x += 8) {
      b.box(x, 0.14, 0, 3.4, 0.08, 0.5, C('#d8cfae'));
    }
    for (let z = -46; z <= 46; z += 8) {
      b.box(-23, 0.14, z, 0.5, 0.08, 3.4, C('#d8cfae'));
      b.box(23, 0.14, z, 0.5, 0.08, 3.4, C('#d8cfae'));
    }
    const mesh = new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.receiveShadow = true;
    mesh.name = 'ground';
    this.group.add(mesh);
  }

  _building(b, win, x, z, w, d, h, color, floors) {
    b.box(x, h / 2, z, w, h, d, color);
    // إفريز أعلى
    b.box(x, h + 0.25, z, w + 0.6, 0.5, d + 0.6, C('#cdbf9f'));
    // نوافذ على الوجهين الطويلين
    const n = Math.max(1, floors);
    const winColor = C('#2a3a46');
    for (let f = 0; f < n; f++) {
      const wy = 1.6 + f * (h - 1.2) / n;
      if (wy > h - 0.8) break;
      const cols = Math.max(1, Math.floor(w / 3));
      for (let i = 0; i < cols; i++) {
        const wx = x - w / 2 + (w / cols) * (i + 0.5);
        win.box(wx, wy, z + d / 2 + 0.06, 1.1, 1.1, 0.12, winColor);
        win.box(wx, wy, z - d / 2 - 0.06, 1.1, 1.1, 0.12, winColor);
      }
    }
    this.boxes.push(new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, h, z + d / 2)));
  }

  _buildZone(id) {
    const info = NB_INFO[id];
    const b = new VoxBuilder();
    const win = new VoxBuilder();
    const cx = info.cx, cz = info.cz;

    // نقاط التنقل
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
    mat.userData.uSat = { value: 0.2 };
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
    mesh.castShadow = false;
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
    const flagSpots = [[cx - ZONE_W / 2 + 2, cz - ZONE_D / 2 + 2], [cx + ZONE_W / 2 - 2, cz + ZONE_D / 2 - 2]];
    for (const [fx, fz] of flagSpots) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5, 0.18), new THREE.MeshLambertMaterial({ color: '#9aa3a8' }));
      pole.position.set(fx, 2.7, fz);
      this.group.add(pole);
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.08), new THREE.MeshLambertMaterial({ color: pick(['#d9a34a', '#6f9ec4', '#a9c48f']) }));
      cloth.position.set(fx + 0.85, 4.7, fz);
      cloth.userData.base = cloth.position.clone();
      this.group.add(cloth);
      this.flags.push(cloth);
    }
  }

  _buildPark(b, win, cx, cz, id) {
    b.box(cx, 0.19, cz, 34, 0.1, 4.2, C('#c9c2a8'));
    b.box(cx, 0.19, cz, 4.2, 0.1, 26, C('#c9c2a8'));
    b.box(cx, 0.35, cz, 8, 0.7, 8, C('#cfc6b0'));
    b.box(cx, 0.6, cz, 6.6, 0.35, 6.6, C('#8fb6c9'));
    b.box(cx, 1.25, cz, 1.1, 1.6, 1.1, C('#d8cfb8'));
    b.box(cx, 2.1, cz, 1.8, 0.3, 1.8, C('#e0d7c0'));
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.18, 6.2),
      new THREE.MeshLambertMaterial({ color: '#7fb2d6', transparent: true, opacity: 0.66 })
    );
    water.position.set(cx, 0.72, cz);
    water.userData.baseY = 0.72;
    water.userData.phase = 0.4;
    this.waterMeshes.push(water);
    this.group.add(water);
    for (const d of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) this._bench(b, cx + d[0], cz + d[1]);
    for (const d of [[-13, 8], [13, 8], [-13, -8], [13, -8]]) {
      b.box(cx + d[0], 0.28, cz + d[1], 3.6, 0.45, 1.6, C('#8a6f4e'));
      for (let i = 0; i < 4; i++) b.box(cx + d[0] - 1.2 + i * 0.8, 0.55, cz + d[1], 0.34, 0.34, 0.34, C(i % 2 ? '#e8a0c0' : '#e8d070'));
    }
    b.box(cx + 14, 1.4, cz - 9, 5, 2.8, 4, C('#d8c9a8'));
    b.box(cx + 14, 3.0, cz - 9, 5.8, 0.3, 4.8, C('#c96f5a'));
    win.box(cx + 14, 1.5, cz - 6.95, 3.4, 1.2, 0.12, C('#33404a'));
    b.box(cx - 12, 0.16, cz - 7, 9, 0.1, 7, C('#c2b48f'));
    b.box(cx - 15, 1.2, cz - 9, 0.2, 2.4, 0.2, C('#8a8a8a'));
    b.box(cx - 9, 1.2, cz - 9, 0.2, 2.4, 0.2, C('#8a8a8a'));
    b.box(cx - 12, 2.4, cz - 9, 6, 0.18, 0.18, C('#8a8a8a'));
    b.box(cx - 12, 1.4, cz - 9, 0.12, 1.8, 0.12, C('#6b5230'));
    this._lamp(b, cx - 9, cz + 3, id);
    this._lamp(b, cx + 9, cz + 3, id);
    this._lamp(b, cx, cz - 11, id);
    this._car(b, cx - 17, cz + 11, '#7f8b78');
  }

  _buildMosque(b, win, cx, cz, id) {
    // المسجد في الوسط الشمالي مع قبة ومئذنة
    const bx = cx, bz = cz - 11;
    b.box(bx, 3.4, bz, 16, 6.8, 11, C('#ddd3bd'));
    b.box(bx, 6.9, bz, 16.6, 0.5, 11.6, C('#c8b998'));
    // قبة
    b.box(bx, 7.4, bz, 6, 0.6, 6, C('#5f8f7d'));
    b.box(bx, 8.1, bz, 4.6, 0.8, 4.6, C('#69a08b'));
    b.box(bx, 8.9, bz, 3, 0.9, 3, C('#74b09a'));
    b.box(bx, 9.7, bz, 1.4, 0.8, 1.4, C('#e9c46a'));
    // مئذنة
    b.box(bx - 9, 6.5, bz - 4, 2.4, 13, 2.4, C('#e3d9c4'));
    b.box(bx - 9, 13.4, bz - 4, 3.2, 0.8, 3.2, C('#5f8f7d'));
    b.box(bx - 9, 14.4, bz - 4, 1.2, 1.6, 1.2, C('#e9c46a'));
    // باب
    b.box(bx, 1.5, bz + 5.6, 2.6, 3, 0.4, C('#6b5230'));
    win.box(bx, 2.2, bz + 5.8, 1.8, 2.2, 0.2, C('#2a3a46'));
    // ساحة
    b.box(cx, 0.2, cz + 3, 22, 0.12, 12, C('#cfc6b0'));
    this._building(b, win, cx - 12, cz + 9, 9, 6, 8, C('#d6cbb4'), 2);
    this._building(b, win, cx + 12, cz + 9, 9, 6, 9, C('#d9cfba'), 2);
    this._bench(b, cx - 4, cz + 6);
    this._bench(b, cx + 4, cz + 6);
    this._lamp(b, cx - 7, cz + 1, id);
    this._lamp(b, cx + 7, cz + 1, id);
    this._lamp(b, cx, cz + 8, id);
  }

  _buildMarket(b, win, cx, cz, id) {
    // مظلات السوق
    const colors = ['#c96f5a', '#5a8fc9', '#c9a95a', '#6fa06f'];
    for (let i = 0; i < 4; i++) {
      const x = cx - 13 + i * 8.6;
      const z = cz - 2 + (i % 2 === 0 ? 0 : 2);
      b.box(x, 1.1, z, 6.4, 2.2, 3.4, C('#d8cbb0'));
      b.box(x, 2.5, z, 7.2, 0.4, 4.2, C(colors[i % colors.length]));
      for (const dz of [-1.6, 1.6]) {
        for (const dx of [-3.1, 3.1]) b.box(x + dx, 1.2, z + dz, 0.18, 2.4, 0.18, C('#8a7f66'));
      }
      win.box(x, 1.2, z + 1.75, 5.4, 1.2, 0.1, C('#33404a'));
    }
    this._building(b, win, cx - 13, cz + 10, 10, 7, 9, C('#d3c5a9'), 3);
    this._building(b, win, cx + 13, cz + 10, 10, 7, 10, C('#cdbfa3'), 3);
    this._building(b, win, cx, cz + 11, 9, 6, 12, C('#c9b998'), 3);
    for (let i = 0; i < 3; i++) this._crate(b, cx - 8 + i * 7, cz + 6);
    this._lamp(b, cx - 16, cz + 3, id);
    this._lamp(b, cx + 16, cz + 3, id);
    this._car(b, cx - 17, cz - 6, '#7d8b96');
    this._car(b, cx + 17, cz - 6, '#8a6f6f');
  }

  _buildSchool(b, win, cx, cz, id) {
    // مبنى المدرسة + ساحة + سياج
    b.box(cx, 3.6, cz - 9, 24, 7.2, 10, C('#d9d2be'));
    b.box(cx, 7.4, cz - 9, 24.6, 0.5, 10.6, C('#b9ae92'));
    for (let i = 0; i < 5; i++) {
      win.box(cx - 9 + i * 4.5, 4.4, cz - 3.95, 2.4, 1.6, 0.12, C('#2f4351'));
      win.box(cx - 9 + i * 4.5, 2.0, cz - 3.95, 2.4, 1.4, 0.12, C('#2f4351'));
    }
    b.box(cx, 1.6, cz - 3.9, 3, 3.2, 0.4, C('#6b5230'));
    // ساحة
    b.box(cx, 0.2, cz + 5, 26, 0.12, 13, C('#b9b39c'));
    // سياج
    for (let i = -13; i <= 13; i += 2) b.box(cx + i, 0.7, cz + 12, 0.16, 1.4, 0.16, C('#8d9188'));
    b.box(cx, 1.35, cz + 12, 26, 0.12, 0.12, C('#8d9188'));
    this._building(b, win, cx - 14, cz + 2, 8, 6, 7, C('#d5ccb6'), 2);
    this._bench(b, cx - 5, cz + 8);
    this._bench(b, cx + 5, cz + 8);
    this._lamp(b, cx - 10, cz + 4, id);
    this._lamp(b, cx + 10, cz + 4, id);
  }

  _buildCare(b, win, cx, cz, id) {
    // دار رعاية: مبنى منخفض واسع + حديقة صغيرة
    b.box(cx, 2.8, cz - 9, 26, 5.6, 9, C('#e0d8c4'));
    b.box(cx, 5.7, cz - 9, 26.6, 0.5, 9.6, C('#c4b795'));
    for (let i = 0; i < 6; i++) {
      win.box(cx - 10 + i * 4, 3.4, cz - 4.45, 2.2, 1.5, 0.12, C('#2f4351'));
    }
    b.box(cx, 1.4, cz - 4.4, 3.2, 2.8, 0.4, C('#6b5230'));
    // حديقة صغيرة
    b.box(cx, 0.16, cz + 6, 20, 0.1, 10, C('#86996a'));
    for (let i = 0; i < 4; i++) this._bench(b, cx - 6 + i * 4, cz + 4);
    this._lamp(b, cx - 12, cz + 2, id);
    this._lamp(b, cx + 12, cz + 2, id);
    this._building(b, win, cx - 15, cz + 8, 7, 5, 6, C('#d9d1bc'), 2);
  }

  _buildHouses(b, win, cx, cz, id) {
    // بيوت سكنية صغيرة متلاصقة
    const cols = [-13, -4.5, 4.5, 13];
    for (let r = 0; r < 2; r++) {
      const z = cz + (r === 0 ? -10 : 10);
      for (let i = 0; i < cols.length; i++) {
        const h = 5 + ((i + r) % 3) * 1.6;
        const col = ['#d9cdb4', '#cfc2a8', '#d5c9b0', '#c9bda4'][(i + r) % 4];
        this._building(b, win, cx + cols[i], z, 8, 6.5, h, C(col), 2);
        b.box(cx + cols[i], h + 0.7, z, 8.6, 0.4, 7.1, C('#9d8f74'));
        if ((i + r) % 2 === 0) {
          // شرفة
          b.box(cx + cols[i] + 1.6, 2.4, z + 3.6, 3.2, 0.3, 1.2, C('#b5a68a'));
        }
      }
    }
    this._lamp(b, cx - 9, cz, id);
    this._lamp(b, cx + 9, cz, id);
    this._car(b, cx - 16, cz + 1, '#7f8b78');
    this._bench(b, cx, cz + 6);
  }

  _bench(b, x, z) {
    b.box(x, 0.45, z, 2.2, 0.16, 0.7, C('#9a7c50'));
    b.box(x, 0.2, z - 0.25, 0.16, 0.4, 0.16, C('#7a6440'));
    b.box(x, 0.2, z + 0.25, 0.16, 0.4, 0.16, C('#7a6440'));
    b.box(x, 0.85, z - 0.3, 2.2, 0.5, 0.14, C('#9a7c50'));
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
    b.box(x, 0.55, z, 3.6, 0.9, 1.8, C(color));
    b.box(x, 1.2, z, 2, 0.7, 1.6, C('#9fb3bd'));
    for (const dx of [-1.1, 1.1]) {
      for (const dz of [-0.85, 0.85]) b.box(x + dx, 0.25, z + dz, 0.5, 0.5, 0.3, C('#2b2f33'));
    }
  }

  _buildTrees() {
    const trunkGeo = new THREE.BoxGeometry(0.4, 2.2, 0.4);
    const canopyGeo = new THREE.BoxGeometry(2.6, 2.2, 2.6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: '#6d5138' });
    const canopyMat = new THREE.MeshLambertMaterial({ color: '#5f8f4f' });
    const spots = [];
    const zoneCenters = NEIGHBORHOODS.map((id) => ({ id, ...NB_INFO[id] }));
    for (const z of zoneCenters) {
      const count = z.id === 'park' ? 14 : z.id === 'care' ? 8 : 5;
      for (let i = 0; i < count; i++) {
        const x = z.cx + rnd(-ZONE_W / 2 + 2, ZONE_W / 2 - 2);
        const zz = z.cz + rnd(-ZONE_D / 2 + 2, ZONE_D / 2 - 2);
        if (Math.abs(x - z.cx) < 9 && Math.abs(zz - z.cz) < 7) continue;
        spots.push({ x, z: zz, nb: z.id, s: rnd(0.8, 1.25) });
      }
    }
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, spots.length);
    trunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    canopies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.Matrix4();
    spots.forEach((sp, i) => {
      m.makeTranslation(sp.x, 1.1 * sp.s, sp.z);
      m.scale(new THREE.Vector3(sp.s, sp.s, sp.s));
      trunks.setMatrixAt(i, m);
      m.makeTranslation(sp.x, 2.6 * sp.s, sp.z);
      m.scale(new THREE.Vector3(sp.s, sp.s, sp.s));
      canopies.setMatrixAt(i, m);
      this.treeData.push(sp);
    });
    this.group.add(trunks, canopies);
    this.trunkMesh = trunks;
    this.canopyMesh = canopies;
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
    this.hemi = new THREE.HemisphereLight(0x9fb8d0, 0x3a3630, 0.85);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 1.1);
    this.sun.position.set(40, 70, 30);
    this.sun.castShadow = false;
    this.scene.add(this.sun);
    this.ambient = new THREE.AmbientLight(0x40506a, 0.5);
    this.scene.add(this.ambient);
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
      mat.userData.uSat.value = 0.4 + 0.6 * t;
      mat.emissive = mat.emissive || new THREE.Color();
      mat.emissive.setRGB(0.07 * t, 0.06 * t, 0.04 * t);
    }
    const wm = this.windowMaterials[id];
    if (wm) wm.color.setScalar(0.35 + 0.95 * t);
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
    const top = C('#39618a').lerp(C('#79b0da'), t * 0.9).lerp(C('#24405f'), (1 - day) * 0.4);
    const bottom = C('#6d7d85').lerp(C('#f0f2de'), t * 0.95).lerp(C('#42505c'), (1 - day) * 0.35);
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
      this.hemi.intensity = 0.85 + 0.30 * t + 0.10 * day;
      this.hemi.color = C('#9fb8d0').lerp(C('#ffe6b8'), t * 0.6);
    }
    if (this.sun) {
      this.sun.intensity = 0.7 + 0.45 * t + 0.25 * day;
      this.sun.color = C('#ffd9a0').lerp(C('#fff4e0'), day);
    }
    if (this.ambient) this.ambient.intensity = 0.62 + 0.15 * t;
  }

  // ============ الجودة ============
  setQuality(q) {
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
    v.x = Math.max(-74, Math.min(74, v.x));
    v.z = Math.max(-52, Math.min(52, v.z));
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

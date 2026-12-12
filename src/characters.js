/**
 * الشخصيات: أجسام مكعبات بنِسَب بشرية مقروءة (رأس، رقبة، جذع، أذرع بأكمام وأكف،
 * أرجل وأحذية)، وجه مبسط بعيون وحواجب وأنف وفم، شعر وغطاء رأس ولحية اختيارية،
 * ظل أرضي، وحركات: مشي، وقوف بتنفس، تحية، فرح، حزن، حديث.
 */
import * as THREE from 'three';
import { VoxBuilder } from './world.js';

const SKIN = ['#f4d6b8', '#e6bd9a', '#c99b78'];
const C = (h) => new THREE.Color(h);
const MOOD_HAPPY = 66;
const MOOD_SAD = 34;


// لوحات ألوان الشخصيات الست من لوحة التصميم (بيت شامي)
const ARCH = {
  player: { head: 'keffiyeh', skin: 1, shirt: '#ece2c8', shirt2: '#ded2b4', sash: '#8b4a2b', sash2: '#6f3a22',
            pants: '#414636', pants2: '#4b5140', boot: '#6b4226', wrap: '#e6dcc2', wrapPat: '#b08a5a', sleeve: 'long' },
  elder: { head: 'wrap', skin: 2, shirt: '#e9e0cb', shirt2: '#d8cdb4', sash: '#8a3b2a', pants: '#4a4640', pants2: '#565049',
           boot: '#5c4432', wrap: '#efeae0', wrapPat: '#cfc7b8', vest: '#6b4a34', vest2: '#573b29', cane: true, sleeve: 'long' },
  young: { head: 'keffiyeh', skin: 1, shirt: '#efe7d2', shirt2: '#e0d6bc', sash: '#a2472f', sash2: '#873825',
           pants: '#6e7452', pants2: '#787e5c', boot: '#7a4f2c', wrap: '#d8cbb0', wrapPat: '#8a6a44', sleeve: 'long' },
  woman: { head: 'scarf', skin: 1, dress: '#232b3e', dress2: '#1b2232', trim: '#7e2c33', belt: '#c8a870',
           scarf: '#f0ede6', shoe: '#3a2f2a', sleeve: 'long' },
  child: { head: 'cap', skin: 0, tunic: '#b9c6d4', tunic2: '#a8b6c6', belt: '#8b6b47', shorts: '#5a4a3a',
           shoe: '#8a6a4a', cap: '#c9b79b', capBrim: '#b3a186', sleeve: 'short' },
  merchant: { head: 'turban', skin: 2, robe: '#e8dcc0', robeStripe: '#c3a97f', sash: '#8b6a3f', sash2: '#73552f',
              turban: '#e3d6b8', turbanBand: '#a5763f', bag: '#8b5a2b', pants: '#5b5044', boot: '#6b4a2e', sleeve: 'long' },
  laborer: { head: 'wrap', skin: 1, shirt: '#c0a98a', shirt2: '#b09a7c', sash: '#6d5637', pants: '#4a5560', pants2: '#55606c',
             boot: '#5a4632', wrap: '#d9cdb4', wrapPat: '#b8a888', crate: true, sleeve: 'short' }
};

function deriveArch(npc, look) {
  const age = npc && npc.age ? npc.age : 30;
  if (age <= 13) return 'child';
  if (look && look.scarf) return 'woman';
  if (age >= 55) return 'elder';
  if (age <= 24) return 'young';
  const id = (npc && npc.id) || '';
  let sum = 0;
  for (let i = 0; i < id.length; i++) sum = (sum + id.charCodeAt(i) * (i + 3)) % 97;
  return sum % 3 === 0 ? 'merchant' : sum % 3 === 1 ? 'laborer' : 'young';
}

const HEAD_Y = 1.60;      // مركز الرأس
const NECK_Y = 1.33;      // قاعدة الرقبة (محور الإيماء)
const SHOULDER_Y = 1.24;
const HIP_Y = 0.70;

export class Character {
  constructor({ npc, world, isPlayer = false, appearance = null }) {
    this.id = isPlayer ? 'player' : npc.id;
    this.npc = npc || null;
    this.world = world;
    this.isPlayer = isPlayer;
    this.mood = 55;
    this.target = null;
    this.speed = isPlayer ? 4.4 : 1.35;
    this.anim = 'idle';
    this.animTime = 0;
    this.animLock = 0;
    this.facing = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.moving = false;
    this.group = new THREE.Group();
    this.parts = {};
    const look = isPlayer
      ? { ...appearance, height: 1, arch: 'player' }
      : { ...npc.appearance, arch: (npc.appearance && npc.appearance.arch) || deriveArch(npc, npc.appearance) };
    this.look = look;
    this._build(look);
    if (isPlayer) this.group.position.set(0, 0, 6);
    this.group.userData.character = this;
  }

  _build(look) {
    // الجسم يُبنى بمقاس كامل ثم يُقاس بمقياس المجموعة، حتى لا تختل نِسَب الصغار
    const hScale = look.height || 1;
    const h = 1;
    const arch = look.arch || 'young';
    const A = ARCH[arch] || ARCH.young;
    const sk = SKIN[Math.min(SKIN.length - 1, Math.max(0, look.skin != null ? look.skin : A.skin))] || SKIN[1];
    const skin = C(sk);
    const skin2 = skin.clone().multiplyScalar(0.93);
    // قماش الشخصية: ألوان اللوحة، وتُلوَّن بلون اللاعب إن اختار لونًا آخر
    const gHex = (arch === 'player' && look.cloth) ? look.cloth
      : (A.shirt || A.robe || A.tunic || A.dress || '#e8e2d2');
    const garment = C(gHex);
    const garment2 = C(A.shirt2 || A.robeStripe || A.tunic2 || A.dress2 || gHex).clone();
    if (arch === 'player' && look.cloth) garment2.copy(garment).multiplyScalar(0.92);
    const sashHex = (arch === 'player' && look.accent) ? look.accent : (A.sash || '#8b4a2b');
    const sashC = C(sashHex);
    const sashC2 = C(A.sash2 || sashHex).clone();
    if (arch === 'player' && look.accent) sashC2.copy(sashC).multiplyScalar(0.86);
    const pantsC = C(A.pants || '#414636');
    const pantsC2 = C(A.pants2 || A.pants || '#4b5140');
    const bootC = C(A.boot || '#5b4632');
    const hairC = C(A.wrap || A.turban || A.cap || A.scarf || '#e6dcc2');

    // نسيج القماش: ألواح رأسية بدرجتين خفيفتين وخطوط ثنية، حتى لا يقرأ القماش كلوح مصمت
    const weave = (bld, cy, hh, z, w, base, cols = 4) => {
      const pw = w / cols;
      for (let i = 0; i < cols; i++) {
        const t = i % 2 ? 1.045 : 0.962;
        bld.box(-w / 2 + pw * (i + 0.5), cy, z, pw, hh, 0.014, base.clone().multiplyScalar(t));
      }
      for (let k = 1; k <= 2; k++) {
        bld.box(0, cy - hh / 2 + (hh * k) / 3, z + 0.005, w * 0.94, 0.012, 0.012, base.clone().multiplyScalar(0.9));
      }
    };

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.material = mat;

    // ================= الرأس (محوره أعلى الرقبة) =================
    const HY = 1.44 * h;           // محور الرأس
    const hb = new VoxBuilder();
    const HW = 0.355, HD = 0.335, HH = 0.375;
    hb.box(0, HH * 0.5, 0, HW, HH, HD, skin);                    // كتلة الرأس بلا ملامح
    hb.box(0, HH * 0.5, -0.004, HW * 1.005, HH * 0.96, HD * 0.5, skin); // تعميق خلفي بسيط
    const headType = A.head;
    if (headType === 'keffiyeh') {
      hb.box(0, 0.34, 0, HW * 1.16, 0.13, HD * 1.14, hairC);            // قمة الكوفية
      hb.box(-0.195, 0.10, 0.01, 0.045, 0.40, HD * 1.06, hairC);        // طرف أيسر
      hb.box(0.195, 0.10, 0.01, 0.045, 0.40, HD * 1.06, hairC);         // طرف أيمن
      hb.box(0, 0.06, -0.19, HW * 1.10, 0.50, 0.05, hairC);             // ذيل خلفي
      const pat = C(A.wrapPat || '#b08a5a');
      // نقش محبك: شبكة مربعات صغيرة على قمة الكوفية وحاشية أمامية وأطراف جانبية
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          if ((i + j) % 2 !== 0) continue;
          hb.box(i * 0.105, 0.408, j * 0.105, 0.055, 0.012, 0.055, pat);
        }
      }
      for (let i = -1; i <= 1; i++) hb.box(i * 0.11, 0.408, -0.16, 0.05, 0.012, 0.05, pat);
      hb.box(0, 0.30, HD * 0.575, HW * 1.12, 0.035, 0.02, pat);
      hb.box(0, 0.37, HD * 0.565, HW * 1.10, 0.03, 0.02, pat);
      hb.box(-0.06, 0.335, HD * 0.57, 0.05, 0.05, 0.02, pat);
      hb.box(0.06, 0.335, HD * 0.57, 0.05, 0.05, 0.02, pat);
      hb.box(0, -0.10, -0.218, HW * 0.9, 0.045, 0.02, pat);
      hb.box(0, -0.02, -0.218, HW * 0.9, 0.02, 0.02, pat);
      hb.box(-0.198, 0.06, HD * 0.55, 0.05, 0.32, 0.02, pat);
      hb.box(0.198, 0.06, HD * 0.55, 0.05, 0.32, 0.02, pat);
    } else if (headType === 'turban') {
      const tb = C(A.turban || '#e3d6b8');
      hb.box(0, 0.33, 0, HW * 1.18, 0.12, HD * 1.14, tb);
      hb.box(0, 0.42, 0, HW * 1.28, 0.10, HD * 1.22, tb);
      hb.box(0, 0.50, 0, HW * 1.08, 0.09, HD * 1.04, tb);
      hb.box(0, 0.42, HD * 0.62, HW * 1.24, 0.055, 0.02, C(A.turbanBand || '#a5763f'));
    } else if (headType === 'wrap') {
      const wb = C(A.wrap || '#efeae0');
      hb.box(0, 0.34, 0, HW * 1.16, 0.14, HD * 1.14, wb);
      hb.box(0, 0.25, 0, HW * 1.10, 0.09, HD * 1.10, wb);
      hb.box(0, 0.06, -0.18, HW * 0.72, 0.42, 0.05, wb);
      if (arch === 'elder') hb.box(0.13, -0.10, -0.20, 0.10, 0.34, 0.04, wb);
    } else if (headType === 'scarf') {
      const sc = C(A.scarf || '#f0ede6');
      hb.box(0, 0.315, 0, HW * 1.10, 0.065, HD * 1.08, sc);   // يلتصق بالقمة
      hb.box(0, 0.10, -0.175, HW * 1.03, 0.42, 0.045, sc);
      hb.box(-0.183, 0.09, 0.01, 0.035, 0.40, HD * 1.06, sc);
      hb.box(0.183, 0.09, 0.01, 0.035, 0.40, HD * 1.06, sc);
      hb.box(0, -0.015, 0.045, HW * 1.04, 0.07, HD * 0.96, sc);
      hb.box(0, -0.16, -0.02, HW * 1.14, 0.16, HD * 1.02, sc);  // يتدلّى على الكتفين
      hb.box(-0.10, -0.30, 0.10, 0.13, 0.36, 0.05, sc);         // طرفان على الصدر
      hb.box(0.10, -0.30, 0.10, 0.13, 0.36, 0.05, sc);
      hb.box(0, -0.46, 0.10, 0.20, 0.14, 0.045, sc);
    } else if (headType === 'cap') {
      const cc = C(A.cap || '#c9b79b');
      hb.box(0, 0.36, 0, HW * 1.08, 0.10, HD * 1.08, cc);
      hb.box(0, 0.41, 0, HW * 0.92, 0.05, HD * 0.92, cc);
      hb.box(0, 0.33, HD * 0.66, HW * 1.0, 0.05, 0.13, C(A.capBrim || '#b3a186'));
    }
    const headMesh = new THREE.Mesh(hb.build(), mat);
    headMesh.position.y = HY;
    this.parts.head = headMesh;
    this.group.add(headMesh);
    this.headBaseY = HY;
    this.parts.mouth = this.parts.mouthA = this.parts.mouthB = null;

    // ================= الجذع (محوره عند الحوض) =================
    const TY = 0.80 * h;
    const tb = new VoxBuilder();
    tb.box(0, 0.62, 0, 0.15, 0.14, 0.15, skin2);                        // رقبة
    if (arch === 'woman') {
      const trim = C(A.trim);
      tb.box(0, 0.34, 0, 0.45, 0.52, 0.27, garment);                    // صدر الفستان
      tb.box(0, 0.56, 0, 0.52, 0.13, 0.28, garment);
      tb.box(-0.225, 0.50, 0, 0.11, 0.15, 0.24, garment);
      tb.box(0.225, 0.50, 0, 0.11, 0.15, 0.24, garment);
      weave(tb, 0.34, 0.44, 0.136, 0.38, garment, 4);
      tb.box(0, -0.18, 0, 0.44, 0.58, 0.29, garment);                   // تنورة
      tb.box(0, -0.52, 0, 0.48, 0.32, 0.33, garment);
      tb.box(0, -0.70, 0, 0.49, 0.07, 0.34, trim);                      // حاشية حمراء
      tb.box(-0.095, 0.12, 0.142, 0.035, 0.50, 0.02, trim);             // شريطان أماميان
      tb.box(0.095, 0.12, 0.142, 0.035, 0.50, 0.02, trim);
      tb.box(0, 0.45, 0.146, 0.22, 0.03, 0.02, trim);                   // إطار تطريز الصدر
      tb.box(0, 0.31, 0.146, 0.22, 0.03, 0.02, trim);
      tb.box(-0.10, 0.38, 0.146, 0.03, 0.17, 0.02, trim);
      tb.box(0.10, 0.38, 0.146, 0.03, 0.17, 0.02, trim);
      tb.box(0, 0.38, 0.146, 0.05, 0.05, 0.02, trim);
      tb.box(0, 0.03, 0, 0.465, 0.075, 0.315, C(A.belt || '#c8a870'));  // حزام حبل
    } else if (arch === 'merchant') {
      tb.box(0, 0.34, 0, 0.47, 0.52, 0.28, garment);                    // ثوب مخطط
      tb.box(0, 0.56, 0, 0.55, 0.13, 0.29, garment);
      tb.box(-0.235, 0.50, 0, 0.12, 0.16, 0.25, garment);
      tb.box(0.235, 0.50, 0, 0.12, 0.16, 0.25, garment);
      weave(tb, 0.34, 0.44, 0.140, 0.40, garment, 4);
      tb.box(0, -0.22, 0, 0.46, 0.60, 0.29, garment);
      tb.box(0, -0.50, 0, 0.48, 0.20, 0.31, garment);
      const st = C(A.robeStripe || '#c3a97f');
      const st2 = st.clone().multiplyScalar(0.82);
      for (let i = -3; i <= 3; i++) {
        tb.box(i * 0.062, 0.10, 0.152, 0.026, 0.96, 0.02, i % 2 ? st2 : st);
        tb.box(i * 0.062, 0.10, -0.152, 0.026, 0.96, 0.02, i % 2 ? st2 : st);
      }
      // خطوط على الأكمام
      tb.box(0.0, 0.30, 0.155, 0.30, 0.02, 0.02, st2);
      tb.box(0.0, 0.46, 0.155, 0.30, 0.02, 0.02, st2);
      tb.box(0, 0.06, 0, 0.48, 0.09, 0.31, sashC);
      // حمالة الكتف والحقيبة
      const strap = C(A.sash2 || '#73552f');
      for (let i = 0; i < 6; i++) tb.box(-0.16 + i * 0.062, 0.20 + i * 0.07, 0.148, 0.06, 0.10, 0.02, strap);
      tb.box(0.22, -0.02, 0.10, 0.16, 0.17, 0.10, C(A.bag || '#8b5a2b'));
    } else if (arch === 'child') {
      tb.box(0, 0.34, 0, 0.42, 0.50, 0.25, garment);                    // تونيك فاتح
      tb.box(0, 0.56, 0, 0.38, 0.10, 0.24, garment);
      tb.box(0, 0.06, 0, 0.44, 0.08, 0.27, C(A.belt || '#8b6b47'));
      tb.box(0, -0.06, 0, 0.42, 0.16, 0.26, garment2);
    } else if (arch === 'laborer') {
      tb.box(0, 0.34, 0, 0.46, 0.50, 0.27, garment);
      tb.box(0, 0.56, 0, 0.50, 0.12, 0.28, garment);
      tb.box(0, 0.06, 0, 0.48, 0.10, 0.30, sashC);                      // حزام قماش
      tb.box(0, -0.06, 0, 0.44, 0.16, 0.27, garment2);
      const crateC = C('#a8793f');
      tb.box(0.40, 0.52, 0, 0.30, 0.22, 0.26, crateC);                  // صندوق على الكتف بعيدًا عن الرأس
      tb.box(0.40, 0.60, 0.132, 0.30, 0.05, 0.02, crateC.clone().multiplyScalar(0.8));
      tb.box(0.40, 0.60, -0.132, 0.30, 0.05, 0.02, crateC.clone().multiplyScalar(0.8));
      tb.box(0.40, 0.44, 0.132, 0.30, 0.05, 0.02, crateC.clone().multiplyScalar(0.7));
    } else {
      // لاعب / شاب / كبير السن: قميص بيج
      tb.box(0, 0.34, 0, 0.47, 0.50, 0.28, garment);
      tb.box(0, 0.56, 0, 0.55, 0.13, 0.29, garment);
      tb.box(-0.235, 0.50, 0, 0.12, 0.16, 0.25, garment);               // وسادة كتف
      tb.box(0.235, 0.50, 0, 0.12, 0.16, 0.25, garment);
      tb.box(0, -0.04, 0, 0.45, 0.14, 0.27, garment2);
      tb.box(0, 0.60, 0.10, 0.14, 0.10, 0.10, garment2);                // فتحة الياقة
      weave(tb, 0.34, 0.42, 0.145, 0.40, garment, 4);
      tb.box(0, 0.06, 0, 0.48, 0.11, 0.30, sashC);                      // حزام الخصر
      tb.box(0, 0.10, 0.152, 0.10, 0.09, 0.02, sashC2);
      if (A.vest) {
        const vc = C(A.vest), vc2 = C(A.vest2 || A.vest);
        tb.box(-0.14, 0.36, 0.145, 0.15, 0.46, 0.03, vc);
        tb.box(0.14, 0.36, 0.145, 0.15, 0.46, 0.03, vc);
        tb.box(0, 0.36, -0.148, 0.44, 0.48, 0.03, vc2);
        tb.box(0, 0.60, 0, 0.20, 0.05, 0.20, vc2);
      }
      if (A.cane) {
        tb.box(0.35, -0.34, 0.10, 0.045, 0.92, 0.045, C('#7a5b3a'));
        tb.box(0.35, 0.13, 0.10, 0.06, 0.06, 0.14, C('#6b4e30'));
      }
    }
    const torso = new THREE.Mesh(tb.build(), mat);
    torso.position.y = TY;
    this.parts.torso = torso;
    this.group.add(torso);
    this.torsoBaseY = TY;

    // ================= الذراعان (محورهما الكتف) =================
    const sleeveLong = A.sleeve !== 'short';
    const armGeo = (side) => {
      const ab = new VoxBuilder();
      if (arch === 'laborer' && side > 0) {
        ab.box(0, -0.14, 0, 0.175, 0.30, 0.215, garment);                // كم
        ab.box(0.05, -0.02, 0, 0.185, 0.16, 0.20, garment2);            // مرفق مرفوع
        ab.box(0.10, -0.09, 0, 0.17, 0.16, 0.185, skin2);               // ساعد
        ab.box(0.13, -0.155, 0, 0.185, 0.075, 0.20, skin);              // كف مسطّح تحت الصندوق
        return ab.build();
      }
      ab.box(0, -0.14, 0, arch === 'merchant' ? 0.19 : 0.175, 0.30, 0.215, garment);  // كتف وكم
      ab.box(0, 0.01, 0, 0.165, 0.10, 0.205, garment);                                 // سدّ فجوة الكتف
      if (arch === 'merchant') {
        const st = C(A.robeStripe || '#c3a97f');
        ab.box(-0.045, -0.20, 0.098, 0.022, 0.34, 0.02, st);
        ab.box(0.045, -0.20, 0.098, 0.022, 0.34, 0.02, st);
      }
      if (sleeveLong) {
        ab.box(0, -0.38, 0, 0.165, 0.18, 0.195, garment2);
        ab.box(0, -0.48, 0, 0.185, 0.07, 0.215, garment.clone().multiplyScalar(1.06)); // كُم مطوي
        ab.box(0, -0.57, 0, 0.155, 0.16, 0.175, skin2);
      } else {
        ab.box(0, -0.34, 0, 0.17, 0.09, 0.195, garment2);
        ab.box(0, -0.50, 0, 0.155, 0.24, 0.175, skin2);
      }
      ab.box(0, -0.67, 0, 0.16, 0.13, 0.18, skin);                     // كف
      return ab.build();
    };
    const armL = new THREE.Mesh(armGeo(-1), mat);
    const armR = new THREE.Mesh(armGeo(1), mat);
    const shoulderX = 0.245 * h;
    armL.position.set(-shoulderX, 1.32 * h, 0);
    armR.position.set(shoulderX, 1.32 * h, 0);
    this.parts.armL = armL;
    this.parts.armR = armR;
    this.group.add(armL, armR);

    // ================= الساقان =================
    const legGeo = () => {
      const lb = new VoxBuilder();
      if (arch === 'woman') {
        lb.box(0, -0.34, 0, 0.17, 0.64, 0.18, garment);
        lb.box(0, -0.735, 0.01, 0.17, 0.05, 0.23, C(A.shoe || '#3a2f2a'));
        return lb.build();
      }
      if (arch === 'child') {
        lb.box(0, -0.24, 0, 0.185, 0.44, 0.20, C(A.shorts || '#5a4a3a'));  // سروال قصير إلى الركبة
        lb.box(0, -0.52, 0, 0.16, 0.26, 0.175, skin2);                     // ساق مكشوفة
        lb.box(0, -0.70, 0.02, 0.175, 0.06, 0.24, C(A.shoe || '#8a6a4a')); // صندل
        return lb.build();
      }
      const pantsA = arch === 'child' ? C(A.shorts || '#5a4a3a') : pantsC;
      const pantsB = arch === 'child' ? pantsA : pantsC2;
      lb.box(0, -0.34, 0, 0.18, 0.64, 0.19, pantsA);                    // بنطال
      lb.box(0, -0.20, 0, 0.20, 0.28, 0.21, pantsB);                    // انتفاخ الفخذ
      if (arch === 'child') {
        lb.box(0, -0.60, 0, 0.17, 0.10, 0.18, skin2);                   // ساق مكشوفة
        lb.box(0, -0.74, 0.02, 0.18, 0.06, 0.24, C(A.shoe || '#8a6a4a'));
      } else {
        lb.box(0, -0.66, 0, 0.185, 0.14, 0.20, pantsB);
        lb.box(0, -0.755, 0.015, 0.19, 0.11, 0.27, bootC);              // حذاء
        lb.box(0, -0.70, 0.02, 0.185, 0.06, 0.25, bootC.clone().multiplyScalar(0.9));
      }
      return lb.build();
    };
    const legL = new THREE.Mesh(legGeo(), mat);
    const legR = new THREE.Mesh(legGeo(), mat);
    const legX = 0.125 * h;
    legL.position.set(-legX, TY, 0);
    legR.position.set(legX, TY, 0);
    this.parts.legL = legL;
    this.parts.legR = legR;
    this.group.add(legL, legR);
    this.legSwing = arch === 'woman' ? 0.16 : arch === 'elder' ? 0.44 : 0.62;

    // ================= ظل أرضي ناعم =================
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42 * h, 18),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.26, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    shadow.renderOrder = 1;
    this.parts.shadow = shadow;
    this.group.add(shadow);

    this.group.scale.setScalar(hScale);
    this.height = 1.8 * hScale;
    this.scaleH = hScale;
    this.arch = arch;
    this._updateMouth();
  }

  get position() { return this.group.position; }

  setMood(v) {
    this.mood = Math.max(0, Math.min(100, v));
    this._updateMouth();
  }

  /** بلا وجه: المزاج يُترجم إلى وقفة الجسم (يُطبَّق في update) */
  _updateMouth() {
    this.posture = this.mood > MOOD_HAPPY ? 'up' : this.mood < MOOD_SAD ? 'down' : 'mid';
  }

  playAnim(name, duration = 1.4) {
    this.anim = name;
    this.animTime = 0;
    this.animLock = duration;
  }

  faceTo(x, z) {
    this.facing = Math.atan2(x - this.position.x, z - this.position.z);
  }

  setRoutineTarget(waypointPos, offset = 0) {
    if (!waypointPos) return;
    this.target = waypointPos.clone();
    if (offset) {
      this.target.x += Math.cos(offset) * 1.6;
      this.target.z += Math.sin(offset) * 1.6;
    }
  }

  update(dt, elapsed) {
    const p = this.parts;
    this.animTime += dt;
    if (this.animLock > 0) {
      this.animLock -= dt;
      if (this.animLock <= 0) this.anim = 'idle';
    }

    let moving = false;
    if (this.target && !this.isPlayer) {
      const dx = this.target.x - this.position.x;
      const dz = this.target.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.35) {
        const sp = this.speed * (this.mood < MOOD_SAD ? 0.78 : this.mood > MOOD_HAPPY ? 1.12 : 1);
        this.position.x += (dx / dist) * sp * dt;
        this.position.z += (dz / dist) * sp * dt;
        this.facing = Math.atan2(dx, dz);
        moving = true;
      } else {
        this.target = null;
      }
    }
    if (this.moving) moving = true;

    // اتجاه ناعم
    let diff = this.facing - this.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.group.rotation.y += diff * Math.min(1, dt * 8);

    const h = this.scaleH;
    const walking = moving;
    const t = elapsed * (walking ? 8.4 : 1.7) + this.phase;

    if (walking) {
      const sw = Math.sin(t) * (this.legSwing || 0.62);
      p.legL.rotation.x = sw;
      p.legR.rotation.x = -sw;
      p.armL.rotation.x = -sw * 0.75;
      p.armR.rotation.x = sw * 0.75;
      p.armL.rotation.z = 0.05;
      p.armR.rotation.z = -0.05;
      p.torso.position.y = this.torsoBaseY + Math.abs(Math.sin(t)) * 0.045;
      p.head.position.y = this.headBaseY + Math.abs(Math.sin(t)) * 0.03;
      p.torso.rotation.x = 0.05;
    } else {
      // تنفس ووقوف
      const breathe = Math.sin(t) * 0.5 + 0.5;
      p.legL.rotation.x *= 0.82;
      p.legR.rotation.x *= 0.82;
      p.armL.rotation.x *= 0.82;
      p.armR.rotation.x *= 0.82;
      p.torso.position.y = this.torsoBaseY + breathe * 0.012;
      p.torso.scale.y = 1 + breathe * 0.018;
      p.head.position.y = this.headBaseY + breathe * 0.008;
      p.torso.rotation.x *= 0.9;
      p.armL.rotation.z = 0.06 + Math.sin(t * 0.7) * 0.02;
      p.armR.rotation.z = -0.06 - Math.sin(t * 0.7) * 0.02;
    }

    // حركات خاصة
    const sad = this.mood < MOOD_SAD;
    const happy = this.mood > MOOD_HAPPY;
    if (this.anim === 'greet') {
      p.armR.rotation.x = -2.1;
      p.armR.rotation.z = -0.35 + Math.sin(t * 6) * 0.28;
      p.head.rotation.z = 0.07;
      p.head.rotation.x = -0.06;
      p.torso.rotation.x = -0.05;
      p.armL.rotation.x = -0.12;
    } else if (this.anim === 'happy') {
      p.armL.rotation.x = -2.5;
      p.armR.rotation.x = -2.5;
      p.armL.rotation.z = -0.25;
      p.armR.rotation.z = 0.25;
      p.legL.rotation.x = 0;
      p.legR.rotation.x = 0;
      p.torso.position.y = this.torsoBaseY + Math.abs(Math.sin(t * 5)) * 0.14;
      p.head.rotation.x = -0.08;
    } else if (this.anim === 'sad') {
      p.head.rotation.x = 0.30;
      p.torso.rotation.x = 0.14;
      p.armL.rotation.x = 0.18;
      p.armR.rotation.x = 0.18;
      p.armL.rotation.z = 0.12;
      p.armR.rotation.z = -0.12;
    } else if (this.anim === 'talk') {
      p.armR.rotation.x = -1.05 + Math.sin(t * 4.5) * 0.35;
      p.head.rotation.y = Math.sin(t * 2.6) * 0.10;
      p.head.rotation.x = Math.sin(t * 3.4) * 0.05;
    } else if (!walking) {
      if (sad) {
        // حزن: رأس منخفض، ظهر منحنٍ، كتفان ساقطان، تنفس بطيء
        p.head.rotation.x = 0.26;
        p.head.rotation.z = 0.05;
        p.torso.rotation.x = 0.13;
        p.torso.scale.y = 0.975;
        p.armL.rotation.z = 0.17;
        p.armR.rotation.z = -0.17;
        p.armL.rotation.x = 0.12;
        p.armR.rotation.x = 0.12;
      } else if (happy) {
        // فرح: صدر مفتوح، رأس مرفوع، تمايل خفيف، كتفان مرفوعان
        p.head.rotation.x = -0.10;
        p.head.rotation.z = Math.sin(t * 0.9) * 0.045;
        p.torso.rotation.x = -0.05;
        p.torso.scale.y = 1.015;
        p.armL.rotation.z = -0.10 + Math.sin(t * 0.9) * 0.05;
        p.armR.rotation.z = 0.10 - Math.sin(t * 0.9) * 0.05;
        p.torso.position.y = this.torsoBaseY + (Math.sin(t * 0.5) * 0.5 + 0.5) * 0.02;
      } else {
        p.head.rotation.x *= 0.9;
        p.head.rotation.z *= 0.9;
      }
    }
    if (this.anim !== 'talk' && this.anim !== 'greet') p.head.rotation.y *= 0.9;
    this.moving = walking;
  }
}

export class CharacterManager {
  constructor({ scene, world, npcs, quality = 'medium' }) {
    this.scene = scene;
    this.world = world;
    this.npcs = npcs;
    this.chars = new Map();
    this.quality = quality;
    this.player = null;
  }

  build() {
    for (const npc of this.npcs) {
      const ch = new Character({ npc, world: this.world });
      const wpName = npc.routine && npc.routine[0] ? npc.routine[0].waypoint : null;
      const wp = wpName ? this.world.waypoints[wpName] : null;
      if (wp) ch.position.copy(wp);
      ch.position.x += (Math.random() - 0.5) * 3;
      ch.position.z += (Math.random() - 0.5) * 3;
      ch.setMood(50);
      this.scene.add(ch.group);
      this.chars.set(npc.id, ch);
    }
  }

  createPlayer(appearance) {
    this.player = new Character({ npc: null, world: this.world, isPlayer: true, appearance });
    this.scene.add(this.player.group);
    return this.player;
  }

  get(id) { return this.chars.get(id) || (this.player && this.player.id === id ? this.player : null); }
  setQuality(q) { this.quality = q; }

  nearest(pos, radius = 3.2) {
    let best = null;
    let bestD = radius;
    for (const ch of this.chars.values()) {
      const d = ch.position.distanceTo(pos);
      if (d < bestD) { bestD = d; best = ch; }
    }
    return best;
  }

  update(dt, elapsed, playerPos, hour) {
    const limit = this.quality === 'low' ? 46 : this.quality === 'medium' ? 78 : 130;
    for (const ch of this.chars.values()) {
      const d = playerPos ? ch.position.distanceTo(playerPos) : 0;
      const visible = d < limit;
      ch.group.visible = visible;
      if (!visible) continue;
      if (ch.animLock <= 0) this._applyRoutine(ch, hour);
      ch.update(dt, elapsed);
    }
    if (this.player) this.player.update(dt, elapsed);
  }

  _applyRoutine(ch, hour) {
    const npc = ch.npc;
    if (!npc || !npc.routine) return;
    const seg = npc.routine.find((s) => (s.from <= s.to ? hour >= s.from && hour < s.to : hour >= s.from || hour < s.to));
    if (!seg) return;
    const wp = this.world.waypoints[seg.waypoint];
    if (!wp) return;
    if (!ch.target) {
      const far = ch.position.distanceTo(wp) > 1.2;
      if (far) ch.setRoutineTarget(wp, (npc.id.length * 1.7) % 6.28);
    }
  }

  setMood(id, value) {
    const ch = this.get(id);
    if (ch) ch.setMood(value);
  }

  dispose() {
    for (const ch of this.chars.values()) {
      this.scene.remove(ch.group);
      ch.group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material && o.material !== ch.material) o.material.dispose();
      });
      if (ch.material) ch.material.dispose();
    }
    this.chars.clear();
    if (this.player) {
      this.scene.remove(this.player.group);
      this.player = null;
    }
  }
}

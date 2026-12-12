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
      ? { ...appearance, height: 1, beard: false }
      : { ...npc.appearance, beard: npc.age >= 50 };
    this.look = look;
    this._build(look);
    if (isPlayer) this.group.position.set(0, 0, 6);
    this.group.userData.character = this;
  }

  _build(look) {
    const skinHex = SKIN[Math.min(SKIN.length - 1, Math.max(0, look.skin | 0))] || SKIN[0];
    const skin = C(skinHex);
    const cloth = C(look.cloth);
    const accent = C(look.accent);
    const hair = C(look.hair);
    const h = look.height || 1;
    const dark = C('#2f2a26');
    const shoe = C('#3b3230');

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.material = mat;

    // ---------- الرأس: رأس + رقبة + شعر + غطاء + وجه ----------
    const hb = new VoxBuilder();
    const hy = HEAD_Y * h;
    const hs = 0.40 * h; // عرض الرأس
    hb.box(0, hy, 0, hs, hs, hs * 0.95, skin);                        // الرأس
    hb.box(0, hy - hs * 0.62, 0, hs * 0.42, 0.10 * h, hs * 0.42, skin); // الرقبة
    // أذنان صغيرتان
    hb.box(-hs * 0.53, hy + 0.01, 0, 0.05, 0.12 * h, 0.10 * h, skin);
    hb.box(hs * 0.53, hy + 0.01, 0, 0.05, 0.12 * h, 0.10 * h, skin);
    // شعر: قمة + خلف + جانبان
    hb.box(0, hy + hs * 0.47, 0, hs * 1.03, 0.09 * h, hs * 0.98, hair);
    hb.box(0, hy + hs * 0.16, -hs * 0.47, hs * 1.0, hs * 0.62, 0.07, hair);
    hb.box(-hs * 0.49, hy + hs * 0.30, -0.02, 0.05, 0.26 * h, hs * 0.86, hair);
    hb.box(hs * 0.49, hy + hs * 0.30, -0.02, 0.05, 0.26 * h, hs * 0.86, hair);
    if (look.scarf) {
      // غطاء رأس: قمة عريضة وأطراف على الكتفين
      hb.box(0, hy + hs * 0.50, 0, hs * 1.12, 0.10 * h, hs * 1.06, accent);
      hb.box(0, hy + hs * 0.20, -hs * 0.50, hs * 1.10, hs * 0.80, 0.08, accent);
      hb.box(-hs * 0.55, hy - hs * 0.28, -0.06, 0.07, 0.44 * h, hs * 0.80, accent);
      hb.box(hs * 0.55, hy - hs * 0.28, -0.06, 0.07, 0.44 * h, hs * 0.80, accent);
    }
    // الوجه: عيون (بياض + سواد) وحواجب وأنف
    const eyeW = C('#f7f4ee');
    const eyeD = C('#2b2420');
    const ez = hs * 0.48;
    for (const sx of [-1, 1]) {
      hb.box(sx * hs * 0.22, hy + hs * 0.08, ez, 0.11 * h, 0.08 * h, 0.03, eyeW);
      hb.box(sx * hs * 0.22 + sx * 0.012, hy + hs * 0.08, ez + 0.02, 0.055 * h, 0.07 * h, 0.02, eyeD);
      hb.box(sx * hs * 0.22, hy + hs * 0.20, ez + 0.005, 0.13 * h, 0.028 * h, 0.02, hair);
    }
    hb.box(0, hy - hs * 0.06, ez + 0.03, 0.07 * h, 0.10 * h, 0.05, skin.clone().multiplyScalar(0.94));
    if (look.beard) {
      hb.box(0, hy - hs * 0.34, ez - 0.02, hs * 0.74, 0.16 * h, hs * 0.55, hair.clone().multiplyScalar(0.85));
      hb.box(0, hy - hs * 0.24, hs * 0.30, hs * 0.86, 0.12 * h, 0.05, hair.clone().multiplyScalar(0.9));
    }
    const headMesh = new THREE.Mesh(hb.build(), mat);
    headMesh.position.y = 0;
    this.parts.head = headMesh;
    this.group.add(headMesh);

    // الفم: مكعبان يتحركان مع المزاج
    const mouthMat = new THREE.MeshLambertMaterial({ color: '#8a4f48' });
    const mouth = new THREE.Group();
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.13 * h, 0.035 * h, 0.03), mouthMat);
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.04 * h, 0.035 * h, 0.03), mouthMat);
    m1.position.set(0, 0, 0);
    m2.position.set(0.085 * h, 0, 0);
    mouth.add(m1, m2);
    mouth.position.set(0, hy - hs * 0.24, hs * 0.50);
    this.parts.mouth = mouth;
    this.parts.mouthA = m1;
    this.parts.mouthB = m2;
    this.group.add(mouth);

    // ---------- الجذع: قميص/ثوب بياقة وحاشية ----------
    const tb = new VoxBuilder();
    tb.box(0, 1.06 * h, 0, 0.50 * h, 0.48 * h, 0.28 * h, cloth);          // الصدر
    tb.box(0, 1.28 * h, 0, 0.56 * h, 0.10 * h, 0.30 * h, cloth.clone().multiplyScalar(1.06)); // كتفان
    tb.box(0, 0.84 * h, 0, 0.54 * h, 0.10 * h, 0.30 * h, accent);          // حزام
    tb.box(0, 0.66 * h, 0, 0.58 * h, 0.30 * h, 0.32 * h, cloth);           // حاشية الثوب
    tb.box(0, 1.24 * h, 0.14 * h, 0.16 * h, 0.08 * h, 0.04, skin);         // فتحة الياقة
    const torso = new THREE.Mesh(tb.build(), mat);
    this.parts.torso = torso;
    this.group.add(torso);

    // ---------- الذراعان: كم + ساعد + كف ----------
    const armGeo = (side) => {
      const ab = new VoxBuilder();
      ab.box(0, -0.11 * h, 0, 0.16 * h, 0.24 * h, 0.17 * h, cloth);        // كم
      ab.box(0, -0.32 * h, 0, 0.135 * h, 0.24 * h, 0.145 * h, cloth.clone().multiplyScalar(0.94)); // ساعد
      ab.box(0, -0.50 * h, 0, 0.145 * h, 0.14 * h, 0.15 * h, skin);        // كف
      void side;
      return ab.build();
    };
    const armL = new THREE.Mesh(armGeo(-1), mat);
    const armR = new THREE.Mesh(armGeo(1), mat);
    armL.position.set(-0.30 * h, SHOULDER_Y * h, 0);
    armR.position.set(0.30 * h, SHOULDER_Y * h, 0);
    this.parts.armL = armL;
    this.parts.armR = armR;
    this.group.add(armL, armR);

    // ---------- الساقان: بنطال + حذاء ----------
    const legGeo = () => {
      const lb = new VoxBuilder();
      lb.box(0, -0.26 * h, 0, 0.175 * h, 0.52 * h, 0.185 * h, accent);
      lb.box(0, -0.55 * h, 0.01, 0.185 * h, 0.10 * h, 0.26 * h, shoe);
      return lb.build();
    };
    const legL = new THREE.Mesh(legGeo(), mat);
    const legR = new THREE.Mesh(legGeo(), mat);
    legL.position.set(-0.13 * h, HIP_Y * h, 0);
    legR.position.set(0.13 * h, HIP_Y * h, 0);
    this.parts.legL = legL;
    this.parts.legR = legR;
    this.group.add(legL, legR);

    // ---------- ظل أرضي ناعم ----------
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42 * h, 18),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.26, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    shadow.renderOrder = 1;
    this.parts.shadow = shadow;
    this.group.add(shadow);

    this.height = 1.8 * h;
    this.scaleH = h;
    this._updateMouth();
  }

  get position() { return this.group.position; }

  setMood(v) {
    this.mood = Math.max(0, Math.min(100, v));
    this._updateMouth();
  }

  _updateMouth() {
    const { mouthA, mouthB } = this.parts;
    if (!mouthA) return;
    const happy = this.mood > MOOD_HAPPY;
    const sad = this.mood < MOOD_SAD;
    mouthA.rotation.z = happy ? 0.55 : sad ? -0.55 : 0;
    mouthB.rotation.z = happy ? -0.55 : sad ? 0.55 : 0;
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
      const sw = Math.sin(t) * 0.62;
      p.legL.rotation.x = sw;
      p.legR.rotation.x = -sw;
      p.armL.rotation.x = -sw * 0.75;
      p.armR.rotation.x = sw * 0.75;
      p.armL.rotation.z = 0.05;
      p.armR.rotation.z = -0.05;
      p.torso.position.y = Math.abs(Math.sin(t)) * 0.045;
      p.head.position.y = Math.abs(Math.sin(t)) * 0.03;
      p.mouth.position.y = (HEAD_Y - 0.40 * 0.24) * h + Math.abs(Math.sin(t)) * 0.03;
      p.torso.rotation.x = 0.05;
    } else {
      // تنفس ووقوف
      const breathe = Math.sin(t) * 0.5 + 0.5;
      p.legL.rotation.x *= 0.82;
      p.legR.rotation.x *= 0.82;
      p.armL.rotation.x *= 0.82;
      p.armR.rotation.x *= 0.82;
      p.torso.position.y = breathe * 0.012;
      p.torso.scale.y = 1 + breathe * 0.018;
      p.head.position.y = breathe * 0.008;
      p.mouth.position.y = (HEAD_Y - 0.40 * 0.24) * h + breathe * 0.008;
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
      p.head.rotation.z = 0.05;
    } else if (this.anim === 'happy') {
      p.armL.rotation.x = -2.5;
      p.armR.rotation.x = -2.5;
      p.armL.rotation.z = -0.25;
      p.armR.rotation.z = 0.25;
      p.legL.rotation.x = 0;
      p.legR.rotation.x = 0;
      p.torso.position.y = Math.abs(Math.sin(t * 5)) * 0.14;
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
        p.head.rotation.x = 0.18;
        p.torso.rotation.x = 0.08;
      } else if (happy) {
        p.head.rotation.x = -0.05;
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

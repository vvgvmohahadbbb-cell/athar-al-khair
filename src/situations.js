/**
 * المواقف: علامة (!) فوق الشخصية، اختيار الموقف، ثم تسليم النتيجة للواجهة.
 * لا بوابات: لا شرط طاقة ولا نور ولا مستوى. الشرط الوحيد هو تسلسل القصة نفسها.
 */
import * as THREE from 'three';

const GOLD = 0xffd98a;
const REPAIR = 0x9fd8b0;

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class SituationManager {
  constructor({ scene, world, characters, data, quotes, state }) {
    this.scene = scene;
    this.world = world;
    this.characters = characters;
    this.data = data;
    this.quotes = quotes;
    this.state = state;
    this.markers = new Map();
    this.available = new Map(); // npcId -> situation
    this.repairs = new Map();   // npcId -> situation (إصلاح مطلوب)
    this.byId = new Map(data.situations.map((s) => [s.id, s]));
    this.quoteByKey = new Map();
    for (const q of quotes.quotes) {
      if (!this.quoteByKey.has(q.key)) this.quoteByKey.set(q.key, []);
      this.quoteByKey.get(q.key).push(q);
    }
    this.refresh();
  }

  /** يعيد حساب ما هو متاح الآن. */
  refresh() {
    this.available.clear();
    this.repairs.clear();
    const st = this.state;
    // الإصلاحات المعلّقة أولًا
    for (const sitId of Object.keys(st.pendingRepairs || {})) {
      if (!st.pendingRepairs[sitId]) continue;
      const s = this.byId.get(sitId);
      if (s) this.repairs.set(s.npc, s);
    }
    const candidates = [];
    for (const s of this.data.situations) {
      const done = st.completed[s.id] || 0;
      if (done > 0 && !s.repeatable) continue;
      const after = s.require && s.require.afterSituation;
      if (after && !st.completed[after]) continue;
      candidates.push(s);
    }
    // موقف واحد لكل شخصية: الأقرب في تسلسل القصة أولًا
    candidates.sort((a, b) => (a.order || 1) - (b.order || 1));
    for (const s of candidates) {
      if (!this.available.has(s.npc)) this.available.set(s.npc, s);
    }
    this._syncMarkers();
  }

  _syncMarkers() {
    // أخفِ علامات من لم يعد له موقف
    for (const [npcId, marker] of this.markers) {
      if (!this.available.has(npcId) && !this.repairs.has(npcId)) {
        marker.visible = false;
      }
    }
    for (const npcId of this.available.keys()) this._marker(npcId, 'situation');
    for (const npcId of this.repairs.keys()) this._marker(npcId, 'repair');
  }

  _marker(npcId, kind) {
    let m = this.markers.get(npcId);
    const color = kind === 'repair' ? REPAIR : GOLD;
    if (!m) {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.13), mat);
      bar.position.y = 2.34;
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), mat);
      dot.position.y = 2.0;
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.34, 0.44, 16),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.06;
      g.add(bar, dot, halo);
      g.userData.parts = { bar, dot, halo };
      this.scene.add(g);
      m = g;
      this.markers.set(npcId, m);
    }
    const parts = m.userData.parts;
    parts.bar.material.color.setHex(color);
    parts.dot.material.color.setHex(color);
    parts.halo.material.color.setHex(color);
    m.visible = true;
    m.userData.kind = kind;
    return m;
  }

  update(dt, elapsed, playerPos) {
    for (const [npcId, m] of this.markers) {
      if (!m.visible) continue;
      const ch = this.characters.get(npcId);
      if (!ch) { m.visible = false; continue; }
      m.position.copy(ch.position);
      const bob = Math.sin(elapsed * 3 + npcId.length) * 0.12;
      m.userData.parts.bar.position.y = 2.34 + bob;
      m.userData.parts.dot.position.y = 2.0 + bob;
      m.userData.parts.halo.rotation.z = elapsed * 1.2;
      m.visible = ch.group.visible;
    }
  }

  /** ما يمكن التفاعل معه الآن ضمن مسافة. */
  interactable(playerPos, radius = 3.4) {
    let best = null;
    let bestD = radius;
    const ids = new Set([...this.available.keys(), ...this.repairs.keys()]);
    for (const npcId of ids) {
      const ch = this.characters.get(npcId);
      if (!ch) continue;
      const d = ch.position.distanceTo(playerPos);
      if (d < bestD) {
        bestD = d;
        const situation = this.repairs.get(npcId) || this.available.get(npcId);
        best = { npcId, char: ch, situation, isRepair: this.repairs.has(npcId) };
      }
    }
    return best;
  }

  pickQuote(key, salt) {
    const list = this.quoteByKey.get(key) || this.quoteByKey.get('general') || [];
    if (!list.length) return { text: 'من زرع خيرًا حصد أثرًا.', source: 'حكمة عامة، غير منسوبة إلى أحد', type: 'wisdom' };
    return list[hashStr(String(salt) + key) % list.length];
  }

  payload(situation, npc, isRepair) {
    const nbName = this.data.neighborhoods[situation.neighborhood] || '';
    if (isRepair) {
      const wrong = situation.choices.find((c) => c.type === 'wrong');
      const repair = wrong && wrong.repair ? wrong.repair : { label: 'تعتذر وتصلح ما أفسدت' };
      return {
        kind: 'repair',
        id: situation.id,
        title: 'باب الإصلاح',
        npcName: npc ? npc.name : '',
        neighborhood: nbName,
        virtue: situation.virtueName || '',
        text: `يمكنك الآن أن تعتذر لـ${npc ? npc.name : 'من أخطأت في حقه'} وتصلح ما أفسدت. الباب مفتوح دائمًا، والإصلاح الصادق يعيد النور ويزيد.`,
        repairLabel: repair.label,
        choices: []
      };
    }
    return {
      kind: 'situation',
      id: situation.id,
      title: situation.title,
      npcName: npc ? npc.name : '',
      npcJob: npc ? npc.job : '',
      neighborhood: nbName,
      virtue: situation.virtueName || '',
      text: situation.text,
      choices: situation.choices.map((c) => ({ text: c.text, type: c.type }))
    };
  }

  /** يختار النص التوجيهي لخيار. */
  quoteFor(situation, choice) {
    return this.pickQuote(choice.quoteKey, situation.id + choice.type);
  }

  quoteForRepair(situation) {
    const wrong = situation.choices.find((c) => c.type === 'wrong');
    const key = wrong && wrong.repair ? wrong.repair.quoteKey : 'repentance';
    return this.pickQuote(key, situation.id + 'repair');
  }

  clearNpc(npcId) {
    this.available.delete(npcId);
    const m = this.markers.get(npcId);
    if (m && !this.repairs.has(npcId)) m.visible = false;
  }

  dispose() {
    for (const m of this.markers.values()) {
      this.scene.remove(m);
      m.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    }
    this.markers.clear();
  }
}

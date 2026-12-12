/**
 * المؤثرات: جسيمات الخير والشر، خطوط الأثر المتوهجة، حلقات على الأرض، وهزة الكاميرا.
 * كل شيء من عناصر مشتركة تُعاد إلى مخزن عند الانتهاء (بلا تسريب ذاكرة).
 */
import * as THREE from 'three';

const GOLD = 0xffd98a;
const GRAY = 0x8f8f96;

export class Effects {
  constructor(scene, { reduceMotion = false, particleScale = 1 } = {}) {
    this.scene = scene;
    this.reduceMotion = reduceMotion;
    this.particleScale = particleScale;
    this.bursts = [];
    this.links = [];
    this.rings = [];
    this.shakeAmount = 0;
    this._geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this._ringGeo = new THREE.RingGeometry(0.6, 0.85, 24);
    this._linkGeo = new THREE.BoxGeometry(0.07, 1, 0.07);
  }

  setReduceMotion(v) { this.reduceMotion = v; }
  setParticleScale(s) { this.particleScale = s; }

  /** انفجار جسيمات عند نقطة. */
  burst(pos, type = 'good', count = 16) {
    const n = Math.max(4, Math.round(count * this.particleScale * (this.reduceMotion ? 0.5 : 1)));
    const color = type === 'good' ? GOLD : GRAY;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const mesh = new THREE.InstancedMesh(this._geo, mat, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const parts = [];
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 2.2;
      parts.push({
        x: pos.x, y: pos.y + 0.9 + Math.random() * 0.5, z: pos.z,
        vx: Math.cos(a) * sp, vy: 2 + Math.random() * 2.4, vz: Math.sin(a) * sp,
        s: 0.5 + Math.random()
      });
      m.makeTranslation(pos.x, pos.y + 1, pos.z);
      mesh.setMatrixAt(i, m);
    }
    this.scene.add(mesh);
    this.bursts.push({ mesh, parts, life: 0, max: type === 'good' ? 1.5 : 1.8, mat });
  }

  /** خط متوهج يربط شخصيتين. */
  link(a, b, type = 'good', life = 2.4) {
    const from = new THREE.Vector3(a.x, a.y + 1.3, a.z);
    const to = new THREE.Vector3(b.x, b.y + 1.3, b.z);
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.01) return;
    const mat = new THREE.MeshBasicMaterial({
      color: type === 'good' ? GOLD : GRAY,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(this._linkGeo, mat);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    this.scene.add(mesh);
    this.links.push({ mesh, mat, life: 0, max: life });
  }

  /** حلقة تتوسع على الأرض. */
  ring(pos, type = 'good') {
    const mat = new THREE.MeshBasicMaterial({
      color: type === 'good' ? GOLD : GRAY,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(this._ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, pos.y + 0.08, pos.z);
    this.scene.add(mesh);
    this.rings.push({ mesh, mat, life: 0, max: 1.1 });
  }

  shake(amount = 0.35) {
    if (this.reduceMotion) return;
    this.shakeAmount = Math.min(1.2, this.shakeAmount + amount);
  }

  /** إزاحة الهزة الحالية للكاميرا. */
  shakeOffset(dt) {
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.2);
    if (this.shakeAmount <= 0.001) return null;
    const s = this.shakeAmount * 0.12;
    return new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }

  update(dt) {
    const m = new THREE.Matrix4();
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life += dt;
      const k = b.life / b.max;
      for (let j = 0; j < b.parts.length; j++) {
        const p = b.parts[j];
        p.vy -= 7 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const s = p.s * (1 - k) * 1.2;
        m.makeScale(s, s, s);
        m.setPosition(p.x, p.y, p.z);
        b.mesh.setMatrixAt(j, m);
      }
      b.mesh.instanceMatrix.needsUpdate = true;
      b.mat.opacity = Math.max(0, 0.95 * (1 - k));
      if (b.life >= b.max) {
        this.scene.remove(b.mesh);
        b.mesh.dispose();
        b.mat.dispose();
        this.bursts.splice(i, 1);
      }
    }
    for (let i = this.links.length - 1; i >= 0; i--) {
      const l = this.links[i];
      l.life += dt;
      const k = l.life / l.max;
      l.mat.opacity = Math.max(0, 0.85 * (1 - k));
      if (l.life >= l.max) {
        this.scene.remove(l.mesh);
        l.mat.dispose();
        this.links.splice(i, 1);
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      const k = r.life / r.max;
      const s = 1 + k * 4;
      r.mesh.scale.set(s, s, s);
      r.mat.opacity = Math.max(0, 0.7 * (1 - k));
      if (r.life >= r.max) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.rings.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const b of this.bursts) { this.scene.remove(b.mesh); b.mesh.dispose(); b.mat.dispose(); }
    for (const l of this.links) { this.scene.remove(l.mesh); l.mat.dispose(); }
    for (const r of this.rings) { this.scene.remove(r.mesh); r.mat.dispose(); }
    this.bursts = []; this.links = []; this.rings = [];
    this._geo.dispose();
    this._ringGeo.dispose();
    this._linkGeo.dispose();
  }
}

/**
 * الكاميرا: منظور ثالث خلف الشخصية مع تفادي الاصطدام، ومنظور علوي سينمائي للمدينة.
 */
import * as THREE from 'three';

const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export class CameraRig {
  constructor(camera, world, { sensitivity = 1, reduceMotion = false, invert = false } = {}) {
    this.camera = camera;
    this.world = world;
    this.sensitivity = sensitivity;
    this.reduceMotion = reduceMotion;
    this.invert = invert;
    this.yaw = Math.PI;
    this.pitch = 0.26;
    this.distance = 5.1;
    this.mode = 'third';
    this.transition = null;
    this.shake = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.tmpDir = new THREE.Vector3();
    this.tmpPos = new THREE.Vector3();
  }

  rotate(dx, dy) {
    const s = 0.0042 * this.sensitivity * (this.invert ? -1 : 1);
    // السحب لليمين يدوّر المشهد يمينًا بشكل طبيعي
    this.yaw -= dx * s;
    this.pitch = Math.max(-0.15, Math.min(1.15, this.pitch + dy * s));
  }

  setSensitivity(v) { this.sensitivity = v; }
  setInvert(v) { this.invert = !!v; }
  setReduceMotion(v) { this.reduceMotion = v; }

  /** الانتقال إلى منظور المدينة أو الرجوع. */
  setCityView(on, focus = null) {
    if (this.mode === (on ? 'city' : 'third')) return;
    const from = {
      pos: this.camera.position.clone(),
      quat: this.camera.quaternion.clone()
    };
    const target = new THREE.Vector3(0, 0, 0);
    const to = on
      ? { pos: new THREE.Vector3(focus ? focus.x * 0.08 : 0, 96, focus ? focus.z * 0.08 + 126 : 126), look: target }
      : { pos: null, look: null };
    this.mode = on ? 'city' : 'third';
    if (on) {
      const cam = new THREE.PerspectiveCamera();
      cam.position.copy(to.pos);
      cam.lookAt(to.look);
      this.transition = {
        t: 0,
        dur: this.reduceMotion ? 0.35 : 1.5,
        fromPos: from.pos, fromQuat: from.quat,
        toPos: to.pos.clone(), toQuat: cam.quaternion.clone()
      };
      this.cityPos = to.pos.clone();
    } else {
      this.transition = { t: 0, dur: this.reduceMotion ? 0.35 : 1.2, fromPos: from.pos, fromQuat: from.quat, toPos: null, toQuat: null };
    }
  }

  update(dt, targetPos, opts = {}) {
    if (this.freeLook) {
      this.camera.position.copy(this.freeLook.p);
      this.camera.lookAt(this.freeLook.t);
      return;
    }
    if (this.mode === 'city') {
      if (this.transition) {
        this.transition.t += dt / this.transition.dur;
        const k = easeInOut(Math.min(1, this.transition.t));
        this.camera.position.lerpVectors(this.transition.fromPos, this.transition.toPos, k);
        this.camera.quaternion.slerpQuaternions(this.transition.fromQuat, this.transition.toQuat, k);
        if (this.transition.t >= 1) this.transition = null;
      }
      // دوران بطيء جدًا حول المدينة
      if (!this.transition) {
        const t = (opts.elapsed || 0) * 0.03;
        const base = this.cityPos || new THREE.Vector3(0, 58, 74);
        this.camera.position.set(Math.sin(t) * 10, base.y, base.z + Math.cos(t) * 6);
        this.camera.lookAt(0, 0, 8);
      }
      this._applyShake();
      return;
    }

    if (targetPos) {
      const dist = this.distance;
      const dir = this.tmpDir.set(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch)
      ).normalize();
      const desired = this.tmpPos.copy(targetPos).addScaledVector(dir, dist);
      desired.y += 1.4;
      // تفادي الاصطدام بالمباني
      let allowed = dist;
      const origin = new THREE.Vector3(targetPos.x, targetPos.y + 1.5, targetPos.z);
      const rayDir = new THREE.Vector3().subVectors(desired, origin);
      const len = rayDir.length();
      if (len > 0.001) {
        this.raycaster.set(origin, rayDir.clone().normalize());
        this.raycaster.far = len;
        const meshes = Object.values(this.world.zoneMeshes || {});
        const hits = this.raycaster.intersectObjects(meshes, false);
        if (hits.length && hits[0].distance < len) allowed = Math.max(1.6, hits[0].distance - 0.6);
      }
      const finalPos = origin.clone().addScaledVector(dir, allowed);
      finalPos.y = Math.max(0.9, finalPos.y);
      const lerpK = this.transition ? 1 : Math.min(1, dt * 9);
      if (this.transition) {
        // العودة من منظور المدينة
        this.transition.t += dt / this.transition.dur;
        const k = easeInOut(Math.min(1, this.transition.t));
        this.camera.position.lerpVectors(this.transition.fromPos, finalPos, k);
        const lookAt = new THREE.Matrix4().lookAt(this.camera.position, new THREE.Vector3(targetPos.x, targetPos.y + 1.2, targetPos.z), new THREE.Vector3(0, 1, 0));
        const q = new THREE.Quaternion().setFromRotationMatrix(lookAt);
        this.camera.quaternion.slerpQuaternions(this.transition.fromQuat, q, k);
        if (this.transition.t >= 1) this.transition = null;
      } else {
        this.camera.position.lerp(finalPos, lerpK);
        this.lookTarget.lerp(new THREE.Vector3(targetPos.x, targetPos.y + 1.25, targetPos.z), Math.min(1, dt * 10));
        this.camera.lookAt(this.lookTarget);
      }
    }
    this._applyShake();
  }

  setShakeOffset(v) { this.shake.copy(v || new THREE.Vector3()); }

  _applyShake() {
    if (this.shake.lengthSq() > 0) {
      this.camera.position.add(this.shake);
    }
  }
}

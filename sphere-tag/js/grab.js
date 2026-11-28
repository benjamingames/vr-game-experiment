// Sphere Tag: things you can hang from. Ziplines (slide down the cable) and ropes (swing like a pendulum).
// Hold the grip button with a hand near the cable / rope to grab it, let go to fly off.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const cableMat = new THREE.MeshLambertMaterial({ color: 0x2b2f36 });
const ropeMat = new THREE.MeshLambertMaterial({ color: 0xb98b4e, flatShading: true });
const knotMat = new THREE.MeshLambertMaterial({ color: 0x6e4a22, flatShading: true });
const seg = new THREE.CylinderGeometry(0.02, 0.02, 1, 5); seg.translate(0, 0.5, 0); seg.rotateX(Math.PI / 2); // +z, length 1
const ropeSeg = new THREE.CylinderGeometry(0.04, 0.04, 1, 5); ropeSeg.translate(0, 0.5, 0); ropeSeg.rotateX(Math.PI / 2);
const knotGeo = new THREE.IcosahedronGeometry(0.075, 0);
const handleGeo = new THREE.TorusGeometry(0.12, 0.025, 5, 8);

function closestOnSeg(p, a, b, out) {
  const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()));
  out.copy(a).addScaledVector(ab, t); return t;
}

export class Zip {
  constructor(a, b) { // a = high start, b = low end
    this.type = 'zip'; this.a = a.clone(); this.b = b.clone();
    this.len = a.distanceTo(b); this.dir = b.clone().sub(a).normalize();
    this.mesh = new THREE.Group();
    const cable = new THREE.Mesh(seg, cableMat); cable.position.copy(this.a); cable.lookAt(this.b); cable.scale.set(1, 1, this.len); this.mesh.add(cable);
    // little grab handles at the start so you can see where to hold
    const h = new THREE.Mesh(handleGeo, knotMat); h.position.copy(this.a).addScaledVector(this.dir, 0.6); h.lookAt(this.b.clone().add(new THREE.Vector3(0, 1, 0))); this.mesh.add(h);
  }
  near(p, reach) { const q = new THREE.Vector3(); closestOnSeg(p, this.a, this.b, q); return q.distanceTo(p) <= reach; }
}

export class Rope {
  constructor(anchor, length) {
    this.type = 'rope'; this.anchor = anchor.clone(); this.length = length;
    this.tip = anchor.clone().add(new THREE.Vector3(0, -length, 0)); this.V = new THREE.Vector3();
    this.held = false;
    this.mesh = new THREE.Group();
    this.line = new THREE.Mesh(ropeSeg, ropeMat); this.mesh.add(this.line);
    this.knots = []; for (let i = 0; i < 5; i++) { const k = new THREE.Mesh(knotGeo, knotMat); this.mesh.add(k); this.knots.push(k); }
    this.updateMesh();
  }
  dirNow() { return this.tip.clone().sub(this.anchor).normalize(); }
  step(dt) {
    if (this.held) return;
    const old = this.tip.clone();
    this.V.y -= 9.8 * dt; this.tip.addScaledVector(this.V, dt);
    const d = this.tip.clone().sub(this.anchor), l = d.length(); this.tip.copy(this.anchor).addScaledVector(d, this.length / l);
    this.V.copy(this.tip).sub(old).divideScalar(dt).multiplyScalar(1 - 0.35 * dt);
    this.updateMesh();
  }
  updateMesh() {
    this.line.position.copy(this.anchor); this.line.lookAt(this.tip); this.line.scale.set(1, 1, this.length);
    const u = this.dirNow();
    this.knots.forEach((k, i) => k.position.copy(this.anchor).addScaledVector(u, this.length * (0.3 + i * 0.17)));
  }
  near(p, reach) { const q = new THREE.Vector3(); closestOnSeg(p, this.anchor, this.tip, q); return q.distanceTo(p) <= reach && q.distanceTo(this.anchor) > 0.8; }
}

export class Grabber {
  constructor(loco) { this.loco = loco; this.state = null; this.lock = [false, false]; this.onGrab = null; this.onRelease = null; }

  get active() { return !!this.state; }

  release(launch = true) {
    const st = this.state; if (!st) return;
    const L = this.loco;
    if (st.type === 'rope') { st.rope.held = false; st.rope.V.copy(st.V).multiplyScalar(st.rope.length / st.s); }
    L.external = false;
    L.vel.copy(st.type === 'zip' ? st.zip.dir.clone().multiplyScalar(st.v) : st.V);
    if (L.vel.length() > 16) L.vel.setLength(16);
    L.sync();
    this.state = null; this.lock[st.hand] = true;
    this.onRelease && this.onRelease(st);
  }

  // items: {ropes:[], zips:[]}; squeeze: [bool,bool]; stick: {climb, swingX, swingZ} (rope controls)
  update(dt, items, squeeze, stick) {
    const L = this.loco; dt = Math.min(dt, 1 / 30);
    for (let i = 0; i < 2; i++) if (!squeeze[i]) this.lock[i] = false;
    if (!this.state) {
      for (let i = 0; i < 2; i++) {
        if (!squeeze[i] || this.lock[i]) continue;
        const h = L.handRaw(i);
        let found = null;
        for (const z of items.zips || []) if (z.near(h, 0.32)) { found = z; break; }
        if (!found) for (const r of items.ropes || []) if (r.near(h, 0.32)) { found = r; break; }
        if (!found) continue;
        L.external = true;
        if (found.type === 'zip') {
          const s = Math.max(0, Math.min(found.len, h.clone().sub(found.a).dot(found.dir)));
          this.state = { type: 'zip', zip: found, hand: i, s, v: Math.max(1.5, L.vel.dot(found.dir)) };
        } else {
          const u = found.dirNow(), s = Math.max(1.0, Math.min(found.length, h.clone().sub(found.anchor).dot(u)));
          const P = found.anchor.clone().addScaledVector(u, s);
          const V = L.vel.clone().multiplyScalar(0.8).addScaledVector(found.V, 0.5 * s / found.length);
          this.state = { type: 'rope', rope: found, hand: i, s, P, V };
          found.held = true;
        }
        L.vel.set(0, 0, 0);
        this.onGrab && this.onGrab(this.state);
        break;
      }
      return;
    }
    const st = this.state;
    if (!squeeze[st.hand]) { this.release(); return; }
    let target;
    if (st.type === 'zip') {
      const z = st.zip, slope = (z.a.y - z.b.y) / z.len;
      st.v += (9.8 * slope * 0.85 + 0.8) * dt; st.v *= 1 - 0.03 * dt; st.v = Math.min(st.v, 17);
      if (z.len - st.s < 7) st.v = Math.max(3.5, st.v - 11 * dt); // brake near the end so you do not slam the wall
      st.s += st.v * dt;
      target = z.a.clone().addScaledVector(z.dir, Math.min(st.s, z.len));
      if (st.s >= z.len) { st.v = Math.max(st.v, 4); this.moveTo(target, st.hand); this.release(); return; }
    } else {
      const r = st.rope;
      st.s = Math.max(1.0, Math.min(r.length, st.s - stick.climb * 1.6 * dt));
      const u0 = st.P.clone().sub(r.anchor).normalize();
      st.V.y -= 9.8 * dt;
      st.V.x += stick.swingX * 5 * dt; st.V.z += stick.swingZ * 5 * dt;
      const old = st.P.clone(); st.P.copy(r.anchor).addScaledVector(old.clone().sub(r.anchor).normalize(), st.s);
      st.P.addScaledVector(st.V, dt);
      const d = st.P.clone().sub(r.anchor); st.P.copy(r.anchor).addScaledVector(d, st.s / d.length());
      st.V.copy(st.P).sub(old).divideScalar(dt).multiplyScalar(1 - 0.12 * dt);
      r.tip.copy(r.anchor).addScaledVector(st.P.clone().sub(r.anchor).normalize(), r.length); r.updateMesh();
      target = st.P;
      void u0;
    }
    this.moveTo(target, st.hand);
    L.follower[st.hand].copy(target);
  }

  // keep the gripping hand exactly on the cable by moving the whole rig
  moveTo(target, hand) {
    const L = this.loco, h = L.handRaw(hand);
    L.pos.add(target.clone().sub(h));
    L.lastPosition.copy(L.pos);
  }
}

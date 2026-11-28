// Sphere Tag: characters. One class drives both rigged models:
//   kind 'gorilla'     the player character (wardrobe: fur colour, face, hat, shirt, glasses, extras) and the NPCs
//   kind 'animatronic' you in Be the Monster
// Arms are solved with two-bone IK (with stretch) so the hands always reach your controllers.
// In Be the Monster the parts can be ripped off: rip('armL' | 'armR' | 'head' | 'torso').
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Batch, lpMaterial, canvasTexture } from './lowpoly.js';
import { itemById, faceById, shirtColorFn } from './items.js';
import { models } from './models.js';
import { capMesh, spineChain, torsoCap } from './gore.js';

const UP = new THREE.Vector3(0, 1, 0);
const faceTexCache = new Map();
export function faceTexture(id) {
  if (!faceTexCache.has(id)) {
    const f = faceById[id] || faceById.smile;
    faceTexCache.set(id, canvasTexture(64, 64, (c) => { c.clearRect(0, 0, 64, 64); c.fillStyle = '#b9bcc4'; c.beginPath(); c.arc(32, 32, 31, 0, Math.PI * 2); c.fill(); f.draw(c); }, true));
  }
  return faceTexCache.get(id);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();

// rotate `bone` so that the direction `cur` (world) points along `to` (world)
function aim(bone, cur, to) {
  bone.updateWorldMatrix(true, false);
  bone.getWorldQuaternion(_q1); _q2.setFromUnitVectors(cur, to); _q1.premultiply(_q2);
  bone.parent.getWorldQuaternion(_q3).invert(); bone.quaternion.copy(_q3.multiply(_q1));
  bone.updateMatrixWorld(true);
}

export class Avatar {
  // opts.kind: 'gorilla' | 'animatronic'. opts.local: your own body (head hidden so the camera is not inside it)
  constructor(opts = {}) {
    this.kind = opts.kind || 'gorilla'; this.local = !!opts.local;
    const M = this.M = models[this.kind];
    this.root = new THREE.Group(); this.root.userData.noDispose = true; this.body = new THREE.Group(); this.body.rotation.order = 'YXZ'; this.wrap = new THREE.Group();
    this.root.add(this.body); this.body.add(this.wrap);
    this.wrap.quaternion.copy(M.frameQ); this.wrap.scale.setScalar(M.cfg.scale);
    const clone = SkeletonUtils.clone(M.scene); this.wrap.add(clone); clone.updateMatrixWorld(true);
    let mainC = null; const sk = [];
    clone.traverse(o => { if (o.isSkinnedMesh) sk.push(o); });
    mainC = sk.find(m => m.name === M.main.name);
    const skeleton = mainC.skeleton; this.bones = {};
    for (const k in M.B) this.bones[k] = skeleton.bones.find(b => b.name === M.B[k]);
    this.furMat = new THREE.MeshLambertMaterial({ map: M.grayMap || M.main.material.map, color: 0xffffff });
    this.parts = {};
    for (const def of M.partDefs) {
      const sm = new THREE.SkinnedMesh(def.geo, this.furMat);
      sm.position.copy(mainC.position); sm.quaternion.copy(mainC.quaternion); sm.scale.copy(mainC.scale);
      mainC.parent.add(sm); sm.updateMatrixWorld(true); sm.bind(skeleton, mainC.bindMatrix); sm.frustumCulled = false; this.parts[def.name] = sm;
    }
    mainC.parent.remove(mainC);
    this.eyes = sk.find(m => m !== mainC) || null; if (this.eyes) { this.eyes.frustumCulled = false; this.eyes.material = this.eyes.material.clone(); }
    this.skeleton = skeleton;
    // IK chains
    this.arms = {};
    for (const S of ['L', 'R']) {
      const a = this.bones['upperarm' + S], b = this.bones['lowerarm' + S], c = this.bones['hand' + S];
      this.arms[S] = { a, b, c, off: false, rest: [a, b, c].map(x => ({ q: x.quaternion.clone(), s: x.scale.clone() })) };
    }
    this.restNeck = { q: this.bones.neck.quaternion.clone(), s: this.bones.neck.scale.clone(), hs: this.bones.head.scale.clone() };
    this.severed = {}; this.dead = false; this.bleeders = []; this.torn = false;
    this.bodyYaw = 0; this.look = null; this._key = '';
    this.headGroup = new THREE.Group(); this.bodyGroup = new THREE.Group();   // hats/glasses and shirts-extras
    this.shirts = {};
    if (this.kind === 'gorilla') this._cosmetics();
    this.root.updateMatrixWorld(true);
    this.setHeadVisible(!this.local);
  }

  _attach(obj, bone, sceneMatrix) { _m.copy(bone.matrixWorld).invert().multiply(sceneMatrix); _m.decompose(obj.position, obj.quaternion, obj.scale); bone.add(obj); }
  _cosmetics() {
    const M = this.M, rot = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI), one = new THREE.Vector3(1, 1, 1);
    this.faceMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.3, toneMapped: false, side: THREE.DoubleSide });
    const fg = new THREE.PlaneGeometry(0.17, 0.17, 8, 8), fp = fg.attributes.position;   // curved to follow the muzzle
    for (let i = 0; i < fp.count; i++) {
      const ys = fp.getY(i) + 0.915, x = fp.getX(i), front = 0.219 - Math.max(0, ys - 0.89) * 0.55 - Math.max(0, 0.87 - ys) * 0.8 - 3.5 * x * x;
      fp.setZ(i, -(front + 0.006 - M.meas.headCenter.z)); fp.setY(i, ys - M.meas.headCenter.y);
    }
    this.faceDecal = new THREE.Mesh(fg, this.faceMat); this.faceDecal.scale.x = -1; this.faceDecal.visible = false; this.faceDecal.renderOrder = 2; this.faceDecal.frustumCulled = false;
    this.headGroup.add(this.faceDecal);
    this._attach(this.headGroup, this.bones.head, _m2.compose(M.meas.headCenter, rot, one));
    this._attach(this.bodyGroup, this.bones.spine, _m2.compose(M.meas.torsoCenter, rot, one));
    this.shirtMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const k of ['torsoU', 'torsoL']) {
      const sm = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.shirtMat), m = this.parts[k];
      sm.position.copy(m.position); sm.quaternion.copy(m.quaternion); sm.scale.copy(m.scale); m.parent.add(sm); sm.updateMatrixWorld(true); sm.bind(this.skeleton, m.bindMatrix); sm.frustumCulled = false; sm.visible = false; this.shirts[k] = sm;
    }
  }

  setHeadVisible(v) { this.parts.head.visible = v && !this.severed.head; if (this.eyes) this.eyes.visible = this.parts.head.visible; this.headGroup.visible = v && !this.severed.head; }

  setLook(look) {
    if (this.kind !== 'gorilla') return;
    const key = JSON.stringify(look); if (key === this._key) return; this._key = key; this.look = look;
    const fur = new THREE.Color().setRGB(look.color[0], look.color[1], look.color[2], THREE.SRGBColorSpace); this.furMat.color.copy(fur);
    this.faceMat.map = faceTexture(look.face); this.faceMat.needsUpdate = true; this.faceDecal.visible = look.face !== 'smile';
    // shirt: a slightly inflated copy of the torso, coloured per face
    const shirt = look.shirt ? itemById[look.shirt] : null, fn = shirtColorFn(shirt, fur);
    for (const k of ['torsoU', 'torsoL']) {
      const sm = this.shirts[k]; sm.geometry.dispose();
      sm.visible = !!shirt && this.parts[k].visible;
      if (shirt) sm.geometry = this._shirtGeo(this.M.tris[k], (x, y, z, i) => fn(x / 0.26, (y - 0.58) / 0.2, -z / 0.2, i));
    }
    // items
    for (const g of [this.headGroup, this.bodyGroup]) for (const c of [...g.children]) { if (c === this.faceDecal) continue; c.geometry.dispose(); g.remove(c); }
    for (const slot of ['hat', 'glasses', 'extra']) {
      const id = look[slot], it = id && itemById[id]; if (!it) continue;
      const bb = new Batch(); it.build(bb); const mesh = bb.build();
      (slot === 'extra' && it.anchor === 'body' ? this.bodyGroup : this.headGroup).add(mesh);
    }
  }
  _shirtGeo(tris, colorFn) {
    const g = this.M.geo, P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = tris.length;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3);
    for (let t = 0; t < n; t += 3) {
      let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { cx += P.getX(tris[t + k]); cy += P.getY(tris[t + k]); cz += P.getZ(tris[t + k]); }
      const c = colorFn(cx / 3, cy / 3, cz / 3, t / 3);
      for (let k = 0; k < 3; k++) {
        const v = tris[t + k], o = (t + k);
        pos[o * 3] = P.getX(v) + N.getX(v) * 0.006; pos[o * 3 + 1] = P.getY(v) + N.getY(v) * 0.006; pos[o * 3 + 2] = P.getZ(v) + N.getZ(v) * 0.006;
        nor[o * 3] = N.getX(v); nor[o * 3 + 1] = N.getY(v); nor[o * 3 + 2] = N.getZ(v);
        for (let j = 0; j < 4; j++) { si[o * 4 + j] = SI.getComponent(v, j); sw[o * 4 + j] = SW.getComponent(v, j); }
        col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b;
      }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
  }

  // ------------------------------------------------------------ placing and IK
  // head: world position of the eyes, yaw: facing = -z rotated by yaw, handL/handR: world positions the hands should reach
  update(head, yaw, handL, handR, dt = 0.016) {
    this.bodyYaw = yaw; this.body.rotation.y = yaw;
    _e.copy(this.M.eyeLocal).applyAxisAngle(UP, yaw); this.body.position.copy(head).sub(_e);
    this.root.updateMatrixWorld(true);
    this.solveArm('L', handL); this.solveArm('R', handR);
  }
  // put the feet/root at pos
  updateAt(pos, yaw, handL, handR, dt) { _e.copy(this.M.eyeLocal).applyAxisAngle(UP, yaw); this.update(_d.copy(pos).add(_e), yaw, handL, handR, dt); }

  solveArm(S, target, maxStretch = 2.6) {
    const arm = this.arms[S]; if (arm.off || !target) return;
    const { a, b, c } = arm;
    a.quaternion.copy(arm.rest[0].q); a.scale.copy(arm.rest[0].s); b.quaternion.copy(arm.rest[1].q); b.scale.copy(arm.rest[1].s); c.scale.copy(arm.rest[2].s);
    a.parent.updateWorldMatrix(true, false); a.updateMatrixWorld(true);
    const pA = a.getWorldPosition(_a).clone(), pB = b.getWorldPosition(_b), pC = c.getWorldPosition(_c);
    let l1 = pA.distanceTo(pB), l2 = pB.distanceTo(pC); const reach = l1 + l2;
    const dvec = _d.copy(target).sub(pA), dist = dvec.length();
    if (dist > reach * 0.995) {
      const s = Math.min(maxStretch, dist / (reach * 0.995));
      a.scale.y = arm.rest[0].s.y * s; c.scale.y = arm.rest[2].s.y / s; a.updateMatrixWorld(true);
      b.getWorldPosition(_b); c.getWorldPosition(_c); l1 = pA.distanceTo(_b); l2 = _b.distanceTo(_c);
    }
    const dd = Math.min(dist, (l1 + l2) * 0.999) || 1e-4, dir = dvec.clone().multiplyScalar(1 / (dist || 1e-4));
    const x = (dd * dd + l1 * l1 - l2 * l2) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    // elbow points outwards, down and back
    const side = S === 'L' ? -1 : 1, sc = this.wrap.getWorldScale(_e).x;
    const pole = _e.set(side * 0.35, -0.6, 0.45).multiplyScalar(sc).applyAxisAngle(UP, this.bodyYaw).add(pA);
    const pv = pole.sub(pA); pv.addScaledVector(dir, -pv.dot(dir)); if (pv.lengthSq() < 1e-8) pv.set(0, -1, 0); pv.normalize();
    const elbow = pA.clone().addScaledVector(dir, x).addScaledVector(pv, h);
    b.getWorldPosition(_b);
    aim(a, _b.sub(pA).normalize(), _c.copy(elbow).sub(pA).normalize());
    b.getWorldPosition(_b); c.getWorldPosition(_c);
    aim(b, _c.sub(_b).normalize(), _d.copy(target).sub(_b).normalize());
  }

  // stretch the neck towards a hand that is pulling the head
  pullHead(target) {
    const { neck, head } = this.bones, r = this.restNeck;
    neck.quaternion.copy(r.q); neck.scale.copy(r.s); head.scale.copy(r.hs); neck.updateWorldMatrix(true, false); neck.updateMatrixWorld(true);
    const pN = neck.getWorldPosition(_a).clone(), pH = head.getWorldPosition(_b).clone(), l0 = pN.distanceTo(pH) || 0.1;
    const d = _c.copy(target).sub(pN), dist = d.length() || 1e-4, s = Math.min(6, Math.max(1, dist / l0));
    aim(neck, pH.sub(pN).normalize(), d.multiplyScalar(1 / dist));
    neck.scale.y = r.s.y * s; head.scale.y = r.hs.y / s; neck.updateMatrixWorld(true);
  }
  releaseHead() { const { neck, head } = this.bones, r = this.restNeck; neck.quaternion.copy(r.q); neck.scale.copy(r.s); head.scale.copy(r.hs); }

  // ------------------------------------------------------------ grabbing (Be the Monster)
  // closest rip-able part to a world point: { part, d, at } or null
  nearestPart(p, maxD = 0.4) {
    const B = this.bones, s = this.wrap.getWorldScale(_e).x; let best = null;
    const consider = (part, pts, rad) => { if (this.severed[part] || (part === 'torso' && this.torn)) return; for (const q of pts) { const d = q.distanceTo(p) - rad * s; if (d < maxD && (!best || d < best.d)) best = { part, d, at: q.clone() }; } };
    if (this.torn) return null;
    const w = n => B[n].getWorldPosition(new THREE.Vector3());
    consider('head', [w('head')], 0.14);
    for (const S of ['L', 'R']) { const b = w('lowerarm' + S), c = w('hand' + S); consider('arm' + S, [b, c, b.clone().lerp(c, 0.5), w('upperarm' + S)], 0.06); }
    consider('torso', [B.spine.localToWorld(this.M.meas.torsoLocal ? this.M.meas.torsoLocal.clone() : new THREE.Vector3())], 0.26);
    return best;
  }
  // where the part attaches to the body (for measuring pull distance)
  cutPoint(part) {
    const B = this.bones;
    if (part === 'armL' || part === 'armR') return B['upperarm' + part.slice(3)].getWorldPosition(new THREE.Vector3());
    if (part === 'head') return B.neck.getWorldPosition(new THREE.Vector3());
    return B.spine.localToWorld(this.M.meas.torsoLocal.clone());
  }

  // ------------------------------------------------------------ gore
  _bake(meshes) {
    const lists = [], cen = new THREE.Vector3(); let total = 0;
    for (const m of meshes) {
      if (!m) continue; m.updateWorldMatrix(true, false);
      const g = m.geometry, P = g.attributes.position, idx = g.index ? g.index.array : null, remap = new Int32Array(P.count).fill(-1), used = [];
      if (idx) for (let i = 0; i < idx.length; i++) { if (remap[idx[i]] < 0) { remap[idx[i]] = used.length; used.push(idx[i]); } } else for (let i = 0; i < P.count; i++) { remap[i] = i; used.push(i); }
      const pos = new Float32Array(used.length * 3), v = new THREE.Vector3();
      used.forEach((u, k) => { m.getVertexPosition(u, v).applyMatrix4(m.matrixWorld); pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; cen.add(v); });
      total += used.length; lists.push({ m, g, used, remap, pos, idx });
    }
    cen.multiplyScalar(1 / Math.max(1, total));
    const piece = new THREE.Group(); piece.position.copy(cen); let rad = 0.05;
    for (const L of lists) {
      for (let k = 0; k < L.used.length; k++) { L.pos[k * 3] -= cen.x; L.pos[k * 3 + 1] -= cen.y; L.pos[k * 3 + 2] -= cen.z; rad = Math.max(rad, Math.hypot(L.pos[k * 3], L.pos[k * 3 + 1], L.pos[k * 3 + 2])); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(L.pos, 3));
      if (L.g.attributes.uv) { const uv = new Float32Array(L.used.length * 2); L.used.forEach((u, k) => { uv[k * 2] = L.g.attributes.uv.getX(u); uv[k * 2 + 1] = L.g.attributes.uv.getY(u); }); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
      if (L.g.attributes.color) { const cl = new Float32Array(L.used.length * 3); L.used.forEach((u, k) => { cl[k * 3] = L.g.attributes.color.getX(u); cl[k * 3 + 1] = L.g.attributes.color.getY(u); cl[k * 3 + 2] = L.g.attributes.color.getZ(u); }); g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); }
      if (L.idx) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(L.idx, i => L.remap[i]), 1));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, L.m.material); mesh.userData.ownGeo = true; piece.add(mesh);
    }
    piece.userData.radius = Math.min(0.5, rad * 0.7);
    return piece;
  }
  _cap(rx, rz, dir, at, parent, build) {
    const cap = build ? build() : capMesh(rx, rz);
    if (Math.abs(dir.y) > 0.99 && build) { const q = this.wrap.getWorldQuaternion(new THREE.Quaternion()); if (dir.y < 0) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI)); cap.quaternion.copy(q); }
    else cap.quaternion.setFromUnitVectors(UP, dir);
    cap.position.copy(at); parent.updateWorldMatrix(true, false); parent.attach(cap); return cap;
  }
  _hide(...names) { for (const n of names) { if (this.parts[n]) this.parts[n].visible = false; if (this.shirts[n]) this.shirts[n].visible = false; } }

  // returns { pieces: [Group], at: Vector3, dir: Vector3 } or null
  rip(part) {
    if (this.severed[part] || this.torn) return null;
    const B = this.bones, s = this.wrap.getWorldScale(_e).x, M = this.M.meas; this.root.updateMatrixWorld(true);
    if (part === 'armL' || part === 'armR') {
      const S = part.slice(3), a = B['upperarm' + S], at = a.getWorldPosition(new THREE.Vector3()), dir = B['lowerarm' + S].getWorldPosition(new THREE.Vector3()).sub(at).normalize();
      const piece = this._bake([this.parts[part]]); this._hide(part); this.severed[part] = true; this.arms[S].off = true;
      const r = (M[part] || 0.06) * s, stump = this._cap(r, r, dir, at, a.parent);
      this._cap(r, r, dir.clone().negate(), at, piece); this.bleeders.push({ obj: stump, t: 9, rate: 0.07 });
      return { pieces: [piece], at, dir };
    }
    if (part === 'head') {
      const n = B.neck, at = n.getWorldPosition(new THREE.Vector3()), dir = B.head.getWorldPosition(new THREE.Vector3()).sub(at).normalize();
      this.releaseHead();
      const piece = this._bake([this.parts.head, this.eyes]); piece.attach(this.headGroup);
      this._hide('head'); if (this.eyes) this.eyes.visible = false; this.severed.head = true; this.dead = true;
      const r = (M.head || 0.07) * s, stump = this._cap(r, r, dir, at, n.parent);
      const st = spineChain(3, 0.045 * s, 0.02 * s); st.quaternion.setFromUnitVectors(UP, dir); st.position.copy(at); n.parent.attach(st);
      const cap = this._cap(r, r, dir.clone().negate(), at, piece);
      const spine = spineChain(9, 0.05 * s, 0.022 * s); spine.quaternion.setFromUnitVectors(UP, dir.clone().negate()); spine.position.copy(at); piece.attach(spine);
      this.bleeders.push({ obj: stump, t: 12, rate: 0.05 });
      return { pieces: [piece], at, dir };
    }
    if (part === 'torso') {
      const at = B.spine.localToWorld(M.torsoLocal.clone()), dir = B.head.getWorldPosition(new THREE.Vector3()).sub(B.root.getWorldPosition(new THREE.Vector3())).normalize();
      const up = [this.parts.torsoU, this.shirts.torsoU], low = [this.parts.torsoL, this.shirts.torsoL];
      for (const S of ['armL', 'armR']) if (!this.severed[S]) up.push(this.parts[S]);
      if (!this.severed.head) { up.push(this.parts.head, this.eyes); }
      const upper = this._bake(up.filter(m => m && m.visible)), lower = this._bake(low.filter(m => m && m.visible));
      if (!this.severed.head) upper.attach(this.headGroup); upper.attach(this.bodyGroup);
      this._cap(M.torso.rx * s, M.torso.rz * s, dir.clone().negate(), at, upper, () => torsoCap(M.torso.rx * s, M.torso.rz * s, 'up'));
      this._cap(M.torso.rx * s, M.torso.rz * s, dir, at, lower, () => torsoCap(M.torso.rx * s, M.torso.rz * s, 'down'));
      this._hide('head', 'armL', 'armR', 'torsoU', 'torsoL'); if (this.eyes) this.eyes.visible = false;
      this.torn = this.dead = true; this.severed.head = this.severed.armL = this.severed.armR = true;
      return { pieces: [upper, lower], at, dir };
    }
    return null;
  }

  // drips from the stumps (call every frame with the blood system)
  bleed(dt, blood) {
    for (let i = this.bleeders.length - 1; i >= 0; i--) {
      const b = this.bleeders[i]; b.t -= dt; if (b.t <= 0) { this.bleeders.splice(i, 1); continue; }
      b._n = (b._n || 0) - dt; if (b._n < 0) { b._n = b.rate * (0.6 + Math.random() * 0.8); b.obj.getWorldPosition(_a); blood.drip(_a, 0.8 + Math.min(1, b.t / 6)); }
    }
  }

  dispose() {
    for (const k in this.shirts) this.shirts[k].geometry.dispose();
    this.furMat.dispose(); this.faceMat?.dispose(); this.shirtMat?.dispose(); this.eyes?.material.dispose();
    for (const c of this.headGroup.children.concat(this.bodyGroup.children)) if (c !== this.faceDecal && c.geometry) c.geometry.dispose();
  }
}

// a bust for shop podiums: head + torso wearing the look, standing on its own base (y = 0 is the bottom of the chest)
export function makeBust(look, scale = 1.6) {
  const a = new Avatar({ kind: 'gorilla' });
  a.setLook(look); a.parts.armL.visible = a.parts.armR.visible = false; a.arms.L.off = a.arms.R.off = true;
  a.body.position.y = -0.42; a.body.rotation.y = 0.5; a.body.updateMatrixWorld(true);
  a.root.scale.setScalar(scale);
  return a;
}

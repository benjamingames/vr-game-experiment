// One poseable figure: loads packed geometry, keeps joint angles, and solves "put this point there".
import * as THREE from 'three';
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qi = new THREE.Quaternion();
const RAD = Math.PI / 180, clamp = THREE.MathUtils.clamp;
const LABEL = { waist: 'Waist', neck: 'Head', jaw: 'Jaw', mask: 'Mask', shoulder: 'Upper arm', elbow: 'Forearm', wrist: 'Hand', hip: 'Thigh', knee: 'Shin', ankle: 'Foot' };
const HINGE_ONLY = new Set(['jaw', 'mask']);

export async function loadFigures(url, onProgress) {
  const defs = await (await fetch(url + 'figures.json')).json();
  let done = 0;
  return Promise.all(defs.map(async d => {
    const r = await fetch(url + d.id + '.bin');
    if (!r.ok) throw new Error('Could not load ' + d.title);
    const f = new Figure(d, await r.arrayBuffer());
    onProgress(++done / defs.length);
    return f;
  }));
}

export class Figure {
  constructor(def, buf) {
    this.def = def; this.id = def.id; this.title = def.title;
    this.group = new THREE.Group();          // where the figure stands
    this.scale = 1; this.free = false; this.pieces = [];
    const { verts, lo, hi, q } = def, cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
    const dv = new DataView(buf), STRIDE = 10;
    const pal = def.palette.map(c => new THREE.Color(c));
    // file is mm, Z up, front toward -Y; the scene is metres, Y up, front toward +Z
    const P = p => new THREE.Vector3((p[0] - cx) / 1000, (p[2] - lo[2]) / 1000, -(p[1] - cy) / 1000);
    const idx = new Uint32Array(buf, Math.ceil(verts * STRIDE / 4) * 4);
    this.height = (hi[2] - lo[2]) / 1000; this.width = (hi[0] - lo[0]) / 1000;
    def.pieces.forEach((d, i) => {
      const at = d.at ? P(d.at) : new THREE.Vector3(), map = new Map(), src = [];
      const index = new Uint32Array(d.count);
      for (let k = 0; k < d.count; k++) {
        const s = idx[d.start + k]; let n = map.get(s);
        if (n === undefined) { n = src.length; map.set(s, n); src.push(s); }
        index[k] = n;
      }
      const pos = new Float32Array(src.length * 3), nor = new Int8Array(src.length * 4), col = new Uint8Array(src.length * 4);
      src.forEach((s, n) => {
        const o = s * STRIDE, x = dv.getUint16(o, true) * q + lo[0], y = dv.getUint16(o + 2, true) * q + lo[1], z = dv.getUint16(o + 4, true) * q + lo[2];
        pos[n * 3] = (x - cx) / 1000 - at.x; pos[n * 3 + 1] = (z - lo[2]) / 1000 - at.y; pos[n * 3 + 2] = -(y - cy) / 1000 - at.z;
        const c = pal[dv.getUint8(o + 6)];
        col[n * 4] = Math.round(c.r * 255); col[n * 4 + 1] = Math.round(c.g * 255); col[n * 4 + 2] = Math.round(c.b * 255); col[n * 4 + 3] = 255;
        nor[n * 4] = dv.getInt8(o + 7); nor[n * 4 + 1] = dv.getInt8(o + 9); nor[n * 4 + 2] = -dv.getInt8(o + 8);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
      g.setIndex(new THREE.BufferAttribute(src.length < 65536 ? new Uint16Array(index) : index, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: 0, emissive: 0x2b9cc4, emissiveIntensity: 0 });
      const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true;
      const kind = d.joint ? d.joint.split('_')[0] : 'hips', step = Math.max(1, Math.floor(src.length / 220)), pts = [];
      for (let n = 0; n < src.length; n += step) pts.push(new THREE.Vector3(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]));
      // outermost points in 160 directions: a snug, light hull for the physics, touching exactly where the piece does
      const hull = [], seen = new Set();
      for (let k = 0; k < 160; k++) { const y = 1 - 2 * (k + .5) / 160, r = Math.sqrt(1 - y * y), t = k * 2.399963, dx = Math.cos(t) * r, dz = Math.sin(t) * r; let bi = 0, bv = -Infinity; for (let n = 0; n < src.length; n++) { const v = pos[n * 3] * dx + pos[n * 3 + 1] * y + pos[n * 3 + 2] * dz; if (v > bv) { bv = v; bi = n; } } if (!seen.has(bi)) { seen.add(bi); hull.push(new THREE.Vector3(pos[bi * 3], pos[bi * 3 + 1], pos[bi * 3 + 2])); } }
      // true volume and balance point of the piece, summed over its triangles
      let vol = 0; const com = new THREE.Vector3();
      for (let k = 0; k < index.length; k += 3) { v1.fromArray(pos, index[k] * 3); v2.fromArray(pos, index[k + 1] * 3); v3.fromArray(pos, index[k + 2] * 3); const t = v1.dot(v4.crossVectors(v2, v3)) / 6; vol += t; com.addScaledVector(v1.add(v2).add(v3), t / 4); }
      com.divideScalar(vol || 1);
      const a = d.axis && new THREE.Vector3(d.axis[0], d.axis[2], -d.axis[1]).normalize();
      const piece = { i, fig: this, node: mesh, kind, at, pts, hull, vol, com, parent: d.parent, joint: d.joint, label: d.joint ? LABEL[kind] : 'Hips', hinge: d.type === 'revolute', axis: a, min: (d.min || 0) * RAD, max: (d.max || 0) * RAD, angle: 0, rot: new THREE.Quaternion() };
      // a grab right on the pivot has no leverage, so move the held point a little way out along the limb
      piece.lever = l => { if (!a) return l; const off = l.clone().addScaledVector(a, -l.dot(a)); if (off.length() > .012) return l; const out = g.boundingSphere.center.clone(); out.addScaledVector(a, -out.dot(a)); return out.length() > .002 ? l.add(out.setLength(.022)) : l; };
      mesh.userData.piece = piece; this.pieces.push(piece);
      if (d.parent < 0) this.group.add(mesh);
      else { const p = this.pieces[d.parent]; mesh.position.copy(at).sub(p.at); p.node.add(mesh); }
    });
  }
  setScale(s) { this.scale = s; this.group.scale.setScalar(s); }
  isHinge(p) { return p.hinge && (!this.free || HINGE_ONLY.has(p.kind)); }
  apply(p) { if (this.isHinge(p)) p.rot.setFromAxisAngle(p.axis, p.angle); p.node.quaternion.copy(p.rot); }
  reset() { for (const p of this.pieces) { p.angle = 0; p.rot.identity(); p.node.quaternion.identity(); } }
  setFree(on) {
    this.free = on;
    if (!on) for (const p of this.pieces) if (p.joint) {      // back to the printed joints: keep what fits
      if (p.hinge) { p.angle = clamp(twist(p.rot, p.axis), p.min, p.max); this.apply(p); } else { this.limit(p); this.apply(p); }
    }
  }
  limit(p) {
    const max = this.free ? (p.kind === 'waist' || p.kind === 'neck' ? 70 : 130) * RAD : p.max;
    if (p.rot.w < 0) p.rot.set(-p.rot.x, -p.rot.y, -p.rot.z, -p.rot.w);
    const a = 2 * Math.acos(Math.min(1, p.rot.w));
    if (a > max) p.rot.copy(qi.identity().slerp(p.rot, max / a));
  }
  chain(p) {      // the joints a pull should move: a hand pulls the whole arm, but not the waist
    const c = [p]; let k = p;
    while (k.parent >= 0 && !HINGE_ONLY.has(k.kind)) { k = this.pieces[k.parent]; if (!k.joint || k.kind === 'waist' || k.kind === 'neck') break; c.push(k); }
    return c;
  }
  // Turn the joints so that `local` (a point on piece p) goes to `target` in the world. `dq` is how far the hand turned.
  pull(p, local, target, dq) {
    const c = this.chain(p);
    this.group.updateWorldMatrix(true, true);
    for (let n = 0; n < 10; n++) for (const k of c) {
      const par = k.node.parent; par.getWorldQuaternion(q1).invert();
      const J = k.node.getWorldPosition(v1), E = p.node.localToWorld(v2.copy(local)).sub(J).applyQuaternion(q1), T = v3.copy(target).sub(J).applyQuaternion(q1);
      if (this.isHinge(k)) {
        const e = E.addScaledVector(k.axis, -E.dot(k.axis)), t = T.addScaledVector(k.axis, -T.dot(k.axis));
        if (e.length() > .006 * this.scale && t.length() > .004 * this.scale) {
          k.angle = clamp(k.angle + Math.atan2(v4.crossVectors(e, t).dot(k.axis), e.dot(t)), k.min, k.max);
        } else if (dq && n === 0 && k === p) {               // held on the axis: follow the twist of the hand
          k.angle = clamp(k.angle + twist(q2.copy(q1).multiply(dq).multiply(q1.invert()), k.axis), k.min, k.max);
        }
      } else if (E.lengthSq() > 1e-8 && T.lengthSq() > 1e-8) {
        q2.setFromUnitVectors(E.normalize(), T.normalize()); k.rot.premultiply(q2);
        if (dq && n === 0 && k === p) { const u = v4.copy(T); q2.copy(q1).multiply(dq).multiply(q1.invert()); k.rot.premultiply(q2.setFromAxisAngle(u, twist(q2, u))); }
        this.limit(k);
      }
      this.apply(k); k.node.updateWorldMatrix(false, true);
    }
  }
  // nearest piece to a point in the world, for hands and controllers
  nearest(w, reach) {
    let best = null, bd = reach;
    for (const p of this.pieces) {
      const l = p.node.worldToLocal(v1.copy(w)), s = p.node.geometry.boundingSphere;
      if ((l.distanceTo(s.center) - s.radius) * this.scale > bd) continue;
      const b = p.node.geometry.boundingBox;
      for (const q of p.pts) { const d = q.distanceTo(l) * this.scale; if (d < bd) { bd = d; best = p; } }
      if (b.containsPoint(l) && bd > .012) { bd = .012; best = p; }
    }
    return best && { piece: best, dist: bd };
  }
  lowest() {
    let y = Infinity; this.group.updateWorldMatrix(true, true);
    for (const p of this.pieces) for (const q of p.hull) y = Math.min(y, v1.copy(q).applyMatrix4(p.node.matrixWorld).y);
    return y;
  }
  save() { return { f: this.free, p: this.pieces.map(p => p.joint ? (this.isHinge(p) ? +p.angle.toFixed(4) : p.rot.toArray().map(x => +x.toFixed(4))) : 0) }; }
  restore(s) {
    this.free = !!s.f;
    this.pieces.forEach((p, i) => { const x = s.p[i]; if (!p.joint) return;
      if (Array.isArray(x)) { if (!this.isHinge(p) && x.every(Number.isFinite)) { p.rot.fromArray(x).normalize(); this.limit(p); } } else if (Number.isFinite(x)) p.angle = clamp(x, p.min, p.max);
      this.apply(p); });
  }
}
function twist(q, axis) { let a = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; }

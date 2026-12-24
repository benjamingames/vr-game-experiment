// One poseable figure: loads packed geometry, keeps joint angles, and solves "put this point there".
import * as THREE from 'three';
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qi = new THREE.Quaternion();
const M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
const RAD = Math.PI / 180, clamp = THREE.MathUtils.clamp;
const LABEL = { waist: 'Waist', neck: 'Head', jaw: 'Jaw', mask: 'Mask', shoulder: 'Upper arm', elbow: 'Forearm', wrist: 'Hand', hip: 'Thigh', knee: 'Shin', ankle: 'Foot' };
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const HINGE_ONLY = new Set(['jaw', 'mask']);

const VER = new URL(import.meta.url).search;   // same build number as this file
export async function loadFigures(url, onProgress) {
  const [defs, solid] = await Promise.all([fetch(url + 'figures.json' + VER).then(r => r.json()), fetch(url + 'solid.bin' + VER).then(r => { if (!r.ok) throw new Error('Could not load the figures'); return r.arrayBuffer(); })]);
  let done = 0;
  return Promise.all(defs.map(async d => {
    const r = await fetch(url + d.id + '.bin' + VER);
    if (!r.ok) throw new Error('Could not load ' + d.title);
    const f = new Figure(d, await r.arrayBuffer(), solid);
    onProgress(++done / defs.length);
    return f;
  }));
}

export class Figure {
  constructor(def, buf, solid) {
    this.def = def; this.id = def.id; this.title = def.title;
    this.group = new THREE.Group();          // where the figure stands
    this.scale = 1; this.fit = 1; this.free = false; this.pieces = [];
    const { verts, lo, hi, q } = def, cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
    const dv = new DataView(buf), STRIDE = 10;
    const pal = def.palette.map(c => new THREE.Color(c)), ball = def.palette.indexOf('#5898DD');
    // file is mm, Z up, front toward -Y; the scene is metres, Y up, front toward +Z
    const P = p => new THREE.Vector3((p[0] - cx) / 1000, (p[2] - lo[2]) / 1000, -(p[1] - cy) / 1000);
    const idx = new Uint32Array(buf, Math.ceil(verts * STRIDE / 4) * 4);
    this.height = (hi[2] - lo[2]) / 1000; this.width = def.width || (hi[0] - lo[0]) / 1000;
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
      const kind = d.joint ? d.joint.split('_')[0] : 'hips', step = Math.max(1, Math.floor(src.length / 220)), pts = [], skin = [], cols = src.map(x => dv.getUint8(x * STRIDE + 6)), solidN = cols.filter(c => c !== ball).length, every = Math.max(1, solidN / 260);
      for (let n = 0, k = 0, next = 0; n < src.length; n++) if (cols[n] !== ball) { if (k >= next) { skin.push(new THREE.Vector3(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2])); next += every; } k++; }      // surface points, without the joint balls
      for (let n = 0; n < src.length; n += step) pts.push(new THREE.Vector3(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]));
      // outermost points in 160 directions: a snug, light hull for the physics, touching exactly where the piece does
      const hull = [], seen = new Set();
      for (let k = 0; k < 160; k++) { const y = 1 - 2 * (k + .5) / 160, r = Math.sqrt(1 - y * y), t = k * 2.399963, dx = Math.cos(t) * r, dz = Math.sin(t) * r; let bi = 0, bv = -Infinity; for (let n = 0; n < src.length; n++) { if (def.bare && cols[n] === ball) continue; const v = pos[n * 3] * dx + pos[n * 3 + 1] * y + pos[n * 3 + 2] * dz; if (v > bv) { bv = v; bi = n; } } if (!seen.has(bi)) { seen.add(bi); hull.push(new THREE.Vector3(pos[bi * 3], pos[bi * 3 + 1], pos[bi * 3 + 2])); } }
      // true volume and balance point of the piece, summed over its triangles
      let vol = 0; const com = new THREE.Vector3();
      for (let k = 0; k < index.length; k += 3) { v1.fromArray(pos, index[k] * 3); v2.fromArray(pos, index[k + 1] * 3); v3.fromArray(pos, index[k + 2] * 3); const t = v1.dot(v4.crossVectors(v2, v3)) / 6; vol += t; com.addScaledVector(v1.add(v2).add(v3), t / 4); }
      com.divideScalar(vol || 1);
      const a = d.axis && new THREE.Vector3(d.axis[0], d.axis[2], -d.axis[1]).normalize();
      const piece = { i, fig: this, node: mesh, kind, at, pts, hull, vol, com, skin, sdf: d.sdf && { g: new Int8Array(solid, d.sdf.o, d.sdf.d[0] * d.sdf.d[1] * d.sdf.d[2]), d: d.sdf.d, c: d.sdf.c, m: [d.sdf.m[0] - cx - at.x * 1000, d.sdf.m[1] - cy + at.z * 1000, d.sdf.m[2] - lo[2] - at.y * 1000] }, parent: d.parent, joint: d.joint, label: d.label || (d.joint ? LABEL[kind] : 'Hips'), hinge: d.type === 'revolute', round: !!d.spin,
        // swivel: a ball whose stem sits in a slot, so the arm folds out to the front and spins all the way round
        swivel: d.type === 'swivel' && { side: d.side, fold: d.fold * RAD, f: 0, s: 0 }, rest: d.rest, axis: a, min: (d.min || 0) * RAD, max: (d.max || 0) * RAD, angle: 0, rot: new THREE.Quaternion() };
      // a grab right on the pivot has no leverage, so move the held point a little way out along the limb
      piece.lever = l => { if (piece.swivel) return l.length() > .014 ? l : g.boundingSphere.center.clone(); if (!a) return l; const off = l.clone().addScaledVector(a, -l.dot(a)); if (off.length() > .012) return l; const out = g.boundingSphere.center.clone(); out.addScaledVector(a, -out.dot(a)); return out.length() > .002 ? l.add(out.setLength(.022)) : l; };
      mesh.userData.piece = piece; this.pieces.push(piece);
      if (d.parent < 0) this.group.add(mesh);
      else { const p = this.pieces[d.parent]; mesh.position.copy(at).sub(p.at); p.node.add(mesh); }
    });
    this.prepare();
  }
  // ---- solid parts: a joint stops where one piece would push into another
  // how far (mm) piece a's surface is inside piece b, both in the figure's own frame
  depth(a, b, limit) {
    const S = b.sdf, bs = b.node.geometry.boundingSphere, as = a.node.geometry.boundingSphere; M1.copy(b.fm).invert().multiply(a.fm);
    if (!S || v1.copy(as.center).applyMatrix4(M1).distanceTo(bs.center) > as.radius + bs.radius) return 0;
    const near = a.parent === b.i ? a.at : b.parent === a.i ? b.at : null, [X, Y, Z] = S.d; let worst = 0;
    for (const p of a.skin) {
      v1.copy(p).applyMatrix4(M1); if (near && v1.distanceTo(v2.copy(near).sub(b.at)) < .0105) continue;      // the joint itself is meant to touch
      const x = (v1.x * 1000 - S.m[0]) / S.c, y = (-v1.z * 1000 - S.m[1]) / S.c, z = (v1.y * 1000 - S.m[2]) / S.c, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); if (i < 0 || j < 0 || k < 0 || i >= X - 1 || j >= Y - 1 || k >= Z - 1) continue;
      const o = (i * Y + j) * Z + k, u = x - i, v = y - j, w = z - k, g = S.g, L = (a, b, t) => a + (b - a) * t;
      const d = L(L(L(g[o], g[o + 1], w), L(g[o + Z], g[o + Z + 1], w), v), L(L(g[o + Y * Z], g[o + Y * Z + 1], w), L(g[o + Y * Z + Z], g[o + Y * Z + Z + 1], w), v), u) / 10;
      if (-d > worst) { worst = -d; if (worst > limit) break; }
    }
    return worst;
  }
  frames(from) { for (const p of this.pieces) if (!from || p === from || p.up.has(from.i)) { M2.compose(p.node.position, p.rot, ONE); if (p.parent < 0) p.fm.identity(); else p.fm.multiplyMatrices(this.pieces[p.parent].fm, M2); } }
  prepare() {      // what already touches in the standing pose is allowed; anything deeper is not
    for (const p of this.pieces) { p.fm = new THREE.Matrix4(); p.up = new Set(); for (let k = p.parent; k >= 0; k = this.pieces[k].parent) p.up.add(k); }
    this.frames(); this.allow = {}; for (const a of this.pieces) for (const b of this.pieces) if (a !== b) this.allow[a.i * 100 + b.i] = this.depth(a, b, 99) + (a.parent === b.i || b.parent === a.i ? 2.2 : 1);
  }
  overlap(k) {     // worst extra overlap between what joint k carries and everything else
    let w = 0; for (const a of this.pieces) { if (a !== k && !a.up.has(k.i)) continue; for (const b of this.pieces) { if (b === k || b.up.has(k.i)) continue; const kin = a.parent === b.i; if (kin && this.isHinge(a)) continue; const A = this.allow[a.i * 100 + b.i], B = this.allow[b.i * 100 + a.i]; w = Math.max(w, this.depth(a, b, A + 6) - A, this.depth(b, a, B + 6) - B); } } return w;
  }
  worst() { this.frames(); let w = 0; for (const p of this.pieces) if (p.joint) w = Math.max(w, this.overlap(p)); return w; }
  // go from the old pose toward the new one, joint by joint, stopping at contact
  stopAtContact(joints, old) {
    const want = joints.map(k => ({ a: k.angle, q: k.rot.clone(), f: k.swivel && k.swivel.f, s: k.swivel && k.swivel.s })), set = (k, i, t) => { if (this.isHinge(k)) { k.angle = old[i].a + (want[i].a - old[i].a) * t; k.rot.setFromAxisAngle(k.axis, k.angle); } else if (this.isSwivel(k)) this.setSwivel(k, old[i].f + (want[i].f - old[i].f) * t, old[i].s + short(want[i].s - old[i].s) * t); else k.rot.copy(old[i].q).slerp(want[i].q, t); this.frames(k); };
    joints.forEach((k, i) => set(k, i, 0)); this.frames();
    for (let i = joints.length - 1; i >= 0; i--) { const k = joints[i], start = Math.max(.02, this.overlap(k) + .02), turn = this.isHinge(k) ? Math.abs(want[i].a - old[i].a) : this.isSwivel(k) ? Math.max(Math.abs(want[i].f - old[i].f), Math.abs(short(want[i].s - old[i].s))) : old[i].q.angleTo(want[i].q); if (turn < 1e-5) continue;
      const n = Math.max(1, Math.ceil(turn / .14)); let ok = 0; for (let s = 1; s <= n; s++) { set(k, i, s / n); if (this.overlap(k) > start) { let lo = (s - 1) / n, hi = s / n; for (let b = 0; b < 4; b++) { const m = (lo + hi) / 2; set(k, i, m); if (this.overlap(k) > start) hi = m; else lo = m; } ok = lo; break; } ok = s / n; } set(k, i, ok); }
    joints.forEach(k => this.apply(k));
  }
  setScale(s) { this.scale = s * this.fit; this.group.scale.setScalar(this.scale); }      // fit: evens out the heights, in the game only
  isSwivel(p) { return !!p.swivel && !this.free; }
  setSwivel(p, f, s) { const w = p.swivel; w.f = f; w.s = Math.atan2(Math.sin(s), Math.cos(s)); p.rot.setFromAxisAngle(X, w.s).multiply(qi.setFromAxisAngle(Y, w.side * f)); }
  isHinge(p) { return p.hinge && (!this.free || HINGE_ONLY.has(p.kind)); }
  apply(p) { if (this.isHinge(p)) p.rot.setFromAxisAngle(p.axis, p.angle); p.node.quaternion.copy(p.rot); }
  reset() { for (const p of this.pieces) { p.angle = 0; p.rot.identity(); if (p.swivel) this.setSwivel(p, p.rest[0] * RAD, p.rest[1] * RAD); p.node.quaternion.copy(p.rot); } }
  setFree(on) {
    this.free = on;
    if (!on) for (const p of this.pieces) if (p.joint) {      // back to the printed joints: keep what fits
      if (p.hinge) { p.angle = turned(p, twist(p.rot, p.axis)); this.apply(p); } else { this.limit(p); this.apply(p); }
    }
  }
  limit(p) {
    if (this.isSwivel(p)) {        // nearest pose the slot allows: which way the arm points sets both the fold and the spin
      const w = p.swivel, d = v4.set(-w.side, 0, 0).applyQuaternion(p.rot), side = Math.hypot(d.y, d.z), f = Math.min(w.fold, Math.atan2(side, -w.side * d.x));
      this.setSwivel(p, f, side > .06 ? Math.atan2(-d.y, d.z) : twist(p.rot, X)); return;
    }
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
    const c = this.chain(p), old = c.map(k => ({ a: k.angle, q: k.rot.clone(), f: k.swivel && k.swivel.f, s: k.swivel && k.swivel.s })); let more = false;
    this.group.updateWorldMatrix(true, true);
    for (let n = 0; n < 10; n++) for (const k of c) {
      const par = k.node.parent; par.getWorldQuaternion(q1).invert();
      const J = k.node.getWorldPosition(v1), E = p.node.localToWorld(v2.copy(local)).sub(J).applyQuaternion(q1), T = v3.copy(target).sub(J).applyQuaternion(q1);
      if (this.isHinge(k)) {
        const e = E.addScaledVector(k.axis, -E.dot(k.axis)), t = T.addScaledVector(k.axis, -T.dot(k.axis));
        if (e.length() > .006 * this.scale && t.length() > .004 * this.scale) {
          k.angle = turned(k, k.angle + Math.atan2(v4.crossVectors(e, t).dot(k.axis), e.dot(t)));
        } else if (dq && n === 0 && k === p) {               // held on the axis: follow the twist of the hand
          k.angle = turned(k, k.angle + twist(q2.copy(q1).multiply(dq).multiply(q1.invert()), k.axis));
        }
      } else if (E.lengthSq() > 1e-8 && T.lengthSq() > 1e-8) {
        q2.setFromUnitVectors(E.normalize(), T.normalize()); k.rot.premultiply(q2);
        if (dq && n === 0 && k === p) { const u = v4.copy(T); q2.copy(q1).multiply(dq).multiply(q1.invert()); k.rot.premultiply(q2.setFromAxisAngle(u, twist(q2, u))); }
        this.limit(k);
      }
      this.apply(k); k.node.updateWorldMatrix(false, true);
    }
    c.forEach((k, i) => { if (!this.isSwivel(k)) return; const d = short(k.swivel.s - old[i].s), most = .3; if (Math.abs(d) > most) { this.setSwivel(k, k.swivel.f, old[i].s + Math.sign(d) * most); this.apply(k); more = true; } });      // spin over a few frames instead of flipping
    this.stopAtContact(c, old); this.group.updateWorldMatrix(true, true); return more;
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
      if (Array.isArray(x)) { if (!this.isHinge(p) && x.every(Number.isFinite)) { p.rot.fromArray(x).normalize(); this.limit(p); } } else if (Number.isFinite(x)) p.angle = turned(p, x);
      this.apply(p); });
  }
}
const turned = (k, a) => k.round ? a : clamp(a, k.min, k.max);      // a round neck keeps turning
const short = a => Math.atan2(Math.sin(a), Math.cos(a));
function twist(q, axis) { let a = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; }

// Animatronic loader. Splits a GLB into rigid pieces (connected islands of triangles), each riding
// one bone. Skinned models use their own skeleton; static models get a simple skeleton built from
// the joint list in their definition. Attached pieces are merged per bone for rendering; a piece
// pulled off becomes its own mesh. Definitions can also cut "hinged" parts (a mask, a chest panel)
// out of the shell so they swing open.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _s = new THREE.Sphere();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();

function islands(geo) {
  const pos = geo.attributes.position, idx = geo.index.array, n = pos.count;
  const map = new Map(), weld = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const key = Math.round(pos.getX(i) * 2000) + ',' + Math.round(pos.getY(i) * 2000) + ',' + Math.round(pos.getZ(i) * 2000);
    let w = map.get(key); if (w === undefined) { w = map.size; map.set(key, w); } weld[i] = w;
  }
  const par = new Int32Array(map.size); for (let i = 0; i < par.length; i++) par[i] = i;
  const find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t < idx.length; t += 3) {
    const a = find(weld[idx[t]]), b = find(weld[idx[t + 1]]); if (a !== b) par[a] = b;
    const c = find(weld[idx[t + 2]]), d = find(b); if (c !== d) par[c] = d;
  }
  const tri = new Int32Array(idx.length / 3), ids = new Map();
  for (let t = 0; t < tri.length; t++) { const r = find(weld[idx[t * 3]]); let id = ids.get(r); if (id === undefined) { id = ids.size; ids.set(r, id); } tri[t] = id; }
  const lists = Array.from({ length: ids.size }, () => []);
  for (let t = 0; t < tri.length; t++) lists[tri[t]].push(t);
  return lists;
}

// Build a compact geometry from a list of triangle indices of `geo` (attrs: position, normal, uv).
function subGeo(geo, tris) {
  const A = geo.attributes, idx = geo.index.array, remap = new Map(), verts = [], ni = new Uint32Array(tris.length * 3);
  tris.forEach((t, k) => { for (let j = 0; j < 3; j++) { const v = idx[t * 3 + j]; let m = remap.get(v); if (m === undefined) { m = verts.length; remap.set(v, m); verts.push(v); } ni[k * 3 + j] = m; } });
  const copy = (a, sz) => { const arr = new Float32Array(verts.length * sz); verts.forEach((v, i) => { for (let k = 0; k < sz; k++) arr[i * sz + k] = comp(a, v, k); }); return new THREE.BufferAttribute(arr, sz); };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', copy(A.position, 3));
  g.setAttribute('normal', A.normal ? copy(A.normal, 3) : copy(A.position, 3));
  g.setAttribute('uv', A.uv ? copy(A.uv, 2) : new THREE.BufferAttribute(new Float32Array(verts.length * 2), 2));
  g.setIndex(new THREE.BufferAttribute(ni, 1));
  if (!A.normal) g.computeVertexNormals();
  g.computeBoundingBox(); g.computeBoundingSphere();
  const step = Math.max(1, Math.floor(verts.length / 40)), samp = [];
  for (let i = 0; i < verts.length; i += step) samp.push(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
  return { geo: g, verts, samples: new Float32Array(samp) };
}

// Rest-pose positions/normals of a skinned mesh (mesh-local), as the skeleton displays them.
function bakeSkin(mesh) {
  const src = mesh.geometry, A = src.attributes, n0 = A.position.count, g = new THREE.BufferGeometry();
  const pos = new Float32Array(n0 * 3), nor = new Float32Array(n0 * 3);
  src.computeBoundingBox(); const eps = src.boundingBox.getSize(new THREE.Vector3()).length() * 1e-4 || 1e-4;
  const v = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < n0; i++) {
    o.set(A.position.getX(i), A.position.getY(i), A.position.getZ(i)); v.copy(o); mesh.applyBoneTransform(i, v); pos.set([v.x, v.y, v.z], i * 3);
    if (A.normal) { n.set(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)); t.copy(o).addScaledVector(n, eps); mesh.applyBoneTransform(i, t); t.sub(v).normalize(); nor.set([t.x, t.y, t.z], i * 3); }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (A.uv) { const uv = new Float32Array(n0 * 2); for (let i = 0; i < n0; i++) { uv[i * 2] = A.uv.getX(i); uv[i * 2 + 1] = A.uv.getY(i); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  g.setAttribute('skinIndex', A.skinIndex); g.setAttribute('skinWeight', A.skinWeight);
  g.setIndex(src.index ? src.index : [...Array(n0).keys()]);
  if (!A.normal) g.computeVertexNormals();
  g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}

// works for interleaved attributes too (getComponent does not)
const comp = (a, i, k) => (k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i));

const prettyBone = n => n.replace(/_Bn.*$/, '').replace(/_\d+$/, '').replace(/^L_/, 'Left ').replace(/^R_/, 'Right ').replace(/^M_/, 'Middle ').replace(/_0?(\d)/g, ' $1').replace(/_L$/, ' (left)').replace(/_R$/, ' (right)').replace(/_/g, ' ');

function segDist(p, a, b) { const ab = _v.subVectors(b, a), t = Math.max(0, Math.min(1, _v2.subVectors(p, a).dot(ab) / Math.max(1e-9, ab.lengthSq()))); return p.distanceTo(_v2.copy(a).addScaledVector(ab, t)); }

export async function loadAnimatronic(def, { parent, shadows = false, onProgress } = {}) {
  const gltf = await new GLTFLoader().loadAsync(def.url, e => { if (onProgress && e.total) onProgress(e.loaded / e.total); });
  const group = new THREE.Group(); group.scale.setScalar(def.scale || 1); group.position.y = def.lift || 0; group.add(gltf.scene); parent.add(group);
  let top = parent; while (top.parent) top = top.parent; top.updateMatrixWorld(true);
  return new Animatronic(gltf, group, def, shadows);
}

export class Animatronic {
  constructor(gltf, group, def, shadows) {
    this.gltf = gltf; this.group = group; this.def = def; this.shadows = shadows;
    this.pieces = []; this.groups = new Map(); this.hinges = [];
    const meshes = []; gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
    const skinned = meshes.filter(m => m.isSkinnedMesh);
    // bake skinned meshes into their rest pose so the pieces match what the skeleton shows
    this.baked = new Map();
    for (const m of skinned) this.baked.set(m, bakeSkin(m));
    const geoOf = m => this.baked.get(m) || m.geometry;
    if (def.norm) {
      // normalized body space: feet at y=0, height 1, centered; group scaled to def.height metres
      group.updateMatrixWorld(true);
      const toGroup = new THREE.Matrix4().copy(group.matrixWorld).invert(), xs = [], ys = [], zs = [];
      for (const m of meshes) {
        const P = geoOf(m).attributes.position, st = Math.max(1, Math.floor(P.count / 3000)), W = new THREE.Matrix4().multiplyMatrices(toGroup, m.matrixWorld);
        for (let i = 0; i < P.count; i += st) { _v.fromBufferAttribute(P, i).applyMatrix4(W); xs.push(_v.x); ys.push(_v.y); zs.push(_v.z); }
      }
      const q = (a, t) => { a.sort((x, y) => x - y); return a[Math.floor(t * (a.length - 1))]; };
      const y0 = q(ys, 0.001), y1 = q(ys, 0.999), H = y1 - y0, cx = (q(xs, 0.01) + q(xs, 0.99)) / 2, cz = (q(zs, 0.01) + q(zs, 0.99)) / 2;
      const sc = def.height / H; group.scale.setScalar(sc); group.position.set(-cx * sc, (def.lift || 0) - y0 * sc, -cz * sc);
      let top = group; while (top.parent) top = top.parent; top.updateMatrixWorld(true);
      this.normToGroup = new THREE.Matrix4().makeTranslation(cx, y0, cz).multiply(new THREE.Matrix4().makeScale(H, H, H));
      this.bodyMatrix = new THREE.Matrix4().multiplyMatrices(group.matrixWorld, this.normToGroup);
      def.moduleScale = def.moduleScale || 0.756 / def.height;
    } else {
      // "body space": the space module/hinge positions in the definition are written in
      this.bodyMatrix = skinned.length ? skinned.find(m => !/eye/i.test(m.material.name)).matrixWorld.clone() : gltf.scene.matrixWorld.clone();
    }
    this.bodyInv = this.bodyMatrix.clone().invert();
    if (skinned.length) { this.bones = skinned[0].skeleton.bones; }
    else this.bones = this.buildRig(def.rig);
    const isEye = m => (def.eyeMaterials ? def.eyeMaterials.includes(m.name) : def.eyeTest ? def.eyeTest(m.name) : /eye/i.test(m.name));
    if (def.autoPanel) this.autoPanel(meshes, geoOf, isEye);
    this.eyesMat = null; this.bodyMat = null;
    for (const mesh of meshes) {
      mesh.visible = false;
      const mat = mesh.material; mat.side = THREE.DoubleSide;
      if (isEye(mat)) this.eyesMat = mat; else if (!this.bodyMat) this.bodyMat = mat;
      const geo = geoOf(mesh); if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
      const lists = islands(geo);
      // body-space centroid per triangle (for hinge cuts)
      const toBody = new THREE.Matrix4().multiplyMatrices(this.bodyInv, mesh.matrixWorld);
      const P = geo.attributes.position, idx = geo.index.array;
      const hm = h => (h.matTest ? h.matTest(mat.name) : h.material === mat.name) && (!h.mesh || h.mesh === mesh.name);
      const hingeHere = def.hinges && def.hinges.some(hm);
      const triC = t => { _v.set(0, 0, 0); for (let k = 0; k < 3; k++) _v.x += P.getX(idx[t * 3 + k]), _v.y += P.getY(idx[t * 3 + k]), _v.z += P.getZ(idx[t * 3 + k]); return _v.multiplyScalar(1 / 3).applyMatrix4(toBody).clone(); };
      const hingeTris = new Map();
      for (let L of lists) {
        if (hingeHere) {
          const keep = [];
          for (const t of L) {
            const h = def.hinges.find(h => hm(h) && h.select(triC(t)));
            if (h) { if (!hingeTris.has(h)) hingeTris.set(h, []); hingeTris.get(h).push(t); } else keep.push(t);
          }
          L = keep; if (!L.length) continue;
        }
        const s = subGeo(geo, L), bone = skinned.length ? this.skinBone(mesh, s.verts) : this.nearestBone(s.geo.boundingSphere.center.clone().applyMatrix4(toBody));
        this.addPiece(s, bone, bone, mesh, mat);
      }
      for (const [h, tris] of hingeTris) {
        if (h.autoBone && !h.boneObj) h.boneObj = this.nearestBoneTo(new THREE.Vector3(...h.autoBone));
        const s = subGeo(geo, tris), bone = h.boneObj || this.bones.find(b => b.name === h.bone);
        let hinge = this.hinges.find(x => x.def === h);
        if (!hinge) {
          const pivot = new THREE.Object3D(); pivot.name = h.name + '_hinge';
          pivot.position.fromArray(h.pivot).applyMatrix4(this.bodyMatrix); bone.updateMatrixWorld(true); bone.worldToLocal(pivot.position); bone.add(pivot); pivot.updateMatrixWorld(true);
          hinge = { def: h, pivot, angle: 0, target: 0, pieces: [] }; this.hinges.push(hinge);
        }
        const p = this.addPiece(s, bone, hinge.pivot, mesh, mat); p.hinge = hinge; hinge.pieces.push(p);
      }
    }
    this.classify();
    for (const g of this.groups.values()) this.rebuild(g);
    this.bind = this.bones.map(b => ({ p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
    this.resolveRoles();
    this.tmp = new THREE.Mesh(undefined, this.bodyMat);
    if (this.eyesMat && !this.eyesMat.emissiveMap && this.eyesMat.map) { this.eyesMat.emissiveMap = this.eyesMat.map; this.eyesMat.emissive = new THREE.Color(def.eyeGlow || 0xffffff); }
    if (this.eyesMat) this.eyesMat.emissiveIntensity = 0.25;
  }

  // Measure the torso (non-endo shell) in normalized space and add a hinged chest panel + mount points.
  autoPanel(meshes, geoOf, isEye) {
    const def = this.def, ap = def.autoPanel, [y0, y1, hw] = ap.band;
    const zs = [], zAll = [];
    for (const m of meshes) {
      if (isEye(m.material)) continue;
      const endo = def.endoTest && def.endoTest(m.material.name);
      const P = geoOf(m).attributes.position, W = new THREE.Matrix4().multiplyMatrices(this.bodyInv, m.matrixWorld), st = Math.max(1, Math.floor(P.count / 6000));
      for (let i = 0; i < P.count; i += st) { _v.fromBufferAttribute(P, i).applyMatrix4(W); if (_v.y > y0 && _v.y < y1 && Math.abs(_v.x) < hw) { zAll.push(_v.z); if (!endo) zs.push(_v.z); } }
    }
    const q = (a, t) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(t * (b.length - 1))] ?? 0; };
    const zf = q(zs.length ? zs : zAll, 0.98), zb = q(zs.length ? zs : zAll, 0.02), zc = (zf + zb) / 2, ym = (y0 + y1) / 2;
    this.torso = { zf, zb, zc, ym, zfAll: q(zAll, 0.99) };
    if (ap.panel !== false && zs.length) {
      const cut = zc + (zf - zc) * (ap.cut ?? 0.25);
      def.hinges = (def.hinges || []).concat([{ name: 'Chest panel', matTest: n => !def.endoTest(n) && !isEye({ name: n }), axis: 'y', open: 1.9,
        pivot: [hw * 0.95, ym, zc + (zf - zc) * 0.6], select: c => c.y > y0 && c.y < y1 && Math.abs(c.x) < hw && c.z > cut, autoBone: [0, ym, zc] }]);
    }
  }
  nearestBoneTo(p) { // p in body space: bone whose joint is closest
    let best = null, bd = Infinity; const w = p.clone().applyMatrix4(this.bodyMatrix);
    for (const b of this.bones) { const d = b.getWorldPosition(_v).distanceTo(w); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  nearestPieceBone(p) { // bone of the attached non-hinge piece closest to p (body space)
    const w = p.clone().applyMatrix4(this.bodyMatrix); let best = null, bd = Infinity;
    for (const pc of this.pieces) { if (pc.hinge) continue; this.homeWorld(pc, _m); const d = _v.copy(pc.center).applyMatrix4(_m).distanceTo(w); if (d < bd) { bd = d; best = pc.bone; } }
    return best;
  }
  // bones used by the procedural power-test motion
  resolveRoles() {
    const R = this.def.roles || {}, find = k => typeof k === 'string' ? this.bones.find(b => b.name === k) || this.bones.find(b => b.name.startsWith(k)) : this.bones.find(b => k.test(b.name));
    this.roles = {};
    for (const [role, k] of Object.entries(R)) this.roles[role] = Array.isArray(k) ? k.map(find).filter(Boolean) : find(k) || null;
    return this.roles;
  }
  // z extent of attached geometry in a body-space band (for placing parts on the surface)
  zRange(y0, y1, hw, filter = () => true) {
    const zs = [];
    for (const p of this.pieces) {
      if (!p.attached || p.hinge || !filter(p)) continue;
      this.homeWorld(p, _m); _m.premultiply(this.bodyInv); const S = p.samples;
      for (let i = 0; i < S.length; i += 3) { _v.set(S[i], S[i + 1], S[i + 2]).applyMatrix4(_m); if (_v.y > y0 && _v.y < y1 && Math.abs(_v.x) < hw) zs.push(_v.z); }
    }
    if (!zs.length) return [0, 0]; zs.sort((a, b) => a - b);
    return [zs[Math.floor(zs.length * 0.02)], zs[Math.floor(zs.length * 0.98)]];
  }
  rotWorld(bone, axis, angle) {
    if (!bone || !bone.parent) return;
    bone.getWorldQuaternion(_q2); _q1.setFromAxisAngle(axis, angle); _q2.premultiply(_q1);
    bone.parent.getWorldQuaternion(_q3); bone.quaternion.copy(_q3.invert().multiply(_q2)).normalize(); bone.updateMatrixWorld(true);
  }

  addPiece(s, bone, anchor, mesh, mat) {
    const key = anchor.id + '|' + mat.uuid + '|' + mesh.id;
    let g = this.groups.get(key);
    if (!g) { g = { bone, anchor, mat, pieces: [], mesh: null, M: new THREE.Matrix4().copy(anchor.matrixWorld).invert().multiply(mesh.matrixWorld) }; this.groups.set(key, g); }
    const p = { id: this.pieces.length, geo: s.geo, samples: s.samples, tris: s.geo.index.count / 3, bone, anchor, mat, kind: mat === this.eyesMat ? 'eyes' : 'body', group: g, M: g.M, attached: true, free: null, armor: false, center: s.geo.boundingSphere.center.clone(), radius: s.geo.boundingSphere.radius, hinge: null };
    g.pieces.push(p); this.pieces.push(p); return p;
  }

  skinBone(mesh, verts) {
    const A = mesh.geometry.attributes, bones = mesh.skeleton.bones, bw = new Float32Array(bones.length);
    for (const v of verts) for (let k = 0; k < 4; k++) bw[comp(A.skinIndex, v, k)] += comp(A.skinWeight, v, k);
    let b = 0; for (let i = 1; i < bw.length; i++) if (bw[i] > bw[b]) b = i; return bones[b];
  }

  // Static models: bones from [name, parent, joint(xyz), tip(xyz)] in body space.
  buildRig(rig) {
    const bones = [], by = {};
    const N = this.normToGroup || new THREE.Matrix4(), toScene = p => new THREE.Vector3(...p).applyMatrix4(N);
    for (const [name, parent, joint, tip] of rig) {
      const b = new THREE.Bone(); b.name = name; b.userData.joint = new THREE.Vector3(...joint); b.userData.tip = new THREE.Vector3(...tip);
      b.userData.sj = toScene(joint);
      if (parent) { by[parent].add(b); b.position.copy(b.userData.sj).sub(by[parent].userData.sj); }
      else { this.gltf.scene.add(b); b.position.copy(b.userData.sj); }
      by[name] = b; bones.push(b);
    }
    this.gltf.scene.updateMatrixWorld(true);
    // static models keep the model's own node transforms; the rig lives in the gltf.scene space, which equals body space
    return bones;
  }
  nearestBone(c) {
    let best = null, bd = Infinity;
    for (const b of this.bones) { const d = segDist(c, b.userData.joint, b.userData.tip) * (b.userData.weight || 1); if (d < bd) { bd = d; best = b; } }
    return best;
  }

  // Name each piece and decide armor (shell/suit) vs endoskeleton.
  classify() {
    const def = this.def;
    for (const p of this.pieces) {
      p.name = (def.boneNames && def.boneNames[p.bone.name]) || prettyBone(p.bone.name);
      if (p.hinge) { p.name = p.hinge.def.name; p.armor = true; continue; }
      if (p.kind === 'eyes') { p.name = /Endo/.test(p.bone.name) ? 'Endo eye' : 'Eye'; continue; }
      let inside = false;
      if (def.endoTest) { p.armor = !def.endoTest(p.mat.name); p.name += p.armor ? ` (${def.armorWord || 'suit'})` : ' (endo)'; continue; }
      if (def.armorMaterials) { p.armor = def.armorMaterials.includes(p.mat.name); if (p.armor && def.armorTest) { const c = this.avgColor(p); if (c && !def.armorTest(c, p)) { p.armor = false; inside = true; } } }
      else p.armor = this.autoArmor(p);
      if (def.armorMaterials) p.name += p.armor ? ` (${def.armorWord || 'armor'})` : inside ? ' (inside)' : ' (endo)';
    }
  }
  avgColor(p) {
    this._alb = this._alb || new Map();
    let A = this._alb.get(p.mat);
    if (!A) {
      A = { data: null }; const img = p.mat.map && p.mat.map.image;
      try { const c = document.createElement('canvas'); const W = c.width = Math.min(512, img.width), H = c.height = Math.min(512, img.height); const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H); A = { data: x.getImageData(0, 0, W, H).data, W, H }; } catch {}
      this._alb.set(p.mat, A);
    }
    const { data, W, H } = A; if (!data) return null;
    const uv = p.geo.attributes.uv, idx = p.geo.index.array, nt = idx.length / 3, st = Math.max(1, Math.floor(nt / 150));
    let r = 0, g = 0, b = 0, n = 0;
    for (let t = 0; t < nt; t += st) {
      let u = 0, v = 0; for (let k = 0; k < 3; k++) { u += uv.getX(idx[t * 3 + k]); v += uv.getY(idx[t * 3 + k]); }
      u = ((u / 3) % 1 + 1) % 1; v = ((v / 3) % 1 + 1) % 1;
      const o = ((Math.min(H - 1, (v * H) | 0)) * W + Math.min(W - 1, (u * W) | 0)) * 4; r += data[o]; g += data[o + 1]; b += data[o + 2]; n++;
    }
    return [r / (n * 255), g / (n * 255), b / (n * 255)];
  }
  autoArmor(p) {
    const col = this.avgColor(p), bn = p.bone.name; if (!col) { p.name += ' (endo)'; return false; }
    const [r, g, b] = col;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b, warm = r >= b - 0.01, paleCable = g > r && lum > 0.72, red = r > 0.38 && g < 0.2 && b < 0.24, lid = /UpperLid/.test(bn) && !/Endo/.test(bn);
    const armor = (lum > 0.36 && warm && !paleCable && p.tris >= 60) || (red && p.tris >= 100) || lid;
    if (armor) { const nm = { Head: 'Head shell', Jaw: 'Jaw (snout)', Tail: 'Tail cover', 'Middle Hand': 'Hand' }[p.name]; p.name = (nm || p.name) + ' (armor)'; } else p.name += ' (endo)';
    if (red && p.tris >= 100) p.name = 'Bow tie (armor)';
    return armor;
  }

  rebuild(g) {
    if (g.mesh) { g.anchor.remove(g.mesh); g.mesh.geometry.dispose(); g.mesh = null; }
    const att = g.pieces.filter(p => p.attached); if (!att.length) return;
    const geo = att.length === 1 ? att[0].geo.clone() : mergeGeometries(att.map(p => p.geo), false);
    const m = new THREE.Mesh(geo, g.mat); m.matrixAutoUpdate = false; m.matrix.copy(g.M);
    m.castShadow = m.receiveShadow = this.shadows; g.anchor.add(m); m.updateMatrixWorld(true); g.mesh = m;
  }

  homeWorld(p, out = new THREE.Matrix4()) { return out.multiplyMatrices(p.anchor.matrixWorld, p.M); }

  detach(p, scene) {
    if (!p.attached) return p.free;
    const W = this.homeWorld(p);
    p.attached = false; this.rebuild(p.group);
    const m = new THREE.Mesh(p.geo, p.mat); W.decompose(m.position, m.quaternion, m.scale);
    m.castShadow = m.receiveShadow = this.shadows; m.userData.pick = { type: 'free', piece: p };
    scene.add(m); m.updateMatrixWorld(); p.free = m; return m;
  }
  reattach(p) {
    if (p.attached) return;
    if (p.free) { p.free.parent && p.free.parent.remove(p.free); p.free = null; }
    p.attached = true; this.rebuild(p.group);
  }

  // hinges (mask, chest panel)
  hinge(name) { return this.hinges.find(h => h.def.name === name); }
  hingeOpen(name) { const h = this.hinge(name); if (!h) return true; return h.pieces.every(p => !p.attached) || Math.abs(h.angle) > Math.abs(h.def.open) * 0.6; }
  toggleHinge(h) { h.target = h.target ? 0 : h.def.open; return !!h.target; }
  updateHinges(dt) {
    for (const h of this.hinges) { h.angle += (h.target - h.angle) * Math.min(1, dt * 7); h.pivot.rotation[h.def.axis] = h.angle; }
  }

  raycast(raycaster, far = 10) {
    let best = null; const ray = raycaster.ray, hits = [];
    for (const p of this.pieces) {
      if (!p.attached) continue;
      this.homeWorld(p, _m);
      _s.center.copy(p.center).applyMatrix4(_m); _s.radius = p.radius * _m.getMaxScaleOnAxis();
      if (!ray.intersectsSphere(_s)) continue;
      const d0 = ray.origin.distanceTo(_s.center) - _s.radius; if (d0 > far || (best && d0 > best.distance)) continue;
      this.tmp.geometry = p.geo; this.tmp.material = p.mat; this.tmp.matrixWorld.copy(_m); hits.length = 0; this.tmp.raycast(raycaster, hits);
      for (const h of hits) if (h.distance <= far && (!best || h.distance < best.distance)) best = { distance: h.distance, point: h.point.clone(), piece: p };
    }
    return best;
  }

  near(pos, radius) {
    let best = null;
    for (const p of this.pieces) {
      if (!p.attached) continue;
      this.homeWorld(p, _m); const sc = _m.getMaxScaleOnAxis();
      _v.copy(p.center).applyMatrix4(_m);
      if (_v.distanceTo(pos) > p.radius * sc + radius) continue;
      const s = p.samples;
      for (let i = 0; i < s.length; i += 3) {
        _v2.set(s[i], s[i + 1], s[i + 2]).applyMatrix4(_m); const d = _v2.distanceTo(pos);
        if (d < radius && (!best || d < best.distance)) best = { distance: d, point: _v2.clone(), piece: p };
      }
    }
    return best;
  }

  // ---- posing ----
  chainFor(bone) {
    const stop = this.def.chainStop || /root|armature|^GLTF|_rootJoint|Mangle_00|Transform_Bn/i, hip = this.def.hipBone || /pelvis|^Hip_Bn|^Hips?(_jnt|$)/i;
    if (stop.test(bone.name)) return [];
    const chain = [bone]; let b = bone.parent;
    while (b && b.isBone && chain.length < 3 && !stop.test(b.name) && !hip.test(b.name)) { chain.push(b); b = b.parent; }
    return chain;
  }
  ik(chain, localPt, target, iters = 5) {
    if (!chain.length) return;
    const end = chain[0];
    for (let it = 0; it < iters; it++) {
      for (const j of chain) {
        const J = j.getWorldPosition(_v), E = end.localToWorld(_v2.copy(localPt));
        const a = E.sub(J), bb = target.clone().sub(J);
        if (a.lengthSq() < 1e-8 || bb.lengthSq() < 1e-8) continue;
        a.normalize(); bb.normalize();
        _q1.setFromUnitVectors(a, bb);
        const ang = 2 * Math.acos(Math.min(1, Math.abs(_q1.w))), lim = 0.35;
        if (ang > lim) { _q2.identity().slerp(_q1, lim / ang); _q1.copy(_q2); }
        j.getWorldQuaternion(_q2); _q2.premultiply(_q1);
        j.parent.getWorldQuaternion(_q3); j.quaternion.copy(_q3.invert().multiply(_q2)).normalize();
        j.updateMatrixWorld(true);
      }
    }
  }
  saveBones() { return this.bones.map(b => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]); }
  loadBones(s) { this.bones.forEach((b, i) => { b.position.copy(s[i][0]); b.quaternion.copy(s[i][1]); b.scale.copy(s[i][2]); }); this.group.updateMatrixWorld(true); }
  resetPose() { this.bones.forEach((b, i) => { b.position.copy(this.bind[i].p); b.quaternion.copy(this.bind[i].q); b.scale.copy(this.bind[i].s); }); this.group.updateMatrixWorld(true); }
  bone(prefix) { return this.bones.find(b => b.name.startsWith(prefix)); }
}

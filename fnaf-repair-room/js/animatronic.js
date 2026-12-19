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
  const copy = (a, sz) => { const arr = new Float32Array(verts.length * sz); verts.forEach((v, i) => { for (let k = 0; k < sz; k++) arr[i * sz + k] = a.getComponent(v, k); }); return new THREE.BufferAttribute(arr, sz); };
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

const prettyBone = n => n.replace(/_Bn.*$/, '').replace(/_\d+$/, '').replace(/^L_/, 'Left ').replace(/^R_/, 'Right ').replace(/^M_/, 'Middle ').replace(/_0?(\d)/g, ' $1').replace(/_L$/, ' (left)').replace(/_R$/, ' (right)').replace(/_/g, ' ');

function segDist(p, a, b) { const ab = _v.subVectors(b, a), t = Math.max(0, Math.min(1, _v2.subVectors(p, a).dot(ab) / Math.max(1e-9, ab.lengthSq()))); return p.distanceTo(_v2.copy(a).addScaledVector(ab, t)); }

export async function loadAnimatronic(def, { parent, shadows = false, onProgress } = {}) {
  const gltf = await new GLTFLoader().loadAsync(def.url, e => { if (onProgress && e.total) onProgress(e.loaded / e.total); });
  const group = new THREE.Group(); group.scale.setScalar(def.scale); group.position.y = def.lift || 0; group.add(gltf.scene); parent.add(group);
  let top = parent; while (top.parent) top = top.parent; top.updateMatrixWorld(true);
  return new Animatronic(gltf, group, def, shadows);
}

export class Animatronic {
  constructor(gltf, group, def, shadows) {
    this.gltf = gltf; this.group = group; this.def = def; this.shadows = shadows;
    this.pieces = []; this.groups = new Map(); this.hinges = [];
    const meshes = []; gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
    const skinned = meshes.filter(m => m.isSkinnedMesh);
    // "body space": the space module/hinge positions in the definition are written in
    this.bodyMatrix = skinned.length ? skinned.find(m => !/eye/i.test(m.material.name)).matrixWorld.clone() : gltf.scene.matrixWorld.clone();
    this.bodyInv = this.bodyMatrix.clone().invert();
    if (skinned.length) { this.bones = skinned[0].skeleton.bones; }
    else this.bones = this.buildRig(def.rig);
    const isEye = m => (def.eyeMaterials ? def.eyeMaterials.includes(m.name) : /eye/i.test(m.name));
    this.eyesMat = null; this.bodyMat = null;
    for (const mesh of meshes) {
      mesh.visible = false;
      const mat = mesh.material; mat.side = THREE.DoubleSide;
      if (isEye(mat)) this.eyesMat = mat; else if (!this.bodyMat) this.bodyMat = mat;
      const geo = mesh.geometry; if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
      const lists = islands(geo);
      // body-space centroid per triangle (for hinge cuts)
      const toBody = new THREE.Matrix4().multiplyMatrices(this.bodyInv, mesh.matrixWorld);
      const P = geo.attributes.position, idx = geo.index.array;
      const hingeHere = def.hinges && def.hinges.some(h => h.material === mat.name && (!h.mesh || h.mesh === mesh.name));
      const triC = t => { _v.set(0, 0, 0); for (let k = 0; k < 3; k++) _v.x += P.getX(idx[t * 3 + k]), _v.y += P.getY(idx[t * 3 + k]), _v.z += P.getZ(idx[t * 3 + k]); return _v.multiplyScalar(1 / 3).applyMatrix4(toBody).clone(); };
      const hingeTris = new Map();
      for (let L of lists) {
        if (hingeHere) {
          const keep = [];
          for (const t of L) {
            const h = def.hinges.find(h => h.material === mat.name && (!h.mesh || h.mesh === mesh.name) && h.select(triC(t)));
            if (h) { if (!hingeTris.has(h)) hingeTris.set(h, []); hingeTris.get(h).push(t); } else keep.push(t);
          }
          L = keep; if (!L.length) continue;
        }
        const s = subGeo(geo, L), bone = skinned.length ? this.skinBone(mesh, s.verts) : this.nearestBone(s.geo.boundingSphere.center.clone().applyMatrix4(toBody));
        this.addPiece(s, bone, bone, mesh, mat);
      }
      for (const [h, tris] of hingeTris) {
        const s = subGeo(geo, tris), bone = this.bones.find(b => b.name === h.bone);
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
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    this.clips = Object.fromEntries(gltf.animations.map(c => [c.name.replace(/^.*--/, ''), c]));
    this.tmp = new THREE.Mesh(undefined, this.bodyMat);
    if (this.eyesMat && !this.eyesMat.emissiveMap && this.eyesMat.map) { this.eyesMat.emissiveMap = this.eyesMat.map; this.eyesMat.emissive = new THREE.Color(def.eyeGlow || 0xffffff); }
    if (this.eyesMat) this.eyesMat.emissiveIntensity = 0.25;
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
    for (const v of verts) for (let k = 0; k < 4; k++) bw[A.skinIndex.getComponent(v, k)] += A.skinWeight.getComponent(v, k);
    let b = 0; for (let i = 1; i < bw.length; i++) if (bw[i] > bw[b]) b = i; return bones[b];
  }

  // Static models: bones from [name, parent, joint(xyz), tip(xyz)] in body space.
  buildRig(rig) {
    const bones = [], by = {};
    for (const [name, parent, joint, tip] of rig) {
      const b = new THREE.Bone(); b.name = name; b.userData.joint = new THREE.Vector3(...joint); b.userData.tip = new THREE.Vector3(...tip);
      if (parent) { by[parent].add(b); b.position.copy(b.userData.joint).sub(by[parent].userData.joint); }
      else { this.gltf.scene.add(b); b.position.copy(b.userData.joint); }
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
    const stop = this.def.chainStop || /^(Root_Bn|Transform_Bn|_rootJoint|Mangle_00|GLTF)/, hip = this.def.hipBone || /^Hip_Bn/;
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

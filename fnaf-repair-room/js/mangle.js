// Animatronic loader: splits the GLB's skinned mesh into rigid pieces (connected islands of
// triangles), each riding the bone that moves it most. Pieces that are still attached are merged
// per bone for rendering (few draw calls); a piece pulled off becomes its own free mesh.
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
  return { tri, count: ids.size };
}

function splitSkinned(mesh) {
  const geo = mesh.geometry, A = geo.attributes, idx = geo.index.array, bones = mesh.skeleton.bones;
  const { tri, count } = islands(geo);
  const lists = Array.from({ length: count }, () => []);
  for (let t = 0; t < tri.length; t++) lists[tri[t]].push(t);
  return lists.map(L => {
    const remap = new Map(), verts = [], ni = new Uint32Array(L.length * 3);
    L.forEach((t, k) => { for (let j = 0; j < 3; j++) { const v = idx[t * 3 + j]; let m = remap.get(v); if (m === undefined) { m = verts.length; remap.set(v, m); verts.push(v); } ni[k * 3 + j] = m; } });
    const copy = (a, sz) => { const arr = new Float32Array(verts.length * sz); verts.forEach((v, i) => { for (let k = 0; k < sz; k++) arr[i * sz + k] = a.array[v * a.itemSize + k]; }); return new THREE.BufferAttribute(arr, sz); };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', copy(A.position, 3)); g.setAttribute('normal', copy(A.normal, 3)); g.setAttribute('uv', copy(A.uv, 2));
    g.setIndex(new THREE.BufferAttribute(ni, 1));
    const bw = new Float32Array(bones.length);
    verts.forEach(v => { for (let k = 0; k < 4; k++) bw[A.skinIndex.getComponent(v, k)] += A.skinWeight.getComponent(v, k); });
    let b = 0; for (let i = 1; i < bw.length; i++) if (bw[i] > bw[b]) b = i;
    g.computeBoundingBox(); g.computeBoundingSphere();
    // up to 40 sample vertices for cheap floor contact
    const step = Math.max(1, Math.floor(verts.length / 40)), samp = [];
    for (let i = 0; i < verts.length; i += step) samp.push(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
    return { geo: g, bone: bones[b], tris: L.length, samples: new Float32Array(samp) };
  });
}

const prettyBone = n => n.replace(/_Bn.*$/, '').replace(/_\d+$/, '').replace(/^L_/, 'Left ').replace(/^R_/, 'Right ').replace(/^M_/, 'Middle ').replace(/_0?(\d)/g, ' $1').replace(/_/g, ' ');

export async function loadAnimatronic(url, { parent, scale = 1, shadows = false, onProgress } = {}) {
  const gltf = await new GLTFLoader().loadAsync(url, e => { if (onProgress && e.total) onProgress(e.loaded / e.total); });
  const group = new THREE.Group(); group.scale.setScalar(scale); group.add(gltf.scene); parent.add(group);
  let top = parent; while (top.parent) top = top.parent; top.updateMatrixWorld(true);
  return new Animatronic(gltf, group, shadows);
}

export class Animatronic {
  constructor(gltf, group, shadows) {
    this.gltf = gltf; this.group = group; this.shadows = shadows;
    let body = null, eyes = null;
    gltf.scene.traverse(o => { if (o.isSkinnedMesh) { if (/eye/i.test(o.material.name)) eyes = o; else body = o; } });
    this.body = body; this.bodyMat = body.material; this.eyesMat = eyes ? eyes.material : null;
    this.skeleton = body.skeleton; this.bones = this.skeleton.bones;
    this.bodyMat.side = THREE.DoubleSide;
    if (this.eyesMat) { this.eyesMat.emissiveIntensity = 0.25; }
    this.pieces = []; this.groups = new Map();
    for (const [mesh, mat, kind] of [[body, this.bodyMat, 'body'], [eyes, this.eyesMat, 'eyes']]) {
      if (!mesh) continue; mesh.visible = false;
      for (const p of splitSkinned(mesh)) {
        const key = p.bone.id + kind;
        let g = this.groups.get(key);
        if (!g) { g = { bone: p.bone, mat, pieces: [], mesh: null, M: new THREE.Matrix4().copy(p.bone.matrixWorld).invert().multiply(mesh.matrixWorld) }; this.groups.set(key, g); }
        Object.assign(p, { id: this.pieces.length, mat, kind, group: g, M: g.M, attached: true, free: null, armor: false, center: p.geo.boundingSphere.center.clone(), radius: p.geo.boundingSphere.radius });
        g.pieces.push(p); this.pieces.push(p);
      }
    }
    this.classify();
    for (const g of this.groups.values()) this.rebuild(g);
    this.bind = this.bones.map(b => ({ p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    this.clips = Object.fromEntries(gltf.animations.map(c => [c.name.replace(/^.*--/, ''), c]));
    this.tmp = new THREE.Mesh(undefined, this.bodyMat);
  }

  // Sample the albedo under each body piece: light/painted pieces are armor, dark metal is endo.
  classify() {
    const img = this.bodyMat.map && this.bodyMat.map.image;
    let data = null, W = 0, H = 0;
    try { const c = document.createElement('canvas'); W = c.width = Math.min(512, img.width); H = c.height = Math.min(512, img.height); const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H); data = x.getImageData(0, 0, W, H).data; } catch {}
    for (const p of this.pieces) {
      const bn = p.bone.name;
      p.name = prettyBone(bn);
      if (p.kind === 'eyes') { p.name = (/Endo/.test(bn) ? 'Endo eye' : 'Eye'); continue; }
      if (!data) continue;
      const uv = p.geo.attributes.uv, idx = p.geo.index.array, nt = idx.length / 3, st = Math.max(1, Math.floor(nt / 150));
      let r = 0, g = 0, b = 0, n = 0;
      for (let t = 0; t < nt; t += st) {
        let u = 0, v = 0; for (let k = 0; k < 3; k++) { u += uv.getX(idx[t * 3 + k]); v += uv.getY(idx[t * 3 + k]); }
        u = ((u / 3) % 1 + 1) % 1; v = ((v / 3) % 1 + 1) % 1;
        const o = ((Math.min(H - 1, (v * H) | 0)) * W + Math.min(W - 1, (u * W) | 0)) * 4;
        r += data[o]; g += data[o + 1]; b += data[o + 2]; n++;
      }
      r /= n * 255; g /= n * 255; b /= n * 255;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const paleCable = g > r && lum > 0.72;          // light-coloured wire bundles
      const red = r > 0.38 && g < 0.2 && b < 0.24;    // bow tie
      const lid = /UpperLid/.test(bn) && !/Endo/.test(bn);
      const warm = r >= b - 0.01;                   // painted plastic is warm/neutral, endo metal is blue-grey
      p.armor = (lum > 0.36 && warm && !paleCable && p.tris >= 60) || (red && p.tris >= 100) || lid;
      if (p.armor) {
        const nm = { Head: 'Head shell', Jaw: 'Jaw (snout)', Tail: 'Tail cover', 'Middle Hand': 'Hand' }[p.name];
        p.name = (nm || p.name) + ' (armor)';
      } else p.name = p.name + ' (endo)';
      if (red && p.tris >= 100) p.name = 'Bow tie (armor)';
    }
  }

  rebuild(g) {
    if (g.mesh) { g.bone.remove(g.mesh); g.mesh.geometry.dispose(); g.mesh = null; }
    const att = g.pieces.filter(p => p.attached); if (!att.length) return;
    const geo = att.length === 1 ? att[0].geo.clone() : mergeGeometries(att.map(p => p.geo), false);
    const m = new THREE.Mesh(geo, g.mat); m.matrixAutoUpdate = false; m.matrix.copy(g.M);
    m.castShadow = m.receiveShadow = this.shadows; g.bone.add(m); m.updateMatrixWorld(true); g.mesh = m;
  }

  pieceWorld(p, out = new THREE.Matrix4()) { return p.attached ? out.multiplyMatrices(p.bone.matrixWorld, p.M) : out.copy(p.free.matrixWorld); }
  homeWorld(p, out = new THREE.Matrix4()) { return out.multiplyMatrices(p.bone.matrixWorld, p.M); }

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

  // Ray against attached pieces (bounding-sphere prefilter, then exact triangles).
  raycast(raycaster, far = 10) {
    let best = null; const ray = raycaster.ray, hits = [];
    for (const p of this.pieces) {
      if (!p.attached) continue;
      this.homeWorld(p, _m);
      _s.center.copy(p.center).applyMatrix4(_m); _s.radius = p.radius * _m.getMaxScaleOnAxis();
      if (!ray.intersectsSphere(_s)) continue;
      const d0 = ray.origin.distanceTo(_s.center) - _s.radius; if (d0 > far || (best && d0 > best.distance)) continue;
      this.tmp.geometry = p.geo; this.tmp.matrixWorld.copy(_m); hits.length = 0; this.tmp.raycast(raycaster, hits);
      for (const h of hits) if (h.distance <= far && (!best || h.distance < best.distance)) best = { distance: h.distance, point: h.point.clone(), piece: p };
    }
    return best;
  }

  // Closest attached piece to a point (by sample vertices).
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
    const stop = /^(Root_Bn|Transform_Bn|_rootJoint|Mangle_00|GLTF)/;
    const chain = [bone]; let b = bone.parent;
    if (stop.test(bone.name)) return [];
    while (b && b.isBone && chain.length < 3 && !stop.test(b.name) && !/^Hip_Bn/.test(b.name)) { chain.push(b); b = b.parent; }
    return chain;
  }
  // CCD IK: rotate the chain so the grabbed point (local to chain[0]) moves toward target (world).
  ik(chain, localPt, target, iters = 5) {
    if (!chain.length) return;
    const end = chain[0];
    for (let it = 0; it < iters; it++) {
      for (const j of chain) {
        const J = j.getWorldPosition(_v), E = end.localToWorld(_v2.copy(localPt));
        const a = E.sub(J), bb = target.clone().sub(J);
        if (a.lengthSq() < 1e-6 || bb.lengthSq() < 1e-6) continue;
        a.normalize(); bb.normalize();
        _q1.setFromUnitVectors(a, bb);
        const ang = 2 * Math.acos(Math.min(1, Math.abs(_q1.w))); const lim = 0.35;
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
  // body-space point -> world (bind pose)
  bodyToWorld(v) { return v.clone().applyMatrix4(this.body.matrixWorld); }
}

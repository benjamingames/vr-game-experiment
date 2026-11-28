// Sphere Tag: Be the Monster gore. Cut caps (flesh + bone), spines, ribs and guts, a blood system
// (flying drops + floor splats), and the physics for ripped-off pieces. All low poly, all instanced or tiny.
import * as THREE from 'three';
import { sfx } from './audio.js';

const lam = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
export const M = { flesh: lam(0xa1121b), flesh2: lam(0xd22f3a), dark: lam(0x4d070c), bone: lam(0xf1e9d2), guts: lam(0xe0707f), guts2: lam(0xb8404f) };
const G = { cyl: new THREE.CylinderGeometry(1, 1, 1, 9), box: new THREE.BoxGeometry(1, 1, 1), ico: new THREE.IcosahedronGeometry(1, 0), tor: new THREE.TorusGeometry(1, 0.1, 4, 8, Math.PI) };
const mk = (g, m, p, s, r) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.scale.set(...s); if (r) o.rotation.set(...r); return o; };
const hash = (i) => { const s = Math.sin(i * 91.7 + 3.3) * 43758.5453; return s - Math.floor(s); };

// A cut surface. Faces +y. rx, rz: radii. Flesh disc with ragged meat chunks and a bone sticking out of the middle.
export function capMesh(rx, rz, { bone = true, seed = 1 } = {}) {
  const g = new THREE.Group();
  g.add(mk(G.cyl, M.flesh, [0, 0, 0], [rx, 0.035, rz]));
  g.add(mk(G.cyl, M.flesh2, [0, 0.02, 0], [rx * 0.78, 0.02, rz * 0.78]));
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + hash(i + seed), r = 0.85 + hash(i * 3 + seed) * 0.15; g.add(mk(G.ico, i % 2 ? M.flesh : M.dark, [Math.cos(a) * rx * r, 0.02, Math.sin(a) * rz * r], [rx * 0.2, 0.035, rz * 0.2], [hash(i), hash(i + 5), 0])); }
  if (bone) { const br = Math.min(rx, rz) * 0.4; g.add(mk(G.cyl, M.bone, [0, 0.03, 0], [br, 0.06, br])); g.add(mk(G.cyl, M.dark, [0, 0.062, 0], [br * 0.45, 0.01, br * 0.45])); }
  return g;
}

// vertebrae chain growing along +y (the spine that comes out with a head)
export function spineChain(n = 9, step = 0.05, size = 0.022) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const s = size * (1 - i * 0.03), y = i * step, x = Math.sin(i * 0.45) * 0.03 * (i / n + 0.3);
    g.add(mk(G.cyl, M.bone, [x, y, 0], [s, step * 0.62, s * 0.9]));
    g.add(mk(G.box, M.bone, [x, y, s * 1.0], [s * 0.35, step * 0.5, s * 0.9]));
    g.add(mk(G.box, M.bone, [x, y, 0], [s * 3.0, step * 0.16, s * 0.4]));
    g.add(mk(G.cyl, M.guts2, [x, y + step * 0.5, 0], [s * 0.7, step * 0.2, s * 0.7]));
  }
  g.add(mk(G.ico, M.flesh, [0, n * step, 0], [size * 1.4, size * 1.1, size * 1.4]));
  return g;
}

// torn belly: ribs fanning out, spine stub, guts hanging. side 'up' = the chest half, 'down' = the belly half
export function torsoCap(rx, rz, side) {
  const g = capMesh(rx, rz, { bone: false, seed: side === 'up' ? 4 : 9 });
  g.add(mk(G.cyl, M.bone, [0, 0.06, -rz * 0.55], [0.022, 0.12, 0.022]));          // spine stub (back)
  g.add(mk(G.cyl, M.dark, [0, 0.12, -rz * 0.55], [0.011, 0.01, 0.011]));
  if (side === 'up') {
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const rb = mk(G.box, M.bone, [s * rx * (0.5 + i * 0.12), 0.07, (i - 1) * rz * 0.45], [0.012, 0.15 - i * 0.02, 0.014], [0, 0, -s * (0.35 + i * 0.1)]); g.add(rb);
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = hash(i + (side === 'up' ? 1 : 20)) * 6.28, r = Math.sqrt(hash(i * 7 + 2)) * 0.6;
    g.add(mk(G.ico, i % 2 ? M.guts : M.guts2, [Math.cos(a) * rx * r, 0.05 + hash(i) * 0.07, Math.sin(a) * rz * r], [0.045, 0.04 + hash(i * 2) * 0.05, 0.05], [hash(i), hash(i + 2), 0]));
  }
  return g;
}

// ------------------------------------------------------------------ blood
export class Blood {
  constructor(scene, { drops = 300, decals = 240 } = {}) {
    this.scene = scene; this.floorY = 0; this.maxDrops = drops;
    this.dropMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.022, 0), new THREE.MeshBasicMaterial({ color: 0x9a0c14 }), drops);
    this.dropMesh.frustumCulled = false; this.dropMesh.count = 0; scene.add(this.dropMesh);
    this.pos = new Float32Array(drops * 3); this.vel = new Float32Array(drops * 3); this.size = new Float32Array(drops); this.n = 0;
    const dg = new THREE.CircleGeometry(1, 7); dg.rotateX(-Math.PI / 2);
    this.decals = new THREE.InstancedMesh(dg, new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }), decals);
    this.decals.frustumCulled = false; this.decals.count = 0; this.maxDecals = decals; this.nd = 0; this.decalHead = 0; scene.add(this.decals);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color(); this._up = new THREE.Vector3(0, 1, 0);
  }
  dispose() { this.scene.remove(this.dropMesh, this.decals); this.dropMesh.geometry.dispose(); this.dropMesh.material.dispose(); this.decals.geometry.dispose(); this.decals.material.dispose(); this.dropMesh.dispose(); this.decals.dispose(); }
  clear() { this.n = 0; this.dropMesh.count = 0; this.nd = 0; this.decals.count = 0; this.decalHead = 0; }

  burst(p, dir, count = 40, speed = 3, spread = 0.8, size = 1) {
    for (let i = 0; i < count && this.n < this.maxDrops; i++) {
      const k = this.n++, o = k * 3, sp = speed * (0.35 + Math.random() * 0.9);
      this.pos[o] = p.x + (Math.random() - 0.5) * 0.05; this.pos[o + 1] = p.y + (Math.random() - 0.5) * 0.05; this.pos[o + 2] = p.z + (Math.random() - 0.5) * 0.05;
      this.vel[o] = dir.x * sp + (Math.random() - 0.5) * spread * sp; this.vel[o + 1] = dir.y * sp + (Math.random() - 0.2) * spread * sp; this.vel[o + 2] = dir.z * sp + (Math.random() - 0.5) * spread * sp;
      this.size[k] = (0.6 + Math.random() * 1.2) * size;
    }
  }
  drip(p, size = 1) { if (this.n >= this.maxDrops) return; const k = this.n++, o = k * 3; this.pos[o] = p.x; this.pos[o + 1] = p.y; this.pos[o + 2] = p.z; this.vel[o] = (Math.random() - 0.5) * 0.3; this.vel[o + 1] = 0; this.vel[o + 2] = (Math.random() - 0.5) * 0.3; this.size[k] = size * (0.7 + Math.random() * 0.6); }
  splat(x, z, r) {
    const i = this.decalHead; this.decalHead = (this.decalHead + 1) % this.maxDecals; this.nd = Math.min(this.maxDecals, this.nd + 1); this.decals.count = this.nd;
    this._q.setFromAxisAngle(this._up, Math.random() * 6.28);
    this._m.compose(this._p.set(x, this.floorY + 0.012 + (i % 7) * 0.0015, z), this._q, this._s.set(r, 1, r * (0.7 + Math.random() * 0.6)));
    this.decals.setMatrixAt(i, this._m);
    this.decals.setColorAt(i, this._c.setRGB(0.42 + Math.random() * 0.2, 0.02, 0.04 + Math.random() * 0.03));
    this.decals.instanceMatrix.needsUpdate = true; this.decals.instanceColor.needsUpdate = true;
  }
  pool(x, z, r, n = 5) { for (let i = 0; i < n; i++) this.splat(x + (Math.random() - 0.5) * r, z + (Math.random() - 0.5) * r, r * (0.35 + Math.random() * 0.5)); }
  update(dt) {
    const m = this._m, q = this._q.identity();
    for (let k = 0; k < this.n;) {
      const o = k * 3;
      this.vel[o + 1] -= 9.8 * dt; this.pos[o] += this.vel[o] * dt; this.pos[o + 1] += this.vel[o + 1] * dt; this.pos[o + 2] += this.vel[o + 2] * dt;
      if (this.pos[o + 1] <= this.floorY + 0.01) {
        this.splat(this.pos[o], this.pos[o + 2], 0.04 + 0.035 * this.size[k] + Math.random() * 0.03);
        const l = --this.n, lo = l * 3; this.pos[o] = this.pos[lo]; this.pos[o + 1] = this.pos[lo + 1]; this.pos[o + 2] = this.pos[lo + 2]; this.vel[o] = this.vel[lo]; this.vel[o + 1] = this.vel[lo + 1]; this.vel[o + 2] = this.vel[lo + 2]; this.size[k] = this.size[l]; continue;
      }
      m.compose(this._p.set(this.pos[o], this.pos[o + 1], this.pos[o + 2]), q, this._s.setScalar(this.size[k]));
      this.dropMesh.setMatrixAt(k, m); k++;
    }
    this.dropMesh.count = this.n; this.dropMesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ ripped-off pieces
const _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
export class Pieces {
  constructor(scene, world, blood, max = 30) { this.scene = scene; this.world = world; this.blood = blood; this.list = []; this.max = max; }
  add(obj, { vel = new THREE.Vector3(), ang = null, radius = 0.15, bleed = true, chunk = false } = {}) {
    this.scene.add(obj);
    const p = { obj, vel: vel.clone(), ang: ang || new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8), radius, bleed, chunk, held: -1, sleep: 0, asleep: false, drip: 0, age: 0 };
    this.list.push(p);
    const lim = this.list.filter(x => !x.chunk).length > this.max;
    if (lim || this.list.length > this.max * 2) { const i = this.list.findIndex(x => (lim ? !x.chunk : x.chunk) && x.held < 0); if (i >= 0) this.remove(i); }
    return p;
  }
  remove(i) { const p = this.list[i]; this.scene.remove(p.obj); p.obj.traverse(o => { if (o.userData.ownGeo && o.geometry) o.geometry.dispose(); }); this.list.splice(i, 1); }
  clear() { while (this.list.length) this.remove(0); }
  update(dt) {
    for (const p of this.list) {
      if (p.held >= 0 || p.asleep) continue;
      p.age += dt; p.vel.y -= 9.8 * dt;
      _d.copy(p.vel).multiplyScalar(dt); const len = _d.length();
      let hit = len > 1e-5 ? this.world.cast(p.obj.position, p.radius, _d, len) : null;
      if (hit) {
        p.obj.position.addScaledVector(_d.normalize(), Math.max(0, hit.distance - 0.002));
        const vn = p.vel.dot(hit.normal);
        if (vn < 0) {
          p.vel.addScaledVector(hit.normal, -vn * (1 + 0.3)); p.vel.x *= 0.82; p.vel.z *= 0.82; p.ang.multiplyScalar(0.7);
          if (-vn > 1.6) { sfx.thud(-vn); if (p.bleed && hit.normal.y > 0.5) this.blood.pool(p.obj.position.x, p.obj.position.z, 0.22, 3); }
        }
        if (hit.normal.y > 0.6 && p.vel.lengthSq() < 0.05) { p.sleep += dt; if (p.sleep > 0.4) p.asleep = true; } else p.sleep = 0;
      } else p.obj.position.addScaledVector(p.vel, dt);
      if (p.ang.lengthSq() > 1e-4) { const a = p.ang.length(); _q.setFromAxisAngle(_ax.copy(p.ang).divideScalar(a), a * dt); p.obj.quaternion.premultiply(_q); p.ang.multiplyScalar(Math.max(0, 1 - 1.2 * dt)); }
      if (p.bleed && p.vel.lengthSq() > 0.5 && (p.drip -= dt) < 0) { p.drip = 0.07; this.blood.drip(p.obj.position, 0.8); }
    }
  }
}

// small flesh chunks that fly out of a rip
const chunkGeo = new THREE.IcosahedronGeometry(1, 0);
export function spawnChunks(pieces, at, dir, n = 6, speed = 3) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(chunkGeo, i % 3 ? M.flesh : M.guts2); m.scale.setScalar(0.02 + Math.random() * 0.03); m.position.copy(at);
    pieces.add(m, { vel: new THREE.Vector3(dir.x + (Math.random() - 0.5), dir.y + Math.random() * 0.6, dir.z + (Math.random() - 0.5)).multiplyScalar(speed * (0.4 + Math.random())), radius: 0.03, bleed: false, chunk: true });
  }
}

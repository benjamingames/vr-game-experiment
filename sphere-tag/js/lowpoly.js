// Sphere Tag: low poly helpers. Everything is flat shaded and vertex coloured, and merged into as few
// meshes as possible so the Quest 3 browser has very few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const lpMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

// deterministic random
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _m = new THREE.Matrix4();
export function mat(pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  _e.set(rot[0], rot[1], rot[2], 'XYZ'); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scale[0], scale[1], scale[2]));
}

export const col = (c) => (c instanceof THREE.Color ? c : new THREE.Color(c));
export function shade(c, k) { const o = col(c).clone(); o.r = Math.min(1, o.r * k); o.g = Math.min(1, o.g * k); o.b = Math.min(1, o.b * k); return o; }

export class Batch {
  constructor() { this.geos = []; }

  // geo: any BufferGeometry. colorFn: optional (cx, cy, cz, faceIndex) => THREE.Color (local-space centroid) for per-face colouring
  add(geo, color, m = null, colorFn = null) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const n = g.attributes.position.count, arr = new Float32Array(n * 3), pos = g.attributes.position;
    const base = color !== null && color !== undefined ? col(color) : null;
    for (let i = 0; i < n; i += 3) {
      let c = base;
      if (colorFn) {
        const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
        c = colorFn(cx, cy, cz, i / 3);
      }
      for (let k = 0; k < 3; k++) { arr[(i + k) * 3] = c.r; arr[(i + k) * 3 + 1] = c.g; arr[(i + k) * 3 + 2] = c.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (m) g.applyMatrix4(m);
    this.geos.push(g);
    return this;
  }

  box(w, h, d, color, pos, rot, extra) { return this.add(new THREE.BoxGeometry(w, h, d), color, mat(pos, rot), extra); }
  cyl(rt, rb, h, seg, color, pos, rot, extra) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, mat(pos, rot), extra); }
  cone(r, h, seg, color, pos, rot) { return this.add(new THREE.ConeGeometry(r, h, seg), color, mat(pos, rot)); }
  // low poly rock / blob: icosahedron with jittered vertices
  ico(r, detail, color, pos, rot, scale, jitter = 0, seed = 1) {
    const g = new THREE.IcosahedronGeometry(r, detail);
    if (jitter) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (hash3(Math.round(x * 100) + seed, Math.round(y * 100), Math.round(z * 100)) - 0.5) * 2 * jitter;
        p.setXYZ(i, x * k, y * k, z * k);
      }
    }
    return this.add(g, color, mat(pos, rot, scale));
  }
  torus(R, r, seg, tub, color, pos, rot, scale) { return this.add(new THREE.TorusGeometry(R, r, tub, seg), color, mat(pos, rot, scale)); }
  sphere(r, color, pos, scale) { return this.add(new THREE.SphereGeometry(r, 8, 6), color, mat(pos, [0, 0, 0], scale)); }
  plane(w, h, color, pos, rot) { return this.add(new THREE.PlaneGeometry(w, h), color, mat(pos, rot)); }

  // vary colour by +-amount per face (gives the low poly "faceted" look)
  static varied(base, amt = 0.08, seed = 3) {
    const b = col(base);
    return (cx, cy, cz, i) => { const k = 1 + (hash3(i * 0.37 + seed, i * 0.11, seed) - 0.5) * 2 * amt; return new THREE.Color(b.r * k, b.g * k, b.b * k); };
  }

  build(material = lpMaterial) {
    if (!this.geos.length) return new THREE.Group();
    const merged = mergeGeometries(this.geos, false);
    merged.computeBoundingSphere();
    for (const g of this.geos) g.dispose();
    this.geos = [];
    return new THREE.Mesh(merged, material);
  }
}

export function disposeTree(obj) {
  if (obj.userData && obj.userData.noDispose) return;   // characters dispose themselves (their geometry is shared)
  for (const c of [...obj.children]) disposeTree(c);
  if (obj.geometry) obj.geometry.dispose();
  if (obj.material) { const ms = Array.isArray(obj.material) ? obj.material : [obj.material]; for (const m of ms) { if (m !== lpMaterial && !m.userData.shared) { m.map?.dispose(); m.dispose(); } } }
}

export function canvasTexture(w, h, draw, nearest = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  t.anisotropy = 4;
  return t;
}

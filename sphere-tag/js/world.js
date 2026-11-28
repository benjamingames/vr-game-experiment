// Sphere Tag: collision world.
// Everything solid is a signed-distance primitive. A "sphere cast" is a sphere trace through them,
// which is all the Gorilla Tag locomotion port needs (Unity's Physics.SphereCast / Raycast).
import * as THREE from 'three';

const EPS = 0.0005;

export class World {
  constructor() { this.cols = []; this._cand = []; }

  _push(c, min, max) { c.min = min; c.max = max; c.id = this.cols.length; this.cols.push(c); return c; }

  // axis-aligned box from centre + half extents
  box(cx, cy, cz, hx, hy, hz, opts = {}) {
    const c = { kind: 'box', cx, cy, cz, hx, hy, hz, ...opts };
    c.sdf = (x, y, z) => {
      const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy, qz = Math.abs(z - cz) - hz;
      const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0, oz = qz > 0 ? qz : 0;
      return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0);
    };
    return this._push(c, [cx - hx, cy - hy, cz - hz], [cx + hx, cy + hy, cz + hz]);
  }

  // box from min/max corner
  boxMM(x0, y0, z0, x1, y1, z1, opts) {
    return this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, opts);
  }

  // oriented box (euler XYZ rotation in radians)
  obb(cx, cy, cz, hx, hy, hz, rx = 0, ry = 0, rz = 0, opts = {}) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
    const e = m.elements; // column major; local = R^T * d
    const r00 = e[0], r10 = e[1], r20 = e[2], r01 = e[4], r11 = e[5], r21 = e[6], r02 = e[8], r12 = e[9], r22 = e[10];
    const c = { kind: 'obb', cx, cy, cz, hx, hy, hz, ...opts };
    c.sdf = (x, y, z) => {
      const dx = x - cx, dy = y - cy, dz = z - cz;
      const lx = r00 * dx + r10 * dy + r20 * dz, ly = r01 * dx + r11 * dy + r21 * dz, lz = r02 * dx + r12 * dy + r22 * dz;
      const qx = Math.abs(lx) - hx, qy = Math.abs(ly) - hy, qz = Math.abs(lz) - hz;
      const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0, oz = qz > 0 ? qz : 0;
      return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0);
    };
    const ex = Math.abs(r00) * hx + Math.abs(r01) * hy + Math.abs(r02) * hz;
    const ey = Math.abs(r10) * hx + Math.abs(r11) * hy + Math.abs(r12) * hz;
    const ez = Math.abs(r20) * hx + Math.abs(r21) * hy + Math.abs(r22) * hz;
    return this._push(c, [cx - ex, cy - ey, cz - ez], [cx + ex, cy + ey, cz + ez]);
  }

  // vertical cylinder from y0 to y1
  cyl(cx, cz, r, y0, y1, opts = {}) {
    const c = { kind: 'cyl', cx, cz, r, y0, y1, ...opts };
    const ym = (y0 + y1) / 2, hh = (y1 - y0) / 2;
    c.sdf = (x, y, z) => {
      const dr = Math.hypot(x - cx, z - cz) - r, dy = Math.abs(y - ym) - hh;
      const a = dr > 0 ? dr : 0, b = dy > 0 ? dy : 0;
      return Math.min(Math.max(dr, dy), 0) + Math.sqrt(a * a + b * b);
    };
    return this._push(c, [cx - r, y0, cz - r], [cx + r, y1, cz + r]);
  }

  sphere(cx, cy, cz, r, opts = {}) {
    const c = { kind: 'sphere', cx, cy, cz, r, ...opts };
    c.sdf = (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r;
    return this._push(c, [cx - r, cy - r, cz - r], [cx + r, cy + r, cz + r]);
  }

  // invisible walls: you are kept INSIDE a box (x/z half extents, optional ceiling)
  boundsBox(cx, cz, hx, hz, ymax = 1e4) {
    const c = { kind: 'bounds' };
    c.sdf = (x, y, z) => Math.min(hx - Math.abs(x - cx), hz - Math.abs(z - cz), ymax - y);
    return this._push(c, [-1e9, -1e9, -1e9], [1e9, 1e9, 1e9]);
  }

  boundsCyl(cx, cz, R, ymax = 1e4) {
    const c = { kind: 'bounds' };
    c.sdf = (x, y, z) => Math.min(R - Math.hypot(x - cx, z - cz), ymax - y);
    return this._push(c, [-1e9, -1e9, -1e9], [1e9, 1e9, 1e9]);
  }

  // distance from point to the nearest solid (min over everything)
  dist(x, y, z) { let d = 1e9; for (const c of this.cols) { const v = c.sdf(x, y, z); if (v < d) d = v; } return d; }

  _gradient(c, x, y, z, out) {
    const h = 0.002;
    out.set(c.sdf(x + h, y, z) - c.sdf(x - h, y, z), c.sdf(x, y + h, z) - c.sdf(x, y - h, z), c.sdf(x, y, z + h) - c.sdf(x, y, z - h));
    if (out.lengthSq() < 1e-12) out.set(0, 1, 0); else out.normalize();
    return out;
  }

  // Sphere cast. origin: Vector3, radius, dir: any non-zero Vector3, maxDist.
  // Like Unity, colliders the sphere already overlaps at the start are ignored.
  // Returns null or { distance, point, normal, collider }.
  cast(origin, radius, dir, maxDist) {
    const len = dir.length();
    if (len < 1e-9 || maxDist <= 0) return null;
    const dx = dir.x / len, dy = dir.y / len, dz = dir.z / len;
    const ox = origin.x, oy = origin.y, oz = origin.z;
    // broad phase: swept AABB
    const ex = ox + dx * maxDist, ey = oy + dy * maxDist, ez = oz + dz * maxDist;
    const m = radius + 0.01;
    const minx = Math.min(ox, ex) - m, maxx = Math.max(ox, ex) + m;
    const miny = Math.min(oy, ey) - m, maxy = Math.max(oy, ey) + m;
    const minz = Math.min(oz, ez) - m, maxz = Math.max(oz, ez) + m;
    const cand = this._cand; cand.length = 0;
    for (const c of this.cols) {
      if (c.max[0] < minx || c.min[0] > maxx || c.max[1] < miny || c.min[1] > maxy || c.max[2] < minz || c.min[2] > maxz) {
        if (c.kind !== 'bounds') continue;
      }
      if (c.sdf(ox, oy, oz) - radius < -1e-4) continue; // started inside: ignored (Unity behaviour)
      cand.push(c);
    }
    if (!cand.length) return null;
    let t = 0, best = null;
    for (let it = 0; it < 80; it++) {
      const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
      let d = 1e9, bc = null;
      for (let i = 0; i < cand.length; i++) { const v = cand[i].sdf(px, py, pz) - radius; if (v < d) { d = v; bc = cand[i]; } }
      if (d < EPS) {
        const n = this._gradient(bc, px, py, pz, new THREE.Vector3());
        if (n.x * dx + n.y * dy + n.z * dz >= -1e-6) { t += 0.004; if (t > maxDist) return null; continue; } // moving away / sliding along
        best = { distance: t, point: new THREE.Vector3(px, py, pz).addScaledVector(n, -(d + radius)), normal: n, collider: bc };
        return best;
      }
      t += d;
      if (t > maxDist) return null;
    }
    return null;
  }

  raycast(origin, dir, maxDist) { return this.cast(origin, 0, dir, maxDist); }
}

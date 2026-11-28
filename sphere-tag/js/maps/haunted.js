// Sphere Tag: Be the Monster map 3, the Haunted House. A creaky mansion with candles, cobwebs, a coffin and a graveyard.
import * as THREE from 'three';
import { Batch, rng, mat } from '../lowpoly.js';
import { addLights, mapBoard } from './common.js';

export function buildHaunted(ctx) {
  const { group, world } = ctx; const rn = rng(666);
  const H = 3.4, T = 0.35, X = 14, Z = 10;
  addLights(group, { sky: 0x6a78b8, ground: 0x2a2030, sun: 0x8da0e0, sunPos: [-40, 60, -30], sunI: 0.7, hemiI: 1.45 });
  const b = new Batch(), fl = new Batch();   // fl: emissive things (flames, windows, fire, moon)
  const hv = (k, a = 0.12) => 1 - a + ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1 * a * 2;

  // ----- ground and house floor/ceiling -----
  const gr = new THREE.PlaneGeometry(130, 130, 40, 40); gr.rotateX(-Math.PI / 2);
  b.add(gr, null, null, (x, y, z, k) => { const path = Math.abs(x) < 2.1 && z > Z; return new THREE.Color(path ? '#5d554b' : '#2f3d2e').multiplyScalar(hv(k, 0.15)); });
  world.box(0, -1, 0, 70, 1, 70);
  const floor = new THREE.PlaneGeometry(2 * X, 2 * Z, 28, 20); floor.rotateX(-Math.PI / 2); floor.translate(0, 0.02, 0);
  b.add(floor, null, null, (x, y, z, k) => new THREE.Color(Math.floor(x * 2) % 2 ? '#4a3220' : '#3f2a1b').multiplyScalar(hv(k, 0.1)));
  const ceil = new THREE.PlaneGeometry(2 * X, 2 * Z, 14, 10); ceil.rotateX(Math.PI / 2); ceil.translate(0, H, 0);
  b.add(ceil, null, null, (x, y, z, k) => new THREE.Color('#2a1c14').multiplyScalar(hv(k, 0.1)));
  world.box(0, H + 0.4, 0, X + 1, 0.4, Z + 1);
  b.box(2 * X - 0.6, 0.08, 1.5, '#7a1620', [0, 0.06, 6]); // runner rug

  // ----- walls -----
  const wallCol = (x, y, z, k) => { const low = y < -H / 2 + 1.0; const s = Math.floor((x + z + 100) * 3) % 2; return new THREE.Color(low ? '#2d1d15' : (s ? '#5a2a30' : '#4e242a')).multiplyScalar(hv(k, 0.06)); };
  const outCol = (x, y, z, k) => new THREE.Color('#4a4650').multiplyScalar(hv(k, 0.12));
  const box = (x, y, z, hx, hy, hz, col = wallCol) => { b.add(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), null, mat([x, y, z]), col); world.box(x, y, z, hx, hy, hz); };
  // axis aligned wall from a to b along x (z const) or z (x const) with door gaps [[g0,g1],...]
  function wallX(z, x0, x1, gaps = [], col = wallCol) { let a = x0; for (const [g0, g1] of [...gaps, [x1, x1]]) { if (g0 > a) box((a + g0) / 2, H / 2, z, (g0 - a) / 2, H / 2, T / 2, col); if (g1 < x1) box((g0 + g1) / 2, (2.3 + H) / 2, z, (g1 - g0) / 2, (H - 2.3) / 2, T / 2, col); a = g1; } }
  function wallZ(x, z0, z1, gaps = [], col = wallCol) { let a = z0; for (const [g0, g1] of [...gaps, [z1, z1]]) { if (g0 > a) box(x, H / 2, (a + g0) / 2, T / 2, H / 2, (g0 - a) / 2, col); if (g1 < z1) box(x, (2.3 + H) / 2, (g0 + g1) / 2, T / 2, (H - 2.3) / 2, (g1 - g0) / 2, col); a = g1; } }
  wallX(Z, -X, X, [[-1.3, 1.3]], outCol); wallX(-Z, -X, X, [], outCol); wallZ(-X, -Z, Z, [], outCol); wallZ(X, -Z, Z, [], outCol);
  wallZ(-4, -Z, Z, [[4.4, 6.2], [-6.2, -4.4]]); wallZ(4, -Z, Z, [[4.4, 6.2], [-6.2, -4.4]]);
  wallX(0, -X, -4, [[-9.2, -7.4]]); wallX(0, 4, X, [[7.4, 9.2]]); wallX(2, -4, 4, [[-1.2, 1.2]]);
  // door frames
  for (const [x, z, rot] of [[0, Z, 0], [-4, 5.3, 1.57], [4, 5.3, 1.57], [-4, -5.3, 1.57], [4, -5.3, 1.57], [-8.3, 0, 0], [8.3, 0, 0], [0, 2, 0]]) { const w = (x === 0 && z === Z) ? 2.7 : 1.9; b.box(w, 0.14, 0.5, '#2a1a10', [x, 2.3, z], [0, rot, 0]); const o = (w / 2); for (const s of [-1, 1]) b.box(0.14, 2.3, 0.5, '#2a1a10', [x + Math.cos(rot) * s * o, 1.15, z - Math.sin(rot) * s * o], [0, rot, 0]); }
  // roof, chimney
  for (const s of [-1, 1]) { const run = X + 1.4, rise = 3.9, len = Math.hypot(run, rise); b.add(new THREE.BoxGeometry(len, 0.3, 2 * Z + 2.6), null, mat([s * run / 2, H + rise / 2 + 0.1, 0], [0, 0, -s * Math.atan2(rise, run)]), (x, y, z, k) => new THREE.Color('#2c2733').multiplyScalar(hv(k, 0.2))); }
  b.box(0.6, H + 3.2, 2 * Z + 2.6, '#2c2733', [0, H + 3.7, 0]); b.box(1.6, 3.2, 1.6, '#3b3640', [8, H + 3.2, -4]);

  // ----- windows (cold moonlight) -----
  for (const x of [-10, -6, 6, 10]) for (const [z, s] of [[Z, 1], [-Z, -1]]) { fl.box(1.2, 1.5, 0.05, '#7f9de0', [x, 1.9, z + s * (T / 2 + 0.01)]); b.box(1.5, 0.1, 0.12, '#1a0f0a', [x, 2.7, z + s * (T / 2 + 0.03)]); b.box(0.08, 1.5, 0.12, '#1a0f0a', [x, 1.9, z + s * (T / 2 + 0.03)]); }
  for (const x of [-X, X]) for (const z of [-6, 6]) fl.box(0.05, 1.5, 1.2, '#7f9de0', [x + Math.sign(x) * (T / 2 + 0.01), 1.9, z]);

  // ----- furniture (box primitives) -----
  const table = (x, z, w, d, c = '#4a2e1c') => { b.box(w, 0.1, d, c, [x, 0.85, z]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.12, 0.85, 0.12, c, [x + sx * (w / 2 - 0.15), 0.42, z + sz * (d / 2 - 0.15)]); world.box(x, 0.45, z, w / 2, 0.45, d / 2); };
  const chair = (x, z, yaw) => { b.box(0.5, 0.08, 0.5, '#3a2415', [x, 0.5, z], [0, yaw, 0]); b.box(0.5, 0.7, 0.07, '#3a2415', [x + Math.sin(yaw) * 0.22, 0.9, z + Math.cos(yaw) * 0.22], [0, yaw, 0]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.06, 0.5, 0.06, '#2c1a10', [x + Math.cos(yaw) * sx * 0.2 + Math.sin(yaw) * sz * 0.2, 0.25, z - Math.sin(yaw) * sx * 0.2 + Math.cos(yaw) * sz * 0.2]); world.box(x, 0.5, z, 0.25, 0.5, 0.25); };
  const candles = [];
  const candle = (x, y, z, hh = 0.25) => { b.cyl(0.04, 0.04, hh, 6, '#e8dcb8', [x, y + hh / 2, z]); fl.cone(0.035, 0.1, 5, '#ffb347', [x, y + hh + 0.06, z]); candles.push([x, y + hh + 0.1, z]); };
  const shelf = (x, z, yaw, len = 4) => {
    const c = n => ['#7a2b2b', '#2b4f7a', '#2f6a3a', '#8a6a2a', '#5a2f6a', '#3a3a3a'][n % 6], al = [Math.cos(yaw), -Math.sin(yaw)], nr = [Math.sin(yaw), Math.cos(yaw)];
    b.box(len, 2.6, 0.5, '#2a1a10', [x, 1.3, z], [0, yaw, 0]);
    for (let s = 0; s < 5; s++) for (let k = 0; k < len * 5 - 1; k++) { const lx = -len / 2 + 0.15 + k * 0.2; b.box(0.15, 0.36, 0.3, c(k * 3 + s * 7), [x + al[0] * lx + nr[0] * 0.14, 0.4 + s * 0.46, z + al[1] * lx + nr[1] * 0.14], [0, yaw, 0]); }
    world.obb(x, 1.3, z, len / 2, 1.3, 0.25, 0, yaw, 0);
  };
  // library (x -14..-4, z 0..10)
  shelf(-13.5, 3, Math.PI / 2, 5.5); shelf(-13.5, 8.2, Math.PI / 2, 3.2); table(-8.5, 5, 1.8, 1, '#3a2415'); chair(-8.5, 6.2, Math.PI); chair(-8.5, 3.8, 0); candle(-8.5, 0.9, 5);
  b.box(2.2, 0.06, 1.6, '#2b3a5a', [-8.5, 0.05, 5]);
  // dining (x 4..14, z 0..10)
  table(9, 5, 4.6, 1.5); for (let i = -1; i <= 1; i++) { chair(9 + i * 1.4, 3.7, 0); chair(9 + i * 1.4, 6.3, Math.PI); } chair(11.7, 5, -Math.PI / 2); chair(6.3, 5, Math.PI / 2); candle(8, 0.9, 5); candle(10, 0.9, 5);
  b.box(0.6, 1.2, 2.4, '#2f1e12', [13.4, 0.6, 2]); world.box(13.4, 0.6, 2, 0.3, 0.6, 1.2);
  // kitchen (x -14..-4, z -10..0)
  b.box(0.8, 0.95, 8, '#6a6a6a', [-13.4, 0.48, -5]); world.box(-13.4, 0.48, -5, 0.4, 0.48, 4); b.box(2.6, 0.95, 1.2, '#6a6a6a', [-8.5, 0.48, -5]); world.box(-8.5, 0.48, -5, 1.3, 0.48, 0.6);
  for (let i = 0; i < 4; i++) { b.cyl(0.15, 0.12, 0.2, 7, '#222', [-8.5 + (i - 1.5) * 0.5, 1.05, -5]); b.cyl(0.02, 0.02, 0.5, 4, '#555', [-9.5 + i * 0.7, H - 0.25, -5]); b.cyl(0.14, 0.1, 0.16, 7, '#3a3a3a', [-9.5 + i * 0.7, H - 0.6, -5]); }
  // bedroom (x 4..14, z -10..0)
  b.box(2.2, 0.5, 3, '#3a2415', [11, 0.3, -7.5]); b.box(2.0, 0.28, 2.8, '#7a1620', [11, 0.7, -7.2]); b.box(1.6, 0.18, 0.6, '#ddd', [11, 0.92, -8.6]); b.box(2.2, 1.6, 0.15, '#3a2415', [11, 0.9, -9.1]); world.box(11, 0.5, -7.5, 1.1, 0.5, 1.5);
  b.box(1.4, 2.4, 0.7, '#2f1e12', [5.2, 1.2, -9.4]); world.box(5.2, 1.2, -9.4, 0.7, 1.2, 0.35); b.box(0.5, 0.55, 0.5, '#3a2415', [13, 0.28, -7.4]); world.box(13, 0.28, -7.4, 0.25, 0.28, 0.25); candle(13, 0.55, -7.4);
  // study (x -4..4, z -10..2): fireplace, coffin, candelabras
  b.box(3.4, 2.4, 0.7, '#3b3640', [0, 1.2, -9.5]); b.box(2.0, 1.3, 0.72, '#0d0a0a', [0, 0.75, -9.5]); fl.cone(0.55, 0.9, 6, '#ff7a2a', [0, 0.65, -9.4]); fl.cone(0.3, 0.7, 5, '#ffd36a', [0, 0.6, -9.4]); world.box(0, 1.2, -9.5, 1.7, 1.2, 0.35);
  b.box(1.3, 0.7, 2.7, '#1b1210', [0, 0.45, -5.4]); b.box(1.1, 0.12, 2.5, '#2b1c16', [0, 0.85, -5.4]); b.box(0.2, 0.05, 0.8, '#d8c8a0', [0, 0.93, -5.4]); world.box(0, 0.45, -5.4, 0.65, 0.45, 1.35);
  for (const [x, z] of [[-2.8, -3], [2.8, -3], [-2.8, -8], [2.8, -8]]) { b.cyl(0.05, 0.1, 1.4, 6, '#3a3a3a', [x, 0.7, z]); candle(x, 1.4, z, 0.2); }
  // foyer (x -4..4, z 2..10): chandelier, pillars, coat stand
  b.torus(0.9, 0.04, 14, 4, '#3a3a3a', [0, H - 0.8, 6], [Math.PI / 2, 0, 0]); b.cyl(0.03, 0.03, 0.8, 4, '#333', [0, H - 0.4, 6]); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; candle(Math.cos(a) * 0.9, H - 0.85, 6 + Math.sin(a) * 0.9, 0.16); }
  for (const x of [-3, 3]) { b.cyl(0.3, 0.34, H, 8, '#5a5560', [x, H / 2, 8.6]); world.cyl(x, 8.6, 0.34, 0, H); }
  b.cyl(0.04, 0.04, 1.7, 4, '#3a2415', [2.8, 0.85, 3]); for (let k = 0; k < 4; k++) b.box(0.3, 0.03, 0.03, '#3a2415', [2.8 + Math.cos(k * 1.6) * 0.15, 1.6, 3 + Math.sin(k * 1.6) * 0.15], [0, k * 1.6, 0.3]);
  // portraits with creepy eyes
  for (const [x, y, z, rot] of [[-3.7, 2.1, 7, Math.PI / 2], [3.7, 2.1, 7, -Math.PI / 2], [-3.7, 2.1, -3, Math.PI / 2], [3.7, 2.1, -3, -Math.PI / 2], [-10, 2.0, -9.7, 0], [10, 2.0, 9.7, Math.PI]]) {
    b.box(1.0, 1.3, 0.1, '#7a5a22', [x, y, z], [0, rot, 0]); b.box(0.8, 1.1, 0.12, '#1e1a28', [x, y, z], [0, rot, 0]);
    const ox = Math.sin(rot) * 0.07, oz = Math.cos(rot) * 0.07; for (const s of [-1, 1]) fl.sphere(0.04, '#e8f0a0', [x + Math.cos(rot) * s * 0.14 + ox, y + 0.1, z - Math.sin(rot) * s * 0.14 + oz]);
  }
  // cobwebs in the corners
  for (let k = 0; k < 24; k++) { const cx = [-X + 0.3, X - 0.3, -3.8, 3.8][k % 4], cz = [-Z + 0.3, Z - 0.3, 1.8, -1][k % 3 ? 1 : 0] * (k % 2 ? 1 : -1) * 0.9; b.add(new THREE.CircleGeometry(0.55, 3), '#cfcfd6', mat([cx + (k % 4 < 2 ? Math.sign(-cx) * 0.02 : 0), H - 0.5, cz], [(rn() - 0.5) * 0.5, rn() * 3, rn() * 3])); }

  // ----- yard: fence, gravestones, dead trees, moon -----
  for (let i = -17; i <= 17; i++) for (const [x, z] of [[i * 2, 36], [i * 2, -36], [36, i * 2], [-36, i * 2]]) { b.box(0.07, 1.7, 0.07, '#1a1a20', [x, 0.85, z]); b.cone(0.08, 0.25, 4, '#1a1a20', [x, 1.8, z]); }
  b.box(72, 0.06, 0.06, '#1a1a20', [0, 1.3, 36]); b.box(72, 0.06, 0.06, '#1a1a20', [0, 1.3, -36]); b.box(0.06, 0.06, 72, '#1a1a20', [36, 1.3, 0]); b.box(0.06, 0.06, 72, '#1a1a20', [-36, 1.3, 0]);
  for (let n = 0; n < 40; n++) { const x = (rn() - 0.5) * 66, z = (rn() - 0.5) * 66; if (Math.abs(x) < X + 3 && Math.abs(z) < Z + 3) continue; if (Math.abs(x) < 2.6 && z > Z) continue; const h = 0.8 + rn() * 0.6, ry = (rn() - 0.5) * 0.4; b.box(0.7, h, 0.18, '#6a6a72', [x, h / 2, z], [0, ry, (rn() - 0.5) * 0.2]); b.cyl(0.35, 0.35, 0.18, 8, '#6a6a72', [x, h, z], [Math.PI / 2, ry, 0]); world.cyl(x, z, 0.4, 0, h); }
  for (let n = 0; n < 16; n++) { const x = (rn() - 0.5) * 68, z = (rn() - 0.5) * 68; if (Math.abs(x) < X + 4 && Math.abs(z) < Z + 4) continue; const h = 4 + rn() * 3; b.cyl(0.15, 0.4, h, 6, '#1d1a1c', [x, h / 2, z]); world.cyl(x, z, 0.4, 0, h); for (let k = 0; k < 4; k++) { const a = rn() * 6.28; b.box(0.1, 1.8 + rn(), 0.1, '#1d1a1c', [x + Math.cos(a) * 0.6, h * 0.6 + k * 0.4, z + Math.sin(a) * 0.6], [Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9]); } }
  fl.add(new THREE.IcosahedronGeometry(7, 1), '#f3f0d8', mat([-40, 52, -60]));

  group.add(b.build()); const flames = fl.build(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); group.add(flames);

  // ----- lights that flicker -----
  const lamps = [];
  for (const [x, y, z, c, i] of [[0, 2.3, 6, 0xffa347, 16], [-8.5, 1.9, 5, 0xffa347, 14], [9, 1.9, 5, 0xffa347, 14], [0, 1.3, -8.3, 0xff7a2a, 18], [11, 1.9, -7.4, 0xffa347, 12], [-9, 2.2, -5, 0xffa347, 10], [0, 2.4, -4, 0xffa347, 10]]) { const l = new THREE.PointLight(c, i, 13, 2); l.position.set(x, y, z); group.add(l); lamps.push(l); }
  ctx.updaters.push(() => { const t = performance.now() * 0.001; lamps.forEach((l, k) => { l.intensity = (l.userData.base ??= l.intensity) * (0.85 + Math.sin(t * (9 + k) + k) * 0.08 + Math.sin(t * 23 + k * 3) * 0.05); }); });

  mapBoard(ctx, 4.2, 1.52, 21.5, -0.25, 'monster');
  const rooms = [[-9, 5], [-9, 2], [9, 5], [9, 2], [-9, -5], [-8, -7], [9, -5], [8, -7], [0, 6], [0, -3], [2, 7], [-2, -6], [-6, 8], [6, 8], [-11, -2], [11, -2], [0, 12], [0, 24], [-18, 14], [18, 14], [-18, -14], [18, -14], [20, 0], [-20, 0]];
  const spots = () => { const [x, z] = rooms[Math.floor(rn() * rooms.length)]; return [x + (rn() - 0.5) * 2, z + (rn() - 0.5) * 2]; };
  return { name: 'Haunted House', mode: 'monster', spawn: { x: 0, y: 0, z: 24, yaw: 0 }, killY: -6, floorY: 0, npcCount: 8, npcSpot: spots, atmosphere: { bg: 0x0a0c18, fog: 0x0d1020, near: 8, far: 58 } };
}

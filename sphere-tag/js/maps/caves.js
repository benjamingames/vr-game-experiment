// Sphere Tag: Be the Monster map 2, the Caves. A cellular-automata cavern: dark rock, stalactites, glowing crystals.
import * as THREE from 'three';
import { Batch, rng, mat } from '../lowpoly.js';
import { addLights, mapBoard } from './common.js';

export function buildCaves(ctx) {
  const { group, world } = ctx; const rn = rng(4242);
  const N = 36, CS = 3.4, HALF = N * CS / 2, CEIL = 7.4;
  addLights(group, { sky: 0xa8b8e8, ground: 0x7a6552, sun: 0x8899cc, sunPos: [10, 60, 5], sunI: 0.4, hemiI: 1.9 });
  // carve the cave
  let g = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => (i === 0 || j === 0 || i === N - 1 || j === N - 1 || rn() < 0.46 ? 1 : 0)));
  for (let it = 0; it < 4; it++) g = g.map((row, i) => row.map((v, j) => { let c = 0; for (let a = -1; a <= 1; a++) for (let d = -1; d <= 1; d++) { const x = i + a, y = j + d; if ((a || d) && (x < 0 || y < 0 || x >= N || y >= N || g[x][y])) c++; } return c >= 5 ? 1 : 0; }));
  const mid = N >> 1; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (Math.hypot(i - mid, j - mid) < 3.2) g[i][j] = 0;
  const reach = Array.from({ length: N }, () => Array(N).fill(false)), q = [[mid, mid]]; reach[mid][mid] = true;
  while (q.length) { const [i, j] = q.pop(); for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + d; if (x >= 0 && y >= 0 && x < N && y < N && !g[x][y] && !reach[x][y]) { reach[x][y] = true; q.push([x, y]); } } }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (!g[i][j] && !reach[i][j]) g[i][j] = 1;
  const cx = i => (i - N / 2 + 0.5) * CS, cz = j => (j - N / 2 + 0.5) * CS;
  const nearOpen = (i, j) => { for (let a = -1; a <= 1; a++) for (let d = -1; d <= 1; d++) { const x = i + a, y = j + d; if (x >= 0 && y >= 0 && x < N && y < N && !g[x][y]) return true; } return false; };
  const open = []; for (let i = 1; i < N - 1; i++) for (let j = 1; j < N - 1; j++) if (!g[i][j] && Math.hypot(i - mid, j - mid) > 5) open.push([i, j]);

  const b = new Batch(), rocks = ['#4a4640', '#57524a', '#3e3b37', '#5d554b'];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (!g[i][j] || !nearOpen(i, j)) continue;
    const x = cx(i), z = cz(j), r = 2.2 + rn() * 0.7;
    b.ico(r, 1, rocks[(i * 7 + j * 3) % 4], [x, CEIL * 0.4, z], [0, rn() * 6, 0], [1, CEIL * 0.42 / r * 1.1, 1], 0.2, (i * 31 + j) | 0);
    world.cyl(x, z, 1.85, -1, CEIL + 1);
  }
  // floor and ceiling
  const fl = new THREE.PlaneGeometry(N * CS, N * CS, N * 2, N * 2); fl.rotateX(-Math.PI / 2);
  b.add(fl, null, null, (x, y, z, k) => new THREE.Color(((Math.sin(x * 0.4) * Math.cos(z * 0.33)) > 0.5 ? '#4b4137' : '#3c342c')).multiplyScalar(0.85 + ((Math.sin(k * 5.3) * 1e4) % 1 + 1) % 1 * 0.3));
  const ce = new THREE.PlaneGeometry(N * CS, N * CS, N, N); ce.rotateX(Math.PI / 2); ce.translate(0, CEIL, 0);
  b.add(ce, null, null, (x, y, z, k) => new THREE.Color('#2e2a27').multiplyScalar(0.8 + (k % 5) * 0.06));
  world.box(0, -1, 0, HALF + 2, 1, HALF + 2); world.boundsBox(0, 0, HALF - 2, HALF - 2, CEIL - 0.1);
  // stalactites / stalagmites (decoration)
  for (let n = 0; n < 150; n++) {
    const [i, j] = open[Math.floor(rn() * open.length)], x = cx(i) + (rn() - 0.5) * CS, z = cz(j) + (rn() - 0.5) * CS, s = 0.3 + rn() * 0.5;
    b.cone(s * 0.5, 1.5 + rn() * 2, 5, '#6a6258', [x, CEIL - 1, z], [Math.PI, 0, 0]);
    if (n % 2) b.cone(s * 0.55, 0.8 + rn() * 1.4, 5, '#5a5248', [x + 0.4, 0.5, z + 0.3]);
  }
  group.add(b.build());

  // glowing crystals with a few real lights
  const cb = new Batch(), cols = [['#46e0ff', 0x46e0ff], ['#ff4fd8', 0xff4fd8], ['#7bff9a', 0x7bff9a], ['#b88cff', 0xb88cff]];
  const clusters = [];
  for (let n = 0; n < 34; n++) {
    const [i, j] = open[Math.floor(rn() * open.length)], [c, hex] = cols[n % 4], x = cx(i) + (rn() - 0.5) * 2, z = cz(j) + (rn() - 0.5) * 2;
    for (let k = 0; k < 4; k++) cb.cone(0.12 + rn() * 0.1, 0.6 + rn() * 0.9, 5, c, [x + (rn() - 0.5) * 0.7, 0.4, z + (rn() - 0.5) * 0.7], [(rn() - 0.5) * 0.7, 0, (rn() - 0.5) * 0.7]);
    clusters.push({ x, z, hex });
  }
  group.add(cb.build(new THREE.MeshBasicMaterial({ vertexColors: true })));
  const lights = [];
  for (let n = 0; n < 5; n++) { const c = clusters[n * 6 % clusters.length]; const l = new THREE.PointLight(c.hex, 14, 16, 2); l.position.set(c.x, 1.6, c.z); group.add(l); lights.push(l); }
  // camp fire at the spawn
  const fire = new THREE.PointLight(0xff8a3a, 18, 16, 2); fire.position.set(0, 1.2, -1.2); group.add(fire);
  const fb = new Batch(); fb.cone(0.28, 0.7, 6, '#ff9a2e', [0, 0.45, -1.2]); fb.cone(0.16, 0.5, 5, '#ffe27a', [0, 0.5, -1.2]);
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; fb.box(0.5, 0.1, 0.1, '#4a3320', [Math.cos(a) * 0.4, 0.07, -1.2 + Math.sin(a) * 0.4], [0, -a, 0]); }
  group.add(fb.build(new THREE.MeshBasicMaterial({ vertexColors: true })));
  ctx.updaters.push((dt) => { const t = performance.now() * 0.001; fire.intensity = 15 + Math.sin(t * 13) * 2 + Math.sin(t * 7.3) * 2; lights.forEach((l, k) => { l.intensity = 13 + Math.sin(t * 1.3 + k) * 3; }); });
  mapBoard(ctx, 0, 1.52, -3.2, 0, 'monster');
  world.cyl(0, -1.2, 0.5, 0, 0.3);
  const spots = () => { const [i, j] = open[Math.floor(rn() * open.length)]; return [cx(i) + (rn() - 0.5) * 1.5, cz(j) + (rn() - 0.5) * 1.5]; };
  return { name: 'Caves', mode: 'monster', spawn: { x: 0, y: 0, z: 1.5, yaw: 0 }, killY: -6, floorY: 0, npcCount: 8, npcSpot: spots, atmosphere: { bg: 0x06080c, fog: 0x06080c, near: 4, far: 36 } };
}

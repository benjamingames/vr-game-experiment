// Sphere Tag: Be the Monster map 1, the Backrooms. Endless yellow halls, damp carpet, buzzing fluorescent lights.
import * as THREE from 'three';
import { Batch, rng, mat } from '../lowpoly.js';
import { addLights, mapBoard } from './common.js';

export function buildBackrooms(ctx) {
  const { group, world } = ctx; const rn = rng(1111);
  const N = 11, CS = 4.2, H = 2.9, T = 0.24, HALF = N * CS / 2;
  addLights(group, { sky: 0xfff3b8, ground: 0xb59f55, sun: 0xfff6c8, sunPos: [10, 50, 5], sunI: 0.25, hemiI: 1.55 });

  // maze (depth first), then knock out extra walls so there are loops and a clear start area
  const wallE = Array.from({ length: N }, () => Array(N).fill(true)), wallS = Array.from({ length: N }, () => Array(N).fill(true)), seen = Array.from({ length: N }, () => Array(N).fill(false));
  const stack = [[N >> 1, N >> 1]]; seen[N >> 1][N >> 1] = true;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1], nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => i + a >= 0 && j + b >= 0 && i + a < N && j + b < N && !seen[i + a][j + b]);
    if (!nb.length) { stack.pop(); continue; }
    const [a, b] = nb[Math.floor(rn() * nb.length)];
    if (a === 1) wallE[i][j] = false; else if (a === -1) wallE[i - 1][j] = false; else if (b === 1) wallS[i][j] = false; else wallS[i][j - 1] = false;
    seen[i + a][j + b] = true; stack.push([i + a, j + b]);
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (i < N - 1 && rn() < 0.2) wallE[i][j] = false; if (j < N - 1 && rn() < 0.2) wallS[i][j] = false;
    const c = N >> 1; if (i >= c - 1 && i <= c + 1 && j >= c - 1 && j <= c + 1) { if (i < c + 1) wallE[i][j] = false; if (j < c + 1) wallS[i][j] = false; }
    if (i >= 1 && i <= 3 && j >= 7 && j <= 9) { if (i < 3) wallE[i][j] = false; if (j < 9) wallS[i][j] = false; }   // a big hall
  }
  const cx = i => (i - N / 2 + 0.5) * CS, cz = j => (j - N / 2 + 0.5) * CS;
  const b = new Batch(), paper = '#d3c35a';
  const wallColor = (x, y, z, k) => { const lower = y < -H / 2 + 0.95; const stripe = Math.floor((x + z + 100) * 2.6) % 2; const base = lower ? (stripe ? '#a99a46' : '#9a8c3e') : (stripe ? paper : '#c8b94f'); const v = 0.94 + ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.1; return new THREE.Color(base).multiplyScalar(v); };
  const wall = (x, z, lx, lz) => { b.add(new THREE.BoxGeometry(lx, H, lz), null, mat([x, H / 2, z]), wallColor); world.box(x, H / 2, z, lx / 2, H / 2, lz / 2); };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (wallE[i][j]) wall(cx(i) + CS / 2, cz(j), T, CS + T);
    if (wallS[i][j]) wall(cx(i), cz(j) + CS / 2, CS + T, T);
  }
  wall(0, -HALF, N * CS + T, T); wall(0, HALF, N * CS + T, T); wall(-HALF, 0, T, N * CS + T); wall(HALF, 0, T, N * CS + T);

  // floor carpet with stains, ceiling tiles
  const fl = new THREE.PlaneGeometry(N * CS + 2, N * CS + 2, N * 3, N * 3); fl.rotateX(-Math.PI / 2);
  b.add(fl, null, null, (x, y, z, k) => { const stain = Math.sin(x * 0.7) * Math.cos(z * 0.55) + Math.sin((x + z) * 0.3) > 1.3; const v = 0.9 + ((Math.sin(k * 7.13) * 4e4) % 1 + 1) % 1 * 0.18; return new THREE.Color(stain ? '#6b5f2d' : '#8f7f3f').multiplyScalar(v); });
  const ce = new THREE.PlaneGeometry(N * CS + 2, N * CS + 2, N * 2, N * 2); ce.rotateX(Math.PI / 2); ce.translate(0, H, 0);
  b.add(ce, null, null, (x, y, z, k) => new THREE.Color(((Math.floor(x / 1.2) + Math.floor(z / 1.2)) & 1) ? '#cbc08a' : '#d9d09b').multiplyScalar(0.96 + (k % 3) * 0.02));
  world.box(0, -1, 0, HALF + 2, 1, HALF + 2); world.box(0, H + 1, 0, HALF + 2, 1, HALF + 2);
  // a few columns in the big hall
  for (const [i, j] of [[1, 7], [3, 7], [1, 9], [3, 9], [2, 8]]) { const x = cx(i) + CS / 2, z = cz(j) + CS / 2; b.box(0.7, H, 0.7, '#c4b550', [x, H / 2, z]); world.box(x, H / 2, z, 0.35, H / 2, 0.35); }
  group.add(b.build());

  // fluorescent panels (some flicker, some are dead)
  const lights = new Batch(), flick = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const r = rn(); if (r < 0.14) continue; const x = cx(i), z = cz(j);
    if (r > 0.94 && flick.length < 6) { const m = new Batch(); m.box(1.3, 0.05, 0.5, '#fffbe2', [x, H - 0.03, z]); const mesh = m.build(new THREE.MeshBasicMaterial({ vertexColors: true })); group.add(mesh); flick.push({ mesh, t: rn() * 5 }); }
    else lights.box(1.3, 0.05, 0.5, '#fffbe2', [x, H - 0.03, z]);
  }
  group.add(lights.build(new THREE.MeshBasicMaterial({ vertexColors: true })));
  ctx.updaters.push((dt) => { for (const f of flick) { f.t -= dt; if (f.t < 0) { f.mesh.visible = !f.mesh.visible; f.t = f.mesh.visible ? 0.4 + Math.random() * 4 : 0.03 + Math.random() * 0.18; } } });

  // spawn in the middle, the board in front of you
  const mid = N >> 1, sx = cx(mid) + CS / 2 - CS / 2, sz = cz(mid);
  mapBoard(ctx, sx, 1.52, sz - 1.3, 0, 'monster');
  const spots = () => { for (let k = 0; k < 40; k++) { const i = Math.floor(rn() * N), j = Math.floor(rn() * N); if (Math.abs(i - mid) <= 1 && Math.abs(j - mid) <= 1) continue; return [cx(i) + (rn() - 0.5) * 2, cz(j) + (rn() - 0.5) * 2]; } return [cx(0), cz(0)]; };
  return {
    name: 'Backrooms', mode: 'monster', spawn: { x: sx, y: 0, z: sz + 1.2, yaw: 0 }, killY: -6, floorY: 0, npcCount: 7, npcSpot: spots,
    atmosphere: { bg: 0x1a1707, fog: 0x7c7430, near: 3, far: 26 },
  };
}

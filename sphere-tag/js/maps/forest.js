// Sphere Tag: Forest map. A giant tree stump in the middle, a wooden gazebo with the wardrobe, lots of trees,
// a rope swing set, and a zipline from the top of the stump to the gazebo roof.
import * as THREE from 'three';
import { Batch, rng, mat } from '../lowpoly.js';
import { addLights, mapBoard, makeSign, placePanel, addTree, addRock, addCloud } from './common.js';
import { Zip, Rope } from '../grab.js';
import { createWardrobe } from '../wardrobe.js';
import { coinText } from '../state.js';

export function buildForest(ctx) {
  const { group, world } = ctx; const rn = rng(7);
  addLights(group, { ground: 0xa9b184, hemiI: 1.25 });
  world.box(0, -5, 0, 400, 5, 400);
  world.boundsCyl(0, 0, 76, 200);

  // ---- ground (one big faceted plane) ----
  const gb = new Batch();
  const ground = new THREE.PlaneGeometry(260, 260, 52, 52); ground.rotateX(-Math.PI / 2);
  const gc = new THREE.Color();
  gb.add(ground, null, null, (x, y, z, i) => {
    const r = Math.hypot(x, z), dg = Math.hypot(x + 22, z - 14);
    const k = 0.92 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.16;
    if (r < 11.5 || dg < 10 || Math.hypot(x + 4, z - 16) < 5) return gc.set('#b48f5e').multiplyScalar(k).clone();
    if (r > 76) return gc.set('#3e8a47').multiplyScalar(k).clone();
    return gc.set(((Math.sin(x * 0.11) + Math.cos(z * 0.09)) > 0.4) ? '#6fba52' : '#5fae4f').multiplyScalar(k).clone();
  });
  group.add(gb.build());

  const b = new Batch();

  // ---- the giant stump ----
  {
    const H = 9, rb = 6.6, rt = 5.3;
    b.add(new THREE.CylinderGeometry(rt, rb, H, 14), null, mat([0, H / 2, 0]), (x, y, z, i) => {
      if (y > H / 2 - 0.01) return new THREE.Color('#dcb98a');
      const k = 0.88 + (((Math.sin(i * 9.1) * 1e4) % 1 + 1) % 1) * 0.2; return new THREE.Color('#8b5e3c').multiplyScalar(k);
    });
    for (let i = 0; i < 4; i++) b.cyl(4.6 - i * 1.15, 4.6 - i * 1.15, 0.03, 14, i % 2 ? '#c9a06c' : '#b88a55', [0, H + 0.02 + i * 0.01, 0]);
    world.cyl(0, 0, 5.9, 0, H);
    // flared roots
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + 0.2, len = 4.4 + (i % 3) * 0.7, pitch = -0.2;
      const px = Math.cos(a) * (6.2 + len / 2 - 1.1), pz = Math.sin(a) * (6.2 + len / 2 - 1.1);
      b.box(len, 1.5, 1.5, '#7d5233', [px, 0.35, pz], [0, -a, pitch]);
      world.obb(px, 0.35, pz, len / 2, 0.75, 0.75, 0, -a, pitch);
    }
    // wooden pegs spiralling up the stump so anyone can climb it
    for (let i = 0; i < 15; i++) {
      const a = 2.6 + i * 0.62, y = 1.0 + i * 0.52, rs = rb - (rb - rt) * (y / H) + 0.5;
      const px = Math.cos(a) * rs, pz = Math.sin(a) * rs;
      b.box(1.0, 0.2, 0.3, '#c8985c', [px, y, pz], [0, -a, 0]); world.obb(px, y, pz, 0.5, 0.1, 0.15, 0, -a, 0);
    }
    // a big knothole and some mushrooms on the roots
    b.ico(0.5, 1, '#3c2615', [Math.cos(0.9) * 6.1, 2.2, Math.sin(0.9) * 6.1], [0, 0, 0], [1, 1.3, 0.4], 0.1, 4);
    for (let i = 0; i < 6; i++) { const a = rn() * 6.28, r = 7.5 + rn() * 3; b.cyl(0.05, 0.07, 0.25, 5, '#f4efe0', [Math.cos(a) * r, 0.12, Math.sin(a) * r]); b.cone(0.22, 0.2, 6, i % 2 ? '#d93a3a' : '#e8a030', [Math.cos(a) * r, 0.34, Math.sin(a) * r]); }
  }

  // ---- gazebo ----
  const G = { x: -22, z: 14 };
  {
    const R = 6.2, wood = '#b88a58', dark = '#7d5a35';
    b.cyl(7, 7, 0.3, 8, '#a97d4c', [G.x, 0.15, G.z], [0, Math.PI / 8, 0]);
    world.cyl(G.x, G.z, 6.8, 0, 0.3);
    // entrance ramp (+x side) and back ramp (-x side)
    for (const s of [1, -1]) {
      const rx = G.x + s * 8.1; b.box(2.6, 0.25, 3.4, '#9a6f40', [rx, 0.15, G.z], [0, 0, -s * 0.12]);
      world.obb(rx, 0.15, G.z, 1.3, 0.125, 1.7, 0, 0, -s * 0.12);
    }
    for (let k = 0; k < 8; k++) {
      const a = (k * 45 + 22.5) * Math.PI / 180, px = G.x + Math.cos(a) * R, pz = G.z + Math.sin(a) * R;
      b.cyl(0.2, 0.22, 3.6, 7, wood, [px, 2.1, pz]); world.cyl(px, pz, 0.22, 0.3, 3.9);
      if (k !== 3 && k !== 7) {
        const al = (k + 1) * 45 * Math.PI / 180, ch = 2 * R * Math.sin(Math.PI / 8), mx = G.x + Math.cos(al) * R * Math.cos(Math.PI / 8), mz = G.z + Math.sin(al) * R * Math.cos(Math.PI / 8), th = -(al + Math.PI / 2);
        b.box(ch, 0.14, 0.18, dark, [mx, 1.35, mz], [0, th, 0]); b.box(ch, 0.12, 0.14, dark, [mx, 0.62, mz], [0, th, 0]);
        for (let j = -2; j <= 2; j++) { const ox = Math.cos(th) * j * ch / 5.5, oz = -Math.sin(th) * j * ch / 5.5; b.box(0.09, 0.8, 0.09, wood, [mx + ox, 0.95, mz + oz]); }
        world.obb(mx, 0.95, mz, ch / 2, 0.55, 0.12, 0, th, 0);
      }
    }
    b.cyl(7.6, 7.6, 0.25, 8, '#d6b27a', [G.x, 4.0, G.z], [0, Math.PI / 8, 0]); world.cyl(G.x, G.z, 7.4, 3.85, 4.15);
    b.cone(6.9, 3.0, 8, '#b4482f', [G.x, 5.65, G.z], [0, Math.PI / 8, 0]);
    b.cone(6.95, 0.35, 8, '#8c2f1f', [G.x, 4.3, G.z], [0, Math.PI / 8, 0]); b.cyl(6.6, 6.6, 0.06, 8, '#efd9ad', [G.x, 3.84, G.z], [0, Math.PI / 8, 0]);
    b.sphere(0.28, '#ffcc33', [G.x, 7.3, G.z]); b.cyl(0.06, 0.06, 0.6, 5, '#7d5a35', [G.x, 7.0, G.z]);
    // lanterns
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; b.sphere(0.2, '#ffe9a3', [G.x + Math.cos(a) * 5.4, 3.2, G.z + Math.sin(a) * 5.4]); }
  }

  // ---- trees, rocks ----
  const spawn = { x: -3.5, z: 16 };
  const zones = [[0, 0, 13], [G.x, G.z, 12], [spawn.x, spawn.z, 8], [22, -8, 10], [-8, 19, 4], [-7.5, 12.5, 6]];
  const placed = [];
  const okSpot = (x, z) => { for (const [zx, zz, r] of zones) if (Math.hypot(x - zx, z - zz) < r) return false; for (const [px, pz] of placed) if (Math.hypot(x - px, z - pz) < 3.6) return false; return true; };
  let tries = 0;
  while (placed.length < 46 && tries++ < 3000) {
    const a = rn() * Math.PI * 2, r = 13 + Math.sqrt(rn()) * 52, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!okSpot(x, z)) continue;
    const h = 7 + rn() * 7, type = rn() > 0.45 ? 'pine' : 'oak';
    addTree(b, x, z, h, type, rn); world.cyl(x, z, 0.3 + h * 0.03, 0, h * 0.62); placed.push([x, z]);
  }
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, r = 66 + rn() * 3, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 12 + rn() * 6; addTree(b, x, z, h, 'pine', rn); world.cyl(x, z, 0.6, 0, h * 0.62); }
  for (let i = 0; i < 16; i++) {
    const a = rn() * 6.28, r = 14 + rn() * 48, x = Math.cos(a) * r, z = Math.sin(a) * r, rad = 0.9 + rn() * 1.8;
    if (!okSpot(x, z)) continue; addRock(b, x, rad * 0.45, z, rad, i + 3); world.sphere(x, rad * 0.45, z, rad * 0.88);
  }

  // ---- Gorilla Tag style: rock cliff walls ringing the clearing, plus tall thin trees with plank platforms ----
  {
    const cl = ['#7b766c', '#8a8479', '#6c675e', '#948c7e'];
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * Math.PI * 2, r = 80 + rn() * 3, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 11 + rn() * 5, h = 20 + rn() * 14;
      b.ico(w, 1, cl[i % 4], [x, h * 0.35, z], [rn(), rn() * 6, rn()], [1, h / w * 0.9, 1], 0.28, 40 + i);
      world.cyl(x, z, w * 0.85, 0, h);
    }
    const lead = ['#4fae3c', '#3f9a35', '#63c24a'];
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2 + 0.3, r = 22 + (i % 4) * 11 + rn() * 4, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!okSpot(x, z)) continue;
      const h = 11 + rn() * 6, py = 4.2 + rn() * 3.4;
      b.cyl(0.32, 0.5, h, 7, '#7a5535', [x, h / 2, z]); world.cyl(x, z, 0.5, 0, h); placed.push([x, z]);
      for (let k = 0; k < 3; k++) { const q = rn() * 6.28; b.ico(2.1 + rn(), 1, lead[k], [x + Math.cos(q) * 1.4, h - 0.6 + k * 0.5, z + Math.sin(q) * 1.4], [0, 0, 0], [1, 0.8, 1], 0.2, i + k); }
      const pa = rn() * 6.28, L = 3.4;
      const px = x + Math.cos(pa) * L * 0.5, pz = z + Math.sin(pa) * L * 0.5;
      for (let j = 0; j < 4; j++) { const off = (j - 1.5) * 0.4; b.box(L, 0.1, 0.36, j % 2 ? '#d1a56b' : '#c19558', [px - Math.sin(pa) * off, py, pz + Math.cos(pa) * off], [0, -pa, 0]); }
      world.obb(px, py, pz, L / 2, 0.06, 0.8, 0, -pa, 0);
      b.box(0.14, 1.0, 0.14, '#7d5233', [x + Math.cos(pa) * L * 0.9, py - 0.5, z + Math.sin(pa) * L * 0.9], [0, 0, 0]);
    }
  }
  // fallen logs
  for (let i = 0; i < 6; i++) {
    const a = rn() * 6.28, r = 16 + rn() * 40, x = Math.cos(a) * r, z = Math.sin(a) * r, ry = rn() * 3;
    if (!okSpot(x, z)) continue; b.cyl(0.55, 0.55, 5, 7, '#7a5230', [x, 0.5, z], [0, ry, Math.PI / 2]); world.obb(x, 0.5, z, 2.5, 0.5, 0.5, 0, ry, 0, {}); // approx: obb along local x
  }
  // flowers
  for (let i = 0; i < 80; i++) { const a = rn() * 6.28, r = 8 + rn() * 55, x = Math.cos(a) * r, z = Math.sin(a) * r; b.sphere(0.12, ['#ff6b9a', '#ffe14d', '#ffffff', '#b78aff'][i % 4], [x, 0.14, z], [1, 0.7, 1]); }
  // backdrop hills
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + 0.2, r = 115 + rn() * 20; b.cone(30 + rn() * 20, 30 + rn() * 28, 6, i % 2 ? '#4f8f6b' : '#5a9b7a', [Math.cos(a) * r, 14, Math.sin(a) * r]); }
  // clouds
  for (let i = 0; i < 10; i++) { const a = rn() * 6.28, r = 20 + rn() * 90; addCloud(b, Math.cos(a) * r, 55 + rn() * 25, Math.sin(a) * r, 4 + rn() * 4, rn); }

  // ---- rope swing set ----
  {
    const SX = 22, SZ = -8;
    for (const s of [-1, 1]) { b.cyl(0.4, 0.5, 9.5, 7, '#6b4a2e', [SX + s * 5, 4.75, SZ]); world.cyl(SX + s * 5, SZ, 0.5, 0, 9.5); }
    b.box(11, 0.55, 0.55, '#7d5233', [SX, 9.2, SZ]); world.box(SX, 9.2, SZ, 5.5, 0.28, 0.28);
    for (let i = 0; i < 3; i++) { const rope = new Rope(new THREE.Vector3(SX - 2.8 + i * 2.8, 8.9, SZ), 7 + i * 0.4); ctx.ropes.push(rope); group.add(rope.mesh); }
    const s = makeSign(2.2, 0.7, [{ t: 'ROPE SWING', size: 64 }, { t: 'hold GRIP to hang on', size: 30, color: '#9ec3dd' }]); placePanel(ctx, s, SX, 2.2, SZ + 3.4, 0, { post: true });
  }

  // ---- zipline: top of the stump -> gazebo roof ----
  {
    const a = new THREE.Vector3(-3.2, 10.3, 3.0), bb = new THREE.Vector3(G.x + 4.5, 4.9, G.z - 2);
    const z = new Zip(a, bb); ctx.zips.push(z); group.add(z.mesh);
    b.cyl(0.12, 0.12, 2.6, 6, '#6b4a2e', [a.x, 9.0, a.z]); b.cyl(0.12, 0.12, 1.2, 6, '#6b4a2e', [bb.x, 4.6, bb.z]);
    const s = makeSign(2.0, 0.6, [{ t: 'ZIPLINE', size: 62 }, { t: 'grab the cable with GRIP', size: 26, color: '#9ec3dd' }]); placePanel(ctx, s, -3.2, 12.0, 3.0, 0, { post: false });
  }

  // ---- spawn: map board + welcome sign ----
  mapBoard(ctx, spawn.x - 5.2, 1.45, spawn.z + 3.2, Math.PI / 2);
  { const s = makeSign(3.2, 0.9, [{ t: 'SPHERE TAG', size: 80, color: '#ffb02e' }, { t: 'Forest', size: 34, color: '#9ec3dd' }]); placePanel(ctx, s, spawn.x - 4, 3.4, spawn.z - 3.5, Math.PI / 2, { post: true }); }
  { const s = makeSign(2.4, 0.65, [{ t: '< WARDROBE', size: 54 }, { t: 'go into the gazebo to change your look', size: 22, color: '#9ec3dd' }]); placePanel(ctx, s, G.x + 10.5, 2.0, G.z - 2.6, Math.PI / 2, { post: true }); }

  group.add(b.build());

  const wardrobe = createWardrobe(ctx, G.x, G.z, 0);
  ctx.updaters.push((dt, player) => wardrobe.update(dt, player));

  return {
    name: 'Forest',
    spawn: { x: spawn.x, y: 0, z: spawn.z, yaw: Math.PI / 2 },
    atmosphere: { bg: 0x8fd0f0, fog: 0xbfe4f6, near: 45, far: 190 },
    killY: -25,
  };
}

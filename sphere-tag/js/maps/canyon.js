// Sphere Tag: Canyons map. A long red-rock canyon with cliffs to climb, wooden zipline decks, rope swings under
// natural stone arches, a rope bridge and a practice swing frame by the spawn.
import * as THREE from 'three';
import { Batch, rng, mat } from '../lowpoly.js';
import { addLights, mapBoard, makeSign, placePanel, addRock, addCloud } from './common.js';
import { Zip, Rope } from '../grab.js';

export function buildCanyon(ctx) {
  const { group, world } = ctx; const rn = rng(99);
  addLights(group, { sky: 0xffe2c4, ground: 0x9a6a4a, sun: 0xffe2b0, sunPos: [-80, 110, 60], sunI: 1.55, hemiI: 1.1 });
  world.box(0, -5, 0, 300, 5, 300);
  world.boundsBox(0, 0, 61, 100, 160);
  const b = new Batch();
  const HALF = 18, CH = 5, LAYERS = 9, CHUNK = 20;
  const strata = ['#c4623b', '#d9824f', '#b5532f', '#e09a68', '#c06a40', '#a64a2a', '#d77f4c', '#bd5b36', '#cf8456'];

  // floor
  b.add(new THREE.PlaneGeometry(130, 230, 26, 46).rotateX(-Math.PI / 2), null, null, (x, y, z, i) => {
    const k = 0.9 + (((Math.sin(i * 5.3) * 1e4) % 1 + 1) % 1) * 0.2; return new THREE.Color(Math.abs(x) < 4 + Math.sin(z * 0.09) * 2 ? '#8a7a5c' : '#d7b383').multiplyScalar(k);
  });
  // stream bed
  for (let z = -98; z < 98; z += 6) { const x = Math.sin(z * 0.09) * 2; b.box(5.2 + (z % 12 ? 0 : 0.8), 0.06, 6.4, '#4aa8d8', [x, 0.04, z + 3], [0, Math.sin(z * 0.2) * 0.1, 0]); }

  // cliffs: stacked, jittered layers so the walls have ledges and overhangs to grab
  for (const side of [-1, 1]) for (let k = 0; k < LAYERS; k++) for (let c = 0; c < 200 / CHUNK; c++) {
    const z0 = -100 + c * CHUNK, z1 = z0 + CHUNK, inner = HALF + (rn() - 0.35) * 4.2, y0 = k * CH, y1 = y0 + CH, outer = 62;
    const x0 = side > 0 ? inner : -outer, x1 = side > 0 ? outer : -inner;
    b.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), strata[(k + c) % strata.length], mat([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]), Batch.varied(strata[(k + c) % strata.length], 0.07, k * 13 + c));
    world.boxMM(x0, y0, z0, x1, y1, z1);
  }
  // dead-end walls
  for (const sz of [-1, 1]) { b.box(124, 45, 12, '#a64a2a', [0, 22.5, sz * 106]); world.box(0, 22.5, sz * 106, 62, 22.5, 6); }
  // plateau top
  for (const side of [-1, 1]) b.box(44, 0.3, 200, '#c9a46a', [side * 40, 45.15, 0]);
  // rock bumps on the cliff faces (visual)
  for (let i = 0; i < 70; i++) { const side = rn() > 0.5 ? 1 : -1; addRock(b, side * (HALF + 0.6 + rn() * 2.4), 1 + rn() * 42, -96 + rn() * 192, 1 + rn() * 2, i + 5, strata[(rn() * strata.length) | 0]); }

  // natural arches with ropes underneath
  const archZ = [-60, 0, 60];
  for (const z of archZ) {
    b.box(46, 4, 8, '#b5532f', [0, 29, z]); world.box(0, 29, z, 23, 2, 4);
    b.box(46, 1.2, 8.2, '#d9824f', [0, 31.4, z]);
    for (const x of [-12, -6, 6, 12]) { const r = new Rope(new THREE.Vector3(x, 27, z), 13); ctx.ropes.push(r); group.add(r.mesh); }
  }
  // rope bridge across the canyon
  {
    const z = 32, y = 15; for (let i = 0; i < 44; i++) b.box(0.9, 0.16, 2.6, i % 2 ? '#8a5a30' : '#9a6a3a', [-21.5 + i * 1.0 + 0.5, y, z]);
    b.box(44, 0.12, 0.12, '#5a3a1a', [0, y - 0.15, z - 1.0]); b.box(44, 0.12, 0.12, '#5a3a1a', [0, y - 0.15, z + 1.0]);
    world.box(0, y - 0.05, z, 22, 0.1, 1.35);
    for (const s of [-1, 1]) { b.box(44, 0.1, 0.1, '#5a3a1a', [0, y + 1.0, z + s * 1.3]); for (let i = 0; i <= 11; i++) b.box(0.08, 1.0, 0.08, '#5a3a1a', [-21 + i * 4.2, y + 0.5, z + s * 1.3]); }
  }

  // zipline decks (reachable by climbing) and the cables
  const zipDefs = [
    { side: -1, y: 22, z: -75, toSide: 1, ty: 10, tz: -32 },
    { side: 1, y: 30, z: 20, toSide: -1, ty: 12, tz: 62 },
    { side: -1, y: 42, z: -92, toSide: 0, ty: 4.2, tz: 60 },
  ];
  for (const d of zipDefs) {
    deck(b, world, d.side, d.y, d.z);
    const a = new THREE.Vector3(d.side * 14.6, d.y + 2.5, d.z);
    let e;
    if (d.toSide) { deck(b, world, d.toSide, d.ty, d.tz); e = new THREE.Vector3(d.toSide * 14.6, d.ty + 2.5, d.tz); } else { e = new THREE.Vector3(6, d.ty, d.tz); b.cyl(0.14, 0.14, 4.4, 6, '#5a3a1a', [e.x, 2.2, e.z]); world.cyl(e.x, e.z, 0.16, 0, 4.4); }
    const z = new Zip(a, e); ctx.zips.push(z); group.add(z.mesh);
    const s = makeSign(2.3, 0.62, [{ t: 'ZIPLINE', size: 56 }, { t: 'hold GRIP on the cable', size: 24, color: '#9ec3dd' }]); placePanel(ctx, s, d.side * 16.6, d.y + 1.8, d.z + 3.6, d.side > 0 ? -Math.PI / 2 : Math.PI / 2, { post: false });
  }

  // practice rope frame near the spawn
  {
    for (const s of [-1, 1]) { b.cyl(0.35, 0.45, 9.4, 7, '#6b4a2e', [s * 6.4, 4.7, 78]); world.cyl(s * 6.4, 78, 0.45, 0, 9.4); }
    b.box(13.4, 0.5, 0.5, '#7d5233', [0, 9.2, 78]); world.box(0, 9.2, 78, 6.7, 0.25, 0.25);
    for (let i = 0; i < 3; i++) { const r = new Rope(new THREE.Vector3(-3.2 + i * 3.2, 8.9, 78), 7); ctx.ropes.push(r); group.add(r.mesh); }
    const s = makeSign(2.4, 0.7, [{ t: 'ROPE SWING', size: 60 }, { t: 'grab with GRIP, let go to fly', size: 26, color: '#9ec3dd' }]); placePanel(ctx, s, 0, 2.3, 74.5, 0, { post: true });
  }

  // cactus, boulders, dead trees on the canyon floor
  for (let i = 0; i < 26; i++) {
    const x = (rn() - 0.5) * 30, z = -92 + rn() * 170; if (Math.abs(x) < 6 + Math.sin(z * 0.09) * 2 && rn() > 0.3) continue; if (Math.abs(z - 78) < 8) continue;
    const h = 2 + rn() * 2.5; b.cyl(0.35, 0.4, h, 6, '#4f9b4a', [x, h / 2, z]); b.cyl(0.22, 0.22, 1.2, 5, '#4f9b4a', [x + 0.55, h * 0.6, z], [0, 0, 0.0]); b.cyl(0.22, 0.22, 0.7, 5, '#4f9b4a', [x + 0.4, h * 0.45, z], [0, 0, Math.PI / 2]);
    world.cyl(x, z, 0.4, 0, h);
  }
  for (let i = 0; i < 24; i++) { const x = (rn() - 0.5) * 32, z = -92 + rn() * 175, r = 0.9 + rn() * 2.2; if (Math.abs(z - 78) < 9 || Math.abs(x) < 3) continue; addRock(b, x, r * 0.5, z, r, i + 9, '#a8643c'); world.sphere(x, r * 0.5, z, r * 0.88); }
  for (let i = 0; i < 16; i++) { const x = (rn() - 0.5) * 30, z = -90 + rn() * 165; if (Math.abs(z - 78) < 9 || Math.abs(x) < 4) continue; const h = 3 + rn() * 3; b.cyl(0.18, 0.3, h, 5, '#6a5238', [x, h / 2, z]); b.cyl(0.1, 0.16, 1.8, 5, '#6a5238', [x + 0.7, h * 0.7, z], [0, 0, -0.9]); world.cyl(x, z, 0.3, 0, h); }
  for (let i = 0; i < 6; i++) addCloud(b, (rn() - 0.5) * 140, 85 + rn() * 25, (rn() - 0.5) * 220, 7 + rn() * 5, rn);

  // spawn
  mapBoard(ctx, -5.2, 1.45, 83, 0);
  { const s = makeSign(3.6, 1.0, [{ t: 'CANYONS', size: 84, color: '#ffb02e' }, { t: 'climb the cliffs, find the ziplines, swing under the arches', size: 22, color: '#9ec3dd' }]); placePanel(ctx, s, 6, 3.0, 84, 0, { post: true }); }

  group.add(b.build());
  return {
    name: 'Canyons',
    spawn: { x: 9, y: 0, z: 91, yaw: 0 },
    atmosphere: { bg: 0xf4c89a, fog: 0xf0c9a2, near: 60, far: 260 },
    killY: -25,
  };
}

// a wooden deck stuck to a cliff face with two posts
function deck(b, world, side, y, z) {
  b.box(7.2, 0.4, 6, '#9a6a3a', [side * 18, y - 0.2, z]); world.box(side * 18, y - 0.2, z, 3.6, 0.2, 3);
  for (const dz of [-2.6, 2.6]) { b.box(0.22, 3.0, 0.22, '#6b4a2e', [side * 14.7, y + 1.3, z + dz]); world.cyl(side * 14.7, z + dz, 0.15, y, y + 2.8); }
  b.box(0.12, 0.12, 5.4, '#6b4a2e', [side * 14.7, y + 2.65, z]);
  for (const dz of [-2.6, 2.6]) b.box(7, 0.1, 0.1, '#6b4a2e', [side * 18, y + 0.9, z + dz]);
}

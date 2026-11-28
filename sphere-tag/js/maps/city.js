// Sphere Tag: City map. Four shops around a fountain plaza (Hats, Shirts, Glasses, Extras) where you buy items
// with Sphere Coins (infinite while testing), plus skyscrapers to climb, skybridges and a couple of ziplines.
import * as THREE from 'three';
import { Batch, rng, mat } from '../lowpoly.js';
import { addLights, mapBoard, makeSign, placePanel, addTree, addCloud } from './common.js';
import { Zip } from '../grab.js';
import { createWardrobe } from '../wardrobe.js';
import { Panel, drawButton, fillPanelBg, theme, roundRect } from '../ui.js';
import { Avatar, makeBust } from '../avatar.js';
import { CATEGORIES, itemById } from '../items.js';
import { state, coinText, owns, equipped, buy, toggleEquip, onChange } from '../state.js';

const SHOPS = [
  { cat: 'hat', name: 'HAT SHOP', sub: 'Hats for every head', color: '#c9684f', roof: '#8e3f2c', sx: 21, sz: 12 },
  { cat: 'shirt', name: 'THREADS', sub: 'Shirts and more', color: '#5b8fb9', roof: '#3b6488', sx: -21, sz: 12 },
  { cat: 'glasses', name: 'SPECS', sub: 'Glasses for your face', color: '#8d7bb0', roof: '#62527f', sx: 21, sz: -12 },
  { cat: 'extra', name: 'EXTRAS', sub: 'Capes, wings and more', color: '#5fa58a', roof: '#3d7561', sx: -21, sz: -12 },
];

// A tiny town: four little corrugated-metal houses full of items around a small plaza, and the Gorilla Store at the end of the street.
export function buildCity(ctx) {
  const { group, world } = ctx; const rn = rng(21);
  addLights(group, { sky: 0xd6e6ff, ground: 0x8a8a78, sunPos: [80, 140, 60], hemiI: 1.2 });
  world.box(0, -5, 0, 400, 5, 400);
  world.boundsBox(0, -8, 46, 58, 220);

  const b = new Batch();
  // ground: dirt and grass patches, with a worn path
  b.add(new THREE.PlaneGeometry(150, 150, 30, 30).rotateX(-Math.PI / 2), null, null, (x, y, z, i) => {
    const k = 0.92 + (((Math.sin(i * 7.7) * 1e4) % 1 + 1) % 1) * 0.16;
    const path = Math.abs(x) < 7 || (Math.abs(z) < 4 && Math.abs(x) < 36) || Math.hypot(x, z + 36) < 14;
    return new THREE.Color(path ? '#a89878' : (Math.abs(x) > 44 || z < -58 ? '#4d8a45' : '#6aa551')).multiplyScalar(k);
  });
  // plaza: a stone ring, a little fountain and a few lamps
  b.cyl(7, 7.2, 0.14, 16, '#9a9a94', [0, 0.07, 0]);
  b.cyl(2.6, 2.8, 0.7, 12, '#a7adb8', [0, 0.35, 0]); b.cyl(2.2, 2.2, 0.1, 12, '#53b6e8', [0, 0.68, 0]); b.cyl(0.4, 0.5, 1.6, 8, '#a7adb8', [0, 1.1, 0]); b.cone(0.9, 0.35, 8, '#53b6e8', [0, 2.0, 0]);
  world.cyl(0, 0, 2.8, 0, 0.7); world.cyl(0, 0, 0.5, 0.7, 1.9);
  for (const [lx, lz] of [[-8, 7], [8, 7], [-8, -7], [8, -7], [-6, -22], [6, -22]]) { b.cyl(0.1, 0.14, 4.4, 6, '#3d4048', [lx, 2.2, lz]); b.sphere(0.3, '#fff3b0', [lx, 4.5, lz]); world.cyl(lx, lz, 0.16, 0, 4.4); }
  // fences, barrels, crates and a couple of junk piles for atmosphere
  for (const x of [-40, 40]) for (let z = -24; z <= 22; z += 2.2) { b.box(0.14, 1.3, 0.14, '#6b4a2e', [x, 0.65, z]); }
  for (const x of [-40, 40]) { b.box(0.1, 0.12, 48, '#8a6a42', [x, 1.1, -1]); b.box(0.1, 0.12, 48, '#8a6a42', [x, 0.6, -1]); world.box(x, 0.7, -1, 0.2, 0.7, 24); }
  for (let i = 0; i < 18; i++) {
    const x = (rn() - 0.5) * 70, z = -20 + rn() * 44; if (Math.abs(x) < 9 && Math.abs(z) < 9) continue; if ((Math.abs(x) > 10 && Math.abs(x) < 33) && Math.abs(z) > 0 && Math.abs(z) < 25 && Math.abs(Math.abs(z) - 12) < 10) continue;
    if (rn() > 0.5) { b.cyl(0.45, 0.45, 1.0, 8, i % 2 ? '#3d6fb3' : '#b35a3d', [x, 0.5, z]); world.cyl(x, z, 0.45, 0, 1.0); }
    else { b.box(1.0, 1.0, 1.0, '#a9824f', [x, 0.5, z], [0, rn() * 3, 0]); world.box(x, 0.5, z, 0.55, 0.5, 0.55); }
  }
  for (let i = 0; i < 20; i++) { const a = rn() * 6.28, r = 40 + rn() * 10, x = Math.cos(a) * r * 0.9, z = Math.sin(a) * r * 1.1 - 8; if (Math.abs(x) < 38 && z > -52 && z < 30) continue; addTree(b, x, z, 7 + rn() * 4, rn() > 0.5 ? 'pine' : 'oak', rn); world.cyl(x, z, 0.5, 0, 4.5); }
  // junk-metal hills as a backdrop
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + 0.2, r = 95 + rn() * 15; b.cone(30 + rn() * 15, 25 + rn() * 20, 6, i % 2 ? '#6a8f6a' : '#7aa07a', [Math.cos(a) * r, 12, Math.sin(a) * r - 8]); }
  for (let i = 0; i < 8; i++) addCloud(b, (rn() - 0.5) * 200, 60 + rn() * 25, (rn() - 0.5) * 200, 6 + rn() * 5, rn);

  // ---- the shops (little metal houses) ----
  const shopObjs = SHOPS.map(def => buildShop(ctx, b, def));

  // ---- the Gorilla Store ----
  gorillaStore(ctx, b, rn);

  // ---- a zipline from the store roof down to the plaza ----
  {
    const a = new THREE.Vector3(-8, 9.6, -44), e = new THREE.Vector3(-1, 3.4, 6);
    const z = new Zip(a, e); ctx.zips.push(z); group.add(z.mesh);
    b.cyl(0.12, 0.12, 3, 6, '#3d4048', [e.x, 1.7, e.z]); world.cyl(e.x, e.z, 0.14, 0, 3.4);
    const sg = makeSign(2.4, 0.6, [{ t: 'ZIPLINE', size: 54 }, { t: 'hold GRIP on the cable', size: 24, color: '#9ec3dd' }]); placePanel(ctx, sg, a.x, a.y + 1.4, a.z + 1, 0, { post: false });
  }

  // ---- spawn: plaza ----
  mapBoard(ctx, -5.2, 1.45, 8.5, 0);
  { const s = makeSign(3.6, 1.0, [{ t: 'SPHERE TOWN', size: 78, color: '#ffb02e' }, { t: 'tiny metal houses full of items. The Gorilla Store is up the street.', size: 22, color: '#9ec3dd' }]); placePanel(ctx, s, 0, 3.6, -9, 0, { post: true }); }
  { const s = makeSign(2.6, 0.75, [{ t: 'Sphere Coins: ' + coinText(), size: 50 }, { t: 'free while testing', size: 24, color: '#9ec3dd' }]); placePanel(ctx, s, 5.6, 1.7, 8.5, -Math.PI / 4, { post: true }); }

  group.add(b.build());

  ctx.updaters.push((dt, player) => {
    for (const s of shopObjs) {
      const near = player.head.distanceTo(s.center) < 22;
      if (s.group.visible !== near) { s.group.visible = near; for (const p of s.panels) p.enabled = near; }
    }
  });

  return {
    name: 'City',
    spawn: { x: 0, y: 0, z: 12, yaw: 0 },
    atmosphere: { bg: 0x9fcdf5, fog: 0xc5e0f5, near: 60, far: 200 },
    killY: -25,
  };
}

// The Gorilla Store: a proper brick-and-glass shop with a big gorilla on the roof, a striped awning, and the wardrobe inside.
function gorillaStore(ctx, b, rn) {
  const { world, group } = ctx; const X = 0, Z = -38, W = 15, D = 12, H = 6.4, T = 0.6;
  const brick = '#a4483a', trim = '#f0e6d0';
  const wall = (x0, z0, x1, z1, y0 = 0, y1 = H, c = brick) => { b.box(x1 - x0, y1 - y0, z1 - z0, c, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]); world.boxMM(x0, y0, z0, x1, y1, z1); };
  wall(X - W, Z - D, X + W, Z - D + T); wall(X - W, Z - D, X - W + T, Z + D); wall(X + W - T, Z - D, X + W, Z + D);
  wall(X - W, Z + D - T, X - 4, Z + D); wall(X + 4, Z + D - T, X + W, Z + D); wall(X - 4, Z + D - T, X + 4, Z + D, 4.4, H);
  b.box(W * 2 - 2 * T, H - 0.2, 0.06, '#efe6d2', [X, H / 2, Z - D + T + 0.04]); b.box(0.06, H - 0.2, D * 2 - 2 * T, '#efe6d2', [X - W + T + 0.04, H / 2, Z]); b.box(0.06, H - 0.2, D * 2 - 2 * T, '#efe6d2', [X + W - T - 0.04, H / 2, Z]);
  b.box(W * 2 - 2 * T, 0.1, D * 2 - 2 * T, '#f6f1e6', [X, H - 0.1, Z]);
  for (let i = -2; i <= 2; i++) b.box(W * 1.6, 0.1, 0.5, '#fffbe3', [X, H - 0.16, Z + i * 4.5]);
  // floor: dark wood + a red carpet to the wardrobe
  b.box(W * 2, 0.1, D * 2, '#6e4a2e', [X, 0.05, Z]); b.box(5, 0.04, D * 2 - 1, '#8f2432', [X, 0.12, Z]);
  // roof, cornice and the big gorilla sign
  b.box(W * 2 + 1.2, 0.6, D * 2 + 1.2, '#3b3f48', [X, H + 0.3, Z]); world.box(X, H + 0.3, Z, W + 0.6, 0.3, D + 0.6);
  b.box(W * 2 + 1.6, 0.4, 0.5, trim, [X, H - 0.1, Z + D + 0.4]);
  const sign = makeSign(9, 1.5, [{ t: 'THE GORILLA STORE', size: 96, color: '#ffd24a' }, { t: 'fur, faces and fashion', size: 36, color: '#9ec3dd' }]);
  sign.mesh.position.set(X, 5.3, Z + D + 0.7); ctx.group.add(sign.mesh);
  // striped awning over the door
  for (let i = 0; i < 8; i++) b.box(1.0, 0.1, 2.4, i % 2 ? '#f5f0e0' : '#2a8c4a', [X - 3.5 + i * 1.0, 3.9, Z + D + 1.1], [0.3, 0, 0]);
  for (const s of [-1, 1]) { b.cyl(0.12, 0.12, 3.8, 6, '#3d4048', [X + s * 4.1, 1.9, Z + D + 2.1]); world.cyl(X + s * 4.1, Z + D + 2.1, 0.14, 0, 3.8); }
  // display windows
  for (const s of [-1, 1]) { b.box(5, 3, 0.1, '#bfe3f5', [X + s * 9.5, 2.5, Z + D + 0.05]); b.box(5.3, 0.25, 0.3, trim, [X + s * 9.5, 1.0, Z + D + 0.1]); }
  // a big gorilla bust on the roof (the real model, tinted)
  const big = makeBust({ color: [0.28, 0.27, 0.3], face: 'smile' }, 9);
  big.root.position.set(X, H + 0.6, Z + D - 1.5); ctx.group.add(big.root); ctx.disposers.push(() => big.dispose());
  // gorilla trophies on the shelves inside
  for (const [sx, k] of [[-1, 0], [1, 1]]) for (let r = 0; r < 3; r++) {
    b.box(0.5, 0.1, 9, '#5e3b20', [X + sx * (W - 1.2), 1.2 + r * 1.3, Z - 3]); b.box(0.5, 3.9, 0.1, '#5e3b20', [X + sx * (W - 1.2), 2.0, Z - 7.5]);
    world.box(X + sx * (W - 1.2), 1.0, Z - 3, 0.5, 0.5, 4.5);
    for (let j = 0; j < 5; j++) b.box(0.4, 0.35, 0.4, ['#e07a5f', '#3d85c6', '#8e6bbf', '#43aa8b', '#f2cc8f'][(j + r + k) % 5], [X + sx * (W - 1.2), 1.4 + r * 1.3, Z - 6.5 + j * 1.7]);
  }
  const wd = createWardrobe(ctx, X + 1, Z - 3, 0);
  ctx.updaters.push((dt, player) => wd.update(dt, player));
  const info = makeSign(3.4, 0.8, [{ t: 'WARDROBE', size: 60, color: '#ffb02e' }, { t: 'change your fur, face and clothes', size: 26, color: '#9ec3dd' }]);
  info.mesh.position.set(X, 3.4, Z + D - 1.2); info.mesh.rotation.y = Math.PI; ctx.group.add(info.mesh);
}

// ---- one shop: walls with a door, podiums with busts and buy buttons ----
function buildShop(ctx, b, def) {
  const { world } = ctx; const { sx, sz } = def;
  const dx = -Math.sign(sx);     // door faces the middle street (toward x = 0)
  const S = 10, T = 0.35, H = 4.8;
  const wallC = def.color, inner = '#f1ece1';
  // outer walls + inner lining
  const wall = (x0, z0, x1, z1, y0 = 0, y1 = H) => { b.box(x1 - x0, y1 - y0, z1 - z0, wallC, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]); world.boxMM(x0, y0, z0, x1, y1, z1); };
  wall(sx - S, sz - S, sx + S, sz - S + T); wall(sx - S, sz + S - T, sx + S, sz + S);               // north / south
  const backX = sx - dx * S, frontX = sx + dx * S;
  wall(Math.min(backX, backX + dx * T), sz - S, Math.max(backX, backX + dx * T), sz + S);            // back wall (opposite the door)
  const fx0 = Math.min(frontX, frontX - dx * T), fx1 = Math.max(frontX, frontX - dx * T);
  wall(fx0, sz - S, fx1, sz - 3.2); wall(fx0, sz + 3.2, fx1, sz + S); wall(fx0, sz - 3.2, fx1, sz + 3.2, 3.8, H);
  // bright interior lining + ceiling so the shop does not feel like a cave
  const lin = (x0, z0, x1, z1) => b.box(Math.max(0.06, x1 - x0), H - 0.2, Math.max(0.06, z1 - z0), inner, [(x0 + x1) / 2, H / 2, (z0 + z1) / 2]);
  lin(sx - S + T, sz - S + T, sx + S - T, sz - S + T + 0.06); lin(sx - S + T, sz + S - T - 0.06, sx + S - T, sz + S - T);
  lin(backX + dx * T, sz - S + T, backX + dx * (T + 0.06), sz + S - T);
  b.box(S * 2 - 2 * T, 0.1, S * 2 - 2 * T, '#f6f1e6', [sx, H - 0.1, sz]);
  // roof
  b.box(S * 2 + 1.2, 0.5, S * 2 + 1.2, def.roof, [sx, H + 0.25, sz]); world.box(sx, H + 0.25, sz, S + 0.6, 0.25, S + 0.6);
  // floor (checker) + carpet
  b.box(S * 2, 0.1, S * 2, '#bdb8a8', [sx, 0.05, sz]);
  b.cyl(4.6, 4.6, 0.05, 12, def.roof, [sx, 0.36, sz]);
  // inner light strips
  for (let i = -1; i <= 1; i++) b.box(S * 1.6, 0.1, 0.5, '#fffbe3', [sx, H - 0.1, sz + i * 6]);
  // central desk
  b.box(2.4, 1.0, 1.0, '#6a4a2a', [sx, 0.85, sz]); b.box(2.6, 0.1, 1.2, '#8a6a42', [sx, 1.4, sz]); world.box(sx, 0.9, sz, 1.3, 0.6, 0.6);
  // corrugated metal: thin vertical ribs on the outside, a sloped tin roof, rust streaks and a stack of crates
  for (let k = -S + 0.5; k < S; k += 0.7) { b.box(0.1, H - 0.2, 0.1, '#d9dde0', [sx + k, H / 2, sz - S - 0.04]); b.box(0.1, H - 0.2, 0.1, '#d9dde0', [sx + k, H / 2, sz + S + 0.04]); b.box(0.1, H - 0.2, 0.1, '#d9dde0', [backX - dx * 0.04, H / 2, sz + k]); }
  for (let k = 0; k < 7; k++) b.box(S * 2 + 1.6, 0.06, 0.7, k % 2 ? '#b9bec2' : '#a4a9ae', [sx, H + 0.75 + k * 0.0, sz - S + k * 3.2], [0, 0, 0]);
  b.box(0.5, 1.4, 0.5, '#7d7d84', [sx + 3, H + 1.2, sz + 3]); b.box(1.4, 1.0, 1.0, '#a9824f', [frontX + dx * 1.8, 0.5, sz + S - 2]); world.box(frontX + dx * 1.8, 0.5, sz + S - 2, 0.7, 0.5, 0.5);
  // shop sign outside above the door
  const sign = makeSign(4.6, 1.1, [{ t: def.name, size: 82 }, { t: def.sub, size: 30, color: '#9ec3dd' }]);
  sign.mesh.position.set(frontX + dx * 0.08, 4.35, sz); sign.mesh.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2; ctx.group.add(sign.mesh);
  // info board inside
  const info = makeSign(2.6, 0.7, [{ t: 'Poke BUY to purchase', size: 38 }, { t: 'then EQUIP to wear it', size: 28, color: '#9ec3dd' }]);
  info.mesh.position.set(sx, 2.2, sz + 0.8); info.mesh.rotation.y = 0; ctx.group.add(info.mesh);

  // podiums
  const cat = CATEGORIES.find(c => c.id === def.cat), n = cat.items.length;
  const shop = new THREE.Group(); ctx.group.add(shop);
  const pb = new Batch(), panels = [];
  const dAng = Math.atan2(0, dx), span = 200 * Math.PI / 180;
  cat.items.forEach((it, i) => {
    const a = dAng + Math.PI - span / 2 + span * (n === 1 ? 0.5 : i / (n - 1));
    const R = 7.2, px = sx + Math.cos(a) * R, pz = sz + Math.sin(a) * R;
    pb.cyl(0.62, 0.74, 0.85, 10, '#4b4f5a', [px, 0.75, pz]); pb.cyl(0.7, 0.7, 0.08, 10, def.roof, [px, 1.2, pz]);
    world.cyl(px, pz, 0.7, 0.3, 1.2);
    const bust = makeBust({ color: [0.96, 0.58, 0.2], hat: cat.id === 'hat' ? it.id : null, shirt: cat.id === 'shirt' ? it.id : null, glasses: cat.id === 'glasses' ? it.id : null, extra: cat.id === 'extra' ? it.id : null, face: 'smile' }, 1.5);
    bust.root.position.set(px, 1.24, pz); bust.root.rotation.y = Math.atan2(-(sx - px), -(sz - pz)); shop.add(bust.root);
    ctx.disposers.push(() => bust.dispose());
    // price / buy panel in front of the podium, chest high, tilted back
    const inx = (sx - px) / R, inz = (sz - pz) / R;
    const p = new Panel({ w: 0.66, h: 0.42, ppm: 380, draw: (c, pn) => drawItemPanel(c, pn, it, cat.id) });
    p.mesh.position.set(px + inx * 1.15, 1.25, pz + inz * 1.15); p.mesh.rotation.set(-0.45, Math.atan2(inx, inz) + Math.PI, 0, 'YXZ');
    p.mesh.rotation.y = Math.atan2(-inx, -inz) + Math.PI; // faces the middle of the room
    shop.add(p.mesh); p.finalize(); ctx.panels.push(p); panels.push(p);
    pb.box(0.06, 1.1, 0.06, '#4b4f5a', [px + inx * 1.15, 0.7, pz + inz * 1.15]);
  });
  const off = onChange(() => { for (const p of panels) p.dirty = true; });
  ctx.disposers.push(off);
  shop.add(pb.build());
  shop.visible = false; panels.forEach(p => (p.enabled = false));
  return { group: shop, panels, center: new THREE.Vector3(sx, 1.5, sz) };
}

function drawItemPanel(c, p, it, catId) {
  fillPanelBg(c, p.cw, p.ch, null, null);
  c.fillStyle = theme.text; c.font = '800 34px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(it.name, p.cw / 2, 42);
  const have = owns(it.id), on = equipped(catId) === it.id;
  c.fillStyle = theme.accent; c.font = '700 26px system-ui, sans-serif'; c.fillText(have ? 'OWNED' : '● ' + it.price + ' Sphere Coins', p.cw / 2, 82);
  if (!have) drawButton(c, p, 'buy', 'BUY', 28, 104, p.cw - 56, 52, () => { buy(it.id); }, { color: '#27502f', hoverColor: '#2f6b3d', font: '800 34px system-ui, sans-serif' });
  else drawButton(c, p, 'eq', on ? 'TAKE OFF' : 'WEAR IT', 28, 104, p.cw - 56, 52, () => { toggleEquip(it.id); }, { active: on, font: '800 32px system-ui, sans-serif' });
}

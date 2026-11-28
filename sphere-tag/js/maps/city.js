// Sphere Tag: City map. Four shops around a fountain plaza (Hats, Shirts, Glasses, Extras) where you buy items
// with Sphere Coins (infinite while testing), plus skyscrapers to climb, skybridges and a couple of ziplines.
import * as THREE from 'three';
import { Batch, rng, mat } from '../lowpoly.js';
import { addLights, mapBoard, makeSign, placePanel, addTree, addCloud } from './common.js';
import { Zip } from '../grab.js';
import { Panel, drawButton, fillPanelBg, theme, roundRect } from '../ui.js';
import { Avatar, makeBust } from '../avatar.js';
import { CATEGORIES, itemById } from '../items.js';
import { state, coinText, owns, equipped, buy, toggleEquip, onChange } from '../state.js';

const SHOPS = [
  { cat: 'hat', name: 'HAT SHOP', sub: 'Hats for every head', color: '#e07a5f', roof: '#b9553d', sx: 23, sz: 23 },
  { cat: 'shirt', name: 'THREADS', sub: 'Shirts and more', color: '#3d85c6', roof: '#2a5f94', sx: -23, sz: 23 },
  { cat: 'glasses', name: 'SPECS', sub: 'Glasses for your face', color: '#8e6bbf', roof: '#684a95', sx: 23, sz: -23 },
  { cat: 'extra', name: 'EXTRAS', sub: 'Capes, wings and more', color: '#43aa8b', roof: '#2e7c64', sx: -23, sz: -23 },
];

export function buildCity(ctx) {
  const { group, world } = ctx; const rn = rng(21);
  addLights(group, { sky: 0xd6e6ff, ground: 0x7a7f88, sunPos: [80, 140, 60], hemiI: 1.05 });
  world.box(0, -5, 0, 400, 5, 400);
  world.boundsBox(0, 0, 94, 94, 220);

  // ---- ground: asphalt + sidewalks ----
  const b = new Batch();
  b.add(new THREE.PlaneGeometry(260, 260, 26, 26).rotateX(-Math.PI / 2), null, null, (x, y, z, i) => { const k = 0.9 + (((Math.sin(i * 7.7) * 1e4) % 1 + 1) % 1) * 0.2; return new THREE.Color('#3d424b').multiplyScalar(k); });
  const centers = [-69, -23, 23, 69];
  // road markings
  for (const c of [-46, 0, 46]) for (let t = -92; t < 92; t += 8) { b.box(0.35, 0.02, 3.6, '#e8c53a', [c, 0.02, t + 2]); b.box(3.6, 0.02, 0.35, '#e8c53a', [t + 2, 0.02, c]); }
  for (const x of [0]) for (const z of [0]) { for (let k = 0; k < 6; k++) { b.box(0.7, 0.02, 3, '#f1f1f1', [-5 + k * 2, 0.02, 9.8]); b.box(0.7, 0.02, 3, '#f1f1f1', [-5 + k * 2, 0.02, -9.8]); } }

  // ---- blocks ----
  const buildings = [];
  for (const bx of centers) for (const bz of centers) {
    b.box(32, 0.3, 32, '#b9bcc2', [bx, 0.15, bz]);
    const isShop = Math.abs(bx) === 23 && Math.abs(bz) === 23;
    if (isShop) continue;
    world.box(bx, 0.15, bz, 16, 0.15, 16);
    // a skyscraper (or two) on this block
    const h = 22 + rn() * 42, w = 20 + rn() * 7, d = 20 + rn() * 7, hue = ['#c9ced6', '#aab4c4', '#d8cdbd', '#9fb3b5', '#c5b6c9', '#b7c2a8'][(rn() * 6) | 0];
    const tx = bx + (rn() - 0.5) * 3, tz = bz + (rn() - 0.5) * 3;
    tower(b, world, tx, tz, w, d, h, hue, rn);
    buildings.push({ x: tx, z: tz, w, d, h, bx, bz });
  }
  // ---- skybridges between a few towers ----
  for (const [x1, z1, x2, z2] of [[-69, -23, -69, 23], [69, -23, 69, 23], [-23, -69, 23, -69], [-23, 69, 23, 69], [-69, 69, -23, 69]]) {
    const y = 16 + rn() * 4, len = Math.hypot(x2 - x1, z2 - z1);
    const along = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    b.box(along ? len : 5, 0.8, along ? 5 : len, '#7e8794', [cx, y, cz]); world.box(cx, y, cz, along ? len / 2 : 2.5, 0.4, along ? 2.5 : len / 2);
    b.box(along ? len : 5, 3, along ? 0.2 : len, '#9ec9e8', [cx, y + 2, cz + (along ? 2.4 : 0)]); // glass wall (visual)
  }

  // ---- plaza: fountain + lamps + trees ----
  b.cyl(4.2, 4.4, 0.9, 12, '#a7adb8', [0, 0.45, 0]); b.cyl(3.6, 3.6, 0.1, 12, '#53b6e8', [0, 0.85, 0]); b.cyl(0.7, 0.9, 2.2, 8, '#a7adb8', [0, 1.4, 0]); b.cone(1.5, 0.5, 8, '#53b6e8', [0, 2.7, 0]);
  world.cyl(0, 0, 4.4, 0, 0.9); world.cyl(0, 0, 0.9, 0.9, 2.5);
  for (const bx of centers) for (const bz of centers) for (const [ox, oz] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
    const lx = bx + ox, lz = bz + oz; if (Math.abs(lx) > 90 || Math.abs(lz) > 90) continue;
    b.cyl(0.12, 0.16, 6, 6, '#3d4048', [lx, 3, lz]); b.sphere(0.35, '#fff3b0', [lx, 6.1, lz]); world.cyl(lx, lz, 0.18, 0, 6);
  }
  // parked cars along the streets
  const carCols = ['#e63946', '#f1c40f', '#2a9d8f', '#4361ee', '#f4a261', '#ffffff', '#222831', '#9b5de5'];
  for (let i = 0; i < 26; i++) {
    const street = [-46, 0, 46][(rn() * 3) | 0], t = -80 + rn() * 160, alongX = rn() > 0.5, off = (rn() > 0.5 ? 1 : -1) * 5.2;
    const x = alongX ? t : street + off, z = alongX ? street + off : t;
    if (Math.abs(x) < 10 && Math.abs(z) < 10) continue;
    const c = carCols[i % carCols.length], rotY = alongX ? 0 : Math.PI / 2;
    b.box(4.4, 0.9, 1.9, c, [x, 0.75, z], [0, rotY, 0]); b.box(2.3, 0.75, 1.7, c, [x, 1.5, z], [0, rotY, 0]); b.box(2.35, 0.55, 1.72, '#9ec9e8', [x, 1.5, z], [0, rotY, 0]);
    for (const [wx, wz] of [[1.4, 0.95], [-1.4, 0.95], [1.4, -0.95], [-1.4, -0.95]]) { const cs = Math.cos(rotY), sn = Math.sin(rotY); b.cyl(0.38, 0.38, 0.3, 8, '#16161a', [x + wx * cs + wz * sn, 0.38, z - wx * sn + wz * cs], [Math.PI / 2, rotY, 0]); }
    world.obb(x, 1.0, z, 2.2, 1.0, 0.95, 0, rotY, 0);
  }
  // street trees
  for (let i = 0; i < 24; i++) { const bx = centers[(rn() * 4) | 0], bz = centers[(rn() * 4) | 0], x = bx + (rn() - 0.5) * 30, z = bz + (rn() > 0.5 ? 15.6 : -15.6); if (Math.abs(x) > 88 || Math.abs(z) > 88 || (Math.abs(x) < 9 && Math.abs(z) < 9)) continue; addTree(b, x, z, 6, 'oak', rn); world.cyl(x, z, 0.4, 0, 3.8); }
  for (let i = 0; i < 8; i++) addCloud(b, (rn() - 0.5) * 220, 90 + rn() * 30, (rn() - 0.5) * 220, 8 + rn() * 6, rn);

  // ---- ziplines: tower tops to the plaza ----
  for (const [cx, cz] of [[-69, -69], [69, 69], [69, -69]]) {
    const t = buildings.find(q => q.bx === cx && q.bz === cz); if (!t) continue;
    const sx = -Math.sign(cx), sz = -Math.sign(cz);
    const a = new THREE.Vector3(t.x + sx * (t.w / 2 - 1.8), t.h + 3.2, t.z + sz * (t.d / 2 - 1.8)), e = new THREE.Vector3(-sx * 12, 3.6, -sz * 12);
    const z = new Zip(a, e); ctx.zips.push(z); group.add(z.mesh);
    b.cyl(0.12, 0.12, 3, 6, '#3d4048', [a.x, t.h + 2.1, a.z]); b.cyl(0.12, 0.12, 3.6, 6, '#3d4048', [e.x, 1.8, e.z]); world.cyl(e.x, e.z, 0.14, 0, 3.6);
    const sg = makeSign(2.4, 0.6, [{ t: 'ZIPLINE', size: 54 }, { t: 'hold GRIP on the cable', size: 24, color: '#9ec3dd' }]); placePanel(ctx, sg, a.x, a.y + 1.4, a.z, Math.atan2(-sx, -sz), { post: false });
  }

  // ---- shops ----
  const shopObjs = SHOPS.map(def => buildShop(ctx, b, def));

  // ---- spawn: plaza ----
  mapBoard(ctx, -4.8, 1.45, 5.5, 0);
  { const s = makeSign(3.6, 1.0, [{ t: 'SPHERE CITY', size: 78, color: '#ffb02e' }, { t: 'shops on every corner: hats, shirts, glasses, extras', size: 24, color: '#9ec3dd' }]); placePanel(ctx, s, 0, 3.6, -7.5, 0, { post: true }); }
  { const s = makeSign(2.6, 0.75, [{ t: 'Sphere Coins: ' + coinText(), size: 50 }, { t: 'free while testing', size: 24, color: '#9ec3dd' }]); placePanel(ctx, s, 5.2, 1.7, 5.5, -Math.PI / 4, { post: true }); }

  group.add(b.build());

  ctx.updaters.push((dt, player) => {
    for (const s of shopObjs) {
      const near = player.head.distanceTo(s.center) < 24;
      if (s.group.visible !== near) { s.group.visible = near; for (const p of s.panels) p.enabled = near; }
    }
  });

  return {
    name: 'City',
    spawn: { x: 0, y: 0, z: 9, yaw: 0 },
    atmosphere: { bg: 0x9fcdf5, fog: 0xc5e0f5, near: 70, far: 280 },
    killY: -25,
  };
}

function tower(b, world, x, z, w, d, h, color, rn) {
  b.box(w, h, d, color, [x, h / 2, z]); world.box(x, h / 2, z, w / 2, h / 2, d / 2);
  // window rows
  const rows = Math.floor(h / 4.2);
  for (let r = 0; r < rows; r++) b.box(w + 0.12, 1.6, d + 0.12, '#5f86a8', [x, 2.2 + r * 4.2, z]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.9, h, 0.9, color, [x + sx * w / 2, h / 2, z + sz * d / 2]);
  b.box(w + 0.6, 0.6, d + 0.6, '#6e7580', [x, h + 0.3, z]);
  // rooftop machinery
  for (let i = 0; i < 3; i++) { const ax = x + (rn() - 0.5) * (w - 6), az = z + (rn() - 0.5) * (d - 6), ah = 1.2 + rn() * 2; b.box(2.5, ah, 2.5, '#8a9099', [ax, h + 0.6 + ah / 2, az]); world.box(ax, h + 0.6 + ah / 2, az, 1.25, ah / 2, 1.25); }
  b.cyl(0.1, 0.15, 8, 5, '#c33', [x + w / 4, h + 4.6, z - d / 4]);
}

// ---- one shop: walls with a door, podiums with busts and buy buttons ----
function buildShop(ctx, b, def) {
  const { world } = ctx; const { sx, sz } = def;
  const dx = -Math.sign(sx);     // door faces the middle street (toward x = 0)
  const S = 13, T = 0.6, H = 7.2;
  const wallC = def.color, inner = '#f1ece1';
  // outer walls + inner lining
  const wall = (x0, z0, x1, z1, y0 = 0, y1 = H) => { b.box(x1 - x0, y1 - y0, z1 - z0, wallC, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]); world.boxMM(x0, y0, z0, x1, y1, z1); };
  wall(sx - S, sz - S, sx + S, sz - S + T); wall(sx - S, sz + S - T, sx + S, sz + S);               // north / south
  const backX = sx - dx * S, frontX = sx + dx * S;
  wall(Math.min(backX, backX + dx * T), sz - S, Math.max(backX, backX + dx * T), sz + S);            // back wall (opposite the door)
  const fx0 = Math.min(frontX, frontX - dx * T), fx1 = Math.max(frontX, frontX - dx * T);
  wall(fx0, sz - S, fx1, sz - 3.2); wall(fx0, sz + 3.2, fx1, sz + S); wall(fx0, sz - 3.2, fx1, sz + 3.2, 4.6, H);
  // bright interior lining + ceiling so the shop does not feel like a cave
  const lin = (x0, z0, x1, z1) => b.box(Math.max(0.06, x1 - x0), H - 0.2, Math.max(0.06, z1 - z0), inner, [(x0 + x1) / 2, H / 2, (z0 + z1) / 2]);
  lin(sx - S + T, sz - S + T, sx + S - T, sz - S + T + 0.06); lin(sx - S + T, sz + S - T - 0.06, sx + S - T, sz + S - T);
  lin(backX + dx * T, sz - S + T, backX + dx * (T + 0.06), sz + S - T);
  b.box(S * 2 - 2 * T, 0.1, S * 2 - 2 * T, '#f6f1e6', [sx, H - 0.1, sz]);
  // roof
  b.box(S * 2 + 1.2, 0.6, S * 2 + 1.2, def.roof, [sx, H + 0.3, sz]); world.box(sx, H + 0.3, sz, S + 0.6, 0.3, S + 0.6);
  // floor (checker) + carpet
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) b.box(4.2, 0.04, 4.2, (i + j) % 2 ? '#e9e2d0' : '#cfc6b0', [sx - S + 2.1 + i * 4.2 + 0.2, 0.32, sz - S + 2.1 + j * 4.2 + 0.2]);
  b.cyl(5.5, 5.5, 0.05, 12, def.roof, [sx, 0.36, sz]);
  // inner light strips
  for (let i = -1; i <= 1; i++) b.box(S * 1.6, 0.1, 0.5, '#fffbe3', [sx, H - 0.1, sz + i * 6]);
  // central desk
  b.box(3.2, 1.0, 1.2, '#6a4a2a', [sx, 0.85, sz]); b.box(3.4, 0.1, 1.4, '#8a6a42', [sx, 1.4, sz]); world.box(sx, 0.9, sz, 1.7, 0.6, 0.7);
  // shop sign outside above the door
  const sign = makeSign(5.2, 1.2, [{ t: def.name, size: 82 }, { t: def.sub, size: 30, color: '#9ec3dd' }]);
  sign.mesh.position.set(frontX + dx * 0.08, 5.9, sz); sign.mesh.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2; ctx.group.add(sign.mesh);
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
    const R = 8.4, px = sx + Math.cos(a) * R, pz = sz + Math.sin(a) * R;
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

// Sphere Tag: the wardrobe. A big cabinet, a poke board (hats / shirts / glasses / extras / faces / colour)
// and a mirror that shows your look, reflecting your real head and hand movements.
import * as THREE from 'three';
import { Batch, lpMaterial, mat } from './lowpoly.js';
import { Panel, drawButton, fillPanelBg, theme, roundRect } from './ui.js';
import { Avatar } from './avatar.js';
import { CATEGORIES, FACES, faceById, itemById } from './items.js';
import { state, coinText, owns, equipped, toggleEquip, setColor, setFace, rollFace, FACE_PRICE, onChange } from './state.js';

const TABS = [...CATEGORIES.map(c => ({ id: c.id, label: c.label })), { id: 'face', label: 'Faces' }, { id: 'color', label: 'Color' }];
const PRESETS = ['#f5942e', '#e63b3b', '#ff6fb5', '#9a5bff', '#2f7bff', '#2fd0e8', '#35c27a', '#ffd23a', '#f4f4f4', '#8b8f99', '#7a4a28', '#222228'];
const hex = (c) => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
const unhex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

export function createWardrobe(ctx, cx, cz, yaw) {
  const rotX = (x, z) => cx + x * Math.cos(yaw) + z * Math.sin(yaw), rotZ = (x, z) => cz - x * Math.sin(yaw) + z * Math.cos(yaw);
  const ui = { tab: 'hat', page: 0, msg: '', msgUntil: 0, flash: null };

  // ---------- the cabinet ----------
  {
    const b = new Batch(), wood = '#8a5a34', dark = '#5e3b20', light = '#a8724a';
    b.box(2.4, 2.5, 0.95, wood, [0, 1.35, 0]); b.box(2.55, 0.12, 1.05, dark, [0, 2.65, 0]); b.box(2.5, 0.14, 1.0, dark, [0, 0.12, 0]);
    for (const s of [-1, 1]) b.box(0.12, 0.1, 0.12, dark, [s * 1.1, 0.04, 0.4]), b.box(0.12, 0.1, 0.12, dark, [s * 1.1, 0.04, -0.4]);
    b.box(1.1, 2.2, 0.06, light, [-0.6, 1.35, -0.5]); b.box(1.1, 2.2, 0.06, light, [0.6, 1.35, -0.5], [0, 0.0, 0]);
    b.box(0.07, 0.4, 0.05, '#ffd24a', [-0.12, 1.3, -0.55]); b.box(0.07, 0.4, 0.05, '#ffd24a', [0.12, 1.3, -0.55]);
    // coat hanger bar + a couple of hangers peeking over the top
    b.cyl(0.03, 0.03, 2.2, 6, '#c9c9d0', [0, 2.78, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 5; i++) b.box(0.18, 0.02, 0.02, '#e8e8f0', [-0.8 + i * 0.4, 2.7, 0], [0, 0, i % 2 ? 0.3 : -0.3]);
    const m = b.build(); m.position.set(rotX(-4.5, 0), 0, rotZ(-4.5, 0)); m.rotation.y = yaw - Math.PI / 2; ctx.group.add(m);
    // cabinet front (-z local) faces +x gazebo-local
    ctx.world.box(rotX(-4.5, 0), 1.4, rotZ(-4.5, 0), Math.abs(Math.cos(yaw)) < 0.5 ? 1.25 : 0.5, 1.4, Math.abs(Math.cos(yaw)) < 0.5 ? 0.5 : 1.25);
  }

  // ---------- the board ----------
  const W = 2.5, H = 1.65;
  const panel = new Panel({ w: W, h: H, ppm: 340, draw: (c, p) => {
    const cw = p.cw, ch = p.ch;
    fillPanelBg(c, cw, ch, 'WARDROBE', null);
    c.fillStyle = theme.accent; c.font = '800 30px system-ui, sans-serif'; c.textAlign = 'right'; c.fillText('Sphere Coins: ' + coinText(), cw - 36, 46);
    // tabs
    const tw = (cw - 60) / TABS.length;
    TABS.forEach((t, i) => drawButton(c, p, 'tab-' + t.id, t.label, 30 + i * tw + 3, 78, tw - 6, 58, () => { ui.tab = t.id; ui.page = 0; ui.msg = ''; }, { active: ui.tab === t.id, font: '800 27px system-ui, sans-serif', radius: 12 }));
    const top = 150, bottom = ch - 70;
    if (ui.tab === 'color') drawColor(c, p, top, bottom);
    else if (ui.tab === 'face') drawFaces(c, p, top, bottom);
    else drawItems(c, p, top, bottom);
    // message line
    if (ui.msg && performance.now() < ui.msgUntil) { c.fillStyle = theme.ok; c.font = '800 28px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(ui.msg, cw / 2, ch - 28); }
    else { c.fillStyle = theme.dim; c.font = '600 22px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(ui.tab === 'face' || ui.tab === 'color' ? 'Poke to change how you look' : 'Poke an owned item to wear it. Buy more in the City shops.', cw / 2, ch - 28); }
  } });

  function drawItems(c, p, top, bottom) {
    const cat = CATEGORIES.find(x => x.id === ui.tab), items = cat.items, per = 8, pages = Math.ceil(items.length / per);
    ui.page = Math.min(ui.page, pages - 1);
    const cols = 4, gap = 14, cw2 = (p.cw - 60 - gap * (cols - 1)) / cols, rows = 2, chh = (bottom - top - 50 - gap) / rows;
    const slice = items.slice(ui.page * per, ui.page * per + per);
    slice.forEach((it, i) => {
      const x = 30 + (i % cols) * (cw2 + gap), y = top + Math.floor(i / cols) * (chh + gap);
      const have = owns(it.id), on = equipped(cat.id) === it.id;
      drawButton(c, p, 'item-' + it.id, '', x, y, cw2, chh, () => {
        if (!have) { ui.msg = it.name + ' is locked: buy it in the City shop'; ui.msgUntil = performance.now() + 3200; return; }
        toggleEquip(it.id); ui.msg = (equipped(cat.id) === it.id ? 'Wearing ' : 'Took off ') + it.name; ui.msgUntil = performance.now() + 2200;
      }, { active: on, color: have ? theme.panel : '#161f29', radius: 16 });
      c.fillStyle = it.swatch || '#888'; c.globalAlpha = have ? 1 : 0.35; c.beginPath(); c.arc(x + cw2 / 2, y + chh * 0.34, chh * 0.2, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
      c.fillStyle = have ? theme.text : theme.dim; c.font = '700 25px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(it.name, x + cw2 / 2, y + chh * 0.69);
      c.font = '800 21px system-ui, sans-serif'; c.fillStyle = on ? theme.ok : have ? theme.dim : theme.bad;
      c.fillText(on ? 'WEARING' : have ? 'OWNED' : 'LOCKED  ●' + it.price, x + cw2 / 2, y + chh * 0.88);
    });
    if (pages > 1) {
      const y = bottom - 44;
      drawButton(c, p, 'prev', '<', 30, y, 120, 44, () => { ui.page = (ui.page + pages - 1) % pages; }, { font: '800 28px system-ui' });
      drawButton(c, p, 'next', '>', p.cw - 150, y, 120, 44, () => { ui.page = (ui.page + 1) % pages; }, { font: '800 28px system-ui' });
      c.fillStyle = theme.dim; c.font = '700 24px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('Page ' + (ui.page + 1) + ' / ' + pages, p.cw / 2, y + 24);
    }
  }

  function drawFaces(c, p, top, bottom) {
    const cols = 5, gap = 12, cwid = (p.cw - 60 - gap * (cols - 1)) / cols, rows = 3, chh = (bottom - top - 62 - gap * 2) / rows;
    const fur = hex(state.look.color);
    FACES.forEach((f, i) => {
      const x = 30 + (i % cols) * (cwid + gap), y = top + Math.floor(i / cols) * (chh + gap), have = state.faces.has(f.id), on = state.look.face === f.id;
      drawButton(c, p, 'face-' + f.id, '', x, y, cwid, chh, () => { if (have) { setFace(f.id); ui.msg = 'Face: ' + f.name; } else ui.msg = 'Roll for new faces below!'; ui.msgUntil = performance.now() + 2200; }, { active: on, color: have ? theme.panel : '#161f29', radius: 14 });
      const r = Math.min(cwid, chh) * 0.36, cxx = x + cwid / 2, cyy = y + chh * 0.46;
      c.fillStyle = have ? fur : '#2a3744'; c.beginPath(); c.arc(cxx, cyy, r, 0, Math.PI * 2); c.fill();
      if (have) { c.save(); c.translate(cxx - r * 0.9, cyy - r * 0.9); c.scale(r * 1.8 / 64, r * 1.8 / 64); f.draw(c); c.restore(); }
      else { c.fillStyle = '#556677'; c.font = '900 ' + Math.round(r * 1.2) + 'px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', cxx, cyy + 2); }
      c.fillStyle = have ? theme.text : theme.dim; c.font = '700 20px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(have ? f.name : 'Mystery', cxx, y + chh - 16);
    });
    const have = state.faces.size, y = bottom - 50;
    drawButton(c, p, 'roll', 'BUY RANDOM FACE   ●' + FACE_PRICE + '   (' + have + '/' + FACES.length + ')', 30, y, p.cw - 60, 52, () => {
      const r = rollFace(); ui.msg = r.msg; ui.msgUntil = performance.now() + 3000;
    }, { color: '#27502f', hoverColor: '#2f6b3d', font: '800 30px system-ui, sans-serif' });
  }

  function drawColor(c, p, top, bottom) {
    const col = state.look.color, names = ['R', 'G', 'B'], sw = 90, gap = 70, x0 = 70, h = bottom - top - 20;
    names.forEach((n, i) => {
      const x = x0 + i * (sw + gap), y = top + 6;
      const grad = c.createLinearGradient(0, y, 0, y + h);
      const hi = [0, 0, 0]; hi[i] = 1; const lo = [col[0], col[1], col[2]]; lo[i] = 0; const hiC = [col[0], col[1], col[2]]; hiC[i] = 1;
      grad.addColorStop(0, hex(hiC)); grad.addColorStop(1, hex(lo));
      c.fillStyle = grad; roundRect(c, x, y, sw, h, 16); c.fill();
      c.lineWidth = 4; c.strokeStyle = '#33506b'; roundRect(c, x, y, sw, h, 16); c.stroke();
      const ky = y + (1 - col[i]) * h;
      c.fillStyle = '#fff'; roundRect(c, x - 12, ky - 14, sw + 24, 28, 10); c.fill(); c.lineWidth = 4; c.strokeStyle = '#10202e'; roundRect(c, x - 12, ky - 14, sw + 24, 28, 10); c.stroke();
      c.fillStyle = theme.text; c.font = '800 30px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n + ' ' + Math.round(col[i] * 255), x + sw / 2, y - 0 + h + 18 - 4);
      p.slider('slide-' + n, x - 12, y, sw + 24, h, v => { const nc = [...state.look.color]; nc[i] = v; setColor(nc); }, true);
    });
    // preview + presets
    const px = x0 + 3 * (sw + gap) + 20, pw = p.cw - px - 40;
    c.fillStyle = hex(col); c.beginPath(); c.arc(px + pw / 2, top + 100, 84, 0, Math.PI * 2); c.fill(); c.lineWidth = 6; c.strokeStyle = '#fff'; c.stroke();
    c.fillStyle = theme.text; c.font = '800 34px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(hex(col).toUpperCase(), px + pw / 2, top + 218);
    const pc = 4, ps = (pw - 12 * (pc - 1)) / pc;
    PRESETS.forEach((h2, i) => {
      const x = px + (i % pc) * (ps + 12), y = top + 250 + Math.floor(i / pc) * (ps + 12);
      c.fillStyle = h2; roundRect(c, x, y, ps, ps, 12); c.fill(); c.lineWidth = 3; c.strokeStyle = '#33506b'; roundRect(c, x, y, ps, ps, 12); c.stroke();
      p.button('pre-' + i, x, y, ps, ps, () => setColor(unhex(h2)));
    });
    drawButton(c, p, 'rand', 'RANDOM', px, top + 250 + 3 * (ps + 12) + 6, pw, 48, () => setColor([Math.random(), Math.random(), Math.random()]), { font: '800 26px system-ui, sans-serif' });
  }

  panel.mesh.position.set(rotX(-1.0, 0), 1.4, rotZ(-1.0, 0)); panel.mesh.rotation.y = yaw + Math.PI / 2;
  ctx.group.add(panel.mesh); panel.finalize(); ctx.panels.push(panel);
  { // board legs
    const b = new Batch();
    for (const s of [-1, 1]) b.box(0.1, 1.45, 0.1, '#6a4a2a', [s * (W / 2 - 0.2), 0.72, -0.08]);
    b.box(W - 0.3, 0.08, 0.06, '#6a4a2a', [0, 0.5, -0.08]);
    const m = b.build(); m.position.copy(panel.mesh.position); m.position.y = 0; m.rotation.y = panel.mesh.rotation.y; ctx.group.add(m);
    // only the two legs are solid, so hands can reach every button on the board
    const rot = panel.mesh.rotation.y, rx = Math.cos(rot), rz = -Math.sin(rot);
    for (const sgn of [-1, 1]) ctx.world.cyl(panel.mesh.position.x + rx * sgn * (W / 2 - 0.2), panel.mesh.position.z + rz * sgn * (W / 2 - 0.2), 0.12, 0, 1.45);
  }

  // ---------- the mirror ----------
  const mirrorPos = new THREE.Vector3(rotX(0.0, -4.2), 1.35, rotZ(0.0, -4.2));
  // normal points toward the middle of the gazebo (+z local)
  const mirrorN = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const mirrorYaw = Math.atan2(mirrorN.x, mirrorN.z);
  {
    const b = new Batch();
    b.box(1.9, 0.12, 0.12, '#c99a3c', [0, 1.2, 0]); b.box(1.9, 0.12, 0.12, '#c99a3c', [0, -1.2, 0]);
    b.box(0.12, 2.52, 0.12, '#c99a3c', [-0.9, 0, 0]); b.box(0.12, 2.52, 0.12, '#c99a3c', [0.9, 0, 0]);
    b.box(0.1, 1.25, 0.1, '#7a5a22', [-0.9, -1.8, -0.1]); b.box(0.1, 1.25, 0.1, '#7a5a22', [0.9, -1.8, -0.1]);
    const m = b.build(); m.position.copy(mirrorPos); m.rotation.y = mirrorYaw; ctx.group.add(m);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.4), new THREE.MeshBasicMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    glass.position.copy(mirrorPos); glass.rotation.y = mirrorYaw; ctx.group.add(glass);
    ctx.world.box(mirrorPos.x, 1.2, mirrorPos.z, Math.abs(mirrorN.x) > 0.5 ? 0.1 : 1.0, 1.4, Math.abs(mirrorN.x) > 0.5 ? 1.0 : 0.1);
  }
  const dummy = new Avatar({ local: false }); dummy.setLook(state.look); ctx.group.add(dummy.root); dummy.root.visible = false;
  const off = onChange(() => { dummy.setLook(state.look); panel.dirty = true; });
  ctx.disposers.push(() => { off(); dummy.dispose(); });

  const reflect = (p, out = new THREE.Vector3()) => out.copy(p).addScaledVector(mirrorN, -2 * p.clone().sub(mirrorPos).dot(mirrorN));
  const f = new THREE.Vector3(), tmpH = new THREE.Vector3();
  return {
    panel,
    update(dt, player) {
      if (ui.msg && performance.now() > ui.msgUntil) { ui.msg = ''; panel.dirty = true; }
      const side = player.head.clone().sub(mirrorPos).dot(mirrorN);
      const near = player.head.distanceTo(mirrorPos) < 14 && side > 0;
      dummy.root.visible = near;
      if (!near) return;
      dummy.setLook(state.look);
      f.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); f.addScaledVector(mirrorN, -2 * f.dot(mirrorN));
      const yaw2 = Math.atan2(-f.x, -f.z);
      dummy.update(reflect(player.head), yaw2, reflect(player.handR), reflect(player.handL), dt);
    },
  };
}

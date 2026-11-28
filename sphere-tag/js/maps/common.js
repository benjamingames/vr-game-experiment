// Sphere Tag: pieces shared by all maps (lights, signs, the map-select board, wardrobe, trees...).
import * as THREE from 'three';
import { Batch, mat, rng, shade, Batch as B } from '../lowpoly.js';
import { Panel, drawButton, fillPanelBg, theme, roundRect } from '../ui.js';
import { state, coinText, onChange } from '../state.js';

export const MAPS = [
  { id: 'forest', mode: 'free', name: 'Forest', blurb: 'Giant stump and the gazebo' },
  { id: 'city', mode: 'free', name: 'City', blurb: 'Metal houses and the Gorilla Store' },
  { id: 'canyon', mode: 'free', name: 'Canyons', blurb: 'Ziplines and ropes' },
  { id: 'backrooms', mode: 'monster', name: 'Backrooms', blurb: 'Yellow halls, buzzing lights' },
  { id: 'caves', mode: 'monster', name: 'Caves', blurb: 'Dark tunnels and glowing crystals' },
  { id: 'haunted', mode: 'monster', name: 'Haunted House', blurb: 'Candles, cobwebs, creaky rooms' },
];
export const modeOf = id => (MAPS.find(m => m.id === id) || MAPS[0]).mode;

export function addLights(group, { sky = 0xcfe8ff, ground = 0x6b7a55, sun = 0xfff0d0, sunPos = [60, 120, 40], sunI = 1.5, hemiI = 1.15 } = {}) {
  const hemi = new THREE.HemisphereLight(sky, ground, hemiI); group.add(hemi);
  const d = new THREE.DirectionalLight(sun, sunI); d.position.set(...sunPos); group.add(d);
}

// A text sign (no buttons). lines: [{t, size, color}]
export function makeSign(w, h, lines, { bg = '#1a2a38', border = theme.accent, ppm = 300 } = {}) {
  const p = new Panel({ w, h, ppm, draw: (c, pn) => {
    c.fillStyle = bg; roundRect(c, 0, 0, pn.cw, pn.ch, 22); c.fill();
    c.lineWidth = 8; c.strokeStyle = border; roundRect(c, 5, 5, pn.cw - 10, pn.ch - 10, 18); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const total = lines.reduce((a, l) => a + (l.size || 40) * 1.25, 0); let y = pn.ch / 2 - total / 2;
    for (const l of lines) { const sz = (l.size || 40); y += sz * 0.625; c.fillStyle = l.color || theme.text; c.font = (l.weight || 800) + ' ' + sz + 'px system-ui, "Arial Black", sans-serif'; c.fillText(l.t, pn.cw / 2, y); y += sz * 0.625; }
  } });
  p.redraw();
  return p;
}

// wooden post + panel; returns the Panel (already placed)
export function placePanel(ctx, panel, x, y, z, yaw = 0, { post = true, tilt = 0 } = {}) {
  panel.mesh.position.set(x, y, z); panel.mesh.rotation.set(tilt, yaw, 0, 'YXZ');
  ctx.group.add(panel.mesh); panel.finalize(); ctx.panels.push(panel);
  if (post) {
    const b = new Batch();
    const half = panel.h / 2;
    for (const s of [-1, 1]) b.box(0.1, y + half - 0.05, 0.1, '#6a4a2a', [s * (panel.w / 2 - 0.15), (y + half - 0.05) / 2, -0.06]);
    const m = b.build(); m.rotation.y = yaw; m.position.set(x, 0, z); ctx.group.add(m);
  }
  return panel;
}

// The map select board: the maps of the current mode, plus a button that switches between Sphere Tag and Be the Monster
export function mapBoard(ctx, x, y, z, yaw, mode = 'free') {
  const list = MAPS.filter(m => m.mode === mode), monster = mode === 'monster';
  const p = new Panel({ w: 1.7, h: 2.05, ppm: 330, draw: (c, pn) => {
    fillPanelBg(c, pn.cw, pn.ch, monster ? 'BE THE MONSTER' : 'SPHERE TAG', 'Poke a map to go there');
    list.forEach((m, i) => {
      const bw = pn.cw - 80, bh = 108, x0 = 40, y0 = 112 + i * (bh + 14);
      drawButton(c, pn, 'map-' + m.id, m.name + '\n', x0, y0, bw, bh, () => ctx.actions.goMap(m.id), { active: state.map === m.id, font: '800 40px system-ui, sans-serif', lineH: 14 });
      c.fillStyle = theme.dim; c.font = '600 22px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(m.blurb, x0 + bw / 2, y0 + bh - 22);
    });
    const y0 = 112 + list.length * 122 + 6;
    drawButton(c, pn, 'mode', monster ? '< SPHERE TAG' : 'BE THE MONSTER >', 40, y0, pn.cw - 80, 92, () => ctx.actions.goMap(monster ? 'forest' : 'backrooms'), { font: '800 36px system-ui, sans-serif', color: monster ? undefined : '#7a1620' });
    c.fillStyle = theme.accent; c.font = '700 26px system-ui, sans-serif'; c.textAlign = 'center'; if (!monster) c.fillText('Sphere Coins: ' + coinText(), pn.cw / 2, pn.ch - 22);
  } });
  placePanel(ctx, p, x, y, z, yaw);
  return p;
}

// ---- scenery builders ----
// Round-ish low poly tree. type: 'pine' | 'oak'
export function addTree(b, x, z, h, type, r) {
  const trunkC = type === 'pine' ? '#6b4a2e' : '#7a5230';
  const trunkR = 0.28 + h * 0.03;
  b.cyl(trunkR * 0.75, trunkR, h * 0.6, 7, trunkC, [x, h * 0.3, z]);
  if (type === 'pine') {
    for (let i = 0; i < 4; i++) { const k = 1 - i * 0.2; b.cone(h * 0.28 * k + 0.5, h * 0.34, 7, i % 2 ? '#2f7d3f' : '#2a7039', [x, h * 0.45 + i * h * 0.17, z]); }
  } else {
    b.ico(h * 0.3 + 0.5, 1, '#3d9a4a', [x, h * 0.72, z], [0, r() * 6, 0], [1, 0.85, 1], 0.12, (r() * 50) | 0);
    b.ico(h * 0.2 + 0.3, 1, '#4aab58', [x + h * 0.14, h * 0.56, z + h * 0.08], [0, 0, 0], [1, 0.9, 1], 0.12, (r() * 50) | 0);
    b.ico(h * 0.18 + 0.3, 1, '#348a42', [x - h * 0.13, h * 0.6, z - h * 0.09], [0, 0, 0], [1, 0.9, 1], 0.12, (r() * 50) | 0);
  }
}

export function addRock(b, x, y, z, rad, seed, color = '#8a8f96') {
  b.ico(rad, 1, color, [x, y, z], [0, seed, 0], [1, 0.8, 1], 0.18, seed | 0);
}

export function addCloud(b, x, y, z, s, rn) {
  for (let i = 0; i < 4; i++) b.ico(s * (0.7 + rn() * 0.5), 1, '#ffffff', [x + (i - 1.5) * s * 0.9, y + rn() * s * 0.3, z + (rn() - 0.5) * s * 0.4], [0, rn() * 3, 0], [1.2, 0.7, 1]);
}

export { Batch, mat, rng, shade, B };

// Sphere Tag: the catalog. Hats, shirts, glasses, extras and faces, all built from low poly primitives.
import * as THREE from 'three';
import { Batch, col } from './lowpoly.js';

export const SLOTS = ['hat', 'shirt', 'glasses', 'extra'];

// price is what the shop charges (coins are infinite while testing, see state.js)
// build(b: Batch) draws into HEAD space (head sphere radius 0.15, front = -z) or BODY space (torso, front = -z)
const P = Math.PI;

export const HATS = [
  { id: 'cap', name: 'Red Cap', price: 0, swatch: '#d9302c', build(b) {
      b.cyl(0.158, 0.158, 0.07, 10, '#d9302c', [0, 0.1, 0]); b.ico(0.155, 1, '#d9302c', [0, 0.1, 0], [0, 0, 0], [1, 0.55, 1]);
      b.box(0.17, 0.014, 0.12, '#a81f1c', [0, 0.085, -0.19]); b.sphere(0.018, '#f2f2f2', [0, 0.18, 0]); } },
  { id: 'tophat', name: 'Top Hat', price: 120, swatch: '#222', build(b) {
      b.cyl(0.19, 0.19, 0.016, 12, '#1d1d22', [0, 0.115, 0]); b.cyl(0.11, 0.11, 0.24, 10, '#1d1d22', [0, 0.24, 0]);
      b.cyl(0.113, 0.113, 0.04, 10, '#b3202a', [0, 0.158, 0]); } },
  { id: 'crown', name: 'Gold Crown', price: 400, swatch: '#ffc933', build(b) {
      b.cyl(0.125, 0.135, 0.07, 10, '#ffc933', [0, 0.14, 0]);
      for (let i = 0; i < 5; i++) { const a = i / 5 * P * 2; b.cone(0.03, 0.09, 4, '#ffd95a', [Math.cos(a) * 0.125, 0.22, Math.sin(a) * 0.125]); b.sphere(0.014, i % 2 ? '#e8332a' : '#2f7bff', [Math.cos(a) * 0.125, 0.268, Math.sin(a) * 0.125]); } } },
  { id: 'party', name: 'Party Hat', price: 60, swatch: '#ff4fa3', build(b) {
      b.cone(0.1, 0.3, 8, '#ff4fa3', [0, 0.27, 0]); for (let i = 0; i < 3; i++) b.cyl(0.075 - i * 0.025, 0.085 - i * 0.025, 0.02, 8, '#ffe34d', [0, 0.17 + i * 0.07, 0]);
      b.sphere(0.03, '#4dd2ff', [0, 0.43, 0]); } },
  { id: 'cowboy', name: 'Cowboy Hat', price: 150, swatch: '#b07a43', build(b) {
      b.cyl(0.27, 0.27, 0.014, 12, '#a06a38', [0, 0.115, 0]); b.cyl(0.095, 0.115, 0.12, 8, '#b07a43', [0, 0.18, 0]); b.cyl(0.118, 0.118, 0.025, 8, '#5a3a1e', [0, 0.14, 0]);
      b.box(0.04, 0.03, 0.46, '#a06a38', [0.26, 0.14, 0], [0, 0, 0.5]); b.box(0.04, 0.03, 0.46, '#a06a38', [-0.26, 0.14, 0], [0, 0, -0.5]); } },
  { id: 'beanie', name: 'Blue Beanie', price: 70, swatch: '#2f6bff', build(b) {
      b.ico(0.165, 1, '#2f6bff', [0, 0.04, 0], [0, 0, 0], [1, 0.9, 1]); b.cyl(0.162, 0.162, 0.05, 10, '#e8eefc', [0, 0.065, 0]); b.sphere(0.04, '#e8eefc', [0, 0.2, 0]); } },
  { id: 'prop', name: 'Propeller Cap', price: 110, swatch: '#ffd23a', build(b) {
      b.ico(0.155, 1, '#35c27a', [0, 0.06, 0], [0, 0, 0], [1, 0.7, 1]); b.box(0.17, 0.014, 0.1, '#1f8f58', [0, 0.06, -0.19]);
      b.cyl(0.01, 0.01, 0.07, 5, '#ddd', [0, 0.2, 0]); b.box(0.3, 0.008, 0.045, '#ff4b4b', [0, 0.24, 0], [0, 0.5, 0]); b.box(0.045, 0.008, 0.3, '#ffd23a', [0, 0.241, 0], [0, 0.5, 0]); } },
  { id: 'wizard', name: 'Wizard Hat', price: 220, swatch: '#6b3bd1', build(b) {
      b.cyl(0.24, 0.24, 0.014, 12, '#5a2fb5', [0, 0.12, 0]); b.cone(0.13, 0.46, 8, '#6b3bd1', [0, 0.36, 0], [-0.12, 0, 0.0]);
      b.sphere(0.02, '#ffe34d', [0.06, 0.2, -0.1]); b.sphere(0.02, '#ffe34d', [-0.07, 0.3, -0.06]); b.sphere(0.02, '#ffe34d', [0.02, 0.38, -0.08]); } },
  { id: 'viking', name: 'Viking Helm', price: 260, swatch: '#9aa3ad', build(b) {
      b.ico(0.165, 1, '#9aa3ad', [0, 0.05, 0], [0, 0, 0], [1, 0.85, 1]); b.cyl(0.168, 0.168, 0.03, 10, '#6b7078', [0, 0.04, 0]);
      b.cone(0.035, 0.2, 6, '#f1ead8', [0.19, 0.17, 0], [0, 0, -0.5]); b.cone(0.035, 0.2, 6, '#f1ead8', [-0.19, 0.17, 0], [0, 0, 0.5]); } },
];

export const GLASSES = [
  { id: 'round', name: 'Round Specs', price: 0, swatch: '#222', build(b) {
      for (const s of [-1, 1]) b.torus(0.04, 0.007, 10, 4, '#222', [s * 0.058, 0.025, -0.152]);
      b.box(0.03, 0.008, 0.008, '#222', [0, 0.04, -0.152]); b.box(0.008, 0.008, 0.13, '#222', [0.108, 0.04, -0.09]); b.box(0.008, 0.008, 0.13, '#222', [-0.108, 0.04, -0.09]); } },
  { id: 'shades', name: 'Cool Shades', price: 90, swatch: '#111', build(b) {
      for (const s of [-1, 1]) b.box(0.08, 0.05, 0.01, '#0d0d12', [s * 0.058, 0.025, -0.153]);
      b.box(0.2, 0.012, 0.012, '#0d0d12', [0, 0.045, -0.153]); b.box(0.008, 0.01, 0.13, '#0d0d12', [0.105, 0.04, -0.09]); b.box(0.008, 0.01, 0.13, '#0d0d12', [-0.105, 0.04, -0.09]); } },
  { id: 'nerd', name: 'Nerd Glasses', price: 80, swatch: '#3a2a1c', build(b) {
      for (const s of [-1, 1]) { const x = s * 0.058; b.box(0.08, 0.008, 0.008, '#3a2a1c', [x, 0.055, -0.152]); b.box(0.08, 0.008, 0.008, '#3a2a1c', [x, -0.005, -0.152]); b.box(0.008, 0.06, 0.008, '#3a2a1c', [x - 0.04, 0.025, -0.152]); b.box(0.008, 0.06, 0.008, '#3a2a1c', [x + 0.04, 0.025, -0.152]); }
      b.box(0.03, 0.01, 0.008, '#3a2a1c', [0, 0.04, -0.152]); b.box(0.008, 0.008, 0.13, '#3a2a1c', [0.1, 0.04, -0.09]); b.box(0.008, 0.008, 0.13, '#3a2a1c', [-0.1, 0.04, -0.09]); b.box(0.02, 0.012, 0.006, '#fff', [0.0, 0.03, -0.158]); } },
  { id: 'heart', name: 'Heart Shades', price: 140, swatch: '#ff3d7f', build(b) {
      for (const s of [-1, 1]) { const x = s * 0.058; b.sphere(0.024, '#ff3d7f', [x - 0.016, 0.04, -0.154], [1, 1, 0.3]); b.sphere(0.024, '#ff3d7f', [x + 0.016, 0.04, -0.154], [1, 1, 0.3]); b.cone(0.036, 0.05, 4, '#ff3d7f', [x, 0.01, -0.154], [P, 0, P / 4], ); }
      b.box(0.03, 0.01, 0.01, '#ff3d7f', [0, 0.04, -0.154]); b.box(0.008, 0.008, 0.13, '#ff3d7f', [0.108, 0.04, -0.09]); b.box(0.008, 0.008, 0.13, '#ff3d7f', [-0.108, 0.04, -0.09]); } },
  { id: 'star', name: 'Star Shades', price: 160, swatch: '#ffd23a', build(b) {
      for (const s of [-1, 1]) { const x = s * 0.058; for (let k = 0; k < 3; k++) b.box(0.09, 0.014, 0.01, '#ffd23a', [x, 0.03, -0.154], [0, 0, k * P / 3 + 0.2]); }
      b.box(0.03, 0.01, 0.01, '#ffd23a', [0, 0.04, -0.154]); b.box(0.008, 0.008, 0.13, '#ffd23a', [0.11, 0.04, -0.09]); b.box(0.008, 0.008, 0.13, '#ffd23a', [-0.11, 0.04, -0.09]); } },
  { id: '3d', name: '3D Glasses', price: 100, swatch: '#4aa3ff', build(b) {
      b.box(0.075, 0.05, 0.01, '#e63b3b', [-0.058, 0.03, -0.154]); b.box(0.075, 0.05, 0.01, '#3b8fe6', [0.058, 0.03, -0.154]);
      b.box(0.22, 0.014, 0.008, '#f5f1e6', [0, 0.062, -0.153]); b.box(0.22, 0.014, 0.008, '#f5f1e6', [0, -0.002, -0.153]);
      b.box(0.008, 0.012, 0.13, '#f5f1e6', [0.11, 0.04, -0.09]); b.box(0.008, 0.012, 0.13, '#f5f1e6', [-0.11, 0.04, -0.09]); } },
  { id: 'monocle', name: 'Monocle', price: 130, swatch: '#ffc933', build(b) {
      b.torus(0.04, 0.006, 10, 4, '#ffc933', [0.058, 0.025, -0.153]); b.box(0.004, 0.16, 0.004, '#ffc933', [0.1, -0.06, -0.14], [0, 0, 0.35]); } },
];

export const EXTRAS = [
  { id: 'bowtie', name: 'Bow Tie', price: 0, anchor: 'body', swatch: '#c9232f', build(b) {
      b.cone(0.045, 0.07, 4, '#c9232f', [-0.05, 0.22, -0.16], [0, 0, P / 2 + 0.0]); b.cone(0.045, 0.07, 4, '#c9232f', [0.05, 0.22, -0.16], [0, 0, -P / 2]); b.sphere(0.02, '#8f1620', [0, 0.22, -0.165]); } },
  { id: 'backpack', name: 'Backpack', price: 90, anchor: 'body', swatch: '#e8742a', build(b) {
      b.box(0.2, 0.26, 0.1, '#e8742a', [0, 0.02, 0.2]); b.box(0.15, 0.1, 0.03, '#b9561a', [0, -0.04, 0.265]);
      b.box(0.03, 0.22, 0.02, '#7a3a12', [-0.07, 0.06, -0.12]); b.box(0.03, 0.22, 0.02, '#7a3a12', [0.07, 0.06, -0.12]); } },
  { id: 'cape', name: 'Hero Cape', price: 180, anchor: 'body', swatch: '#d4202c', build(b) {
      b.box(0.34, 0.6, 0.02, '#d4202c', [0, -0.06, 0.24], [0.18, 0, 0]); b.box(0.12, 0.04, 0.03, '#ffc933', [0, 0.22, 0.2]); } },
  { id: 'wings', name: 'Angel Wings', price: 320, anchor: 'body', swatch: '#fff', build(b) {
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(0.28 - i * 0.03, 0.05, 0.015, '#fbfbff', [s * (0.2 + i * 0.03), 0.16 - i * 0.07, 0.2], [0, s * 0.25, s * (0.5 - i * 0.12)]); } },
  { id: 'phones', name: 'Headphones', price: 120, anchor: 'head', swatch: '#2a2d36', build(b) {
      b.torus(0.17, 0.012, 14, 4, '#2a2d36', [0, 0.01, 0], [0, 0, 0], [1, 1, 1]);
      for (const s of [-1, 1]) b.cyl(0.055, 0.055, 0.04, 8, '#e6392f', [s * 0.17, 0.0, 0], [0, 0, P / 2]); } },
  { id: 'halo', name: 'Golden Halo', price: 350, anchor: 'head', swatch: '#ffe24a', build(b) {
      b.torus(0.1, 0.014, 14, 4, '#ffe24a', [0, 0.27, 0], [P / 2, 0, 0]); } },
  { id: 'scarf', name: 'Cozy Scarf', price: 75, anchor: 'body', swatch: '#33a55a', build(b) {
      b.torus(0.155, 0.04, 12, 5, '#33a55a', [0, 0.2, 0], [P / 2, 0, 0], [1, 0.9, 1]); b.box(0.07, 0.24, 0.025, '#33a55a', [0.08, 0.08, -0.16], [0, 0, 0.1]); b.box(0.07, 0.03, 0.026, '#f5f5f5', [0.08, 0.0, -0.162], [0, 0, 0.1]); } },
  { id: 'chain', name: 'Gold Chain', price: 200, anchor: 'body', swatch: '#ffc933', build(b) {
      b.torus(0.14, 0.01, 12, 4, '#ffc933', [0, 0.12, -0.04], [P / 2 + 0.5, 0, 0]); b.cyl(0.04, 0.04, 0.012, 6, '#ffd95a', [0, 0.03, -0.16], [P / 2, 0, 0]); } },
];

// Shirts: colour the torso mesh per face. fn(nx, ny, nz, faceIndex) -> hex colour; ny runs -1 (bottom) .. +1 (top), front is -z.
const hashf = i => { const s = Math.sin(i * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };
export const SHIRTS = [
  { id: 'redtee', name: 'Red Tee', price: 0, swatch: '#d9302c', fn: () => '#d9302c' },
  { id: 'stripes', name: 'Sailor Stripes', price: 70, swatch: '#243a8a', fn: (x, y) => (Math.floor((y + 1) * 3.2) % 2 ? '#f4f4f4' : '#243a8a') },
  { id: 'hawaii', name: 'Hawaiian', price: 110, swatch: '#16a39a', fn: (x, y, z, i) => (hashf(i) > 0.78 ? '#ff5d8f' : hashf(i + 99) > 0.85 ? '#ffe14d' : '#16a39a') },
  { id: 'tux', name: 'Tuxedo', price: 200, swatch: '#16161c', fn: (x, y, z) => (z < -0.35 && Math.abs(x) < 0.28 ? (Math.abs(x) < 0.05 && Math.floor(y * 4) % 2 ? '#222' : '#f6f6f6') : '#16161c') },
  { id: 'overalls', name: 'Overalls', price: 95, swatch: '#2b62c9', fn: (x, y, z) => (y < 0.25 || (Math.abs(x) > 0.45 && y < 0.9) ? '#2b62c9' : '#ffd23a') },
  { id: 'hoodie', name: 'Gray Hoodie', price: 130, swatch: '#7b828c', fn: (x, y, z) => (z < -0.3 && y > -0.55 && y < -0.1 && Math.abs(x) < 0.6 ? '#5f656d' : '#7b828c') },
  { id: 'jersey', name: 'Green Jersey', price: 140, swatch: '#1f9d55', fn: (x, y, z) => (z < -0.3 && y > 0.0 && y < 0.35 && Math.abs(x) < 0.45 ? '#ffffff' : '#1f9d55') },
  { id: 'gold', name: 'Golden Tee', price: 450, swatch: '#ffc933', fn: (x, y, z, i) => (hashf(i) > 0.5 ? '#ffc933' : '#ffd95a') },
];

// Faces: drawn on a 64x64 canvas (chunky, nearest filtered). Pure drawing functions.
const F = (ctx, f) => f(ctx);
const eye = (c, x, y, r = 5, fill = '#16161c') => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, P * 2); c.fill(); };
const line = (c, pts, w = 4, color = '#16161c') => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.stroke(); };
const arc = (c, x, y, r, a0, a1, w = 4, color = '#16161c') => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); };
export const FACES = [
  { id: 'smile', name: 'Smile', price: 0, draw: c => { eye(c, 22, 26); eye(c, 42, 26); arc(c, 32, 36, 13, 0.25, P - 0.25); } },
  { id: 'grin', name: 'Big Grin', price: 50, draw: c => { eye(c, 22, 24); eye(c, 42, 24); c.fillStyle = '#16161c'; c.beginPath(); c.arc(32, 36, 14, 0, P); c.fill(); c.fillStyle = '#fff'; c.fillRect(22, 36, 20, 5); } },
  { id: 'wink', name: 'Wink', price: 50, draw: c => { eye(c, 22, 26); line(c, [[36, 26], [48, 26]], 4); arc(c, 33, 37, 11, 0.2, P - 0.5); } },
  { id: 'cool', name: 'Chill', price: 60, draw: c => { line(c, [[14, 24], [30, 24]], 5); line(c, [[34, 24], [50, 24]], 5); eye(c, 22, 28, 3); eye(c, 42, 28, 3); line(c, [[24, 42], [40, 42]], 4); } },
  { id: 'tongue', name: 'Silly', price: 70, draw: c => { eye(c, 22, 24, 6); eye(c, 42, 24, 6); eye(c, 24, 25, 2, '#fff'); eye(c, 44, 25, 2, '#fff'); arc(c, 32, 34, 14, 0.2, P - 0.2); c.fillStyle = '#ff5b7a'; c.fillRect(30, 40, 11, 12); } },
  { id: 'wow', name: 'Wow', price: 60, draw: c => { eye(c, 22, 24, 6); eye(c, 42, 24, 6); eye(c, 32, 42, 7); eye(c, 32, 42, 3, '#7a1e2e'); } },
  { id: 'angry', name: 'Grumpy', price: 80, draw: c => { line(c, [[12, 16], [28, 24]], 5); line(c, [[52, 16], [36, 24]], 5); eye(c, 22, 29, 4); eye(c, 42, 29, 4); arc(c, 32, 50, 11, P + 0.3, P * 2 - 0.3); } },
  { id: 'sleepy', name: 'Sleepy', price: 70, draw: c => { arc(c, 22, 26, 7, 0.1, P - 0.1); arc(c, 42, 26, 7, 0.1, P - 0.1); eye(c, 32, 42, 4, '#16161c'); c.fillStyle = '#6aa8ff'; c.font = 'bold 14px sans-serif'; c.fillText('z', 50, 14); } },
  { id: 'hearts', name: 'Love', price: 120, draw: c => { for (const x of [22, 42]) { c.fillStyle = '#ff3d6b'; c.beginPath(); c.arc(x - 4, 24, 5, 0, P * 2); c.arc(x + 4, 24, 5, 0, P * 2); c.fill(); c.beginPath(); c.moveTo(x - 9, 26); c.lineTo(x + 9, 26); c.lineTo(x, 36); c.fill(); } arc(c, 32, 38, 11, 0.3, P - 0.3); } },
  { id: 'cat', name: 'Kitty', price: 140, draw: c => { eye(c, 21, 25, 5); eye(c, 43, 25, 5); c.fillStyle = '#ff7ea8'; c.beginPath(); c.moveTo(28, 33); c.lineTo(36, 33); c.lineTo(32, 38); c.fill(); arc(c, 27, 40, 5, 0, P, 3); arc(c, 37, 40, 5, 0, P, 3); line(c, [[8, 30], [20, 33]], 2); line(c, [[8, 38], [20, 36]], 2); line(c, [[56, 30], [44, 33]], 2); line(c, [[56, 38], [44, 36]], 2); } },
  { id: 'derp', name: 'Derp', price: 90, draw: c => { eye(c, 20, 24, 8, '#fff'); eye(c, 44, 24, 8, '#fff'); eye(c, 17, 27, 3); eye(c, 48, 21, 3); line(c, [[22, 42], [30, 38], [40, 44]], 4); } },
  { id: 'robot', name: 'Robot', price: 160, draw: c => { c.fillStyle = '#35e0ff'; c.fillRect(13, 18, 14, 12); c.fillRect(37, 18, 14, 12); c.fillStyle = '#16161c'; for (let i = 0; i < 5; i++) c.fillRect(17 + i * 6, 42, 3, 8); c.fillRect(14, 40, 36, 3); c.fillRect(14, 50, 36, 3); } },
  { id: 'starry', name: 'Starry Eyes', price: 200, draw: c => { for (const x of [22, 42]) { c.fillStyle = '#ffd23a'; for (let k = 0; k < 3; k++) { c.save(); c.translate(x, 25); c.rotate(k * P / 3); c.fillRect(-9, -2.5, 18, 5); c.restore(); } } arc(c, 32, 38, 12, 0.2, P - 0.2); } },
  { id: 'ghost', name: 'Boo', price: 150, draw: c => { c.fillStyle = '#16161c'; c.beginPath(); c.ellipse(22, 26, 5, 8, 0, 0, P * 2); c.ellipse(42, 26, 5, 8, 0, 0, P * 2); c.fill(); c.beginPath(); c.ellipse(32, 45, 6, 8, 0, 0, P * 2); c.fill(); } },
];

export const CATEGORIES = [
  { id: 'hat', label: 'Hats', items: HATS },
  { id: 'shirt', label: 'Shirts', items: SHIRTS },
  { id: 'glasses', label: 'Glasses', items: GLASSES },
  { id: 'extra', label: 'Extras', items: EXTRAS },
];
export const ALL_ITEMS = [...HATS.map(i => ({ ...i, slot: 'hat' })), ...SHIRTS.map(i => ({ ...i, slot: 'shirt' })), ...GLASSES.map(i => ({ ...i, slot: 'glasses' })), ...EXTRAS.map(i => ({ ...i, slot: 'extra' }))];
export const itemById = Object.fromEntries(ALL_ITEMS.map(i => [i.id, i]));
export const faceById = Object.fromEntries(FACES.map(f => [f.id, f]));

// per-face torso colour function for a shirt
export function shirtColorFn(shirt, fur) {
  const furC = col(fur);
  return (cx, cy, cz, i) => {
    const l = Math.hypot(cx, cy, cz) || 1, nx = cx / l, ny = cy / l, nz = cz / l;
    if (!shirt || ny > 0.82 || ny < -0.8) return furC;
    return col(shirt.fn(nx, ny, nz, i));
  };
}

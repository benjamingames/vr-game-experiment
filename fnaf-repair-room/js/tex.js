// Procedural canvas textures (no image files): value-noise fbm, helpers for PBR-ish maps and labels.
import * as THREE from 'three';

function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 5, s = 1) { let a = 0.5, f = 1, t = 0; for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, y * f, s + i * 17); f *= 2; a *= 0.5; } return t; }

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

export function toTex(c, { repeat = [1, 1], srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; return t;
}

// Fill a canvas per pixel with fn(u, v) -> [r,g,b] (0..255). Also returns a height map canvas if fn returns a 4th value.
export function pixelMap(size, fn, wantBump = false) {
  const c = canvas(size, size), x = c.getContext('2d'), img = x.createImageData(size, size);
  let bc, bx, bimg; if (wantBump) { bc = canvas(size, size); bx = bc.getContext('2d'); bimg = bx.createImageData(size, size); }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const r = fn(i / size, j / size, i, j), o = (j * size + i) * 4;
    img.data[o] = r[0]; img.data[o + 1] = r[1]; img.data[o + 2] = r[2]; img.data[o + 3] = 255;
    if (wantBump) { const hh = (r[3] ?? 0.5) * 255; bimg.data[o] = bimg.data[o + 1] = bimg.data[o + 2] = hh; bimg.data[o + 3] = 255; }
  }
  x.putImageData(img, 0, 0); if (wantBump) bx.putImageData(bimg, 0, 0);
  return { c, bump: bc };
}

const clamp = v => Math.max(0, Math.min(255, v));
const mix = (a, b, t) => a + (b - a) * t;

export function concreteTex(size = 512) {
  const { c, bump } = pixelMap(size, (u, v) => {
    const n = fbm(u * 8, v * 8, 5, 3), m = fbm(u * 3 + 9, v * 3, 4, 8), sp = hash((u * size) | 0, (v * size) | 0, 5);
    const stain = Math.max(0, fbm(u * 2.5, v * 2.5, 4, 21) - 0.55) * 2.2;
    let g = 118 + (n - 0.5) * 60 + (sp - 0.5) * 22 - stain * 55 + (m - 0.5) * 18;
    return [clamp(g * 1.0), clamp(g * 1.02), clamp(g * 1.04), 0.5 + (n - 0.5) * 0.9 + (sp - 0.5) * 0.15];
  }, true);
  // saw-cut expansion joints
  const x = c.getContext('2d'); x.strokeStyle = 'rgba(30,30,32,.75)'; x.lineWidth = 3; x.strokeRect(1, 1, size - 2, size - 2);
  const bx = bump.getContext('2d'); bx.strokeStyle = '#000'; bx.lineWidth = 4; bx.strokeRect(1, 1, size - 2, size - 2);
  return { map: c, bump };
}

export function blockWallTex(size = 512, base = [150, 168, 150]) {
  const rows = 4, cols = 2;
  const { c, bump } = pixelMap(size, (u, v) => {
    const row = Math.floor(v * rows), off = (row % 2) * 0.5 / cols;
    const fu = ((u + off) * cols) % 1, fv = (v * rows) % 1;
    const mortar = fv < 0.035 || fv > 0.965 || fu < 0.02 || fu > 0.98;
    const n = fbm(u * 24, v * 24, 4, 11), blk = hash(row, Math.floor((u + off) * cols), 3);
    const dirt = Math.pow(1 - v, 3) * 0.0; // vertical gradient is done in-world
    let k = 0.82 + (n - 0.5) * 0.4 + (blk - 0.5) * 0.12;
    if (mortar) k = 0.62 + (n - 0.5) * 0.2;
    return [clamp(base[0] * k), clamp(base[1] * k), clamp(base[2] * k), mortar ? 0.1 : 0.55 + (n - 0.5) * 0.4];
  }, true);
  return { map: c, bump };
}

export function ceilingTileTex(size = 512) {
  const { c, bump } = pixelMap(size, (u, v) => {
    const g = (u * 2) % 1, h = (v * 2) % 1, edge = g < 0.02 || g > 0.98 || h < 0.02 || h > 0.98;
    const n = fbm(u * 30, v * 30, 3, 4), pin = hash((u * 64) | 0, (v * 64) | 0, 2) > 0.93 ? -35 : 0;
    const w = 205 + (n - 0.5) * 30 + pin - (edge ? 60 : 0) - Math.max(0, fbm(u * 3, v * 3, 3, 9) - 0.6) * 90;
    return [clamp(w), clamp(w * 0.99), clamp(w * 0.95), edge ? 0.1 : 0.5 + (pin ? -0.2 : 0)];
  }, true);
  return { map: c, bump };
}

export function woodTex(size = 512) {
  const { c, bump } = pixelMap(size, (u, v) => {
    const warp = fbm(u * 3, v * 1.2, 3, 7) * 1.5, rings = Math.sin((v * 7 + warp * 3 + fbm(u * 1.5, v * 14, 3, 2) * 2) * Math.PI * 2) * 0.5 + 0.5;
    const n = fbm(u * 40, v * 6, 4, 6), plank = Math.floor(v * 4), gap = ((v * 4) % 1) < 0.012;
    const k = 0.7 + rings * 0.25 + (n - 0.5) * 0.25 + (hash(plank, 0, 1) - 0.5) * 0.18;
    return gap ? [28, 20, 12, 0.0] : [clamp(150 * k), clamp(104 * k), clamp(62 * k), 0.4 + rings * 0.3];
  }, true);
  return { map: c, bump };
}

export function brushedMetalTex(size = 256, tint = [150, 156, 162]) {
  const { c, bump } = pixelMap(size, (u, v) => {
    const n = fbm(u * 2, v * 90, 3, 5), s = 0.8 + n * 0.35, scr = hash((u * size) | 0, (v * size / 2) | 0, 8) > 0.985 ? 30 : 0;
    return [clamp(tint[0] * s + scr), clamp(tint[1] * s + scr), clamp(tint[2] * s + scr), 0.5 + (n - 0.5)];
  }, true);
  return { map: c, bump };
}

export function cardboardTex(size = 256) {
  const { c, bump } = pixelMap(size, (u, v) => {
    const n = fbm(u * 60, v * 4, 3, 13), f = fbm(u * 8, v * 8, 4, 2), flute = Math.sin(v * 80) * 0.06;
    const k = 0.78 + (n - 0.5) * 0.3 + (f - 0.5) * 0.25 + flute;
    return [clamp(178 * k), clamp(138 * k), clamp(92 * k), 0.5 + flute];
  }, true);
  return { map: c, bump };
}

export function hazardTex(size = 256) {
  const { c } = pixelMap(size, (u, v) => {
    const s = ((u + v) * 8) % 1 < 0.5, n = fbm(u * 20, v * 20, 3, 7);
    const base = s ? [232, 190, 28] : [28, 28, 30]; const k = 0.8 + n * 0.35;
    return [clamp(base[0] * k), clamp(base[1] * k), clamp(base[2] * k)];
  });
  return { map: c };
}

export function rubberTex(size = 256) {
  const { c, bump } = pixelMap(size, (u, v) => {
    const d = Math.abs(((u * 8) % 1) - 0.5) + Math.abs(((v * 8) % 1) - 0.5), bump = d < 0.28 ? 1 : 0.2, n = fbm(u * 30, v * 30, 3, 3);
    const k = 26 + (n - 0.5) * 14 + bump * 8; return [k, k, k + 1, bump];
  }, true);
  return { map: c, bump };
}

// Text label on a coloured plate
export function labelTex(lines, { w = 512, h = 256, bg = '#e8e2d0', fg = '#1a1a1a', font = 'bold 64px Arial, sans-serif', border = '#222', lh = 1.15, align = 'center', pad = 18 } = {}) {
  const c = canvas(w, h), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  if (border) { x.strokeStyle = border; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8); }
  x.fillStyle = fg; x.textBaseline = 'middle'; x.textAlign = align;
  const arr = Array.isArray(lines) ? lines : [lines]; const px = parseInt(font.match(/(\d+)px/)[1]);
  const tot = arr.length * px * lh; arr.forEach((t, i) => { x.font = font; x.fillText(t, align === 'center' ? w / 2 : pad, (h - tot) / 2 + (i + 0.5) * px * lh); });
  const t = toTex(c, { aniso: 4 }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
export function labelMat(lines, opts) { return new THREE.MeshStandardMaterial({ map: labelTex(lines, opts), roughness: 0.7, metalness: 0 }); }

export function stdMat(t, { repeat = [1, 1], rough = 0.8, metal = 0, bumpScale = 1.5, color = 0xffffff, env = 0.8 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: toTex(t.map, { repeat }), roughness: rough, metalness: metal, color, envMapIntensity: env });
  if (t.bump) { m.bumpMap = toTex(t.bump, { repeat, srgb: false }); m.bumpScale = bumpScale; }
  return m;
}

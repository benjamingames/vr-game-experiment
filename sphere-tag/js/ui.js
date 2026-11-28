// Sphere Tag: in-world poke panels. A panel is a canvas on a plane; you press buttons by poking with a hand
// (or a click on the desktop). Sliders respond while a hand is inside the panel and over the slider.
import * as THREE from 'three';

const _v = new THREE.Vector3();

export function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

export class Panel {
  // draw(ctx, p) paints the panel and registers hit rects through p.button()/p.slider()
  constructor({ w, h, ppm = 400, draw, bg = null }) {
    this.w = w; this.h = h; this.cw = Math.round(w * ppm); this.ch = Math.round(h * ppm);
    this.canvas = document.createElement('canvas'); this.canvas.width = this.cw; this.canvas.height = this.ch;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, side: THREE.DoubleSide, toneMapped: false }));
    this.mesh.userData.panel = this;
    this.drawFn = draw; this.rects = []; this.hover = null; this.pressed = null; this.dirty = true;
    this.pokerZ = [1, 1, 1, 1]; this.cool = [0, 0, 0, 0];
    this.inv = new THREE.Matrix4(); this.center = new THREE.Vector3(); this.reach = Math.hypot(w, h) / 2 + 0.4;
    this.enabled = true;
  }

  tick() { if (this.dirty && this.enabled) this.redraw(); }

  // call after the mesh has been positioned in the world (static panels)
  finalize() { this.mesh.updateMatrixWorld(true); this.inv.copy(this.mesh.matrixWorld).invert(); this.mesh.getWorldPosition(this.center); this.redraw(); return this; }

  button(id, x, y, w, h, onPress) { const r = { id, x, y, w, h, onPress, kind: 'button' }; this.rects.push(r); return r; }
  slider(id, x, y, w, h, onSet, vertical = true) { const r = { id, x, y, w, h, onSet, kind: 'slider', vertical }; this.rects.push(r); return r; }

  redraw() {
    this.rects = [];
    this.ctx.clearRect(0, 0, this.cw, this.ch);
    this.drawFn(this.ctx, this);
    this.tex.needsUpdate = true; this.dirty = false;
  }

  rectAt(px, py) { for (let i = this.rects.length - 1; i >= 0; i--) { const r = this.rects[i]; if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return r; } return null; }

  // world point -> panel pixel + depth (z>0 = in front of the panel)
  local(p, out) { _v.copy(p).applyMatrix4(this.inv); out.px = (_v.x / this.w + 0.5) * this.cw; out.py = (0.5 - _v.y / this.h) * this.ch; out.z = _v.z; out.inside = Math.abs(_v.x) <= this.w / 2 && Math.abs(_v.y) <= this.h / 2; return out; }

  // pokers: array of {pos: Vector3, id: number}. Returns true if anything was pressed.
  poke(pokers, dt, onPress) {
    if (!this.enabled || !this.mesh.visible) return;
    let hov = null; const tmp = {};
    for (const pk of pokers) {
      this.cool[pk.id] = Math.max(0, this.cool[pk.id] - dt);
      if (pk.pos.distanceToSquared(this.center) > this.reach * this.reach) { this.pokerZ[pk.id] = 1; continue; }
      this.local(pk.pos, tmp);
      const r = tmp.inside && tmp.z > -0.25 && tmp.z < 0.35 ? this.rectAt(tmp.px, tmp.py) : null;
      if (r) hov = r;
      const prev = this.pokerZ[pk.id];
      if (r && r.kind === 'button' && prev > 0.025 && tmp.z <= 0.025 && tmp.z > -0.25 && this.cool[pk.id] <= 0) {
        this.cool[pk.id] = 0.35; this.pressed = r; setTimeout(() => { if (this.pressed === r) { this.pressed = null; this.dirty = true; } }, 140);
        r.onPress && r.onPress(); onPress && onPress(pk.id, 'button'); this.dirty = true;
      }
      if (r && r.kind === 'slider' && tmp.z < 0.06 && tmp.z > -0.25) {
        const v = r.vertical ? 1 - (tmp.py - r.y) / r.h : (tmp.px - r.x) / r.w;
        r.onSet(Math.max(0, Math.min(1, v))); this.dirty = true;
      }
      this.pokerZ[pk.id] = tmp.z;
    }
    if ((hov && hov.id) !== (this.hover && this.hover.id) || (!hov && this.hover)) { this.hover = hov; this.dirty = true; }
    if (this.dirty) this.redraw();
  }

  // desktop click / drag: ray from the camera
  rayHit(ray, maxDist = 8) {
    this.mesh.updateMatrixWorld();
    const inv = this.inv; const o = ray.origin.clone().applyMatrix4(inv), d = ray.direction.clone().transformDirection(inv);
    if (Math.abs(d.z) < 1e-6) return null; const t = -o.z / d.z; if (t < 0 || t > maxDist) return null;
    const x = o.x + d.x * t, y = o.y + d.y * t; if (Math.abs(x) > this.w / 2 || Math.abs(y) > this.h / 2) return null;
    return { px: (x / this.w + 0.5) * this.cw, py: (0.5 - y / this.h) * this.ch, t };
  }

  dispose() { this.tex.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---- drawing helpers shared by panels ----
export const theme = { bg: '#14202b', panel: '#1d2f40', accent: '#ffb02e', ok: '#41d37e', text: '#f2f6fa', dim: '#8fa5b8', bad: '#ff6b6b' };

export function drawButton(c, p, id, label, x, y, w, h, onPress, o = {}) {
  const hover = p.hover && p.hover.id === id, down = p.pressed && p.pressed.id === id;
  const base = o.color || theme.panel;
  c.fillStyle = down ? '#ffffff' : hover ? (o.hoverColor || '#2d4a63') : base;
  roundRect(c, x, y, w, h, o.radius ?? 14); c.fill();
  c.lineWidth = o.border ?? 3; c.strokeStyle = o.active ? theme.accent : hover ? '#7fc4ff' : '#33506b'; roundRect(c, x, y, w, h, o.radius ?? 14); c.stroke();
  c.fillStyle = down ? '#10202e' : (o.textColor || theme.text); c.font = o.font || '700 26px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const lines = String(label).split('\n');
  lines.forEach((ln, i) => c.fillText(ln, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * (o.lineH || 30)));
  if (onPress !== null) p.button(id, x, y, w, h, onPress);
}

export function fillPanelBg(c, w, h, title, sub) {
  c.fillStyle = theme.bg; roundRect(c, 0, 0, w, h, 26); c.fill();
  c.lineWidth = 8; c.strokeStyle = theme.accent; roundRect(c, 6, 6, w - 12, h - 12, 22); c.stroke();
  if (title) { c.fillStyle = theme.accent; c.font = '900 44px "Arial Black", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, w / 2, 44); }
  if (sub) { c.fillStyle = theme.dim; c.font = '600 22px system-ui, sans-serif'; c.fillText(sub, w / 2, 82); }
}

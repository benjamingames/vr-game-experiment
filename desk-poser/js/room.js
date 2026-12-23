// An ordinary study: every texture and shape here is made in code.
import * as THREE from 'three';
export const DESK = { y: .75, w: 2.3, d: .86, z: 0 };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function canvas(w, h, draw, rx = 1, ry = 1, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function grain(x, w, h, base, dark, n) {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const y = rnd() * h, a = rnd() * 6, p = rnd() * 6; x.strokeStyle = dark; x.globalAlpha = .03 + rnd() * .12; x.lineWidth = .5 + rnd() * 1.8; x.beginPath();
    for (let k = 0; k <= w; k += 16) x.lineTo(k, y + Math.sin(k * .008 + p) * a + Math.sin(k * .031 + p) * a * .25); x.stroke();
  } x.globalAlpha = 1;
}
const wood = (base, dark, rx, ry) => canvas(1024, 512, (x, w, h) => grain(x, w, h, base, dark, 260), rx, ry);
const M = (o) => new THREE.MeshStandardMaterial({ roughness: .7, ...o });
function slab(w, h, d, r, mat) {     // rounded box, no hard computer edges
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r, b = Math.min(r, .006), R = Math.max(r - b, .0005);
  s.moveTo(-x - R + R, -y - R); s.lineTo(x, -y - R); s.absarc(x, -y, R, -Math.PI / 2, 0); s.lineTo(x + R, y); s.absarc(x, y, R, 0, Math.PI / 2); s.lineTo(-x, y + R); s.absarc(-x, y, R, Math.PI / 2, Math.PI); s.lineTo(-x - R, -y); s.absarc(-x, -y, R, Math.PI, Math.PI * 1.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(d - 2 * b, .001), bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 5 }); g.translate(0, 0, -(d - 2 * b) / 2);
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); if (ay >= ax && ay >= az) u.setXY(i, p.getX(i), p.getZ(i)); else if (ax > az) u.setXY(i, p.getZ(i), p.getY(i)); else u.setXY(i, p.getX(i), p.getY(i)); }
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}
const put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
const lathe = (pts, mat, n = 40) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n), mat); m.castShadow = m.receiveShadow = true; return m; };

export function buildRoom(scene) {
  const room = new THREE.Group(); scene.add(room);
  const W = 5.2, D = 4.6, H = 2.6, back = -1.05;
  // floor boards
  const boards = canvas(1024, 1024, (x, w, h) => {
    const n = 8, bw = h / n; for (let i = 0; i < n; i++) { const o = rnd() * w; for (let j = 0; j < 2; j++) { x.save(); x.beginPath(); x.rect((o + j * w / 2) % w, i * bw, w / 2, bw); x.rect((o + j * w / 2) % w - w, i * bw, w / 2, bw); x.clip(); const t = 150 + rnd() * 26 | 0; grain(x, w, h, `rgb(${t},${t * .75 | 0},${t * .53 | 0})`, '#4b2f18', 90); x.restore(); x.fillStyle = 'rgba(40,24,12,.55)'; x.fillRect((o + j * w / 2) % w, i * bw, 2, bw); } x.fillStyle = 'rgba(40,24,12,.6)'; x.fillRect(0, i * bw, w, 2); }
  }, 3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M({ map: boards, roughness: .5 })); floor.rotation.x = -Math.PI / 2; floor.position.z = back + D / 2; floor.receiveShadow = true; room.add(floor);
  // painted plaster
  const plaster = canvas(512, 512, (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const g = 108 + rnd() * 40 | 0; x.fillStyle = `rgba(${g},${g},${g},.35)`; x.beginPath(); x.arc(rnd() * w, rnd() * h, .6 + rnd() * 2.2, 0, 7); x.fill(); } }, 4, 2, false);
  const wallM = M({ color: 0xd9dcd2, roughness: .93, bumpMap: plaster, bumpScale: .5 }), accent = M({ color: 0x9fb3ac, roughness: .93, bumpMap: plaster, bumpScale: .5 }), trim = M({ color: 0xf3f0e8, roughness: .45 });
  const wall = (w, h, x, y, z, ry, m) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); put(p, x, y, z, ry); p.receiveShadow = true; room.add(p); };
  wall(W, H, 0, H / 2, back, 0, accent); wall(W, H, 0, H / 2, back + D, Math.PI, wallM); wall(D, H, W / 2, H / 2, back + D / 2, -Math.PI / 2, wallM);
  // left wall with a window opening
  const wz = .75, ww = 1.5, wh = 1.25, wy = 1.55, zc = back + D / 2, z0 = zc - D / 2, z1 = zc + D / 2;
  const L = (a, b, y0, y1) => wall(b - a, y1 - y0, -W / 2, (y0 + y1) / 2, (a + b) / 2, Math.PI / 2, wallM);
  L(z0, wz - ww / 2, 0, H); L(wz + ww / 2, z1, 0, H); L(wz - ww / 2, wz + ww / 2, 0, wy - wh / 2); L(wz - ww / 2, wz + ww / 2, wy + wh / 2, H);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M({ color: 0xf6f4ee, roughness: .95 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, zc); room.add(ceil);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.4), new THREE.MeshBasicMaterial({ map: canvas(512, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fc0e6'); g.addColorStop(.62, '#e6f1f6'); g.addColorStop(.63, '#8fa886'); g.addColorStop(1, '#5f7f58'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${70 + rnd() * 40 | 0},${105 + rnd() * 40 | 0},${66 + rnd() * 24 | 0},.7)`; x.beginPath(); x.arc(rnd() * w, h * .64 + rnd() * 26, 8 + rnd() * 22, 0, 7); x.fill(); } }) })); put(sky, -W / 2 - .8, 1.6, wz, Math.PI / 2); room.add(sky);
  const bar = (w, h, d, x, y, z) => room.add(put(slab(w, h, d, .006, trim), x, y, z));
  for (const s of [-1, 1]) { bar(.07, wh + .14, .07, -W / 2, wy, wz + s * (ww / 2 + .02)); bar(.07, .07, ww + .16, -W / 2, wy + s * (wh / 2 + .02), wz); }
  bar(.035, wh, .035, -W / 2, wy, wz); bar(.035, .035, ww, -W / 2, wy + .16, wz); bar(.2, .03, ww + .24, -W / 2 + .07, wy - wh / 2 - .03, wz);
  bar(W, .1, .018, 0, .05, back + .009); bar(.018, .1, D, W / 2 - .009, .05, zc); bar(.018, .1, D, -W / 2 + .009, .05, zc);
  // rug
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.15, 64), M({ roughness: 1, map: canvas(1024, 1024, (x, w) => { x.fillStyle = '#c9b48f'; x.fillRect(0, 0, w, w); x.lineWidth = 7; for (let r = 6; r < w / 2; r += 9) { const k = rnd() * 24 - 12; x.strokeStyle = r > 420 && r < 470 ? '#5c7d7a' : `rgb(${196 + k | 0},${175 + k | 0},${138 + k | 0})`; x.setLineDash([9, 3]); x.lineDashOffset = rnd() * 20; x.beginPath(); x.arc(w / 2, w / 2, r, 0, 7); x.stroke(); } }) })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, .006, 1.2); rug.receiveShadow = true; room.add(rug);
  // desk
  const oak = wood('#b98a5a', '#5a3515', 1, 1.6), top = slab(DESK.w, .036, DESK.d, .012, M({ map: oak, roughness: .46 })); put(top, 0, DESK.y - .018, DESK.z); room.add(top);
  const legM = M({ color: 0x3c4246, roughness: .5, metalness: .5 });
  for (const s of [-1, 1]) { for (const f of [-1, 1]) room.add(put(slab(.045, DESK.y - .036, .045, .008, legM), s * (DESK.w / 2 - .09), (DESK.y - .036) / 2, f * (DESK.d / 2 - .08))); room.add(put(slab(.04, .04, DESK.d - .2, .008, legM), s * (DESK.w / 2 - .09), .12, 0)); }
  room.add(put(slab(DESK.w - .2, .05, .03, .006, legM), 0, DESK.y - .07, -DESK.d / 2 + .08));
  // things on the desk, kept to the back so they stay out of the way
  const cer = M({ color: 0x3f6f86, roughness: .25 }), mug = lathe([[0, 0], [.034, 0], [.038, .004], [.041, .09], [.0405, .093], [.038, .09], [.035, .008], [0, .007]], cer); put(mug, -1.02, DESK.y, -.3); const h = new THREE.Mesh(new THREE.TorusGeometry(.026, .0055, 12, 28), cer); h.position.set(.052, .048, 0); h.scale.set(.8, 1, 1); h.castShadow = true; mug.add(h); const tea = new THREE.Mesh(new THREE.CircleGeometry(.0375, 32), M({ color: 0x54301a, roughness: .12 })); tea.rotation.x = -Math.PI / 2; tea.position.y = .078; mug.add(tea); room.add(mug);
  const book = new THREE.Group(); const cover = slab(.15, .012, .21, .003, M({ color: 0x8a3f36, roughness: .75 })), pages = slab(.142, .013, .203, .001, M({ color: 0xf4eeda, roughness: .9 })); pages.position.set(.003, .006, 0); const lid = slab(.15, .003, .21, .001, M({ color: 0x8a3f36, roughness: .75 })); lid.position.y = .014; book.add(cover, pages, lid); put(book, -.8, DESK.y + .006, -.31, .16); room.add(book);
  const pen = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(.0036, .0036, .15, 6), M({ color: 0xe0a92c, roughness: .4 })), tipM = new THREE.Mesh(new THREE.ConeGeometry(.0036, .014, 12), M({ color: 0xe6c79b })), rub = new THREE.Mesh(new THREE.CylinderGeometry(.0037, .0037, .012, 12), M({ color: 0xc9707a })); tipM.position.y = .082; rub.position.y = -.081; pen.add(body, tipM, rub); pen.rotation.set(Math.PI / 2, 0, .5); pen.position.set(-.79, DESK.y + .026, -.3); pen.children.forEach(m => m.castShadow = true); room.add(pen);
  // lamp
  const brass = M({ color: 0xb58a4a, roughness: .32, metalness: .85 }), lamp = new THREE.Group(); lamp.add(lathe([[0, 0], [.075, 0], [.078, .006], [.07, .014], [.012, .02], [.009, .03], [0, .03]], brass)); const stem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, .02, 0], [0, .24, 0], [-.02, .36, .02], [-.1, .43, .07], [-.17, .41, .12]].map(p => new THREE.Vector3(...p))), 40, .006, 10), brass); stem.castShadow = true; lamp.add(stem);
  const shade = lathe([[.02, .05], [.03, .045], [.075, -.03], [.078, -.035], [.074, -.03], [.028, .04]], M({ color: 0x38594f, roughness: .4, side: THREE.DoubleSide })); shade.position.set(-.17, .38, .12); shade.rotation.set(.35, 0, -.2); lamp.add(shade); const bulb = new THREE.Mesh(new THREE.SphereGeometry(.022, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffe9bf })); bulb.position.set(-.172, .365, .123); lamp.add(bulb); put(lamp, 1.03, DESK.y, -.32); room.add(lamp);
  // shelf with books
  const sh = new THREE.Group(), shelfW = wood('#a97b4e', '#4a2b12', 1, 2); for (const y of [0, .36]) { const s = slab(1.5, .026, .21, .005, M({ map: shelfW, roughness: .55 })); s.position.y = y; sh.add(s); let x = -.68; const cols = [0x40606b, 0xa8553f, 0xd2b36a, 0x586b45, 0x7a4d63, 0xc9c1ad, 0x2f4256]; while (x < (y ? .1 : .5)) { const t = .018 + rnd() * .026, hh = .17 + rnd() * .1, b = slab(t, hh, .13 + rnd() * .04, .003, M({ color: cols[rnd() * cols.length | 0], roughness: .8 })); b.position.set(x + t / 2, y + .013 + hh / 2, -.01); if (rnd() > .9) b.rotation.z = -.1; sh.add(b); const band = slab(t * 1.01, .006, .004, .001, M({ color: 0xe6dcc0, roughness: .6 })); band.position.set(0, hh * .3, .078); b.add(band); x += t + .003; } }
  const pot = lathe([[0, 0], [.05, 0], [.066, .1], [.07, .1], [.07, .112], [.06, .112], [.055, .09], [0, .09]], M({ color: 0xb9714e, roughness: .85 })); pot.position.set(.45, .373, 0); sh.add(pot); const leafG = new THREE.SphereGeometry(1, 14, 8), leafM = M({ color: 0x4f7a4c, roughness: .6 }); for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = .02 + rnd() * .07, l = new THREE.Mesh(leafG, leafM); l.scale.set(.05, .004, .02); l.position.set(.45 + Math.cos(a) * r, .5 + rnd() * .12, Math.sin(a) * r); l.rotation.set(rnd() - .5, -a, .7 - r * 6); l.castShadow = true; sh.add(l); }
  sh.position.set(.55, 1.6, back + .115); room.add(sh);
  // a plain abstract print
  const art = new THREE.Mesh(new THREE.PlaneGeometry(.52, .68), M({ roughness: .8, map: canvas(512, 670, (x, w, hh) => { x.fillStyle = '#efe7d6'; x.fillRect(0, 0, w, hh); [['#c96f4a', 190, 250, 120], ['#3f6673', 320, 400, 140], ['#dcb65c', 210, 480, 70]].forEach(([c, a, b, r]) => { x.fillStyle = c; x.globalAlpha = .9; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }); }) })); art.position.set(-1.25, 1.62, back + .026); room.add(art, put(slab(.58, .74, .022, .004, M({ color: 0x3a2c22, roughness: .5 })), -1.25, 1.62, back + .013));
  // light
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.1); sun.position.set(-3.4, 3.3, 1.7); sun.target.position.set(0, DESK.y, 0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 1.5, bottom: -1.5, near: .5, far: 8 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .004; sun.shadow.radius = 4;
  const hemi = new THREE.HemisphereLight(0xeaf3ff, 0xb79a78, .55); scene.add(sun, sun.target, hemi);
  // only the desk area needs sun shadows, so big walls never block the light
  return { top, sun, size: { W, D, back }, fixed: [lamp], loose: [{ o: mug, mass: .34 }, { o: book, mass: .22 }, { o: pen, mass: .008, rod: [.082, .0042] }] };
}

// Push buttons set into the front edge of the desk
export function buildButtons(scene, defs) {
  return defs.map((d, i) => {
    const g = new THREE.Group(), base = slab(.13, .012, .062, .006, M({ color: 0x2f3a40, roughness: .5 })), cap = slab(.118, .016, .05, .007, M({ color: 0xf0ece2, roughness: .5 }));
    cap.position.y = .012; const c = document.createElement('canvas'); c.width = 472; c.height = 200; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.112, .0475), new THREE.MeshBasicMaterial({ map: t, transparent: true })); face.rotation.x = -Math.PI / 2; face.position.y = .0084; cap.add(face); g.add(base, cap);
    g.position.set((i - (defs.length - 1) / 2) * .15, DESK.y + .006, DESK.d / 2 - .06); scene.add(g);
    const b = { ...d, g, cap, press: 0, down: false, set(text) { const x = c.getContext('2d'); x.clearRect(0, 0, 472, 200); x.fillStyle = '#24303a'; x.font = '600 54px "Segoe UI",system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const l = text.split('\n'); l.forEach((s, k) => x.fillText(s, 236, 100 + (k - (l.length - 1) / 2) * 64)); t.needsUpdate = true; } };
    cap.userData.button = base.userData.button = face.userData.button = b; return b;
  });
}

// The Parts & Service room: walls, floor, lights, workbench, shelving, parts cart with bins,
// control console with buttons and a status screen, and the turntable the animatronic stands on.
import * as THREE from 'three';
import * as T from './tex.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function add(parent, geo, mat, x, y, z, { rx = 0, ry = 0, rz = 0, cast = true, recv = true } = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
}

function checkerTex() {
  const c = T.canvas(256, 64), x = c.getContext('2d');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#e9e6dc' : '#141414'; x.fillRect(i * 32, j * 32, 32, 32); }
  return c;
}
function posterTex(kind) {
  const c = T.canvas(512, 720), x = c.getContext('2d');
  if (kind === 'safety') {
    x.fillStyle = '#e8d44a'; x.fillRect(0, 0, 512, 720); x.fillStyle = '#111'; x.fillRect(24, 24, 464, 140);
    x.fillStyle = '#e8d44a'; x.font = 'bold 88px Arial'; x.textAlign = 'center'; x.fillText('CAUTION', 256, 125);
    x.fillStyle = '#111'; x.font = 'bold 46px Arial';['UNPLUG BEFORE', 'SERVICING', 'ANY', 'ANIMATRONIC'].forEach((t, i) => x.fillText(t, 256, 260 + i * 64));
    x.font = '30px Arial';['Keep fingers clear of', 'jaws, gears and springs.', 'Report sparks to the', 'night manager.'].forEach((t, i) => x.fillText(t, 256, 540 + i * 40));
  } else if (kind === 'employee') {
    x.fillStyle = '#2b4a7a'; x.fillRect(0, 0, 512, 720); x.fillStyle = '#f3e9c8'; x.fillRect(40, 140, 432, 420);
    x.fillStyle = '#fff'; x.font = 'bold 54px Arial'; x.textAlign = 'center'; x.fillText('EMPLOYEE', 256, 70); x.fillText('OF THE MONTH', 256, 125);
    x.fillStyle = '#d9a066'; x.beginPath(); x.arc(256, 320, 110, 0, 7); x.fill(); x.fillStyle = '#222'; x.beginPath(); x.arc(215, 300, 14, 0, 7); x.arc(297, 300, 14, 0, 7); x.fill();
    x.lineWidth = 10; x.strokeStyle = '#222'; x.beginPath(); x.arc(256, 340, 50, 0.2, Math.PI - 0.2); x.stroke();
    x.fillStyle = '#5a3a20'; x.fillRect(146, 450, 220, 110); x.fillStyle = '#fff'; x.font = 'bold 40px Arial'; x.fillText('YOUR NAME', 256, 640);
  } else if (kind === 'diagram') {
    x.fillStyle = '#efe9d8'; x.fillRect(0, 0, 512, 720); x.strokeStyle = '#2a4b8a'; x.lineWidth = 4;
    x.fillStyle = '#2a4b8a'; x.font = 'bold 40px Arial'; x.textAlign = 'center'; x.fillText('ENDOSKELETON', 256, 60); x.font = '26px Arial'; x.fillText('service reference', 256, 96);
    x.beginPath(); x.arc(256, 180, 50, 0, 7); x.moveTo(256, 230); x.lineTo(256, 450); x.moveTo(150, 280); x.lineTo(362, 280); x.moveTo(256, 450); x.lineTo(190, 640); x.moveTo(256, 450); x.lineTo(322, 640); x.stroke();
    for (const [a, b] of [[256, 280], [150, 280], [362, 280], [256, 450], [190, 640], [322, 640]]) { x.beginPath(); x.arc(a, b, 12, 0, 7); x.stroke(); }
    x.strokeRect(220, 320, 72, 50); x.font = '22px Arial'; x.textAlign = 'left'; x.fillText('music box', 300, 350); x.fillText('fuse', 300, 470); x.strokeRect(236, 455, 40, 22);
  } else if (kind === 'parts') {
    x.fillStyle = '#7a1e1e'; x.fillRect(0, 0, 512, 720); x.fillStyle = '#fff'; x.font = 'bold 72px Arial'; x.textAlign = 'center';
    x.fillText('PARTS', 256, 300); x.fillText('&', 256, 380); x.fillText('SERVICE', 256, 460); x.font = '28px Arial'; x.fillText('AUTHORIZED STAFF ONLY', 256, 560);
  }
  return T.toTex(c);
}

export function buildWorld(scene, quality) {
  const HIGH = quality === 'high', S = HIGH ? 512 : 256;
  const surfaces = [], obstacles = [], buttons = [], bins = [];
  const hw = 4.5, hd = 4.5, H = 3.3;
  const room = new THREE.Group(); scene.add(room);

  // ---------- materials ----------
  const floorM = T.stdMat(T.concreteTex(S), { repeat: [4, 4], rough: 0.78, bumpScale: 1.2, color: 0x8d9198 });
  const wallM = T.stdMat(T.blockWallTex(S, [104, 120, 138]), { repeat: [4.5, 1.6], rough: 0.8, bumpScale: 2 });
  const wainM = T.stdMat(T.blockWallTex(S, [52, 56, 62]), { repeat: [4.5, 0.5], rough: 0.6, bumpScale: 2 });
  const checkM = new THREE.MeshStandardMaterial({ map: T.toTex(checkerTex(), { repeat: [9 * 4 / 8 * 2, 1] }), roughness: 0.5 });
  const ceilM = T.stdMat(T.ceilingTileTex(S), { repeat: [4.5, 4.5], rough: 0.95 });
  const steelT = T.brushedMetalTex(256), steelM = T.stdMat(steelT, { rough: 0.38, metal: 0.9, bumpScale: 0.3 });
  const darkSteelM = T.stdMat(T.brushedMetalTex(256, [70, 74, 80]), { rough: 0.5, metal: 0.8, bumpScale: 0.3 });
  const benchTopM = T.stdMat(T.woodTex(S), { repeat: [1.5, 1], rough: 0.65, bumpScale: 0.8 });
  const cardT = T.cardboardTex(256);
  const hazardM = new THREE.MeshStandardMaterial({ map: T.toTex(T.hazardTex(256).map, { repeat: [12, 1] }), roughness: 0.6 });
  const paintRed = new THREE.MeshStandardMaterial({ color: 0x9a1d1d, roughness: 0.45, metalness: 0.3 });
  const blackM = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.6 });
  const rubberM = T.stdMat(T.rubberTex(256), { repeat: [6, 6], rough: 0.9, bumpScale: 1 });

  // ---------- shell ----------
  const floor = add(room, new THREE.PlaneGeometry(hw * 2, hd * 2), floorM, 0, 0, 0, { rx: -Math.PI / 2, cast: false });
  add(room, new THREE.PlaneGeometry(hw * 2, hd * 2), ceilM, 0, H, 0, { rx: Math.PI / 2, cast: false });
  const walls = [[0, -hd, 0], [0, hd, Math.PI], [-hw, 0, Math.PI / 2], [hw, 0, -Math.PI / 2]];
  for (const [x, z, ry] of walls) {
    const w = new THREE.Group(); w.position.set(x, 0, z); w.rotation.y = ry; room.add(w);
    add(w, new THREE.PlaneGeometry(9, H - 1.12), wallM, 0, 1.12 + (H - 1.12) / 2, 0, { cast: false });
    add(w, new THREE.PlaneGeometry(9, 1.0), wainM, 0, 0.5, 0.001, { cast: false });
    add(w, new THREE.PlaneGeometry(9, 0.12), checkM, 0, 1.06, 0.002, { cast: false });
    add(w, box(9, 0.1, 0.02), blackM, 0, 0.05, 0.01, { cast: false });
  }
  // ceiling pipes
  for (const [z, r, c] of [[-3.9, 0.07, 0x5b6470], [-3.7, 0.04, 0x8a3a2a], [3.8, 0.05, 0x4d5a4d]]) {
    add(room, new THREE.CylinderGeometry(r, r, 9, 12).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: c, metalness: 0.6, roughness: 0.5 }), 0, H - 0.18, z);
  }

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0x8a9bb0, 0x202024, 0.45));
  const tubeOn = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe8f0ff, emissiveIntensity: 2.2 });
  const fixtures = [];
  for (const [x, z] of [[-2, -0.6], [2, -0.6], [-2.6, 2.6], [2.6, 2.6]]) {
    const f = new THREE.Group(); f.position.set(x, H - 0.05, z); room.add(f);
    add(f, box(1.3, 0.08, 0.32), steelM, 0, 0, 0, { cast: false });
    const tm = tubeOn.clone(); add(f, box(1.2, 0.02, 0.24), tm, 0, -0.045, 0, { cast: false });
    const l = new THREE.PointLight(0xe6eeff, HIGH ? 9 : 11, 9, 1.6); l.position.set(0, -0.2, 0); f.add(l);
    fixtures.push({ l, tm, base: l.intensity });
  }
  // hanging work lamp over the turntable
  const mangleSpot = new THREE.Vector3(0, 0, -0.6);
  const lampM = new THREE.MeshStandardMaterial({ color: 0x2d4a3a, metalness: 0.5, roughness: 0.45, side: THREE.DoubleSide });
  add(room, new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), blackM, 0, H - 0.3, 0.3);
  add(room, new THREE.ConeGeometry(0.26, 0.2, 24, 1, true), lampM, 0, H - 0.68, 0.3);
  add(room, new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial({ emissive: 0xffe2b0, emissiveIntensity: 3 }), 0, H - 0.74, 0.3, { cast: false });
  const spot = new THREE.SpotLight(0xffe6c4, 60, 8, 0.75, 0.55, 1.4); spot.position.set(0, H - 0.75, 0.3);
  spot.target.position.copy(mangleSpot).add(new THREE.Vector3(0, 0.9, 0)); room.add(spot, spot.target);
  if (HIGH) { spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02; spot.shadow.camera.near = 0.3; spot.shadow.camera.far = 6; }

  // ---------- turntable ----------
  const turntable = new THREE.Group(); turntable.position.copy(mangleSpot); room.add(turntable);
  add(room, new THREE.CylinderGeometry(0.95, 0.98, 0.05, 48), darkSteelM, mangleSpot.x, 0.025, mangleSpot.z);
  add(room, new THREE.CylinderGeometry(0.985, 0.985, 0.03, 48, 1, true), hazardM, mangleSpot.x, 0.035, mangleSpot.z);
  const plate = add(turntable, new THREE.CylinderGeometry(0.88, 0.88, 0.03, 48), rubberM, 0, 0.065, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(turntable, new THREE.CylinderGeometry(0.018, 0.018, 0.01, 8), steelM, Math.cos(a) * 0.8, 0.083, Math.sin(a) * 0.8); }
  surfaces.push({ x0: mangleSpot.x - 0.65, x1: mangleSpot.x + 0.65, z0: mangleSpot.z - 0.65, z1: mangleSpot.z + 0.65, y: 0.08 });
  obstacles.push({ x0: mangleSpot.x - 0.42, x1: mangleSpot.x + 0.42, z0: mangleSpot.z - 0.42, z1: mangleSpot.z + 0.42 });

  // ---------- workbench (left wall) ----------
  const bench = new THREE.Group(); bench.position.set(-4.08, 0, -0.6); room.add(bench);
  add(bench, box(0.8, 0.06, 3.0), benchTopM, 0, 0.9, 0);
  add(bench, box(0.72, 0.03, 2.9), darkSteelM, 0, 0.25, 0);
  for (const [x, z] of [[-0.34, -1.42], [0.34, -1.42], [-0.34, 1.42], [0.34, 1.42]]) add(bench, box(0.05, 0.87, 0.05), darkSteelM, x, 0.435, z);
  surfaces.push({ x0: -4.48, x1: -3.68, z0: -2.1, z1: 0.9, y: 0.93 });
  obstacles.push({ x0: -4.5, x1: -3.62, z0: -2.15, z1: 0.95 });
  // pegboard
  const pc = T.canvas(512, 256), px = pc.getContext('2d'); px.fillStyle = '#b08a5a'; px.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 512; i += 16) for (let j = 0; j < 256; j += 16) { px.fillStyle = '#3a2a1a'; px.beginPath(); px.arc(i + 8, j + 8, 2.6, 0, 7); px.fill(); }
  add(room, new THREE.PlaneGeometry(2.8, 1.0), new THREE.MeshStandardMaterial({ map: T.toTex(pc, { repeat: [2, 1] }), roughness: 0.8 }), -4.485, 1.55, -0.6, { ry: Math.PI / 2, cast: false });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xe0b020, roughness: 0.4 }), redH = new THREE.MeshStandardMaterial({ color: 0xb02020, roughness: 0.4 });
  const tools = new THREE.Group(); tools.position.set(-4.46, 0, 0); tools.rotation.y = Math.PI / 2; room.add(tools);
  for (let i = 0; i < 4; i++) { add(tools, new THREE.CylinderGeometry(0.014, 0.012, 0.11, 10), i % 2 ? yellow : redH, 1.2 - i * 0.08, 1.62, 0.03); add(tools, new THREE.CylinderGeometry(0.003, 0.003, 0.12 + i * 0.02, 6), steelM, 1.2 - i * 0.08, 1.5 - i * 0.01, 0.03); }
  for (let i = 0; i < 3; i++) { const z = 0.4 - i * 0.18; add(tools, box(0.03, 0.22 + i * 0.04, 0.008), steelM, z, 1.55, 0.02); add(tools, new THREE.TorusGeometry(0.022, 0.008, 6, 12, 4.6), steelM, z, 1.68 + i * 0.02, 0.02); }
  add(tools, box(0.03, 0.3, 0.025), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 }), -0.3, 1.5, 0.03); add(tools, box(0.12, 0.04, 0.04), darkSteelM, -0.3, 1.66, 0.03);
  add(tools, box(0.5, 0.01, 0.06), darkSteelM, -0.8, 1.8, 0.03);
  // toolbox, vise, oil can, lamp
  const tb = new THREE.Group(); tb.position.set(-4.15, 0.93, -1.6); room.add(tb);
  add(tb, box(0.32, 0.22, 0.5), paintRed, 0, 0.11, 0); for (let i = 0; i < 3; i++) add(tb, box(0.005, 0.012, 0.2), steelM, 0.163, 0.04 + i * 0.07, 0);
  add(room, box(0.14, 0.1, 0.22), new THREE.MeshStandardMaterial({ color: 0x2a4a6a, metalness: 0.5, roughness: 0.5 }), -3.85, 0.98, 0.5);
  add(room, new THREE.CylinderGeometry(0.05, 0.05, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0x2b6b3a, metalness: 0.6, roughness: 0.4 }), -3.9, 1.0, -0.2);
  add(room, new THREE.CylinderGeometry(0.004, 0.012, 0.14, 8), steelM, -3.9, 1.12, -0.2, { rz: 0.5 });
  const benchLight = new THREE.PointLight(0xffd8a0, 3.5, 3, 1.8); benchLight.position.set(-4.0, 1.5, -0.6); room.add(benchLight);
  add(room, new THREE.ConeGeometry(0.12, 0.14, 18, 1, true), lampM, -4.0, 1.58, -0.6);
  add(room, new THREE.CylinderGeometry(0.01, 0.01, 0.65, 6), blackM, -4.25, 1.25, -0.6, { rz: 0.4 });

  // ---------- shelving (back wall) ----------
  const labels = ['SERVO MOTORS', 'WIRE', 'SPARE EARS', 'EYES', 'SPRINGS', 'BOLTS', 'MUSIC BOX', 'PAINT', 'FABRIC', 'GEARS'];
  let li = 0; const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (const sx of [-2.4, 0, 2.4]) {
    const sh = new THREE.Group(); sh.position.set(sx, 0, -4.18); room.add(sh);
    for (const x of [-0.8, 0.8]) for (const z of [-0.24, 0.24]) add(sh, box(0.04, 2.2, 0.04), darkSteelM, x, 1.1, z);
    for (const y of [0.12, 0.65, 1.2, 1.75]) {
      add(sh, box(1.64, 0.025, 0.52), steelM, 0, y, 0);
      surfaces.push({ x0: sx - 0.8, x1: sx + 0.8, z0: -4.44, z1: -3.92, y: y + 0.013 });
      let bx = -0.72;
      while (bx < 0.6) {
        const w = 0.22 + rnd() * 0.25, h = 0.16 + rnd() * 0.24, d = 0.3 + rnd() * 0.15; if (bx + w > 0.78) break;
        const mat = T.stdMat(cardT, { rough: 0.9, bumpScale: 0.5, color: new THREE.Color().setHSL(0.08, 0.3, 0.55 + rnd() * 0.2) });
        const b = add(sh, box(w, h, d), mat, bx + w / 2, y + 0.013 + h / 2, 0.02, { ry: (rnd() - 0.5) * 0.08 });
        if (rnd() < 0.6) { const lab = add(sh, new THREE.PlaneGeometry(Math.min(w * 0.85, 0.24), 0.08), T.labelMat(labels[li++ % labels.length], { w: 384, h: 128, font: 'bold 40px Arial' }), bx + w / 2, y + 0.013 + h / 2, 0.02 + d / 2 + 0.002, { cast: false }); lab.rotation.y = b.rotation.y; }
        bx += w + 0.03;
      }
    }
  }
  obstacles.push({ x0: -3.3, x1: 3.3, z0: -4.5, z1: -3.85 });

  // ---------- right wall: door, sign, lockers ----------
  const door = new THREE.Group(); door.position.set(4.49, 0, -2.4); door.rotation.y = -Math.PI / 2; room.add(door);
  add(door, box(1.1, 2.2, 0.06), darkSteelM, 0, 1.1, 0.0); add(door, box(0.95, 2.08, 0.04), new THREE.MeshStandardMaterial({ color: 0x5d6b78, metalness: 0.5, roughness: 0.45 }), 0, 1.06, 0.03);
  add(door, box(0.6, 0.04, 0.06), steelM, 0, 1.05, 0.07); add(door, new THREE.PlaneGeometry(0.9, 0.3), T.labelMat(['PARTS & SERVICE'], { w: 768, h: 256, bg: '#7a1e1e', fg: '#fff', font: 'bold 84px Arial', border: '#e9e6dc' }), 0, 2.45, 0.01, { cast: false });
  add(door, new THREE.PlaneGeometry(0.32, 0.12), T.labelMat(['EXIT'], { w: 256, h: 96, bg: '#0a5a1a', fg: '#c8ffd0', font: 'bold 64px Arial', border: null }), 0.75, 2.2, 0.01, { cast: false });
  const lockerM = new THREE.MeshStandardMaterial({ color: 0x3c5a6e, metalness: 0.55, roughness: 0.45 });
  for (let i = 0; i < 4; i++) {
    const lk = new THREE.Group(); lk.position.set(4.25, 0, 0.3 + i * 0.47); lk.rotation.y = -Math.PI / 2; room.add(lk);
    add(lk, box(0.45, 1.85, 0.48), lockerM, 0, 0.925, 0); for (let v = 0; v < 5; v++) add(lk, box(0.25, 0.012, 0.01), blackM, 0, 1.6 + v * 0.035, 0.245);
    add(lk, box(0.03, 0.12, 0.03), steelM, 0.16, 1.0, 0.25); add(lk, new THREE.PlaneGeometry(0.1, 0.04), T.labelMat([`${i + 1}`], { w: 128, h: 64, font: 'bold 40px Arial' }), 0, 1.75, 0.246, { cast: false });
  }
  obstacles.push({ x0: 3.98, x1: 4.5, z0: 0.05, z1: 2.15 });
  surfaces.push({ x0: 4.02, x1: 4.5, z0: 0.07, z1: 2.13, y: 1.85 });

  // ---------- posters ----------
  const posters = [['safety', -3.6, 1.9, 4.49, Math.PI], ['employee', 3.2, 1.9, 4.49, Math.PI], ['diagram', -4.49, 1.9, 2.4, Math.PI / 2], ['parts', 4.49, 1.9, 3.3, -Math.PI / 2]];
  for (const [k, x, y, z, ry] of posters) add(room, new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ map: posterTex(k), roughness: 0.75 }), x, y, z + (Math.abs(z) > 4.4 && Math.abs(x) < 4.4 ? (z > 0 ? -0.01 : 0.01) : 0), { ry, cast: false });
  // fire extinguisher
  add(room, new THREE.CylinderGeometry(0.07, 0.07, 0.45, 16), new THREE.MeshStandardMaterial({ color: 0xc01818, metalness: 0.3, roughness: 0.35 }), 1.2, 0.85, 4.4);

  // ---------- parts cart with bins ----------
  const cart = new THREE.Group(); cart.position.set(-1.55, 0, 0.75); cart.rotation.y = 0.35; room.add(cart);
  for (const y of [0.25, 0.85]) { add(cart, box(0.9, 0.03, 0.55), steelM, 0, y, 0); add(cart, box(0.9, 0.05, 0.01), steelM, 0, y + 0.03, 0.27); add(cart, box(0.9, 0.05, 0.01), steelM, 0, y + 0.03, -0.27); }
  for (const [x, z] of [[-0.43, -0.25], [0.43, -0.25], [-0.43, 0.25], [0.43, 0.25]]) { add(cart, new THREE.CylinderGeometry(0.012, 0.012, 0.8, 8), steelM, x, 0.47, z); add(cart, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12).rotateZ(Math.PI / 2), blackM, x, 0.04, z); }
  add(cart, new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI), steelM, -0.52, 0.95, 0, { ry: Math.PI / 2 });
  const binDefs = [['comb', 'COMBS', 0x2f6fb0, -0.21], ['fuse', 'FUSES', 0xd8731c, 0.21]];
  for (const [kind, text, col, x] of binDefs) {
    const bm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 });
    const b = new THREE.Group(); b.position.set(x, 0.865, 0); cart.add(b);
    add(b, box(0.36, 0.01, 0.4), bm, 0, 0.005, 0);
    for (const [w, d, bx, bz] of [[0.36, 0.012, 0, 0.194], [0.36, 0.012, 0, -0.194], [0.012, 0.4, 0.174, 0], [0.012, 0.4, -0.174, 0]]) add(b, box(w, 0.12, d), bm, bx, 0.06, bz);
    add(b, new THREE.PlaneGeometry(0.24, 0.08), T.labelMat([text], { w: 384, h: 128, font: 'bold 70px Arial' }), 0, 0.065, 0.201, { cast: false });
    const pick = add(b, box(0.34, 0.13, 0.38), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.07, 0, { cast: false, recv: false });
    pick.userData.pick = { type: 'bin', kind }; pick.userData.label = `Take a new ${kind === 'comb' ? 'music box comb' : 'fuse'}`;
    bins.push({ pick, group: b, kind });
  }
  cart.updateMatrixWorld(true);
  { const c = cart.position; surfaces.push({ x0: c.x - 0.45, x1: c.x + 0.45, z0: c.z - 0.3, z1: c.z + 0.3, y: 0.87 }); obstacles.push({ x0: c.x - 0.45, x1: c.x + 0.45, z0: c.z - 0.33, z1: c.z + 0.33 }); }

  // ---------- control console ----------
  const con = new THREE.Group(); con.position.set(1.55, 0, 0.75); con.rotation.y = -0.45; room.add(con);
  add(con, box(0.9, 0.9, 0.5), new THREE.MeshStandardMaterial({ color: 0x40464e, metalness: 0.6, roughness: 0.45 }), 0, 0.45, 0);
  const panel = new THREE.Group(); panel.position.set(0, 0.96, 0.05); panel.rotation.x = -0.6; con.add(panel);
  add(panel, box(0.9, 0.04, 0.42), darkSteelM, 0, -0.02, 0);
  // wedge filler
  add(con, box(0.9, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: 0x40464e, metalness: 0.6, roughness: 0.45 }), 0, 0.94, -0.15);
  const btnDefs = [['power', 'POWER TEST', 0xd02020], ['armor', 'REMOVE ARMOR', 0xe8b020], ['reassemble', 'REASSEMBLE', 0x2a9a40], ['pose', 'RESET POSE', 0x2a6ad0], ['turn', 'TURN', 0x888888], ['job', 'NEW JOB', 0x9a3ad0], ['swap', 'NEXT BOT', 0x20b0b0]];
  btnDefs.forEach(([action, text, col], i) => {
    const r = Math.floor(i / 4), c = i % 4, x = -0.33 + c * 0.22, z = -0.08 + r * 0.17;
    add(panel, new THREE.CylinderGeometry(0.05, 0.055, 0.02, 24), blackM, x, 0.01, z);
    const cap = add(panel, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 24), new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, emissive: col, emissiveIntensity: 0.25 }), x, 0.03, z);
    cap.userData.pick = { type: 'button', action }; cap.userData.label = text; cap.userData.restY = 0.03;
    add(panel, new THREE.PlaneGeometry(0.19, 0.045), T.labelMat([text], { w: 384, h: 96, font: 'bold 44px Arial', bg: '#1b1d20', fg: '#f2efe6', border: null }), x, 0.002, z + 0.07, { rx: -Math.PI / 2, cast: false });
    buttons.push(cap);
  });
  // status screen on a post
  add(con, box(0.06, 0.5, 0.06), darkSteelM, 0, 1.15, -0.2);
  const scr = T.canvas(1024, 640); const scrTex = T.toTex(scr, { aniso: 4 }); scrTex.wrapS = scrTex.wrapT = THREE.ClampToEdgeWrapping;
  add(con, box(0.98, 0.64, 0.06), blackM, 0, 1.68, -0.22);
  add(con, new THREE.PlaneGeometry(0.92, 0.575), new THREE.MeshStandardMaterial({ map: scrTex, emissive: 0xffffff, emissiveMap: scrTex, emissiveIntensity: 0.9, roughness: 0.3 }), 0, 1.68, -0.188, { cast: false });
  { const c = con.position; obstacles.push({ x0: c.x - 0.5, x1: c.x + 0.5, z0: c.z - 0.4, z1: c.z + 0.4 }); }

  // misc floor props: mop bucket, drain, cable
  add(room, new THREE.CylinderGeometry(0.17, 0.14, 0.3, 18), new THREE.MeshStandardMaterial({ color: 0xd6b218, roughness: 0.5 }), 3.6, 0.15, 3.7);
  add(room, new THREE.CylinderGeometry(0.12, 0.12, 0.005, 20), new THREE.MeshStandardMaterial({ color: 0x222, metalness: 0.7, roughness: 0.6 }), 0.9, 0.003, -2.1, { cast: false });

  room.traverse(o => { if (o.isMesh && !HIGH) { o.castShadow = false; } });
  room.updateMatrixWorld(true);

  return {
    room, surfaces, obstacles, buttons, bins, turntable, mangleSpot, bounds: { hw, hd },
    screen: { canvas: scr, tex: scrTex },
    update(t) {
      // one fluorescent tube flickers now and then
      const f = fixtures[2]; const on = !(Math.sin(t * 13.1) > 0.93 && Math.sin(t * 0.7) > 0.4) ;
      f.l.intensity = on ? f.base : f.base * 0.15; f.tm.emissiveIntensity = on ? 2.2 : 0.3;
    },
  };
}

// FNAF Repair: rendering, desktop + VR input, grabbing/posing/pulling apart, repairs, UI.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWorld } from './world.js';
import { loadAnimatronic } from './animatronic.js';
import { DEFS } from './defs.js';
import { buildModules, makeItem, setScrew, mats } from './modules.js';
import { sfx, initAudio } from './audio.js';

const Q = new URLSearchParams(location.search);
const isQuest = /OculusBrowser|Quest|Pacific/i.test(navigator.userAgent);
const quality = Q.get('quality') || (isQuest ? 'low' : 'high');
const HIGH = quality === 'high';
const $ = id => document.getElementById(id);

// ---------------- renderer / scene ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, HIGH ? 1.5 : 1));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = HIGH; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene(); scene.background = new THREE.Color(0x050608);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.22;

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.03, 40);
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const EYE = 1.65; camera.position.y = EYE;
rig.position.set(0, 0, 2.3);
let pitch = -0.12, yaw = 0, crouch = false;

const world = buildWorld(scene, quality);
const flashlight = new THREE.SpotLight(0xfff2dd, 0, 12, 0.5, 0.5, 1.5); flashlight.position.set(0.15, -0.1, 0); camera.add(flashlight); camera.add(flashlight.target); flashlight.target.position.set(0, 0, -3);

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------- UI helpers ----------------
let lastMsg = 'Welcome to Parts & Service.';
let toastTimer = 0;
function toast(msg, secs = 3.5) { lastMsg = msg; $('toast').textContent = msg; $('toast').classList.add('show'); toastTimer = secs; drawScreen(); drawWrist(); }
const MODES = [
  { name: 'Hand', hint: 'pose limbs, move parts, use the music box', color: '#5be37d' },
  { name: 'Pull Apart', hint: 'yank any part off', color: '#ffb347' },
  { name: 'Screwdriver', hint: 'tighten screws', color: '#58a6ff' },
];
let mode = 0;
function setMode(m) { mode = (m + MODES.length) % MODES.length; $('mode').innerHTML = `<b style="color:${MODES[mode].color}">${MODES[mode].name}</b> <span>${MODES[mode].hint}</span>`; updateToolModels(); drawWrist(); sfx.grab(); }

// ---------------- load animatronic ----------------
const loadBar = $('loadfill');
const units = {};
let anim = null, mod = null, def = null;
async function getUnit(key, onProgress) {
  if (!units[key]) {
    const d = DEFS[key];
    const a = await loadAnimatronic(d, { parent: world.turntable, shadows: HIGH, onProgress });
    scene.updateMatrixWorld(true);
    units[key] = { anim: a, mod: buildModules(a), def: d };
    world.turntable.remove(a.group);
  }
  return units[key];
}
const startKey = DEFS[Q.get('bot')] ? Q.get('bot') : (localStorage.getItem('fnaf-repair-bot') || 'springtrap');
{ const u = await getUnit(DEFS[startKey] ? startKey : 'springtrap', f => loadBar.style.width = (f * 95).toFixed(0) + '%'); anim = u.anim; mod = u.mod; def = u.def; world.turntable.add(anim.group); }
loadBar.style.width = '100%';
const She = () => def.key === 'mangle' ? 'She' : 'He', her = () => def.key === 'mangle' ? 'her' : 'him';

// ---------------- game state ----------------
const SAVE = 'fnaf-repair-room-v1';
let jobs = 0; try { jobs = +(localStorage.getItem(SAVE) || 0); } catch {}
const st = {
  job: jobs + 1, faults: { music: true, fuse: true, screws: true },
  lidOpen: false, lidAngle: 0, comb: null, fuse: null, wound: 0, playing: false, powered: false, busy: false, cylSpin: 0, turnTarget: 0,
};
const frees = []; // { obj, kind:'piece'|'item', piece, vel, ang, rest, tween }
const interact = [];
function resetInteract() { interact.length = 0; interact.push(...world.buttons, ...world.bins.map(b => b.pick), ...mod.pickables); }
resetInteract();

function installItem(kind, slot) {
  const it = makeItem(kind); slot.add(it); it.position.set(0, 0, 0); it.quaternion.identity(); it.scale.setScalar(1);
  it.userData.pick.installed = true; interact.push(it); return it;
}
function removeFromInteract(o) { const i = interact.indexOf(o); if (i >= 0) interact.splice(i, 1); }

function clearLoose() {
  for (const h of [desk, ...vrHands]) { if (h.held && h.held.f) h.held.f.held = null; h.held = null; h.ghost.visible = false; }
  for (const f of [...frees]) { if (f.kind === 'piece') anim.reattach(f.piece); else { f.obj.parent.remove(f.obj); removeFromInteract(f.obj); } }
  frees.length = 0;
}
async function swapUnit(key) {
  if (st.busy || st.swapping) return; st.swapping = true;
  clearLoose(); anim.resetPose(); world.turntable.remove(anim.group);
  toast(`Wheeling in ${DEFS[key].title}...`, 8);
  const u = await getUnit(key); anim = u.anim; mod = u.mod; def = u.def; world.turntable.add(anim.group);
  try { localStorage.setItem('fnaf-repair-bot', key); } catch {}
  st.comb = st.fuse = null; resetInteract(); newJob(true); st.swapping = false;
  toast(`${def.title} is on the turntable. Check the screen for what's broken.`);
}
function newJob(first = false) {
  // put everything back, clear loose items, then break a random set of things
  clearLoose();
  anim.resetPose(); world.turntable.rotation.y = 0; st.turnTarget = 0;
  for (const h of anim.hinges) { h.target = h.angle = 0; h.pivot.rotation[h.def.axis] = 0; }
  if (st.comb) { st.comb.parent.remove(st.comb); removeFromInteract(st.comb); }
  if (st.fuse) { st.fuse.parent.remove(st.fuse); removeFromInteract(st.fuse); }
  let f = { music: true, fuse: true, screws: true };
  if (!first) { const keys = Object.keys(f); f = { music: Math.random() < 0.75, fuse: Math.random() < 0.75, screws: Math.random() < 0.75 }; if (keys.filter(k => f[k]).length < 2) { const k = keys[(Math.random() * 3) | 0]; f[k] = true; const k2 = keys.find(x => x !== k && !f[x]); if (k2) f[k2] = true; } }
  st.faults = f;
  st.comb = installItem(f.music ? 'comb_broken' : 'comb', mod.music.combSlot); st.combKind = st.comb.userData.pick.kind;
  st.fuse = installItem(f.fuse ? 'fuse_blown' : 'fuse', mod.fuse.slot); st.fuseKind = st.fuse.userData.pick.kind;
  mod.screws.forEach(s => setScrew(s, !f.screws));
  st.musicFixed = !f.music; st.wound = 0; st.lidOpen = false; st.powered = false; st.done = false;
  mod.fuse.led.material = f.fuse ? mats().ledRed : mats().ledGreen;
  if (anim.eyesMat) anim.eyesMat.emissiveIntensity = 0.25;
  st.job = jobs + 1; drawScreen();
  if (!first) toast(`New job #${st.job}: ${def.title} is broken again. Check the screen.`);
}
const fixedMusic = () => st.musicFixed;
const fixedFuse = () => st.fuse && st.fuseKind === 'fuse';
const fixedScrews = () => mod.screws.every(s => s.tight);
const allFixed = () => fixedMusic() && fixedFuse() && fixedScrews();

// ---------------- console screen ----------------
function drawScreen() {
  const c = world.screen.canvas, x = c.getContext('2d');
  x.fillStyle = '#04120a'; x.fillRect(0, 0, 1024, 640);
  x.fillStyle = 'rgba(80,255,140,.05)'; for (let y = 0; y < 640; y += 4) x.fillRect(0, y, 1024, 2);
  x.fillStyle = '#6dff9c'; x.font = 'bold 44px monospace'; x.fillText(`PARTS & SERVICE - JOB #${st.job}`, 36, 66, 950);
  x.font = '30px monospace'; x.fillStyle = '#3fbf6a'; x.fillText(`UNIT: ${def.name}      JOBS DONE: ${jobs}`, 36, 110);
  x.fillRect(36, 128, 952, 3);
  const nScrew = mod.screws.filter(s => s.tight).length;
  const rows = [
    [def.labels.music, fixedMusic(), fixedMusic() ? 'plays OK' : (st.comb ? (st.combKind === 'comb_broken' ? (mod.behind.music ? 'open the chest panel and lid, pull the broken comb' : 'broken comb: open lid, pull it out') : 'new comb in: close lid, wind the crank') : 'empty: take a comb from the blue bin')],
    [def.labels.fuse, fixedFuse(), fixedFuse() ? 'power OK' : (st.fuse ? 'blown fuse: pull it out' : 'empty: take a fuse from the orange bin')],
    [def.labels.screws, fixedScrews(), fixedScrews() ? 'all screws tight' : `${mod.behind.screws ? 'open the mask: ' : ''}loose screws (${nScrew}/3 tight), use Screwdriver`],
  ];
  rows.forEach(([name, ok, msg], i) => {
    const y = 190 + i * 112;
    x.fillStyle = ok ? '#6dff9c' : '#ff5a4a'; x.font = 'bold 34px monospace'; x.fillText((ok ? '[ OK ] ' : '[FAULT] ') + name, 36, y);
    x.fillStyle = ok ? '#3fbf6a' : '#ffb0a0'; x.font = '25px monospace'; x.fillText(msg, 80, y + 40, 920);
  });
  x.fillStyle = st.done ? '#ffe066' : '#6dff9c'; x.font = 'bold 32px monospace';
  x.fillText(st.done ? '*** REPAIR COMPLETE - press NEW JOB ***' : (allFixed() ? '>>> ALL FIXED: press POWER TEST <<<' : 'Fix every fault, then POWER TEST.'), 36, 545);
  x.fillStyle = '#9fe8b4'; x.font = '26px monospace'; x.fillText('> ' + lastMsg, 36, 600, 950);
  world.screen.tex.needsUpdate = true;
}

// ---------------- hands ----------------
const V = () => new THREE.Vector3();
function makeHand(id) { return { id, vr: false, origin: V(), dir: V(), pos: V(), quat: new THREE.Quaternion(), grip: V(), gripQuat: new THREE.Quaternion(), dist: 1, far: true, held: null, hover: null, hist: [], vel: V(), source: null, hl: null, ghost: null, ray: null, tool: null, ctrl: null, gripObj: null, active: true }; }
const desk = makeHand('desk');
const vrHands = [makeHand(0), makeHand(1)];
const hlMat = new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: 0.22, depthWrite: false, wireframe: false });
for (const h of [desk, ...vrHands]) {
  h.hl = new THREE.Mesh(undefined, hlMat); h.hl.matrixAutoUpdate = false; h.hl.visible = false; h.hl.renderOrder = 5; h.hl.frustumCulled = false; scene.add(h.hl);
  h.ghost = new THREE.Mesh(undefined, ghostMat); h.ghost.matrixAutoUpdate = false; h.ghost.visible = false; h.ghost.frustumCulled = false; scene.add(h.ghost);
}

const raycaster = new THREE.Raycaster(); raycaster.firstHitOnly = true;
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _v = V(), _v2 = V(), _q = new THREE.Quaternion();

function pickValid(p) {
  if (p.type === 'item' && p.installed && p.kind.startsWith('comb') && !st.lidOpen) return false;
  const inMusic = p.type === 'lid' || p.type === 'crank' || (p.type === 'item' && p.installed && p.kind.startsWith('comb'));
  if (inMusic && mod.behind.music && !anim.hingeOpen(mod.behind.music)) return false;
  if (p.type === 'screw' && mod.behind.screws && !anim.hingeOpen(mod.behind.screws)) return false;
  return true;
}
function rayPick(origin, dir, far = 6) {
  raycaster.set(origin, dir); raycaster.far = far;
  let best = null;
  const list = [...interact, ...frees.filter(f => !f.held && !f.tween).map(f => f.obj)];
  const hits = raycaster.intersectObjects(list, false);
  for (const h of hits) { const p = h.object.userData.pick; if (!p || !pickValid(p)) continue; best = { pick: p, obj: h.object, point: h.point.clone(), distance: h.distance }; break; }
  const bh = anim.raycast(raycaster, far);
  if (bh && (!best || bh.distance < best.distance - 0.005)) best = { pick: { type: 'body' }, piece: bh.piece, point: bh.point, distance: bh.distance };
  return best;
}
function nearPick(pos, r = 0.07) {
  let best = null;
  const list = [...interact, ...frees.filter(f => !f.held && !f.tween).map(f => f.obj)];
  for (const o of list) {
    const p = o.userData.pick; if (!p || !pickValid(p)) continue;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    _v.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld);
    const rad = o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
    const d = Math.max(0, _v.distanceTo(pos) - rad * (p.type === 'free' ? 0.6 : 0.9));
    if (d < r && (!best || d < best.distance)) best = { pick: p, obj: o, point: pos.clone(), distance: d };
  }
  const bh = anim.near(pos, r);
  if (bh && (!best || bh.distance < best.distance)) best = { pick: { type: 'body' }, piece: bh.piece, point: bh.point, distance: bh.distance };
  return best;
}
function hoverLabel(h) {
  if (!h) return '';
  if (h.pick.type === 'body') { const p = h.piece; if (p.hinge && mode === 0) return `${p.name}: grab to ${p.hinge.target ? 'close' : 'open'}`; return p.name + (mode === 0 ? '  [grab to pose]' : mode === 1 ? '  [grab to pull off]' : ''); }
  if (h.pick.type === 'free') return h.pick.piece.name.replace(/ \(.*\)/, '') + ' (loose part)';
  if (h.pick.type === 'lid') return st.lidOpen ? 'Close music box lid' : 'Open music box lid';
  if (h.pick.type === 'screw') return h.pick.screw.tight ? 'Screw (tight)' : (mode === 2 ? 'Loose screw: hold to tighten' : 'Loose screw (switch to Screwdriver)');
  return h.obj.userData.label || '';
}

// hand transform each frame
function handMatrix(h, out = _m) { return out.compose(h.pos, h.quat, _v2.set(1, 1, 1)); }
function updateHandPose(h) {
  if (h.vr) {
    h.gripObj.getWorldPosition(h.grip); h.gripObj.getWorldQuaternion(h.gripQuat);
    h.ctrl.getWorldPosition(h.origin); h.ctrl.getWorldQuaternion(_q); h.dir.set(0, 0, -1).applyQuaternion(_q);
    if (h.far) { h.pos.copy(h.origin).addScaledVector(h.dir, h.dist); h.quat.copy(_q); }
    else { h.pos.copy(h.grip); h.quat.copy(h.gripQuat); }
  } else {
    camera.getWorldPosition(h.origin); camera.getWorldDirection(h.dir); camera.getWorldQuaternion(h.quat);
    h.pos.copy(h.origin).addScaledVector(h.dir, h.dist);
  }
  h.hist.push([performance.now(), h.pos.clone()]); while (h.hist.length > 6) h.hist.shift();
  if (h.hist.length > 1) { const a = h.hist[0], b = h.hist[h.hist.length - 1]; const dt = (b[0] - a[0]) / 1000; if (dt > 0) h.vel.copy(b[1]).sub(a[1]).divideScalar(dt); }
}
function pulse(h, s = 0.4, ms = 30) { try { h.source?.gamepad?.hapticActuators?.[0]?.pulse(s, ms); } catch {} }

// ---------------- grabbing ----------------
function grabStart(h) {
  initAudio();
  if (h.held) return;
  const hv = h.hover; if (!hv) return;
  const p = hv.pick;
  if (h.vr) { h.far = hv.distance > 0.09 || !hv.near; h.dist = hv.near ? 0 : hv.distance; }
  else h.dist = hv.distance;
  updateHandPose(h);
  pulse(h);
  switch (p.type) {
    case 'button': return pressButton(p.action, hv.obj);
    case 'lid': st.lidOpen = !st.lidOpen; sfx.thunk(0.5); toast(st.lidOpen ? 'Lid open. You can see the comb and cylinder.' : 'Lid closed.'); return;
    case 'bin': {
      if (st.busy) return;
      const it = makeItem(p.kind); it.scale.setScalar(mod.music.combSlot.getWorldScale(V()).x); scene.add(it);
      it.position.copy(h.pos); it.quaternion.copy(h.quat); it.updateMatrixWorld();
      const f = { obj: it, kind: 'item', vel: V(), ang: V() }; frees.push(f); interact.push(it); sfx.clink();
      return holdFree(h, f);
    }
    case 'item': {
      if (st.busy) return;
      if (p.installed) {
        const o = hv.obj; scene.attach(o); p.installed = false;
        if (o === st.comb) { st.comb = null; st.combKind = null; st.musicFixed = false; toast(p.kind === 'comb_broken' ? 'Broken comb out. Grab a new one from the blue COMBS bin.' : 'Comb removed.'); }
        if (o === st.fuse) { st.fuse = null; st.fuseKind = null; mod.fuse.led.material = mats().ledOff; toast(p.kind === 'fuse_blown' ? 'Blown fuse out. Grab a new one from the orange FUSES bin.' : 'Fuse removed.'); }
        sfx.pop(); drawScreen();
        const f = { obj: o, kind: 'item', vel: V(), ang: V(), from: o.getWorldPosition(V()) }; frees.push(f); return holdFree(h, f);
      }
      const f = frees.find(f => f.obj === hv.obj); if (f) return holdFree(h, f); return;
    }
    case 'free': { if (st.busy) return; const f = frees.find(f => f.obj === hv.obj); if (f) { sfx.grab(); holdFree(h, f); } return; }
    case 'crank': {
      if (st.busy) return;
      h.held = { type: 'crank', last: crankAngle(h.pos), acc: 0 }; sfx.grab(); return;
    }
    case 'screw': {
      const s = p.screw; if (s.tight) { toast('That screw is already tight.'); return; }
      if (mode !== 2) { toast('Switch to the Screwdriver (key 3, or A/X in VR) to tighten screws.'); return; }
      h.held = { type: 'screw', screw: s, t: 0 }; return;
    }
    case 'body': {
      if (st.busy) { toast('Wait for the power test to finish.'); return; }
      const piece = hv.piece;
      if (mode === 2) { toast('The Screwdriver only works on screws. Switch to Hand (1) or Pull Apart (2).'); return; }
      if (mode === 1) {
        const m = anim.detach(piece, scene); sfx.snap(); pulse(h, 0.8, 60);
        const f = { obj: m, kind: 'piece', piece, vel: V(), ang: V() }; frees.push(f);
        toast(`Pulled off: ${piece.name}. Put it back near its spot to snap it on.`, 2.5);
        return holdFree(h, f);
      }
      if (piece.hinge) {
        const open = anim.toggleHinge(piece.hinge); sfx.thunk(0.7); setTimeout(() => sfx.clink(0.5), 150);
        const nm = piece.hinge.def.name;
        toast(open ? (nm === 'Mask' ? 'Mask open. Look what is underneath... and the springlock screws.' : `${nm} open. The music box is inside.`) : `${nm} closed.`);
        return;
      }
      const chain = anim.chainFor(piece.bone);
      if (!chain.length) { toast('That part is fixed to the frame. Use Pull Apart to take it off.'); return; }
      h.held = { type: 'pose', piece, chain, local: chain[0].worldToLocal(hv.point.clone()), off: null };
      // keep the grab point attached relative to the hand
      handMatrix(h, _m); h.held.off = hv.point.clone().applyMatrix4(_m.clone().invert());
      sfx.grab(); return;
    }
  }
}
function holdFree(h, f) {
  f.held = h; f.rest = false; f.tween = null; handMatrix(h, _m);
  h.held = { type: 'free', f, off: _m.clone().invert().multiply(f.obj.matrixWorld) };
}
function grabEnd(h) {
  const held = h.held; if (!held) return; h.held = null; h.ghost.visible = false;
  if (held.type === 'free') {
    const f = held.f; f.held = null; f.vel.copy(h.vel).clampLength(0, 8); f.ang.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(f.vel.length() * 2);
    f.obj.updateMatrixWorld();
    if (f.kind === 'piece') {
      const p = f.piece; anim.homeWorld(p, _m);
      const home = _v.copy(p.center).applyMatrix4(_m), cur = _v2.copy(p.center).applyMatrix4(f.obj.matrixWorld);
      if (home.distanceTo(cur) < 0.12) { anim.reattach(p); frees.splice(frees.indexOf(f), 1); sfx.snap(); pulse(h, 0.6, 40); toast(`${p.name.replace(/ \(.*\)/, '')} snapped back on.`, 1.6); return; }
    } else tryInstall(f);
  }
}
function tryInstall(f) {
  const kind = f.obj.userData.pick.kind, pos = f.obj.getWorldPosition(_v);
  if (f.from && !f.left) return; // just pulled out and never moved away: let it drop instead of snapping back
  if (kind.startsWith('comb') && !st.comb) {
    const slot = mod.music.combSlot.getWorldPosition(_v2);
    if (pos.distanceTo(slot) < 0.1) {
      if (!st.lidOpen) { toast('Open the music box lid first.'); return; }
      if (mod.behind.music && !anim.hingeOpen(mod.behind.music)) { toast(`Open the ${mod.behind.music.toLowerCase()} first.`); return; }
      mod.music.combSlot.attach(f.obj); f.obj.position.set(0, 0, 0); f.obj.quaternion.identity(); f.obj.scale.setScalar(1);
      f.obj.userData.pick.installed = true; frees.splice(frees.indexOf(f), 1);
      st.comb = f.obj; st.combKind = kind; sfx.snap(); sfx.ratchet(4);
      toast(kind === 'comb' ? 'New comb installed. Close the lid and wind the crank!' : 'That comb is still broken...'); drawScreen(); return true;
    }
  }
  if (kind.startsWith('fuse') && !st.fuse) {
    const slot = mod.fuse.slot.getWorldPosition(_v2);
    if (pos.distanceTo(slot) < 0.1) {
      mod.fuse.slot.attach(f.obj); f.obj.position.set(0, 0, 0); f.obj.quaternion.identity(); f.obj.scale.setScalar(1);
      f.obj.userData.pick.installed = true; frees.splice(frees.indexOf(f), 1);
      st.fuse = f.obj; st.fuseKind = kind; sfx.snap();
      mod.fuse.led.material = kind === 'fuse' ? mats().ledGreen : mats().ledRed;
      if (kind === 'fuse') { sfx.zap(); toast('Fuse replaced. Green light: power is good.'); } else toast('That fuse is blown. Use a new one.');
      drawScreen(); return true;
    }
  }
}
function crankAngle(p) {
  const c = mod.music.crank; c.parent.getWorldQuaternion(_q);
  const ax = V().set(1, 0, 0).applyQuaternion(_q), u = V().set(0, 1, 0).applyQuaternion(_q), w = V().set(0, 0, 1).applyQuaternion(_q);
  const d = p.clone().sub(c.getWorldPosition(V())); d.addScaledVector(ax, -d.dot(ax));
  return Math.atan2(d.dot(w), d.dot(u));
}
function updateHeld(h, dt) {
  const held = h.held; if (!held) return;
  if (held.type === 'free') {
    handMatrix(h, _m); _m2.multiplyMatrices(_m, held.off); _m2.decompose(held.f.obj.position, held.f.obj.quaternion, held.f.obj.scale); held.f.obj.updateMatrixWorld();
    if (held.f.from && !held.f.left && held.f.obj.position.distanceTo(held.f.from) > 0.15) held.f.left = true;
    if (held.f.kind === 'piece') { h.ghost.geometry = held.f.piece.geo; anim.homeWorld(held.f.piece, h.ghost.matrix); h.ghost.matrixWorld.copy(h.ghost.matrix); h.ghost.visible = true; }
  } else if (held.type === 'pose') {
    if (st.busy) { h.held = null; return; }
    handMatrix(h, _m); const target = held.off.clone().applyMatrix4(_m);
    anim.ik(held.chain, held.local, target, 4);
    if (Math.random() < dt * 6) sfx.stretch();
  } else if (held.type === 'crank') {
    const a = crankAngle(h.pos); let d = a - held.last; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; held.last = a;
    d = Math.max(-0.5, Math.min(0.5, d));
    mod.music.crank.rotation.x += d; held.acc += Math.abs(d);
    if (held.acc > 0.6) { held.acc = 0; sfx.wind(st.wound); pulse(h, 0.2, 15); }
    if (st.lidOpen && Math.abs(d) > 0.001 && st.wound === 0) toast('Close the lid before winding.', 1.5);
    if (!st.lidOpen) { st.wound += Math.abs(d) / (Math.PI * 2 * 2.5); if (st.wound >= 1) { st.wound = 0; h.held = null; playMusicBox(); } }
  } else if (held.type === 'screw') {
    if (mode !== 2) { h.held = null; return; }
    held.t += dt; setScrew(held.screw, false, Math.min(1, held.t / 0.9)); held.screw.mesh.rotation.y += dt * 14;
    if (Math.random() < dt * 14) sfx.screwTick();
    if (held.t >= 0.9) { setScrew(held.screw, true); sfx.ratchet(5); pulse(h, 0.6, 50); h.held = null; toast(fixedScrews() ? 'All bracket screws tight!' : 'Screw tightened.'); drawScreen(); }
  }
}

function playMusicBox() {
  if (!st.comb) { sfx.buzz(); toast('Grinding noise... there is no comb in the music box.'); return; }
  if (st.combKind === 'comb_broken') {
    sfx.clink(); setTimeout(() => sfx.clink(0.6), 250); setTimeout(() => sfx.buzz(), 500); st.cylSpin = 1.2;
    toast('Clunk, plink, buzz. That comb is broken: open the lid and swap it.'); return;
  }
  st.cylSpin = sfx.tune() || 6; st.musicFixed = true; toast('The music box plays again!'); drawScreen();
}

// ---------------- buttons / power test ----------------
function pressButton(action, cap) {
  cap.position.y = cap.userData.restY - 0.012; setTimeout(() => cap.position.y = cap.userData.restY, 160); sfx.thunk(0.6);
  if (st.busy && action !== 'turn') { toast('Busy: power test in progress.'); return; }
  if (action === 'power') return powerTest();
  if (action === 'armor') {
    let n = 0;
    for (const p of anim.pieces) if (p.armor && p.attached) {
      const m = anim.detach(p, scene); n++;
      const out = _v.copy(p.center).applyMatrix4(m.matrixWorld).sub(world.turntable.getWorldPosition(_v2)); out.y = 0; out.normalize();
      frees.push({ obj: m, kind: 'piece', piece: p, vel: out.multiplyScalar(0.4 + Math.random() * 0.6).add(V().set(0, 0.6 + Math.random() * 0.6, 0)), ang: V().randomDirection().multiplyScalar(2) });
    }
    if (n) { sfx.snap(); setTimeout(() => sfx.pop(), 120); toast(`Popped off ${n} ${def.armorWord} pieces. Now you can see what's underneath.`); } else toast(`No ${def.armorWord} left on ${her()}.`);
    return;
  }
  if (action === 'reassemble') {
    let n = 0; for (const f of frees) if (f.kind === 'piece' && !f.held) { f.tween = { t: 0, p: f.obj.position.clone(), q: f.obj.quaternion.clone(), s: f.obj.scale.clone() }; n++; }
    toast(n ? `Reassembling ${n} parts...` : 'Nothing to put back.'); if (n) sfx.ratchet(8); return;
  }
  if (action === 'pose') { anim.resetPose(); sfx.ratchet(4); toast('Pose reset.'); return; }
  if (action === 'turn') { st.turnTarget += Math.PI / 4; sfx.ratchet(3); return; }
  if (action === 'swap') { const keys = Object.keys(DEFS); swapUnit(keys[(keys.indexOf(def.key) + 1) % keys.length]); return; }
  if (action === 'job') { if (!st.done && !Q.has('dev')) { toast('Finish this job first (or keep playing around!). Press again to skip.'); if (st.skipArm) { st.skipArm = false; newJob(); } else st.skipArm = true; return; } newJob(); return; }
}

const sparks = [];
function spark(pos, n = 30) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) { a.set([pos.x, pos.y, pos.z], i * 3); v.push(V().randomDirection().multiplyScalar(1 + Math.random() * 2).add(V().set(0, 1.2, 0))); }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffd070, size: 0.025, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(p); sparks.push({ p, v, t: 0 }); sfx.zap();
}

async function playClip(name, secs, loop = true) {
  const clip = anim.clips[name]; if (!clip) return;
  const a = anim.mixer.clipAction(clip); a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true; a.play();
  await new Promise(r => setTimeout(r, secs * 1000)); a.stop();
}
// power-test motion: the model's own clips when it has them, otherwise procedural motion on the rig
let proc = null;
function animate(kind, secs) {
  const clip = def.clips && def.clips[kind];
  if (clip && anim.clips[clip]) return playClip(clip, secs);
  return new Promise(res => { proc = { kind, t: 0, dur: secs, base: anim.saveBones(), done: res }; });
}
const _pq = new THREE.Quaternion(), AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
function stepProc(dt) {
  if (!proc) return; proc.t += dt; const t = proc.t, e = Math.min(1, t / 0.8, (proc.dur - t) / 0.8);
  anim.loadBones(proc.base);
  const rot = (n, ax, a) => { const b = anim.bones.find(b => b.name === n); if (b) b.quaternion.multiply(_pq.setFromAxisAngle(AX[ax], a)); };
  if (proc.kind === 'ok') {
    rot('Head', 'y', Math.sin(t * 1.3) * 0.45 * e); rot('Head', 'x', Math.sin(t * 0.8) * 0.12 * e);
    rot('Jaw', 'x', (Math.sin(t * 11) > 0.2 ? 0.28 : 0.04) * e);
    rot('UpperArm_L', 'z', -1.1 * e); rot('UpperArm_R', 'z', 1.1 * e);
    rot('Forearm_L', 'y', -0.5 * e + Math.sin(t * 3) * 0.2 * e); rot('Forearm_R', 'y', 0.5 * e);
    rot('Ear_L', 'z', Math.sin(t * 2) * 0.15 * e); rot('Ear_R', 'z', -Math.sin(t * 2.3) * 0.15 * e);
    rot('Chest', 'y', Math.sin(t * 0.7) * 0.12 * e);
  } else {
    const j = () => (Math.random() - 0.5) * 2;
    rot('Head', 'x', j() * 0.5); rot('Head', 'z', j() * 0.4); rot('Jaw', 'x', Math.random() * 0.6);
    rot('UpperArm_L', 'z', j() * 0.7); rot('UpperArm_R', 'z', j() * 0.7); rot('Forearm_L', 'y', j() * 0.8); rot('Forearm_R', 'y', j() * 0.8);
    rot('Chest', 'z', j() * 0.15); rot('Ear_L', 'x', j() * 0.5); rot('Ear_R', 'x', j() * 0.5);
  }
  anim.group.updateMatrixWorld(true);
  if (t >= proc.dur) { anim.loadBones(proc.base); const d = proc.done; proc = null; d(); }
}
async function powerTest() {
  for (const h of [desk, ...vrHands]) if (h.held && h.held.type === 'pose') h.held = null;
  if (!fixedFuse()) { sfx.buzz(); toast('Nothing happens. No power: the fuse is bad or missing.'); return; }
  st.busy = true; const saved = anim.saveBones();
  sfx.powerUp(); toast('Powering up...'); await new Promise(r => setTimeout(r, 1300));
  if (!allFixed()) {
    if (anim.eyesMat) anim.eyesMat.emissiveIntensity = 2;
    const where = !fixedMusic() ? mod.music.root : mod.screws[0].mesh;
    const iv = setInterval(() => { spark(where.getWorldPosition(V())); if (anim.eyesMat) anim.eyesMat.emissiveIntensity = Math.random() * 3; }, 450);
    sfx.buzz(); toast(`${She()} glitches out! Something is still broken.`);
    await animate('bad', 3.2); clearInterval(iv);
    if (anim.eyesMat) anim.eyesMat.emissiveIntensity = 0.25;
    anim.loadBones(saved); st.busy = false; return;
  }
  if (anim.eyesMat) anim.eyesMat.emissiveIntensity = 2.5;
  st.cylSpin = sfx.tune() || 6;
  toast(`${She()} is alive and the music box is playing. Repair complete!`);
  await animate('ok', 6.5);
  anim.loadBones(saved);
  jobs++; try { localStorage.setItem(SAVE, jobs); } catch {} st.done = true; st.busy = false; sfx.chime(); drawScreen();
  toast(`Job #${st.job} done! Press NEW JOB for another broken ${def.title}, or NEXT BOT.`, 5);
}

// ---------------- physics for loose parts ----------------
function surfaceAt(x, z, y) {
  let best = 0;
  for (const s of world.surfaces) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y <= y + 0.05 && s.y > best) best = s.y;
  return best;
}
let clinkCd = 0;
function stepPhysics(dt) {
  clinkCd -= dt;
  for (let i = frees.length - 1; i >= 0; i--) {
    const f = frees[i]; if (f.held) continue; const o = f.obj;
    if (f.tween) {
      f.tween.t += dt / 0.6; const k = Math.min(1, f.tween.t), e = k * k * (3 - 2 * k);
      anim.homeWorld(f.piece, _m); const hp = V(), hq = new THREE.Quaternion(), hs = V(); _m.decompose(hp, hq, hs);
      o.position.lerpVectors(f.tween.p, hp, e); o.quaternion.slerpQuaternions(f.tween.q, hq, e); o.scale.lerpVectors(f.tween.s, hs, e);
      if (k >= 1) { anim.reattach(f.piece); frees.splice(i, 1); if (Math.random() < 0.3) sfx.snap(); }
      continue;
    }
    if (f.rest) continue;
    f.vel.y -= 9.8 * dt; o.position.addScaledVector(f.vel, dt);
    const al = f.ang.length(); if (al > 1e-4) { _q.setFromAxisAngle(_v.copy(f.ang).divideScalar(al), al * dt); o.quaternion.premultiply(_q); }
    o.updateMatrixWorld();
    const s = f.kind === 'piece' ? f.piece.samples : o.userData.samples;
    let minY = Infinity; for (let k = 0; k < s.length; k += 3) { _v.set(s[k], s[k + 1], s[k + 2]).applyMatrix4(o.matrixWorld); if (_v.y < minY) minY = _v.y; }
    const ground = surfaceAt(o.position.x, o.position.z, minY + 0.02);
    if (minY < ground) {
      o.position.y += ground - minY;
      const imp = -f.vel.y;
      if (imp > 0.6 && clinkCd <= 0) { clinkCd = 0.06; (f.kind === 'item' || f.piece.tris < 300 ? sfx.clink : sfx.thunk)(Math.min(1, imp / 4)); }
      if (f.vel.y < 0) f.vel.y *= -0.25; f.vel.x *= 0.55; f.vel.z *= 0.55; f.ang.multiplyScalar(0.55);
      if (f.vel.lengthSq() < 0.02 && f.ang.lengthSq() < 0.05) { f.vel.set(0, 0, 0); f.ang.set(0, 0, 0); f.rest = true; }
    }
    const b = world.bounds; o.position.x = Math.max(-b.hw + 0.05, Math.min(b.hw - 0.05, o.position.x)); o.position.z = Math.max(-b.hd + 0.05, Math.min(b.hd - 0.05, o.position.z));
    if (o.position.y < -1) { o.position.set(0, 1, 1); f.vel.set(0, 0, 0); }
    o.updateMatrixWorld();
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]; s.t += dt; const a = s.p.geometry.attributes.position;
    for (let k = 0; k < s.v.length; k++) { s.v[k].y -= 9.8 * dt; a.setXYZ(k, a.getX(k) + s.v[k].x * dt, a.getY(k) + s.v[k].y * dt, a.getZ(k) + s.v[k].z * dt); }
    a.needsUpdate = true; s.p.material.opacity = 1 - s.t / 0.8;
    if (s.t > 0.8) { scene.remove(s.p); s.p.geometry.dispose(); sparks.splice(i, 1); }
  }
}

// ---------------- tool models ----------------
function makeTool(m) {
  const g = new THREE.Group(), M = mats();
  const skin = new THREE.MeshStandardMaterial({ color: 0x4a4f58, roughness: 0.85 }); // work glove
  if (m === 0) {
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), skin); palm.scale.set(1, 0.38, 1.1); g.add(palm);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0x8a6a2a, roughness: 0.9 })); cuff.rotation.x = Math.PI / 2; cuff.position.z = 0.06; cuff.scale.y = 1; cuff.scale.x = 1; g.add(cuff);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.04, 3, 6), skin); f.rotation.x = Math.PI / 2 - 0.25; f.position.set(-0.025 + i * 0.017, -0.005, -0.06); g.add(f); }
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.03, 3, 6), skin); th.rotation.set(Math.PI / 2, 0, 0.8); th.position.set(0.04, -0.005, -0.02); g.add(th);
  } else if (m === 1) {
    const red = new THREE.MeshStandardMaterial({ color: 0xb02020, roughness: 0.5 });
    for (const s of [-1, 1]) { const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.11), red); hnd.position.set(s * 0.012, 0, 0.02); hnd.rotation.y = s * 0.12; g.add(hnd); const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.06), M.steel); jaw.position.set(s * 0.005, 0, -0.06); g.add(jaw); }
  } else {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.013, 0.1, 12), new THREE.MeshStandardMaterial({ color: 0xe0b020, roughness: 0.4 })); h.rotation.x = Math.PI / 2; h.position.z = 0.03; g.add(h);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.11, 8), M.steel); s.rotation.x = Math.PI / 2; s.position.z = -0.075; g.add(s);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return g;
}
const deskTools = [0, 1, 2].map(makeTool);
deskTools.forEach(t => { t.position.set(0.2, -0.17, -0.38); t.rotation.set(0.35, 0.35, 0); t.scale.setScalar(0.55); camera.add(t); });
function updateToolModels() {
  deskTools.forEach((t, i) => t.visible = i === mode && !renderer.xr.isPresenting);
  vrHands.forEach(h => h.tools && h.tools.forEach((t, i) => t.visible = i === mode));
}

// ---------------- VR setup ----------------
const wrist = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshBasicMaterial({ map: t, transparent: true })); return { c, t, m }; })();
function drawWrist(label = '') {
  const x = wrist.c.getContext('2d'); x.clearRect(0, 0, 512, 256); x.fillStyle = 'rgba(8,10,14,.85)'; x.fillRect(0, 0, 512, 256);
  x.fillStyle = MODES[mode].color; x.font = 'bold 44px Arial'; x.fillText(MODES[mode].name.toUpperCase(), 20, 56);
  x.fillStyle = '#9fb0c2'; x.font = '26px Arial'; x.fillText('A / X: switch tool', 300, 52);
  x.fillStyle = '#fff'; x.font = '28px Arial'; wrapText(x, label || lastMsg, 20, 110, 470, 34, 4);
  wrist.t.needsUpdate = true;
}
function wrapText(x, t, px, py, w, lh, max) { const words = t.split(' '); let line = '', n = 0; for (const wd of words) { if (x.measureText(line + wd).width > w && line) { x.fillText(line, px, py + n * lh); line = ''; if (++n >= max) return; } line += wd + ' '; } x.fillText(line, px, py + n * lh); }

vrHands.forEach((h, i) => {
  h.vr = true; h.far = false; h.active = false;
  h.ctrl = renderer.xr.getController(i); h.gripObj = renderer.xr.getControllerGrip(i); rig.add(h.ctrl, h.gripObj);
  const lg = new THREE.BufferGeometry().setFromPoints([V(), V().set(0, 0, -1)]);
  h.ray = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })); h.ray.scale.z = 2; h.ctrl.add(h.ray);
  h.tools = [0, 1, 2].map(m => { const t = makeTool(m); t.rotation.x = -0.6; h.gripObj.add(t); return t; });
  h.ctrl.addEventListener('connected', e => { h.source = e.data; h.active = true; if (e.data.handedness === 'left') { h.gripObj.add(wrist.m); wrist.m.position.set(0.0, 0.04, 0.06); wrist.m.rotation.set(-1.1, 0, 0); } });
  h.ctrl.addEventListener('disconnected', () => { h.source = null; h.active = false; });
  const down = () => grabStart(h), up = () => grabEnd(h);
  h.ctrl.addEventListener('squeezestart', down); h.ctrl.addEventListener('squeezeend', up);
  h.ctrl.addEventListener('selectstart', down); h.ctrl.addEventListener('selectend', up);
});
updateToolModels();

renderer.xr.addEventListener('sessionstart', () => { camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0); rig.rotation.set(0, yaw, 0); updateToolModels(); $('hud').hidden = true; drawWrist(); });
renderer.xr.addEventListener('sessionend', () => { camera.position.set(0, EYE, 0); updateToolModels(); $('menu').hidden = false; $('hud').hidden = true; });

// ---------------- desktop input ----------------
const keys = new Set(); let locked = false;
addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.code === 'Digit1') setMode(0); if (e.code === 'Digit2') setMode(1); if (e.code === 'Digit3') setMode(2); if (e.code === 'KeyQ') setMode(mode + 1);
  if (e.code === 'KeyC') crouch = !crouch;
  if (e.code === 'KeyF') { flashlight.intensity = flashlight.intensity ? 0 : 25; sfx.grab(); }
  if (e.code === 'KeyE' && !desk.held) grabStart(desk);
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyE') grabEnd(desk); });
const canvas = renderer.domElement;
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; $('paused').hidden = locked || !$('menu').hidden || renderer.xr.isPresenting; if (!locked) grabEnd(desk); });
canvas.addEventListener('mousedown', e => { if (!locked) { if ($('menu').hidden) canvas.requestPointerLock(); return; } if (e.button === 0) grabStart(desk); if (e.button === 2) setMode(mode + 1); });
addEventListener('mouseup', e => { if (e.button === 0) grabEnd(desk); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (!locked) return; yaw -= e.movementX * 0.0022; pitch = Math.max(-1.45, Math.min(1.45, pitch - e.movementY * 0.0022)); });
addEventListener('wheel', e => { if (desk.held) desk.dist = Math.max(0.25, Math.min(4, desk.dist - Math.sign(e.deltaY) * 0.08)); }, { passive: true });
$('paused').addEventListener('click', () => canvas.requestPointerLock());

function collidePlayer(p) {
  const r = 0.25, b = world.bounds;
  p.x = Math.max(-b.hw + r, Math.min(b.hw - r, p.x)); p.z = Math.max(-b.hd + r, Math.min(b.hd - r, p.z));
  for (const o of world.obstacles) {
    const cx = Math.max(o.x0, Math.min(o.x1, p.x)), cz = Math.max(o.z0, Math.min(o.z1, p.z)), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < r) { if (d > 1e-4) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else { p.z = o.z1 + r; } }
  }
}

// ---------------- VR locomotion ----------------
let snapReady = true; const btnPrev = [[], []];
function vrInput(dt) {
  for (const h of vrHands) {
    const gp = h.source && h.source.gamepad; if (!gp) continue; const i = vrHands.indexOf(h);
    const ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
    if (h.source.handedness === 'left') {
      if (Math.hypot(ax, ay) > 0.15) {
        const head = camera.getWorldDirection(V()); head.y = 0; head.normalize(); const right = V().crossVectors(head, V().set(0, 1, 0));
        const mv = V().addScaledVector(head, -ay).addScaledVector(right, ax).multiplyScalar(1.8 * dt);
        const hp = camera.getWorldPosition(V()); const np = hp.clone().add(mv); collidePlayer(np); rig.position.add(np.sub(hp).setY(0));
      }
    } else {
      if (Math.abs(ax) > 0.7 && snapReady) { snapReady = false; const hp = camera.getWorldPosition(V()); const a = -Math.sign(ax) * Math.PI / 6; rig.position.sub(hp).applyAxisAngle(V().set(0, 1, 0), a).add(hp); rig.rotation.y += a; }
      if (Math.abs(ax) < 0.3) snapReady = true;
      if (h.held && h.far && Math.abs(ay) > 0.3) h.dist = Math.max(0.15, Math.min(4, h.dist - ay * dt * 1.5));
    }
    const ab = gp.buttons[4] && gp.buttons[4].pressed; if (ab && !btnPrev[i][4]) setMode(mode + 1); btnPrev[i][4] = ab;
  }
}

// ---------------- hover / highlight ----------------
let hoverTick = 0;
function updateHover(h) {
  if (h.held) { h.hl.visible = false; return; }
  let hv = null;
  if (h.vr) { hv = nearPick(h.grip, 0.06); if (hv) hv.near = true; else if (hoverTick % 2 === 0 || !h.hover || h.hover.near) hv = rayPick(h.origin, h.dir, 4); else hv = h.hover; }
  else hv = rayPick(h.origin, h.dir, 4);
  h.hover = hv;
  if (h.vr && h.ray) { h.ray.scale.z = hv && !hv.near ? hv.distance : 2; h.ray.material.color.set(hv ? 0xffc060 : 0xffffff); }
  if (!hv) { h.hl.visible = false; return; }
  if (hv.pick.type === 'body') { h.hl.geometry = hv.piece.geo; anim.homeWorld(hv.piece, h.hl.matrix); }
  else { h.hl.geometry = hv.obj.geometry; h.hl.matrix.copy(hv.obj.matrixWorld); }
  h.hl.matrixWorld.copy(h.hl.matrix); h.hl.visible = hv.pick.type !== 'bin';
}

// ---------------- main loop ----------------
const clock = new THREE.Clock(); let t = 0, lastLabel = '';
function frame() {
  const dt = window.__dt || Math.min(0.05, clock.getDelta()); t += dt; hoverTick++;
  const xr = renderer.xr.isPresenting;
  if (!xr) {
    rig.rotation.y = yaw; camera.rotation.set(pitch, 0, 0, 'YXZ');
    camera.position.y += ((crouch ? 1.0 : EYE) - camera.position.y) * Math.min(1, dt * 10);
    if (locked) {
      const sp = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.6 : 2.0) * dt, f = V().set(-Math.sin(yaw), 0, -Math.cos(yaw)), r = V().set(Math.cos(yaw), 0, -Math.sin(yaw)), mv = V();
      if (keys.has('KeyW') || keys.has('ArrowUp')) mv.add(f); if (keys.has('KeyS') || keys.has('ArrowDown')) mv.sub(f);
      if (keys.has('KeyD') || keys.has('ArrowRight')) mv.add(r); if (keys.has('KeyA') || keys.has('ArrowLeft')) mv.sub(r);
      if (mv.lengthSq()) { rig.position.addScaledVector(mv.normalize(), sp); collidePlayer(rig.position); }
    }
  } else vrInput(dt);
  scene.updateMatrixWorld();

  const hands = xr ? vrHands.filter(h => h.active) : [desk];
  for (const h of hands) { updateHandPose(h); updateHover(h); updateHeld(h, dt); }
  if (!xr) { const lb = hoverLabel(desk.hover); if (lb !== lastLabel) { lastLabel = lb; $('label').textContent = lb; $('cross').classList.toggle('on', !!lb); } }
  else { const lb = hands.map(h => hoverLabel(h.hover)).find(Boolean) || ''; if (lb !== lastLabel) { lastLabel = lb; drawWrist(lb); } }

  // music box lid / cylinder / turntable
  const lt = st.lidOpen ? -1.9 : 0; st.lidAngle += (lt - st.lidAngle) * Math.min(1, dt * 8); mod.music.lidPivot.rotation.x = st.lidAngle;
  if (st.cylSpin > 0) { st.cylSpin -= dt; mod.music.cylinder.rotation.x += dt * 0.9; }
  world.turntable.rotation.y += (st.turnTarget - world.turntable.rotation.y) * Math.min(1, dt * 3);

  anim.mixer.update(dt); stepProc(dt); anim.updateHinges(dt);
  stepPhysics(dt);
  world.update(t);
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('show'); }
  if (!window.__norender) renderer.render(scene, camera);
}

// ---------------- start ----------------
newJob(true);
setMode(0);
drawScreen(); drawWrist();
$('loading').hidden = true; $('buttons').hidden = false;
$('play').onclick = () => { initAudio(); $('menu').hidden = true; $('hud').hidden = false; canvas.requestPointerLock(); toast('Read the green screen for the job. Hold click to grab, 1/2/3 switch tools.', 6); };
if (navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false)) {
  $('vr').hidden = false;
  $('vr').onclick = async () => {
    initAudio();
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      await renderer.xr.setSession(session); $('menu').hidden = true;
    } catch (e) { alert('Could not start VR: ' + e.message); }
  };
}
renderer.setAnimationLoop(frame);

// test hooks for automated screenshots
window.__game = { get anim() { return anim; }, get mod() { return mod; }, get def() { return def; }, swapUnit, aim(v) { scene.updateMatrixWorld(); const c = camera.getWorldPosition(V()); const d = V().copy(v).sub(c); yaw = Math.atan2(-d.x, -d.z); pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); }, wp(o) { return o.getWorldPosition(V()); }, toast, drawScreen, st, world, camera, rig, scene, renderer, setMode, pressButton, newJob, frees, desk, grabStart, grabEnd, setView(x, y, z, yw, p) { rig.position.set(x, 0, z); camera.position.y = y; yaw = yw; pitch = p; }, frame };

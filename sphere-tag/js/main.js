// Sphere Tag: main. Renderer, VR + desktop input, map loading, and the game loop.
import * as THREE from 'three';
import { World } from './world.js';
import { Loco } from './loco.js';
import { Grabber } from './grab.js';
import { Avatar, makeBust } from './avatar.js';
import { loadModels } from './models.js';
import { disposeTree } from './lowpoly.js';
import { state, load, setMap, onChange, coinText } from './state.js';
import { sfx, initAudio } from './audio.js';
import { buildForest } from './maps/forest.js';
import { buildCity } from './maps/city.js';
import { buildCanyon } from './maps/canyon.js';
import { buildBackrooms } from './maps/backrooms.js';
import { buildCaves } from './maps/caves.js';
import { buildHaunted } from './maps/haunted.js';
import { MonsterMode } from './monster.js';
import { Panel } from './ui.js';
import { MAPS, modeOf } from './maps/common.js';

const Q = new URLSearchParams(location.search);
const isQuest = /OculusBrowser|Quest|Pacific/i.test(navigator.userAgent);
const $ = id => document.getElementById(id);
const ui = { menu: $('menu'), vr: $('vrBtn'), play: $('playBtn'), note: $('vrNote'), status: $('loadStatus'), toast: $('toast'), hud: $('hud'), stage: $('stage'), cross: $('cross') };
const UP = new THREE.Vector3(0, 1, 0);

load();
await loadModels();

// ---------------- renderer / scene ----------------
const renderer = new THREE.WebGLRenderer({ antialias: !isQuest, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
try { renderer.xr.setFoveation(1); } catch (e) { /* older browsers */ }
ui.stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 600);
camera.rotation.order = 'YXZ';
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------- player ----------------
const loco = new Loco(new World(), {
  maxJumpSpeed: +(Q.get('jump') ?? 6.5), jumpMultiplier: +(Q.get('mult') ?? 1.1), velocityLimit: +(Q.get('vlimit') ?? 0.3),
});
const grab = new Grabber(loco);
let me = new Avatar({ local: true }); me.setLook(state.look); scene.add(me.root);
// you are the gorilla in Sphere Tag and the animatronic in Be the Monster
function setPlayerKind(kind) {
  if (me.kind === kind) return;
  scene.remove(me.root); me.dispose(); me = new Avatar({ kind, local: true }); me.setLook(state.look); scene.add(me.root); me.setHeadVisible(false);
}
onChange(() => me.setLook(state.look));

// toast shown in front of your face in VR (and in the page on desktop)
const toastPanel = new Panel({ w: 0.5, h: 0.1, ppm: 600, draw: (c, p) => {
  c.fillStyle = 'rgba(10,20,30,0.82)'; c.beginPath(); c.roundRect(0, 0, p.cw, p.ch, 26); c.fill();
  c.fillStyle = '#ffd27a'; c.font = '800 54px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(toastText, p.cw / 2, p.ch / 2 + 2);
} });
toastPanel.mesh.position.set(0, -0.26, -0.75); toastPanel.mesh.visible = false; toastPanel.mesh.renderOrder = 999; toastPanel.mesh.material.depthTest = false; camera.add(toastPanel.mesh);
let toastText = '', toastUntil = 0;
function toast(msg, secs = 2.4) {
  toastText = msg; toastUntil = performance.now() + secs * 1000; toastPanel.redraw(); toastPanel.mesh.visible = renderer.xr.isPresenting;
  ui.toast.textContent = msg; ui.toast.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => ui.toast.classList.remove('on'), secs * 1000);
}

// ---------------- maps ----------------
const builders = { forest: buildForest, city: buildCity, canyon: buildCanyon, backrooms: buildBackrooms, caves: buildCaves, haunted: buildHaunted };
let current = null, pendingMap = null, mapStartT = 0;

function unloadMap() {
  if (!current) return;
  grab.state && grab.release(false); loco.external = false;
  current.monster && current.monster.dispose();
  for (const p of current.ctx.panels) p.dispose();
  for (const d of current.ctx.disposers) d();
  scene.remove(current.group); disposeTree(current.group);
  current = null;
}
function loadMap(id) {
  if (!builders[id]) id = 'forest';
  unloadMap();
  const world = new World(), group = new THREE.Group(); scene.add(group);
  const ctx = { group, world, panels: [], ropes: [], zips: [], updaters: [], disposers: [], actions: { goMap: m => { pendingMap = m; }, toast } };
  const info = builders[id](ctx);
  setPlayerKind(info.mode === 'monster' ? 'animatronic' : 'gorilla');
  current = { id, ctx, info, group, monster: null };
  loco.world = world; setMap(id);
  if (info.mode === 'monster') current.monster = new MonsterMode({ parent: scene, world, info, toast, pulse, playerPos: new THREE.Vector3(info.spawn.x, 0, info.spawn.z) });
  scene.background = new THREE.Color(info.atmosphere.bg);
  scene.fog = new THREE.Fog(info.atmosphere.fog, info.atmosphere.near, info.atmosphere.far);
  respawn();
  for (const p of ctx.panels) p.dirty = true;
  mapStartT = performance.now();
  toast('Welcome to the ' + info.name, 2.5);
}
function respawn() {
  const s = current.info.spawn;
  loco.teleport(s.x, s.y - 0.65, s.z, s.yaw); loco.vel.set(0, 0, 0);
  deskYaw = s.yaw; deskPitch = 0;
  syncRig();
}
function syncRig() { rig.position.copy(loco.pos); rig.rotation.set(0, loco.yaw, 0); rig.updateMatrixWorld(true); }

// ---------------- input ----------------
const keys = {};
let deskYaw = 0, deskPitch = 0, locked = false, deskPlay = false, mouseDown = false;
const hands = [{ grip: null, gp: null, side: 'left', prevMenu: false }, { grip: null, gp: null, side: 'right', prevMenu: false }];
for (let i = 0; i < 2; i++) {
  const grip = renderer.xr.getControllerGrip(i), ctlr = renderer.xr.getController(i);
  rig.add(grip, ctlr);
  ctlr.addEventListener('connected', e => {
    const side = e.data.handedness === 'left' ? 0 : e.data.handedness === 'right' ? 1 : i;
    hands[side].grip = grip; hands[side].gp = e.data.gamepad; hands[side].src = e.data;
  });
  ctlr.addEventListener('disconnected', () => { for (const h of hands) if (h.grip === grip) { h.grip = null; h.gp = null; } });
}
function pulse(i, v = 0.4, ms = 30) { try { const a = hands[i].gp?.hapticActuators?.[0]; a?.pulse?.(v, ms); } catch (e) { /* no haptics */ } }

addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyR' && deskPlay) respawn(); if (e.code === 'KeyM' && deskPlay) { const list = MAPS.filter(m => m.mode === modeOf(current.id)); pendingMap = list[(list.findIndex(m => m.id === current.id) + 1) % list.length].id; } });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousemove', e => { if (!locked || renderer.xr.isPresenting) return; deskYaw -= e.movementX * 0.0024; deskPitch = Math.max(-1.45, Math.min(1.45, deskPitch - e.movementY * 0.0024)); });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === renderer.domElement; ui.cross.style.display = deskPlay && locked ? 'block' : 'none'; });
renderer.domElement.addEventListener('click', () => { if (deskPlay && !locked && !renderer.xr.isPresenting) renderer.domElement.requestPointerLock(); });
addEventListener('mousedown', e => { if (e.button === 0 && deskPlay && locked) { mouseDown = true; deskClick(); } });
addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; });

// desktop: click on a panel with the crosshair
const _ray = new THREE.Ray();
function deskRay() { camera.updateMatrixWorld(true); const o = new THREE.Vector3(), d = new THREE.Vector3(); camera.getWorldPosition(o); camera.getWorldDirection(d); return _ray.set(o, d); }
function deskClick(dragOnly = false) {
  if (!current) return;
  const ray = deskRay(); let best = null;
  for (const p of current.ctx.panels) { if (!p.enabled) continue; const h = p.rayHit(ray, 7); if (h && (!best || h.t < best.h.t)) best = { p, h }; }
  if (!best) return;
  const r = best.p.rectAt(best.h.px, best.h.py); if (!r) return;
  if (r.kind === 'slider') { const v = r.vertical ? 1 - (best.h.py - r.y) / r.h : (best.h.px - r.x) / r.w; r.onSet(Math.max(0, Math.min(1, v))); best.p.dirty = true; }
  else if (!dragOnly) { r.onPress && r.onPress(); best.p.pressed = r; best.p.dirty = true; setTimeout(() => { best.p.pressed = null; best.p.dirty = true; }, 150); sfx.tap(); }
}

// ---------------- the frame ----------------
let snapReady = true, wasMenu = false, needSync = false;
const squeeze = [false, false], stick = { climb: 0, swingX: 0, swingZ: 0 };
const pokers = [{ pos: new THREE.Vector3(), id: 0 }, { pos: new THREE.Vector3(), id: 1 }];
const _f = new THREE.Vector3();

function readVR(dt) {
  rig.updateMatrixWorld(true);
  try { renderer.xr.updateCamera(camera); } catch (e) { /* use last frame */ }
  loco.headLocal.copy(camera.position);
  for (let i = 0; i < 2; i++) {
    const h = hands[i];
    if (h.grip) loco.handLocal[i].copy(h.grip.position);
    const gp = h.gp;
    squeeze[i] = !!gp?.buttons?.[1]?.pressed;
  }
  const L = hands[0].gp, R = hands[1].gp;
  stick.climb = L && L.axes.length >= 4 ? (Math.abs(L.axes[3]) > 0.15 ? L.axes[3] : 0) : 0; // forward (negative) climbs up the rope
  const rx = R && R.axes.length >= 4 ? R.axes[2] : 0, ry = R && R.axes.length >= 4 ? R.axes[3] : 0;
  if (grab.active) {
    camera.getWorldDirection(_f); _f.y = 0; _f.normalize();
    const rightV = new THREE.Vector3().crossVectors(_f, UP);
    stick.swingX = (rightV.x * rx + _f.x * -ry); stick.swingZ = (rightV.z * rx + _f.z * -ry);
  } else {
    stick.swingX = stick.swingZ = 0;
    if (Math.abs(rx) > 0.7 && snapReady) { loco.turn(rx > 0 ? -Math.PI / 4 : Math.PI / 4); snapReady = false; }
    if (Math.abs(rx) < 0.3) snapReady = true;
  }
  if (needSync && (hands[0].grip || hands[1].grip)) { loco.sync(); needSync = false; }
  const menu = !!(L?.buttons?.[4]?.pressed || L?.buttons?.[5]?.pressed);
  if (menu && !wasMenu) { respawn(); toast('Back to spawn'); }
  wasMenu = menu;
}

function readDesktop(dt) {
  loco.yaw = deskYaw;
  loco.headLocal.set(0, 1.6, 0);
  if (!Q.has('gorilla')) { loco.handLocal[0].set(-0.32, 1.25, -0.55); loco.handLocal[1].set(0.32, 1.25, -0.55); }
  const mon = current.monster; squeeze[0] = !!keys.KeyE || (!!mon && mouseDown); squeeze[1] = !!mon && (!!keys.KeyE || mouseDown);
  stick.climb = (keys.KeyW ? -1 : 0) + (keys.KeyS ? 1 : 0);
  const fx = -Math.sin(deskYaw), fz = -Math.cos(deskYaw), rxv = Math.cos(deskYaw), rzv = -Math.sin(deskYaw);
  stick.swingX = rxv * ((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0)) + fx * ((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0));
  stick.swingZ = rzv * ((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0)) + fz * ((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0));
  camera.position.copy(loco.headLocal); camera.rotation.set(deskPitch, 0, 0);
}

function frame(dt) {
  dt = Math.min(dt, 1 / 30);
  if (!current) return;
  const vr = renderer.xr.isPresenting;
  if (vr) readVR(dt); else readDesktop(dt);

  // ropes / ziplines own the body while you hold on
  grab.update(dt, current.ctx, squeeze, stick);
  if (!grab.active) {
    if (vr || Q.has('gorilla')) { loco.update(dt); loco.physics(dt); }
    else {
      const sp = keys.ShiftLeft || keys.ShiftRight ? 9 : 5.5; let mx = 0, mz = 0;
      if (deskPlay) { if (keys.KeyW) mz -= 1; if (keys.KeyS) mz += 1; if (keys.KeyA) mx -= 1; if (keys.KeyD) mx += 1; }
      const l = Math.hypot(mx, mz) || 1, c = Math.cos(deskYaw), s = Math.sin(deskYaw);
      loco.walk(dt, ((mx * c + mz * s) / l) * sp * (mx || mz ? 1 : 0), ((-mx * s + mz * c) / l) * sp * (mx || mz ? 1 : 0), deskPlay && keys.Space);
    }
  } else {
    for (let i = 0; i < 2; i++) if (i !== grab.state.hand) loco.follower[i].copy(loco.hand(i));
  }
  // hand hits: sound + haptics
  for (const ev of loco.events) { sfx.thud(ev.speed); pulse(ev.hand, Math.min(1, 0.25 + ev.speed * 0.06), 40); }
  loco.events.length = 0;
  syncRig();

  // avatar (your own body: hands, arms, torso)
  const head = loco.head();
  _f.set(0, 0, -1).applyQuaternion(camera.quaternion); const yaw = loco.yaw + Math.atan2(-_f.x, -_f.z);
  me.update(head, yaw, loco.follower[0], loco.follower[1], dt);
  const player = { head, yaw, handL: loco.follower[0], handR: loco.follower[1] };
  if (current.monster) current.monster.update(dt, player, loco.follower, squeeze);

  // map: ropes, updaters, panels
  const ctx = current.ctx;
  for (const r of ctx.ropes) r.step(dt);
  for (const u of ctx.updaters) u(dt, player);
  pokers[0].pos.copy(loco.follower[0]); pokers[1].pos.copy(loco.follower[1]);
  const press = (id, kind) => { sfx.tap(); pulse(id, 0.5, 40); };
  for (const p of ctx.panels) { p.tick(); if (vr || Q.has('gorilla')) p.poke(pokers, dt, press); }
  if (!vr && deskPlay && locked && mouseDown) deskClick(true);

  // buy sounds
  if (performance.now() > toastUntil) toastPanel.mesh.visible = false; else toastPanel.mesh.visible = vr;

  // fell off the world
  if (head.y < current.info.killY) { respawn(); toast('Oops! Back to spawn'); }
}

let prevCoins = null; onChange(s => { const sig = s.owned.size + ':' + s.faces.size; if (prevCoins !== null && sig !== prevCoins) sfx.coin(); prevCoins = sig; });

const clock = new THREE.Clock(); let acc = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  if (!dbg.paused) frame(dt);
  if (pendingMap) { const m = pendingMap; pendingMap = null; loadMap(m); }
  renderer.render(scene, camera);
});

// ---------------- menu ----------------
const dbg = { paused: false };
async function enterVR() {
  initAudio();
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    await renderer.xr.setSession(session);
  } catch (e) { ui.note.textContent = 'Could not start VR: ' + e.message; }
}
renderer.xr.addEventListener('sessionstart', () => { ui.menu.hidden = true; ui.hud.hidden = true; me.setHeadVisible(false); respawn(); needSync = true; camera.rotation.set(0, 0, 0); });
renderer.xr.addEventListener('sessionend', () => { ui.hud.hidden = !deskPlay; camera.position.set(0, 1.6, 0); ui.menu.hidden = deskPlay; });

function startDesktop() {
  initAudio(); ui.menu.hidden = true; ui.hud.hidden = false; deskPlay = true;
  renderer.domElement.requestPointerLock?.();
}
ui.play.onclick = startDesktop;

let startMode = modeOf(Q.get('map') || state.map || 'forest');
for (const b of document.querySelectorAll('[data-mode]')) { b.classList.toggle('on', b.dataset.mode === startMode); b.onclick = () => { startMode = b.dataset.mode; document.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b)); const want = startMode === 'monster' ? 'backrooms' : 'forest'; if (modeOf(current.id) !== startMode) pendingMap = want; }; }
loadMap(Q.get('map') || state.map || 'forest');
ui.status.textContent = 'Ready!';
ui.play.disabled = false;
if (navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false)) {
  ui.vr.disabled = false; ui.vr.onclick = enterVR; ui.note.textContent = 'Headset ready: press Enter VR.';
} else ui.note.innerHTML = 'No VR headset found. <b>Play on PC</b> lets you walk around and poke menus with the mouse. Open this page in the Meta Quest Browser to play with gorilla movement.';
if (Q.has('autoplay')) { ui.menu.hidden = true; ui.hud.hidden = false; deskPlay = true; }

// ---------------- test hooks ----------------
window.sphere = {
  THREE, scene, camera, renderer, rig, loco, grab, state, dbg, Avatar, makeBust, get me() { return me; }, get monster() { return current && current.monster; },
  get current() { return current; }, loadMap, respawn,
  frame, toast,
  setHand(i, x, y, z) { loco.handLocal[i].set(x, y, z); },
  setLook(yaw, pitch) { deskYaw = yaw; deskPitch = pitch; },
  info() { return { ...renderer.info.render, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures }; },
  step(sec) { for (let i = 0; i < sec * 60; i++) { frame(1 / 60); } },
};

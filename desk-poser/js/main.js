import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadFigures } from './figure.js';
import { startPhysics, addFigure, rebuild, reshape, place as settle, hold, release, steer, shove, addCat, moveCat, things, resetLoose, stepPhysics, debug } from './physics.js';
import { loadCat } from './cat.js';
import { buildRoom, buildButtons, DESK } from './room.js';

const $ = id => document.getElementById(id), KEY = 'desk-poser-v1', HOME = 1.5, MATCH = 'bear';      // every figure stands as tall as this one
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcfd6d8);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .42; pm.dispose();
const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .02, 30);
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const room = buildRoom(scene);

let drag = null, figs = [], last = null, size = HOME, free = false, dirty = true, saveAt = 0;
const touch = f => { last = f; dirty = true; saveAt = performance.now() + 600; };

// ---- where things stand
function layout(f, i, n) {
  const gap = .02, ws = figs.map(g => g.width * g.fit * size), total = ws.reduce((a, b) => a + b, 0) + gap * (n - 1);
  let x = -total / 2; for (let k = 0; k < i; k++) x += ws[k] + gap;
  f.group.position.set(x + ws[i] / 2, DESK.y, .02 - (i % 2 ? .05 : 0)); f.group.quaternion.identity(); if (f.phys) { reshape(f); settle(f); }
}
const letAll = () => tools.forEach(t => { t.pose = t.fig = null; });
const resetFig = f => { drag = null; tools.forEach(t => { if (t.fig === f) t.fig = null; if (t.pose && t.pose.p.fig === f) t.pose = null; }); f.reset(); layout(f, figs.indexOf(f), figs.length); touch(f); };
function setSize(s) { letAll(); drag = null; size = s; figs.forEach(f => { f.setScale(s); rebuild(f); }); figs.forEach((f, i) => { layout(f, i, figs.length); }); labels(); touch(last || figs[0]); }
function setFree(on) { free = on; figs.forEach(f => { f.setFree(on); if (!f.phys.held) { hold(f); release(f); } }); labels(); touch(last || figs[0]); }
const doReset = () => { if (figs.length) resetFig(last || figs[0]); }, doResetAll = () => { figs.forEach(resetFig); resetLoose(); };
const buttons = buildButtons(scene, [{ id: 'reset', act: doReset }, { id: 'all', act: doResetAll }, { id: 'size', act: () => setSize(size === 1 ? HOME : 1) }, { id: 'free', act: () => setFree(!free) }]);
function labels() {
  buttons[0].set('Reset\nfigure'); buttons[1].set('Reset all'); buttons[2].set('Size\n' + size + 'x'); buttons[3].set(free ? 'Joints\nfree' : 'Joints\nreal limits');
  $('size').textContent = 'Size: ' + size + 'x'; $('free').textContent = free ? 'Joints: free' : 'Joints: real limits'; $('free').setAttribute('aria-pressed', free);
}
$('reset').onclick = doReset; $('resetAll').onclick = doResetAll; $('size').onclick = buttons[2].act; $('free').onclick = buttons[3].act;

function save() { try { localStorage.setItem(KEY, JSON.stringify({ size, free, even: 1, figs: figs.map(f => ({ id: f.id, s: f.save(), p: f.group.position.toArray(), q: f.group.quaternion.toArray() })) })); } catch { /* private window: poses just are not kept */ } }
function load() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* start fresh */ }
  if (d && (d.size === 1 || d.size === HOME)) size = d.size; free = !!(d && d.free);
  const moved = d && d.figs && (!d.even || figs.some(f => !d.figs.find(x => x.id === f.id)));      // sizes changed or a new figure joined: keep the poses, stand everyone in the new line
  figs.forEach((f, i) => { f.free = free; f.setScale(size); f.reset(); layout(f, i, figs.length); const s = d && d.figs && d.figs.find(x => x.id === f.id);
    try { if (s && s.p.concat(s.q).every(Number.isFinite) && s.p[1] > DESK.y - .2 && s.p[1] < DESK.y + .6) { f.restore({ ...s.s, f: free }); if (moved) return; f.group.position.fromArray(s.p); f.group.quaternion.fromArray(s.q).normalize(); } } catch { f.reset(); } });
}

// ---- letting go: from here the physics decides what happens
const up = new THREE.Vector3(0, 1, 0), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), tq = new THREE.Quaternion();
const busy = f => tools.some(t => t.fig === f || t.pose && t.pose.p.fig === f) || drag && (drag.fig === f || drag.p && drag.p.fig === f);

// ---- grabbing, shared by mouse, controllers and hands
let hover = new Set();
function glow(want) { for (const p of hover) if (!want.has(p)) p.node.material.emissiveIntensity = 0; for (const p of want) p.node.material.emissiveIntensity = .22; hover = want; }
function closest(w, reach) { let b = null; for (const f of figs) { const n = f.nearest(w, reach); if (n && (!b || n.dist < b.dist)) b = n; } return b; }

class Tool {      // one controller or one hand
  constructor(i) {
    this.i = i; this.point = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.prevQ = new THREE.Quaternion(); this.vel = new THREE.Vector3(); this.spin = new THREE.Vector3(); this.prevP = new THREE.Vector3(); this.poke = new THREE.Vector3();
    this.pose = null; this.fig = null; this.on = false; this.trig = this.grip = this.pinch = this.fist = false; this.src = null;
    this.ray = renderer.xr.getController(i); this.gripSpace = renderer.xr.getControllerGrip(i); this.hand = renderer.xr.getHand(i); rig.add(this.ray, this.gripSpace, this.hand);
    this.ray.addEventListener('connected', e => { this.src = e.data; }); this.ray.addEventListener('disconnected', () => { this.src = null; this.letGo(); this.on = false; });
    for (const [a, b, k] of [['selectstart', 'selectend', 'trig'], ['squeezestart', 'squeezeend', 'grip']]) { this.ray.addEventListener(a, () => { if (!this.isHand) this[k] = true; }); this.ray.addEventListener(b, () => { this[k] = false; }); }
    // controller model: a small wand whose bright tip is the spot that grabs
    const dark = new THREE.MeshStandardMaterial({ color: 0x39444b, roughness: .5 }), tip = new THREE.MeshStandardMaterial({ color: 0x2b9cc4, roughness: .3 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.014, .09, 6, 16), dark); body.rotation.x = Math.PI / 2; body.position.z = .035; const neck = new THREE.Mesh(new THREE.CylinderGeometry(.003, .007, .05, 14), dark); neck.rotation.x = -Math.PI / 2; neck.position.z = -.045; const end = new THREE.Mesh(new THREE.SphereGeometry(.006, 18, 12), tip); end.position.z = -.072;
    this.wand = new THREE.Group(); this.wand.add(body, neck, end); this.ray.add(this.wand);
    // hand model: soft joints and bones
    const skin = new THREE.MeshStandardMaterial({ color: 0xd9dfe2, roughness: .6 });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), skin, 25); this.bones = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12), skin, 24); this.dots.frustumCulled = this.bones.frustumCulled = false; rig.add(this.dots, this.bones);
  }
  get isHand() { return !!(this.src && this.src.hand); }
  j(n) { const o = this.hand.joints[n]; return o && o.visible !== false && o.jointRadius !== undefined ? o : null; }
  readHand() {
    const J = n => this.j(n), th = J('thumb-tip'), ix = J('index-finger-tip'), wr = J('wrist'), mk = J('middle-finger-metacarpal'), kn = J('middle-finger-phalanx-proximal');
    if (!th || !ix || !wr || !mk || !kn) return false;
    const gap = th.position.distanceTo(ix.position), curl = f => J(f + '-finger-tip') ? J(f + '-finger-tip').position.distanceTo(wr.position) / Math.max(.05, kn.position.distanceTo(wr.position)) : 9;
    const all = Math.max(curl('middle'), curl('ring'), curl('pinky')), idx = curl('index');
    this.fist = this.fist ? all < 1.4 : (all < 1.08 && idx < 1.25 && !this.pinch);
    this.pinch = !this.fist && (this.pinch ? gap < .034 : gap < .016);
    this.point.copy(th.position).add(ix.position).multiplyScalar(.5); if (this.fist || this.fig) this.point.copy(kn.position).lerp(wr.position, .25); rig.localToWorld(this.point);
    this.poke.copy(ix.position); rig.localToWorld(this.poke); wr.getWorldQuaternion(this.quat); return true;
  }
  drawHand(show) {
    this.dots.visible = this.bones.visible = show; if (!show) return;
    const names = Object.keys(this.hand.joints), m = new THREE.Matrix4(), s = new THREE.Vector3(); let b = 0;
    names.forEach((n, k) => { const o = this.j(n), r = o ? o.jointRadius || .008 : 0; m.compose(o ? o.position : t1.set(0, -9, 0), tq.identity(), s.setScalar(r)); if (k < 25) this.dots.setMatrixAt(k, m); if (!o || n === 'wrist') return;
      const prev = /metacarpal$/.test(n) ? 'wrist' : names[k - 1], p = this.j(prev); if (!p || b >= 24) return; t2.copy(o.position).sub(p.position); const len = t2.length(), rr = Math.min(r, p.jointRadius || r); tq.setFromUnitVectors(up, t2.divideScalar(len || 1)); m.compose(t1.copy(o.position).add(p.position).multiplyScalar(.5), tq, s.set(rr * .95, len, rr * .95)); this.bones.setMatrixAt(b++, m); });
    this.dots.instanceMatrix.needsUpdate = this.bones.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    let ok = false; const hand = this.isHand; this.wand.visible = !hand && !!this.src;
    if (hand) ok = this.readHand(); else if (this.src && this.ray.visible) { this.ray.updateWorldMatrix(true, false); this.point.set(0, 0, -.072); this.ray.localToWorld(this.point); this.poke.copy(this.point); this.ray.getWorldQuaternion(this.quat); ok = true; }
    this.drawHand(hand && ok); if (!ok) { this.on = false; return null; }      // tracking lost: keep hold until it comes back
    if (!this.on) { this.prevP.copy(this.point); this.prevQ.copy(this.quat); this.on = true; }
    t1.copy(this.point).sub(this.prevP).divideScalar(Math.max(dt, .004)); this.vel.lerp(t1, .35); this.prevP.copy(this.point);
    const dq = this.quat.clone().multiply(tq.copy(this.prevQ).invert()); this.prevQ.copy(this.quat);
    { const k = dq.w < 0 ? -1 : 1, an = 2 * Math.acos(Math.min(1, dq.w * k)), sn = Math.sqrt(Math.max(1e-12, 1 - dq.w * dq.w)); this.spin.lerp(t1.set(dq.x, dq.y, dq.z).multiplyScalar(k * an / sn / Math.max(dt, .004)), .35); }
    const wantPose = hand ? this.pinch : this.trig, wantFig = hand ? this.fist : this.grip;
    if (this.pose && !wantPose || this.fig && !wantFig) this.letGo();
    let near = null;
    if (!this.pose && !this.fig) {
      near = closest(this.point, hand ? (this.fist ? .07 : .045) : .035); const now = performance.now();
      // closing the fingers nudges the pinch point, so stay with the part that was lit just before
      if (hand && wantPose && !this.wasPose && this.lit && now - this.litAt < 250) { const n = this.lit.fig.nearest(this.point, .06); if (n && (!near || n.piece === this.lit || near.piece !== this.lit && this.lit.node.worldToLocal(t1.copy(this.point)).distanceTo(this.lit.node.geometry.boundingSphere.center) * this.lit.fig.scale < .06)) near = { piece: this.lit, dist: n.dist }; }
      else if (near && !wantPose) { this.lit = near.piece; this.litAt = now; }
      if ((wantFig && !this.wasFig || wantPose && !this.wasPose) && near) { const f = near.piece.fig; if (wantFig || !near.piece.joint) this.take(f); else { this.pose = { p: near.piece, local: near.piece.node.worldToLocal(this.point.clone()) }; hold(f); touch(f); } this.buzz(.35, 18); }
    }
    this.wasPose = wantPose; this.wasFig = wantFig;
    if (this.fig) { const f = this.fig; steer(f, t1.copy(this.offP).applyQuaternion(this.quat).add(this.point), tq.copy(this.quat).multiply(this.offQ)); touch(f); }
    this.dq = dq; return this.pose ? this.pose.p : this.fig ? null : near && near.piece;
  }
  solve() { if (!this.pose) return; const { p, local } = this.pose; p.fig.pull(p, local, this.point, this.dq); touch(p.fig); reshape(p.fig); }
  take(f) {
    const other = tools.find(t => t !== this && t.fig === f); if (other) other.fig = null; this.fig = f; hold(f);
    tq.copy(this.quat).invert(); this.offQ = tq.clone().multiply(f.group.quaternion); this.offP = f.group.position.clone().sub(this.point).applyQuaternion(tq); touch(f);
  }
  letGo() { const f = this.fig, g = this.pose && this.pose.p.fig; this.fig = this.pose = null; if (f && !busy(f)) { const c = f.phys.body.worldCom(); release(f, t2.crossVectors(this.spin, t1.set(c.x - this.point.x, c.y - this.point.y, c.z - this.point.z)).add(this.vel), this.spin); } if (g && !busy(g)) release(g); }
  buzz(a, ms) { const h = this.src && this.src.gamepad && this.src.gamepad.hapticActuators && this.src.gamepad.hapticActuators[0]; if (h && h.pulse) h.pulse(a, ms); }
}
const tools = [new Tool(0), new Tool(1)]; tools.forEach(t => { t.drawHand(false); t.wand.visible = false; });

function pressButtons(dt) {
  for (const b of buttons) {
    let deep = 0;
    if (renderer.xr.isPresenting) for (const t of tools) if (t.on && !t.pose && !t.fig) { const l = b.g.worldToLocal(t1.copy(t.poke)); if (Math.abs(l.x) < .064 && Math.abs(l.z) < .033 && l.y < .03 && l.y > -.03) { deep = Math.max(deep, Math.min(.011, .03 - l.y)); if (deep > .008 && !b.down) { b.down = true; t.buzz(.6, 25); b.act(); } } }
    if (deep < .003 && !b.click) b.down = false; if (b.click) { deep = .009; b.click = Math.max(0, b.click - dt); }
    if (Math.abs(b.press - deep) > .0002) { b.press += (deep - b.press) * Math.min(1, dt * 25); b.cap.position.y = .012 - b.press; dirty = true; }
  }
}

// ---- mouse and touch
const view = { t: new THREE.Vector3(0, .93, 0), yaw: 0, pitch: .24, r: 2.05 }, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), ptr = new Map(); let look = null, spread = 0;
function endDrag() { const d = drag; drag = null; if (d) { if (d.fig) release(d.fig, d.v); else release(d.p.fig); } }
function place() { const c = Math.cos(view.pitch); camera.position.set(view.t.x + Math.sin(view.yaw) * c * view.r, view.t.y + Math.sin(view.pitch) * view.r, view.t.z + Math.cos(view.yaw) * c * view.r); camera.position.set(THREE.MathUtils.clamp(camera.position.x, -2.4, 2.4), THREE.MathUtils.clamp(camera.position.y, .3, 2.4), THREE.MathUtils.clamp(camera.position.z, -.95, 3.3)); camera.lookAt(view.t); }
function aim(e) { ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, camera); }
function pick() { return ray.intersectObjects([...figs.map(f => f.group), ...buttons.map(b => b.g)], true)[0]; }
const el = renderer.domElement;
el.addEventListener('contextmenu', e => e.preventDefault());
el.addEventListener('pointerdown', e => {
  if (renderer.xr.isPresenting) return; ptr.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); if (ptr.size === 2) { endDrag(); look = null; spread = 0; return; } if (ptr.size > 2) return;
  aim(e); const h = e.button === 0 && pick();
  if (h && h.object.userData.button) { const b = h.object.userData.button; b.click = .12; b.act(); return; }
  if (h && h.object.userData.piece) { const p = h.object.userData.piece; touch(p.fig);
    hold(p.fig); if (!p.joint || e.shiftKey) { if (e.shiftKey) plane.set(up, -h.point.y); else plane.setFromNormalAndCoplanarPoint(t1.set(Math.sin(view.yaw), 0, Math.cos(view.yaw)), h.point); drag = { fig: p.fig, off: p.fig.group.position.clone().sub(h.point), goal: p.fig.group.position.clone(), at: p.fig.group.position.clone(), v: new THREE.Vector3() }; }
    else { const g = p.lever(p.node.worldToLocal(h.point.clone())), w = p.node.localToWorld(g.clone()); plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(t1), h.point); drag = { p, local: g, off: w.sub(h.point) }; }
    el.style.cursor = 'grabbing'; return; }
  look = [e.clientX, e.clientY];
});
el.addEventListener('pointermove', e => {
  if (renderer.xr.isPresenting) return;
  if (ptr.has(e.pointerId)) ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) zoom(spread / d); spread = d; return; }
  if (drag) { aim(e); const hit = ray.ray.intersectPlane(plane, t2); if (!hit) return;
    if (drag.fig) drag.goal.copy(hit).add(drag.off).clamp(LO, HI);
    else drag.to = hit.clone().add(drag.off); return; }
  if (look) { view.yaw -= (e.clientX - look[0]) * .005; view.pitch = THREE.MathUtils.clamp(view.pitch + (e.clientY - look[1]) * .004, -.2, 1.35); look = [e.clientX, e.clientY]; place(); return; }
  if (e.pointerType === 'mouse') { aim(e); const h = pick(), p = h && h.object.userData.piece; glow(new Set(p ? [p] : [])); el.style.cursor = h ? 'grab' : 'default'; const w = $('what'); w.hidden = !p; if (p) { w.textContent = p.fig.title + ': ' + p.label.toLowerCase(); w.style.left = e.clientX + 'px'; w.style.top = e.clientY + 'px'; } }
});
const LO = new THREE.Vector3(-2.2, .1, -.85), HI = new THREE.Vector3(2.2, 2.1, 2.6);
const lift = e => { ptr.delete(e.pointerId); endDrag(); look = null; spread = 0; el.style.cursor = 'default'; };
el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift);
const zoom = k => { view.r = THREE.MathUtils.clamp(view.r * k, .35, 3); if (last && k < 1) { const p = last.group.position; view.t.lerp(t1.set(p.x, p.y + last.height * last.scale * .55, p.z), .12); } else if (k > 1) view.t.lerp(t1.set(0, .93, 0), .1); place(); };
el.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(THREE.MathUtils.clamp(e.deltaY, -120, 120) * .0012)); }, { passive: false });
addEventListener('resize', () => { if (renderer.xr.isPresenting) return; camera.aspect = innerWidth / innerHeight; fit(); camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
function fit() { camera.fov = innerWidth / innerHeight < 1 ? 66 : 46; }

// ---- VR
const vr = $('vr'); let session = null;
async function enter() { try { session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'bounded-floor'] }); await renderer.xr.setSession(session); } catch (e) { console.error(e); vr.textContent = 'VR did not start'; setTimeout(() => { vr.textContent = 'Enter VR'; }, 2500); } }
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(y => { vr.textContent = y ? 'Enter VR' : 'No headset found'; vr.disabled = !y; vr.onclick = () => session ? session.end() : enter(); }).catch(() => { vr.textContent = 'No headset found'; }); else vr.textContent = 'VR needs a headset browser';
renderer.xr.addEventListener('sessionstart', () => { rig.position.set(0, 0, DESK.d / 2 + .3); rig.rotation.y = 0; camera.position.set(0, 0, 0); vr.textContent = 'Exit VR'; document.body.dataset.vr = 1; if (cat) cat.greet(); endDrag(); look = null; glow(new Set()); $('what').hidden = true; });
renderer.xr.addEventListener('sessionend', () => { session = null; tools.forEach(t => { t.letGo(); t.drawHand(false); t.wand.visible = false; t.on = false; }); rig.position.set(0, 0, 0); rig.rotation.y = 0; vr.textContent = 'Enter VR'; camera.aspect = innerWidth / innerHeight; fit(); camera.updateProjectionMatrix(); place(); save(); delete document.body.dataset.vr; checkForUpdate(); });
let turned = false;
function walk(dt) {      // left stick moves, right stick turns in steps; both are optional
  for (const t of tools) { const g = t.src && !t.isHand && t.src.gamepad; if (!g) continue; const x = g.axes[2] || 0, y = g.axes[3] || 0;
    if (t.src.handedness === 'left') { if (Math.hypot(x, y) > .15) { camera.getWorldDirection(t1).setY(0).normalize(); t2.crossVectors(t1, up); rig.position.addScaledVector(t1, -y * dt * 1.3).addScaledVector(t2, x * dt * 1.3); rig.position.x = THREE.MathUtils.clamp(rig.position.x, -2.2, 2.2); rig.position.z = THREE.MathUtils.clamp(rig.position.z, -.9, 3.1); } }
    else if (Math.abs(x) > .7) { if (!turned) { turned = true; const a = -Math.sign(x) * Math.PI / 6; camera.getWorldPosition(t1); rig.position.sub(t1).applyAxisAngle(up, a).add(t1); rig.position.y = 0; rig.rotation.y += a; } } else if (Math.abs(x) < .3) turned = false; }
}

// ---- Lucy
let cat = null, watch = false; const head = new THREE.Vector3();
const catWorld = {
  desk: DESK, viewer: () => (renderer.xr.isPresenting ? camera.getWorldPosition(head) : head.copy(camera.position)).clone(),
  // she keeps out from under your feet
  free: (a, b) => { if (!renderer.xr.isPresenting) return true; const h = catWorld.viewer(), dx = b[0] - a[0], dz = b[1] - a[1], t = THREE.MathUtils.clamp(((h.x - a[0]) * dx + (h.z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(a[0] + dx * t - h.x, a[1] + dz * t - h.z) > .42; },
  // room to land on the desk without touching anything
  clear: (x, z) => things().every(o => o.p.y < .5 || Math.abs(o.p.x - x) > o.r + .2 || Math.abs(o.p.z - z) > .15),
  targets: () => things().filter(o => o.fig && !o.held && o.p.y > DESK.y - .1).map(o => { const u = t1.set(0, 1, 0).applyQuaternion(o.fig.group.quaternion).y; return { fig: o.fig, upright: u > .8, at: o.p.clone().setY(o.p.y + o.h * .55) }; }),
  hit: (f, dir) => { shove(f, dir, .8 + Math.random() * .35); touch(f); },
};
function updateCat(dt) {
  cat.update(dt); moveCat(cat); dirty = true; const n = renderer.xr.isPresenting ? 5 : 9; cat.shells.forEach((s, i) => { s.visible = i === 0 || (n === 9 ? true : i % 2 === 1); });
  if (watch && !renderer.xr.isPresenting) { const p = cat.group.position; view.t.lerp(t1.set(p.x, p.y + .2, p.z), 1 - Math.exp(-4 * dt)); view.r += (Math.min(view.r, 1.25) - view.r) * Math.min(1, dt * 3); place(); }
}
$('lucy').onclick = () => { watch = !watch; $('lucy').setAttribute('aria-pressed', watch); $('lucy').textContent = watch ? 'Back to desk' : 'Watch Lucy'; if (!watch) { view.t.set(0, .93, 0); view.yaw = 0; view.pitch = .24; view.r = 2.05; place(); } };

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), .05);
  if (figs.length) {
    if (renderer.xr.isPresenting) { walk(dt); rig.updateMatrixWorld(true); const g = new Set(); for (const t of tools) { const p = t.update(dt); if (p) g.add(p); } glow(g); for (const t of tools) t.solve(); }
    else if (drag && drag.to) { if (!drag.p.fig.pull(drag.p, drag.local, drag.to, null)) drag.to = null; touch(drag.p.fig); reshape(drag.p.fig); }
    else if (drag && drag.fig) { t1.copy(drag.at); drag.at.lerp(drag.goal, 1 - Math.exp(-22 * dt)); steer(drag.fig, drag.at); drag.v.lerp(t2.copy(drag.at).sub(t1).divideScalar(Math.max(dt, .004)), .4); touch(drag.fig); }
    if (cat) updateCat(dt);
    if (stepPhysics(dt, f => { f.reset(); layout(f, figs.indexOf(f), figs.length); touch(f); }, () => { saveAt = performance.now() + 200; })) dirty = true; pressButtons(dt);
    if (saveAt && performance.now() > saveAt) { saveAt = 0; save(); }
  }
  if (dirty) { renderer.shadowMap.needsUpdate = true; dirty = false; }
  renderer.render(scene, camera);
}
fit(); place(); renderer.setSize(innerWidth, innerHeight); labels();
if (matchMedia('(pointer:coarse)').matches) $('hint').textContent = 'Drag any arm, leg or head to pose it. Drag the hips to pick a figure up, then let go to drop it. Drag empty space to look around, and pinch to zoom.';
Promise.all([loadFigures('./figures/', p => { document.querySelector('#load i').style.width = p * 100 + '%'; }), startPhysics(DESK, { ...room, buttons }), loadCat('./figures/')]).then(([f, , c]) => {
  figs = f; const tall = figs.find(x => x.id === MATCH).height; figs.forEach(x => { x.fit = tall / x.height; scene.add(x.group); }); load(); figs.forEach(addFigure); cat = c; scene.add(cat.group); addCat(cat); cat.start(catWorld); labels(); $('load').remove(); dirty = true;
}).catch(e => { console.error(e); $('load').textContent = 'The figures did not load. Check your connection and reload the page.'; });
renderer.setAnimationLoop(frame);
if (new URLSearchParams(location.search).has('test')) window.__desk = { step(dt, calm) { if (cat) { cat.update(dt); moveCat(cat); } stepPhysics(dt, f => { f.reset(); layout(f, figs.indexOf(f), figs.length); }, () => {}); if (!calm) scene.updateMatrixWorld(true); }, hold, release, debug, scene, get cat() { return cat; }, updateCat,  get figs() { return figs; }, tools, buttons, view, place, camera, rig, renderer, THREE, get size() { return size; }, get free() { return free; } };

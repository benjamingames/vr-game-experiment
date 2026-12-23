// Real rigid-body physics (Rapier). Each figure is one body made of a snug hull per piece: the joints grip, as
// printed ones should, so the pose holds while the whole figure tips, tumbles and slides on its true balance.
import * as THREE from 'three';
import RAPIER from '../lib/rapier.module.js';
const STEP = 1 / 120, inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), a = new THREE.Vector3(), w0 = new THREE.Vector3(), q0 = new THREE.Quaternion();
const DENSITY = 900;                       // kg/m3: small parts with 4 walls and 15% infill come out mostly plastic
let world, acc = 0; const bodies = [];

export async function startPhysics(DESK, room) {
  await RAPIER.init();
  world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = STEP; world.lengthUnit = .1; world.numSolverIterations = 8;
  const box = (w, h, d, x, y, z, f = .5) => world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setFriction(f).setRestitution(.18));
  box(DESK.w, .036, DESK.d, 0, DESK.y - .018, DESK.z, .55);
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(.045, DESK.y - .036, .045, x * (DESK.w / 2 - .09), (DESK.y - .036) / 2, z * (DESK.d / 2 - .08));
  box(8, .2, 8, 0, -.1, 1.2, .5); const { W, D, back } = room.size, H = 3;
  box(W, H, .2, 0, H / 2, back - .1); box(W, H, .2, 0, H / 2, back + D + .1); box(.2, H, D, -W / 2 - .1, H / 2, back + D / 2); box(.2, H, D, W / 2 + .1, H / 2, back + D / 2);
  for (const b of room.buttons) box(.13, .024, .062, b.g.position.x, DESK.y + .012, b.g.position.z);
  for (const o of room.fixed) { const c = RAPIER.ColliderDesc.convexHull(points(o)); if (c) world.createCollider(c.setFriction(.5)); }
  for (const { o, mass, rod } of room.loose) {
    o.updateWorldMatrix(true, true); const home = { p: o.position.clone(), q: o.quaternion.clone() }, body = make(o);
    const c = rod ? RAPIER.ColliderDesc.capsule(rod[0], rod[1]) : RAPIER.ColliderDesc.convexHull(points(o, true)); world.createCollider(c.setMass(mass).setFriction(.5).setRestitution(.12), body);
    body.sleep(); bodies.push({ o, body, home, a: snap(body), b: snap(body), lost: 0 });
  }
}
function points(o, local) {                // corner cloud of an object, in the world or in its own frame
  o.updateWorldMatrix(true, true); inv.copy(o.matrixWorld).invert(); const out = [];
  o.traverse(m => { if (!m.isMesh) return; const v = m.geometry.attributes.position, k = Math.max(1, Math.floor(v.count / 300)); for (let i = 0; i < v.count; i += k) { a.fromBufferAttribute(v, i).applyMatrix4(m.matrixWorld); if (local) a.applyMatrix4(inv); out.push(a.x, a.y, a.z); } });
  return new Float32Array(out);
}
const make = o => world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(o.position.x, o.position.y, o.position.z).setRotation(o.quaternion).setCcdEnabled(true).setLinearDamping(.02).setAngularDamping(.06));
const snap = b => { const t = b.translation(), r = b.rotation(); return { p: new THREE.Vector3(t.x, t.y, t.z), q: new THREE.Quaternion(r.x, r.y, r.z, r.w) }; };

export function addFigure(f) {
  const body = make(f.group); f.phys = { o: f.group, fig: f, body, cols: [], a: null, b: null, lost: 0, held: false }; bodies.push(f.phys); rebuild(f); place(f);
}
export function rebuild(f) {               // after a size change
  const { body, cols } = f.phys; cols.forEach(c => world.removeCollider(c, false)); cols.length = 0;
  for (const pc of f.pieces) {
    const v = new Float32Array(pc.hull.length * 3); pc.hull.forEach((h, i) => { v[i * 3] = h.x * f.scale; v[i * 3 + 1] = h.y * f.scale; v[i * 3 + 2] = h.z * f.scale; });
    const foot = pc.kind === 'ankle'; 
    const k = f.scale, b = pc.node.geometry.boundingBox, m = Math.max(pc.vol, 2e-7) * k ** 3 * DENSITY, x = (b.max.x - b.min.x) * k, y = (b.max.y - b.min.y) * k, z = (b.max.z - b.min.z) * k, I = m / 14;   // a rounded block's spin weight
    const com = b.containsPoint(pc.com) ? pc.com : b.getCenter(a);
    cols.push(world.createCollider(RAPIER.ColliderDesc.convexHull(v).setMassProperties(m, { x: com.x * k, y: com.y * k, z: com.z * k }, { x: I * (y * y + z * z), y: I * (x * x + z * z), z: I * (x * x + y * y) }, { x: 0, y: 0, z: 0, w: 1 }).setFriction(foot ? .6 : .42).setRestitution(foot ? .08 : .2), body));
  }
  reshape(f);
}
export function reshape(f) {               // a joint moved: move that piece's hull, which also shifts the balance point
  f.group.updateWorldMatrix(true, true); inv.copy(f.group.matrixWorld).invert();
  f.pieces.forEach((pc, i) => { rel.multiplyMatrices(inv, pc.node.matrixWorld).decompose(p, q, s); const c = f.phys.cols[i]; c.setTranslationWrtParent({ x: p.x * f.scale, y: p.y * f.scale, z: p.z * f.scale }); c.setRotationWrtParent(q); });
}
export function place(f) {                 // put it exactly here and leave it undisturbed until something touches it
  const b = f.phys.body; f.phys.held = false; f.phys.goal = null; f.phys.lost = 0; b.setGravityScale(1, false); b.setTranslation(f.group.position, false); b.setRotation(f.group.quaternion, false);
  b.setLinvel({ x: 0, y: 0, z: 0 }, false); b.setAngvel({ x: 0, y: 0, z: 0 }, false); b.sleep(); f.phys.a = snap(b); f.phys.b = snap(b);
}
// A held figure is still a solid thing: it is pulled toward the hand, so the desk, walls and other figures stop it.
export function hold(f) { const x = f.phys; if (x.held) return; x.held = true; x.lost = 0; x.goal = { p: f.group.position.clone(), q: f.group.quaternion.clone() }; x.body.setGravityScale(0, true); x.body.wakeUp(); x.body.setAdditionalSolverIterations(6); }
export function steer(f, p2, q2) { const g = f.phys.goal; if (g) { g.p.copy(p2); if (q2) g.q.copy(q2); } }
function drive(x) {
  const b = x.body, t = b.translation(), r = b.rotation(), c = b.worldCom(), k = .35 / STEP; b.wakeUp();
  q.copy(x.goal.q).multiply(q0.set(-r.x, -r.y, -r.z, r.w)); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const an = 2 * Math.acos(Math.min(1, q.w)), sn = Math.sqrt(Math.max(1e-12, 1 - q.w * q.w));
  w0.set(q.x, q.y, q.z).multiplyScalar(an / sn * k).clampLength(0, 22); a.set(x.goal.p.x - t.x, x.goal.p.y - t.y, x.goal.p.z - t.z).multiplyScalar(k).clampLength(0, 5.5).add(s.crossVectors(w0, p.set(c.x - t.x, c.y - t.y, c.z - t.z))); b.setLinvel(a, true); b.setAngvel(w0, true);
}
export function release(f, vel, spin) {      // let go with the motion it already has
  const x = f.phys, b = x.body; if (!x.held) return; x.held = false; x.goal = null; b.setGravityScale(1, true); b.setAdditionalSolverIterations(0);
  if (!vel) { b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); } else { b.setLinvel(a.copy(vel).clampLength(0, 6), true); b.setAngvel(spin ? w0.copy(spin).clampLength(0, 25) : { x: 0, y: 0, z: 0 }, true); } b.wakeUp();
}
export function shove(f, dir, speed) { const x = f.phys, b = x.body; if (x.held) return; const c = b.worldCom(), m = b.mass(), h = f.height * f.scale; b.applyImpulseAtPoint({ x: dir.x * m * speed, y: dir.y * m * speed, z: dir.z * m * speed }, { x: c.x, y: c.y + h * .22, z: c.z }, true); }
export function addCat(cat) {
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -5, 0)); cat.body = b;
  world.createCollider(RAPIER.ColliderDesc.capsule(.115, .056).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)).setTranslation(0, .205, 0).setFriction(.4), b); world.createCollider(RAPIER.ColliderDesc.ball(.05).setTranslation(0, .30, .185), b); world.createCollider(RAPIER.ColliderDesc.cuboid(.045, .06, .14).setTranslation(0, .07, 0).setFriction(.4), b);
}
export function moveCat(cat) { cat.body.setNextKinematicTranslation(cat.group.position); cat.body.setNextKinematicRotation(q.setFromAxisAngle(p.set(0, 1, 0), cat.yaw)); }
export const things = () => bodies.map(x => ({ fig: x.fig, held: x.held, p: x.o.position, r: x.fig ? x.fig.width * x.fig.scale / 2 : .08, h: x.fig ? x.fig.height * x.fig.scale : .1 }));
export function resetLoose() { for (const x of bodies) if (x.home) { x.o.position.copy(x.home.p); x.o.quaternion.copy(x.home.q); x.body.setTranslation(x.home.p, false); x.body.setRotation(x.home.q, false); x.body.setLinvel({ x: 0, y: 0, z: 0 }, false); x.body.setAngvel({ x: 0, y: 0, z: 0 }, false); x.body.sleep(); x.a = snap(x.body); x.b = snap(x.body); x.lost = 0; } }

// Runs whole 1/120 s steps and draws between them. Returns true if anything moved.
export function stepPhysics(dt, onLost, onRest) {
  let moved = false; acc = Math.min(acc + dt, .05); const n = Math.floor(acc / STEP);
  for (let i = 0; i < n; i++) { if (i === n - 1) for (const x of bodies) x.a = snap(x.body); for (const x of bodies) if (x.held) drive(x); world.step(); acc -= STEP; }
  const k = acc / STEP;
  for (const x of bodies) {
    const asleep = x.body.isSleeping(); if (n) x.b = snap(x.body);
    if (!asleep || x.wake) { moved = true; x.o.position.lerpVectors(x.a.p, x.b.p, asleep ? 1 : k); x.o.quaternion.slerpQuaternions(x.a.q, x.b.q, asleep ? 1 : k); }
    if (x.wake && asleep && x.fig) onRest(x.fig); x.wake = !asleep;
    if (x.b.p.y < .45 && !x.held) { x.lost += dt; if (x.lost > 20 || x.b.p.y < -.5) { x.lost = 0; if (x.fig) onLost(x.fig); else { x.body.setTranslation(x.home.p, false); x.body.setRotation(x.home.q, false); x.body.setLinvel({ x: 0, y: 0, z: 0 }, false); x.body.setAngvel({ x: 0, y: 0, z: 0 }, false); x.body.sleep(); x.a = snap(x.body); x.b = snap(x.body); x.wake = true; } } } else x.lost = 0;
  }
  return moved;
}
export const debug = { get world() { return world; }, bodies };

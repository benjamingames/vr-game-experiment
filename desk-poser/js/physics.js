// Real rigid-body physics (Rapier). Each figure is one body made of a snug hull per piece: the joints grip, as
// printed ones should, so the pose holds while the whole figure tips, tumbles and slides on its true balance.
import * as THREE from 'three';
import RAPIER from '../lib/rapier.module.js';
const STEP = 1 / 120, inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), a = new THREE.Vector3();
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
  const b = f.phys.body; f.phys.held = false; f.phys.lost = 0; b.setBodyType(RAPIER.RigidBodyType.Dynamic, false); b.setTranslation(f.group.position, false); b.setRotation(f.group.quaternion, false);
  b.setLinvel({ x: 0, y: 0, z: 0 }, false); b.setAngvel({ x: 0, y: 0, z: 0 }, false); b.sleep(); f.phys.a = snap(b); f.phys.b = snap(b);
}
export function hold(f) { if (!f.phys.held) { f.phys.held = true; f.phys.lost = 0; f.phys.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true); } }
export function release(f, vel, spin, at) {      // let go with whatever motion the hand had
  if (!f.phys.held) return; const b = f.phys.body; reshape(f); b.setTranslation(f.group.position, true); b.setRotation(f.group.quaternion, true); f.phys.held = false; f.phys.a = snap(b); f.phys.b = snap(b);
  b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); b.recomputeMassPropertiesFromColliders(); const c = b.worldCom(), v = vel ? vel.clone() : new THREE.Vector3(), w = spin ? spin.clone().clampLength(0, 25) : new THREE.Vector3();
  if (at) v.add(p.crossVectors(w, a.set(c.x - at.x, c.y - at.y, c.z - at.z))); v.clampLength(0, 6); b.setLinvel(v, true); b.setAngvel(w, true); b.wakeUp();
}
export function resetLoose() { for (const x of bodies) if (x.home) { x.o.position.copy(x.home.p); x.o.quaternion.copy(x.home.q); x.body.setTranslation(x.home.p, false); x.body.setRotation(x.home.q, false); x.body.setLinvel({ x: 0, y: 0, z: 0 }, false); x.body.setAngvel({ x: 0, y: 0, z: 0 }, false); x.body.sleep(); x.a = snap(x.body); x.b = snap(x.body); x.lost = 0; } }

// Runs whole 1/120 s steps and draws between them. Returns true if anything moved.
export function stepPhysics(dt, onLost, onRest) {
  let moved = false; acc = Math.min(acc + dt, .05); const n = Math.floor(acc / STEP);
  for (const x of bodies) if (x.held) { moved = true; if (n) { x.from = x.body.translation(); x.fromQ = new THREE.Quaternion().copy(x.body.rotation()); } }
  for (let i = 0; i < n; i++) {
    for (const x of bodies) if (x.held) { const k = (i + 1) / n; p.set(x.from.x, x.from.y, x.from.z).lerp(x.o.position, k); q.copy(x.fromQ).slerp(x.o.quaternion, k); x.body.setNextKinematicTranslation(p); x.body.setNextKinematicRotation(q); }
      else if (i === n - 1) { x.a = x.b; }
    if (i === n - 1) for (const x of bodies) if (!x.held) x.a = snap(x.body);
    world.step(); acc -= STEP;
  }
  const k = acc / STEP;
  for (const x of bodies) {
    if (x.held) continue; const asleep = x.body.isSleeping(); if (n) x.b = snap(x.body);
    if (!asleep || x.wake) { moved = true; x.o.position.lerpVectors(x.a.p, x.b.p, asleep ? 1 : k); x.o.quaternion.slerpQuaternions(x.a.q, x.b.q, asleep ? 1 : k); }
    if (x.wake && asleep && x.fig) onRest(x.fig); x.wake = !asleep;
    if (x.b.p.y < .45) { x.lost += dt; if (x.lost > 7 || x.b.p.y < -.5) { x.lost = 0; if (x.fig) onLost(x.fig); else { x.body.setTranslation(x.home.p, false); x.body.setRotation(x.home.q, false); x.body.setLinvel({ x: 0, y: 0, z: 0 }, false); x.body.setAngvel({ x: 0, y: 0, z: 0 }, false); x.body.sleep(); x.a = snap(x.body); x.b = snap(x.body); x.wake = true; } } } else x.lost = 0;
  }
  return moved;
}
export const debug = { get world() { return world; }, bodies };

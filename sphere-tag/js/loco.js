// Sphere Tag: Gorilla Tag style locomotion.
// A port of Another-Axiom/GorillaLocomotion (Player.cs, MIT licence, Copyright (c) 2021 Another-Axiom)
// from Unity to three.js. The logic follows the original: each hand is swept with a sphere cast, a hand
// that touches something "sticks" and the body is moved the opposite way, the head is checked so it can't
// phase through geometry, and on contact the average hand-driven body velocity is turned into a jump.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const proj = (v, n) => v.clone().addScaledVector(n, -v.dot(n) / n.dot(n)); // Vector3.ProjectOnPlane

export class Loco {
  constructor(world, opts = {}) {
    this.world = world;
    // Gorilla Tag's tuned values
    this.velocityHistorySize = 6;
    this.maxArmLength = 1.5;
    this.unStickDistance = 1;
    this.velocityLimit = 0.3;
    this.maxJumpSpeed = 6.5;
    this.jumpMultiplier = 1.1;
    this.minimumRaycastDistance = 0.05;
    this.defaultSlideFactor = 0.03;
    this.defaultPrecision = 0.995;
    this.headRadius = 0.17;
    // rigidbody-ish body
    this.gravity = 9.81;
    this.bodyRadius = 0.25;
    this.bodyDrop = 0.9;      // body bottom sits this far under the head
    this.groundFriction = 5;
    Object.assign(this, opts);

    this.pos = new THREE.Vector3();   // rig (tracking space origin) in world space
    this.yaw = 0;                      // rig yaw
    this.vel = new THREE.Vector3();    // rigidbody velocity
    this.headLocal = new THREE.Vector3(0, 1.6, 0);
    this.handLocal = [new THREE.Vector3(-0.25, 1.05, -0.3), new THREE.Vector3(0.25, 1.05, -0.3)];
    this.handOffset = new THREE.Vector3(0, 0, 0);

    this.lastHand = [new THREE.Vector3(), new THREE.Vector3()];
    this.lastHead = new THREE.Vector3();
    this.touching = [false, false];   // wasTouching
    this.follower = [new THREE.Vector3(), new THREE.Vector3()];
    this.history = Array.from({ length: this.velocityHistorySize }, () => new THREE.Vector3());
    this.histIndex = 0;
    this.avg = new THREE.Vector3();
    this.lastPosition = new THREE.Vector3();
    this.disableMovement = false;
    this.external = false;            // true while a rope / zipline owns the body
    this.grounded = false;
    this.events = [];                 // {hand, speed} pushed when a hand newly touches something
    this.reset();
  }

  // ---- space helpers ----
  toWorld(local, out = new THREE.Vector3()) { return out.copy(local).applyAxisAngle(UP, this.yaw).add(this.pos); }
  head() { return this.toWorld(this.headLocal); }
  handRaw(i) { // tracked hand, unclamped
    return this.toWorld(this.handLocal[i].clone().add(this.handOffset));
  }
  hand(i) { // CurrentLeft/RightHandPosition: clamped to max arm length
    const p = this.handRaw(i), h = this.head(), d = p.clone().sub(h);
    if (d.length() < this.maxArmLength) return p;
    return h.add(d.normalize().multiplyScalar(this.maxArmLength));
  }

  reset() {
    this.vel.set(0, 0, 0); this.touching[0] = this.touching[1] = false;
    this.lastHand[0].copy(this.hand(0)); this.lastHand[1].copy(this.hand(1));
    this.lastHead.copy(this.head()); this.lastPosition.copy(this.pos);
    this.follower[0].copy(this.lastHand[0]); this.follower[1].copy(this.lastHand[1]);
    for (const h of this.history) h.set(0, 0, 0);
    this.avg.set(0, 0, 0);
  }

  // teleport the rig so the head ends up at (x, floorY + head height, z)
  teleport(x, y, z, yaw = null) {
    if (yaw !== null) this.yaw = yaw;
    const h = this.toWorld(this.headLocal);
    this.pos.x += x - h.x; this.pos.z += z - h.z; this.pos.y += y - (h.y - this.headLocal.y);
    this.reset();
  }

  // rotate the rig around the head (snap / smooth turn); also rotates stored velocity like Player.Turn()
  turn(rad) {
    const h = this.head();
    this.yaw += rad;
    const h2 = this.head();
    this.pos.add(h.sub(h2));
    this.avg.applyAxisAngle(UP, rad);
    for (const v of this.history) v.applyAxisAngle(UP, rad);
    this.vel.applyAxisAngle(UP, rad);
    this.lastHand[0].copy(this.hand(0)); this.lastHand[1].copy(this.hand(1)); this.lastHead.copy(this.head());
  }

  // call after a rope / zipline moved the body or when leaving them
  sync() {
    this.lastHand[0].copy(this.hand(0)); this.lastHand[1].copy(this.hand(1));
    this.lastHead.copy(this.head()); this.lastPosition.copy(this.pos);
    this.touching[0] = this.touching[1] = false;
    for (const h of this.history) h.set(0, 0, 0);
    this.avg.set(0, 0, 0);
    this.follower[0].copy(this.lastHand[0]); this.follower[1].copy(this.lastHand[1]);
  }

  // ---- sphere casts (CollisionsSphereCast / IterativeCollisionSphereCast) ----
  collisionsSphereCast(start, radius, mv, precision) {
    const W = this.world, mag = mv.length();
    let hit = W.cast(start, radius * precision, mv, mag + radius * (1 - precision));
    if (hit) {
      let final = hit.point.clone().addScaledVector(hit.normal, radius);
      const dir = final.clone().sub(start), dl = dir.length();
      const inner = dl > 1e-9 ? W.cast(start, radius * precision * precision, dir, dl + radius * (1 - precision * precision)) : null;
      if (inner) {
        final = start.clone().addScaledVector(dir.normalize(), Math.max(0, hit.distance - radius * (1 - precision * precision)));
        hit = inner;
      } else if (dl > 1e-9) {
        const ray = W.raycast(start, dir, dl + radius * precision * precision * 0.999);
        if (ray) return { hit: ray, pos: start.clone() };
      }
      return { hit, pos: final };
    }
    const ray = W.raycast(start, mv, mag + radius * precision * 0.999);
    if (ray) return { hit: ray, pos: start.clone() };
    return null;
  }

  iterativeCollisionSphereCast(start, radius, mv, precision, singleHand) {
    const first = this.collisionsSphereCast(start, radius * precision, mv, precision);
    if (first) {
      const firstPosition = first.pos;
      const slip = first.hit.collider?.slip ?? (!singleHand ? this.defaultSlideFactor : 0.001);
      const target = start.clone().add(mv);
      const slide = proj(target.clone().sub(firstPosition), first.hit.normal).multiplyScalar(slip);
      const a = this.collisionsSphereCast(firstPosition, radius, slide, precision * precision);
      if (a) return { pos: a.pos, hit: a.hit };
      const from = slide.clone().add(firstPosition);
      const b = this.collisionsSphereCast(from, radius, target.clone().sub(from), precision * precision * precision);
      if (b) return { pos: b.pos, hit: b.hit };
      return { pos: firstPosition, hit: first.hit };
    }
    const mag = mv.length();
    const nrm = mag > 1e-9 ? mv.clone().normalize() : mv.clone();
    const s = this.collisionsSphereCast(start, radius * precision * 0.66, nrm.multiplyScalar(mag + radius * precision * 0.34), precision * 0.66);
    if (s) return { pos: start.clone(), hit: s.hit };
    return null;
  }

  // ---- Player.Update() ----
  update(dt) {
    if (this.external) return;
    dt = Math.max(1e-4, Math.min(dt, 1 / 30));
    const W = this.world;
    const colliding = [false, false];
    const firstIter = [new THREE.Vector3(), new THREE.Vector3()];
    const gravityStep = new THREE.Vector3(0, -2 * 9.8 * dt * dt, 0);

    for (let i = 0; i < 2; i++) {
      const traveled = this.hand(i).sub(this.lastHand[i]).add(gravityStep);
      const r = this.iterativeCollisionSphereCast(this.lastHand[i], this.minimumRaycastDistance, traveled, this.defaultPrecision, true);
      if (r) {
        if (this.touching[i]) firstIter[i] = this.lastHand[i].clone().sub(this.hand(i));
        else firstIter[i] = r.pos.clone().sub(this.hand(i));
        this.vel.set(0, 0, 0);
        colliding[i] = true;
        if (!this.touching[i]) this.events.push({ hand: i, speed: traveled.length() / dt, normal: r.hit.normal, collider: r.hit.collider });
      }
    }

    let move;
    if ((colliding[0] || this.touching[0]) && (colliding[1] || this.touching[1])) move = firstIter[0].clone().add(firstIter[1]).multiplyScalar(0.5);
    else move = firstIter[0].clone().add(firstIter[1]);

    // head check
    const headNow = this.head();
    const hmv = headNow.clone().add(move).sub(this.lastHead);
    const hr = this.iterativeCollisionSphereCast(this.lastHead, this.headRadius, hmv, this.defaultPrecision, false);
    if (hr) {
      move = hr.pos.clone().sub(this.lastHead);
      const rd = headNow.clone().sub(this.lastHead).add(move);
      if (W.raycast(this.lastHead, rd, rd.length() + this.headRadius * this.defaultPrecision * 0.999)) move = this.lastHead.clone().sub(headNow);
    }
    if (move.lengthSq() > 0) this.pos.add(move);
    this.lastHead.copy(this.head());

    // final hand positions
    const both = (colliding[0] || this.touching[0]) && (colliding[1] || this.touching[1]);
    for (let i = 0; i < 2; i++) {
      const cur = this.hand(i);
      const traveled = cur.clone().sub(this.lastHand[i]);
      const r = this.iterativeCollisionSphereCast(this.lastHand[i], this.minimumRaycastDistance, traveled, this.defaultPrecision, !both);
      if (r) { this.lastHand[i].copy(r.pos); colliding[i] = true; }
      else this.lastHand[i].copy(cur);
    }

    this.storeVelocities(dt);

    if ((colliding[0] || colliding[1]) && !this.disableMovement) {
      const m = this.avg.length();
      if (m > this.velocityLimit) {
        if (m * this.jumpMultiplier > this.maxJumpSpeed) this.vel.copy(this.avg).normalize().multiplyScalar(this.maxJumpSpeed);
        else this.vel.copy(this.avg).multiplyScalar(this.jumpMultiplier);
      }
    }

    // unstick
    for (let i = 0; i < 2; i++) {
      const cur = this.hand(i);
      if (colliding[i] && cur.clone().sub(this.lastHand[i]).length() > this.unStickDistance) {
        const h = this.head(), toHand = cur.clone().sub(h), l = toHand.length() - this.minimumRaycastDistance;
        if (l <= 0 || !W.cast(h, this.minimumRaycastDistance * this.defaultPrecision, toHand, l)) { this.lastHand[i].copy(cur); colliding[i] = false; }
      }
    }

    this.follower[0].copy(this.lastHand[0]); this.follower[1].copy(this.lastHand[1]);
    this.touching[0] = colliding[0]; this.touching[1] = colliding[1];
  }

  storeVelocities(dt) {
    this.histIndex = (this.histIndex + 1) % this.velocityHistorySize;
    const oldest = this.history[this.histIndex];
    const cur = this.pos.clone().sub(this.lastPosition).divideScalar(dt);
    this.avg.add(cur.clone().sub(oldest).divideScalar(this.velocityHistorySize));
    oldest.copy(cur);
    this.lastPosition.copy(this.pos);
  }

  // ---- the Rigidbody: gravity + body capsule vs the world ----
  physics(dt) {
    if (this.external) return;
    dt = Math.min(dt, 1 / 30);
    this.vel.y -= this.gravity * dt;
    const speed = this.vel.length(); if (speed > 40) this.vel.multiplyScalar(40 / speed);
    this.grounded = false;
    let rem = this.vel.clone().multiplyScalar(dt);
    for (let it = 0; it < 3 && rem.lengthSq() > 1e-10; it++) {
      const dist = rem.length();
      const head = this.head();
      const body = head.clone(); body.y -= this.bodyDrop - this.bodyRadius;
      const h1 = this.world.cast(head, this.headRadius, rem, dist + 0.002);
      const h2 = this.world.cast(body, this.bodyRadius, rem, dist + 0.002);
      let hit = h1, which = 1;
      if (h2 && (!h1 || h2.distance < h1.distance)) { hit = h2; which = 2; }
      if (!hit) { this.pos.add(rem); break; }
      const adv = Math.max(0, Math.min(dist, hit.distance - 0.002));
      this.pos.addScaledVector(rem.clone().normalize(), adv);
      const n = hit.normal;
      if (n.y > 0.55) this.grounded = true;
      const vn = this.vel.dot(n); if (vn < 0) this.vel.addScaledVector(n, -vn);
      rem.multiplyScalar((dist - adv) / dist);
      const rn = rem.dot(n); if (rn < 0) rem.addScaledVector(n, -rn);
      if (adv < 1e-6 && it > 0) break;
    }
    if (this.grounded) { const k = Math.exp(-this.groundFriction * dt); this.vel.x *= k; this.vel.z *= k; }
  }

  // Plain walking for the desktop (non-VR) fallback. dir: world-space wanted velocity (xz).
  walk(dt, wishX, wishZ, jump) {
    dt = Math.min(dt, 1 / 30);
    if (this.grounded) { this.vel.x = wishX; this.vel.z = wishZ; if (jump) this.vel.y = 5.2; }
    else { this.vel.x += (wishX - this.vel.x) * Math.min(1, dt * 2); this.vel.z += (wishZ - this.vel.z) * Math.min(1, dt * 2); }
    this.physics(dt);
    this.lastHead.copy(this.head()); this.lastPosition.copy(this.pos);
    this.lastHand[0].copy(this.hand(0)); this.lastHand[1].copy(this.hand(1));
    this.follower[0].copy(this.lastHand[0]); this.follower[1].copy(this.lastHand[1]);
  }
}

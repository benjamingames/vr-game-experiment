// Sphere Tag: Be the Monster NPCs. Little gorillas that wander about and run from you.
// They knuckle-walk (two-bone IK on the arms), steer around walls, and can be ripped apart.
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { HATS, SHIRTS, GLASSES, EXTRAS, FACES } from './items.js';
import { sfx } from './audio.js';

const UP = new THREE.Vector3(0, 1, 0);
const pick = (a, rn) => a[Math.floor(rn() * a.length) % a.length];
const COLORS = [[0.95, 0.55, 0.2], [0.3, 0.7, 0.95], [0.9, 0.3, 0.35], [0.4, 0.8, 0.4], [0.7, 0.45, 0.9], [0.95, 0.85, 0.3], [0.35, 0.4, 0.55], [1, 0.55, 0.75], [0.25, 0.85, 0.8]];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _hl = new THREE.Vector3(), _hr = new THREE.Vector3(), _o = new THREE.Vector3();

export class NPC {
  constructor(parent, world, pos, rn) {
    this.world = world; this.rn = rn; this.av = new Avatar({ kind: 'gorilla' }); parent.add(this.av.root);
    this.av.setLook({ color: pick(COLORS, rn), face: pick(FACES, rn).id, hat: rn() < 0.6 ? pick(HATS, rn).id : null, shirt: rn() < 0.55 ? pick(SHIRTS, rn).id : null, glasses: rn() < 0.35 ? pick(GLASSES, rn).id : null, extra: rn() < 0.25 ? pick(EXTRAS, rn).id : null });
    this.pos = pos.clone(); this.yaw = rn() * 6.28; this.state = 'wander'; this.target = pos.clone(); this.retarget = 0; this.phase = rn() * 6.28; this.turn = rn() < 0.5 ? 1 : -1;
    this.held = 0; this.armTarget = { L: null, R: null }; this.dieAt = 0; this.lie = 0; this.lieDir = rn() < 0.5 ? 1 : -1; this.speed = 0; this.scream = 0; this.age = 0; this.heldFor = 0;
  }
  get alive() { return this.state !== 'dead'; }
  armsLeft() { return (this.av.severed.armL ? 0 : 1) + (this.av.severed.armR ? 0 : 1); }

  // called by the monster when a part came off
  onRip(part) {
    if (part === 'head' || part === 'torso') { this.die(); return; }
    const left = this.armsLeft(); this.dieAt = this.age + (left === 0 ? 3.5 : 10); this.state = this.state === 'dead' ? 'dead' : 'flee';
  }
  die() { if (this.state === 'dead') return; this.state = 'dead'; this.armTarget.L = this.armTarget.R = null; }

  freeDir(dir, probe) {
    const o = _o.set(this.pos.x, 0.55, this.pos.z);
    for (const a of [0, 0.45 * this.turn, -0.45 * this.turn, 0.95 * this.turn, -0.95 * this.turn, 1.6 * this.turn, -1.6 * this.turn, 2.4 * this.turn]) {
      _w.set(dir.x * Math.cos(a) - dir.z * Math.sin(a), 0, dir.x * Math.sin(a) + dir.z * Math.cos(a));
      if (!this.world.cast(o, 0.3, _w, probe)) return a === 0 ? _w.clone() : (this.turn = Math.sign(a) || this.turn, _w.clone());
    }
    return null;
  }

  update(dt, player, spots, far = 60) {
    this.age += dt; const av = this.av;
    if (this.state !== 'dead' && this.dieAt && this.age > this.dieAt) this.die();
    if (this.state === 'dead') {
      this.lie = Math.min(1, this.lie + dt * 2.2); av.body.rotation.x = -this.lie * 1.5 * this.lieDir; av.body.position.y = 0.05 + this.lie * 0.2;
      av.body.position.x = this.pos.x; av.body.position.z = this.pos.z; av.body.rotation.y = this.yaw; av.root.updateMatrixWorld(true); return;
    }
    const dx = this.pos.x - player.head.x, dz = this.pos.z - player.head.z, dist = Math.hypot(dx, dz);
    let want = 0, dir = null;
    if (this.held > 0) { this.heldFor += dt; want = 0; }
    else {
      this.heldFor = 0;
      if (dist < 12 || this.state === 'flee') { dir = _v.set(dx / (dist || 1), 0, dz / (dist || 1)); want = 4.3; if (this.state !== 'flee' && dist < 12) { this.state = 'flee'; if (this.scream < this.age - 4) { this.scream = this.age; sfx.scream(0.9 + this.rn() * 0.5); } } if (dist > 20) this.state = 'wander'; }
      if (this.state === 'wander') {
        if (this.age > this.retarget || this.pos.distanceTo(this.target) < 0.8) { this.retarget = this.age + 4 + this.rn() * 5; this.target.copy(spots()); }
        dir = _v.set(this.target.x - this.pos.x, 0, this.target.z - this.pos.z).normalize(); want = 1.3;
      }
      if (this.armsLeft() < 2) want *= 0.65;
    }
    if (want > 0 && dir) {
      const d = this.freeDir(dir, 1.1);
      if (d) {
        const yawT = Math.atan2(-d.x, -d.z); let dy = yawT - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * Math.min(1, dt * 9);
        this.pos.addScaledVector(d, want * dt); this.speed = want;
      } else { this.turn *= -1; this.speed = 0; this.retarget = 0; }
    } else this.speed = 0;
    this.phase += this.speed * dt * 3.4;
    av.root.visible = dist < far; if (!av.root.visible) return;
    // pose: knuckle-walking; hands alternate on the floor, the held arm is pulled to the monster's hand
    const f = _v.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).clone(), r = _w.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).clone();
    const k = Math.min(1, this.speed / 2), flail = this.held > 0 ? 1 : 0, t = this.age * 14;
    const hand = (side, ph, out) => {
      const s = Math.sin(ph), lift = Math.max(0, Math.cos(ph)) * 0.16 * k + 0.02;
      out.copy(this.pos).addScaledVector(f, (0.12 + 0.3 * s * k) + flail * Math.sin(t + side) * 0.2).addScaledVector(r, side * 0.3);
      out.y = this.pos.y + lift + flail * (0.4 + Math.sin(t * 1.3 + side * 2) * 0.3);
    };
    hand(-1, this.phase, _hl); hand(1, this.phase + Math.PI, _hr);
    av.body.rotation.x = 0; av.body.position.y = 0;
    av.updateAt(_o.set(this.pos.x, this.pos.y + 0.06 - Math.abs(Math.sin(this.phase)) * 0.03 * k, this.pos.z), this.yaw, this.armTarget.L || _hl, this.armTarget.R || _hr);
  }
  dispose() { this.av.root.parent?.remove(this.av.root); this.av.dispose(); }
}

export class NPCs {
  constructor(parent, world, spots, rn, count = 7, playerPos = null, far = 60) {
    this.far = far;
    this.parent = parent; this.world = world; this.spotFn = spots; this.rn = rn; this.list = []; this.want = count; this.timer = 0; this.kills = 0;
    for (let i = 0; i < count; i++) this.spawn(playerPos);
  }
  spots() { const s = this.spotFn(); return new THREE.Vector3(s[0], 0, s[1]); }
  spawn(playerPos) {
    let p = this.spots(); for (let i = 0; i < 12 && playerPos && p.distanceTo(playerPos) < 14; i++) p = this.spots();
    const n = new NPC(this.parent, this.world, p, this.rn); this.list.push(n); return n;
  }
  update(dt, player) {
    for (const n of this.list) n.update(dt, player, () => this.spots(), this.far);
    this.timer += dt;
    if (this.timer > 4) {
      this.timer = 0;
      const alive = this.list.filter(n => n.alive).length;
      if (alive < this.want) this.spawn(player.head);
      const dead = this.list.filter(n => !n.alive && !n.av.torn);
      while (dead.length > 5) { const d = dead.shift(); d.dispose(); this.list.splice(this.list.indexOf(d), 1); }
    }
  }
  nearest(p, maxD) { let best = null; for (const n of this.list) { const r = n.av.nearestPart(p, maxD); if (r && (!best || r.d < best.d)) best = { ...r, npc: n }; } return best; }
  dispose() { for (const n of this.list) n.dispose(); this.list.length = 0; }
}

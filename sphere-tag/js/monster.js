// Sphere Tag: Be the Monster. The NPCs, the blood, and the grabbing: squeeze a hand grip near a gorilla's arm,
// head or torso to grab it, then pull. Pull far enough and it comes off (the arm tears off at the shoulder, the
// head comes out with its spine, the torso rips in half). Ripped-off pieces stay in your hand until you let go.
import * as THREE from 'three';
import { Blood, Pieces, spawnChunks } from './gore.js';
import { NPCs } from './npc.js';
import { rng } from './lowpoly.js';
import { sfx } from './audio.js';

const ARM = 0.73;
const MSG = { armL: 'Arm ripped off!', armR: 'Arm ripped off!', head: 'Head and spine ripped out!', torso: 'Torn in half!' };

export class MonsterMode {
  constructor({ parent, world, info, toast, pulse, playerPos }) {
    this.parent = parent; this.group = new THREE.Group(); parent.add(this.group);
    this.world = world; this.toast = toast; this.pulse = pulse; this.info = info;
    this.blood = new Blood(this.group); this.blood.floorY = info.floorY || 0;
    this.pieces = new Pieces(this.group, world, this.blood);
    this.rn = rng((Math.random() * 1e9) | 0);
    this.npcs = new NPCs(this.group, world, info.npcSpot, this.rn, info.npcCount || 7, playerPos, info.atmosphere.far + 3);
    this.holds = [null, null]; this.prev = [new THREE.Vector3(), new THREE.Vector3()]; this.vel = [new THREE.Vector3(), new THREE.Vector3()];
    this.first = true; this.rips = 0; this.kills = 0; this.pulseT = 0; this.stretchT = 0; this.dripT = [0, 0];
  }

  _release(i, throwIt = true) {
    const h = this.holds[i]; if (!h) return; this.holds[i] = null;
    if (h.type === 'piece') { h.p.held = -1; if (throwIt) { h.p.vel.copy(this.vel[i]); h.p.sleep = 0; h.p.asleep = false; } return; }
    h.npc.held = Math.max(0, h.npc.held - 1);
    if (h.part === 'head' && !h.npc.av.severed.head) h.npc.av.releaseHead();
    if (h.part.startsWith('arm')) h.npc.armTarget[h.part.slice(3)] = null;
  }

  _rip(i, h, hand) {
    const { npc, part } = h, av = npc.av, wasDead = !npc.alive;
    const res = av.rip(part); if (!res) { this._release(i); return; }
    if (part.startsWith('arm')) npc.armTarget[part.slice(3)] = null;
    npc.held = Math.max(0, npc.held - 1); this.holds[i] = null;
    const dir = res.dir.clone();
    this.blood.burst(res.at, dir, part === 'torso' ? 140 : 90, 3.4, 1.0, 1.25);
    this.blood.pool(npc.pos.x, npc.pos.z, part === 'torso' ? 0.9 : 0.55, part === 'torso' ? 10 : 6);
    spawnChunks(this.pieces, res.at, dir, part === 'torso' ? 14 : 7, 3.2);
    res.pieces.forEach((pc, k) => {
      const p = this.pieces.add(pc, { radius: pc.userData.radius, ang: new THREE.Vector3(), vel: new THREE.Vector3((Math.random() - 0.5) * 1.5, 1 + Math.random(), (Math.random() - 0.5) * 1.5) });
      if (k === 0) { p.held = i; this.holds[i] = { type: 'piece', p }; }
    });
    const other = 1 - i; const oh = this.holds[other]; if (oh && oh.type === 'part' && oh.npc === npc && (npc.av.severed[oh.part] || npc.av.torn)) this._release(other);
    npc.onRip(part); sfx.rip(); sfx.crack(); sfx.scream(1.1); this.pulse(i, 1, 160); this.rips++;
    if (!wasDead && !npc.alive) this.kills++;
    this.toast(`${MSG[part]}   ${this.kills} killed`, 2.2);
  }

  update(dt, player, hands, squeeze) {
    this.npcs.update(dt, player); this.blood.update(dt); this.pieces.update(dt);
    for (const n of this.npcs.list) n.av.bleed(dt, this.blood);
    if (this.first) { this.prev[0].copy(hands[0]); this.prev[1].copy(hands[1]); this.first = false; }
    for (let i = 0; i < 2; i++) { this.vel[i].lerp(_v.copy(hands[i]).sub(this.prev[i]).multiplyScalar(1 / Math.max(dt, 1e-3)), 0.4); this.prev[i].copy(hands[i]); }
    this.pulseT -= dt; this.stretchT -= dt;
    for (let i = 0; i < 2; i++) {
      const hand = hands[i]; let h = this.holds[i];
      if (h && !squeeze[i]) { this._release(i); h = null; }
      if (!h) {
        if (squeeze[i] && !this['sq' + i]) {
          const hit = this.npcs.nearest(hand, 0.3);
          const piece = this.pieces.list.find(p => !p.chunk && p.held < 0 && p.obj.position.distanceTo(hand) < p.radius + 0.35);
          const taken = hit && this.holds[1 - i] && this.holds[1 - i].type === 'part' && this.holds[1 - i].npc === hit.npc && this.holds[1 - i].part === hit.part;
          if (hit && !taken && (!piece || hit.d < 0.15)) {
            this.holds[i] = { type: 'part', npc: hit.npc, part: hit.part }; hit.npc.held++; sfx.squish(); this.pulse(i, 0.7, 60);
            const o = this.holds[1 - i]; if (o && o.type === 'part' && o.npc === hit.npc && o.part === 'torso' && hit.part === 'torso') o.sep0 = this.holds[i].sep0 = hands[0].distanceTo(hands[1]);
          } else if (piece) { piece.held = i; piece.asleep = false; this.holds[i] = { type: 'piece', p: piece }; sfx.squish(); this.pulse(i, 0.5, 40); }
        }
      } else if (h.type === 'piece') {
        h.p.obj.position.copy(hand);
        if ((this.dripT[i] -= dt) < 0) { this.dripT[i] = 0.07; this.blood.drip(hand, 0.9); }
      } else {
        const av = h.npc.av, part = h.part;
        if (av.torn || av.severed[part]) { this._release(i); continue; }
        const cut = av.cutPoint(part), d = hand.distanceTo(cut);
        let limit, pull;
        if (part.startsWith('arm')) { h.npc.armTarget[part.slice(3)] = hand; limit = ARM + 0.5; pull = d / limit; }
        else if (part === 'head') { av.pullHead(hand); limit = 0.2 + 0.42; pull = d / limit; }
        else {
          const o = this.holds[1 - i];
          if (o && o.type === 'part' && o.npc === h.npc && o.part === 'torso' && h.sep0 !== undefined) { pull = (hands[0].distanceTo(hands[1]) - h.sep0) / 0.55; }
          else pull = (d - 0.15) / 0.95;
        }
        if (pull > 0.55 && this.stretchT < 0) { this.stretchT = 0.35; sfx.stretch(); }
        if (this.pulseT < 0) { this.pulse(i, Math.min(1, 0.15 + pull * 0.6), 25); }
        if (pull >= 1) this._rip(i, h, hand);
      }
      this['sq' + i] = squeeze[i];
    }
    if (this.pulseT < 0) this.pulseT = 0.05;
  }

  dispose() {
    this.holds = [null, null]; this.npcs.dispose(); this.pieces.clear(); this.blood.dispose(); this.parent.remove(this.group);
  }
}
const _v = new THREE.Vector3();

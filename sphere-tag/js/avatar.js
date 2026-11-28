// Sphere Tag: the player body. A sphere head with a drawn face, a low poly torso that wears the shirt,
// two sphere hands joined by arms, plus hats / glasses / extras. Used for you, the mirror and shop busts.
import * as THREE from 'three';
import { Batch, lpMaterial, canvasTexture, mat, shade } from './lowpoly.js';
import { itemById, faceById, shirtColorFn } from './items.js';

const faceTexCache = new Map();
export function faceTexture(id) {
  if (!faceTexCache.has(id)) {
    const f = faceById[id] || faceById.smile;
    faceTexCache.set(id, canvasTexture(64, 64, (c) => { c.clearRect(0, 0, 64, 64); f.draw(c); }, true));
  }
  return faceTexCache.get(id);
}

const headGeo = new THREE.IcosahedronGeometry(0.15, 1);
const facePatch = new THREE.SphereGeometry(0.153, 12, 8, Math.PI * 1.5 - 0.85, 1.7, Math.PI / 2 - 0.6, 1.2);
const handGeo = new THREE.IcosahedronGeometry(0.065, 1);
const armGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 6); armGeo.translate(0, 0.5, 0); armGeo.rotateX(Math.PI / 2); // along +z, length 1
const furMats = new Map();

export class Avatar {
  // opts.local: true for your own body in VR (the head is hidden so the camera is not inside it)
  constructor(opts = {}) {
    this.local = !!opts.local;
    this.root = new THREE.Group();
    this.furMat = new THREE.MeshLambertMaterial({ color: 0xf5942e, flatShading: true });
    this.head = new THREE.Group();            // positioned at the head, yawed
    this.headMesh = new THREE.Mesh(headGeo, this.furMat); this.head.add(this.headMesh);
    this.faceMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false });
    this.faceMesh = new THREE.Mesh(facePatch, this.faceMat); this.head.add(this.faceMesh);
    this.headItems = new THREE.Group(); this.head.add(this.headItems);
    this.bodyGroup = new THREE.Group(); // torso follows the head position, yaw smoothed
    this.bodyMesh = new THREE.Mesh(new THREE.BufferGeometry(), lpMaterial); this.bodyGroup.add(this.bodyMesh);
    this.bodyItems = new THREE.Group(); this.bodyGroup.add(this.bodyItems);
    this.hands = [new THREE.Mesh(handGeo, this.furMat), new THREE.Mesh(handGeo, this.furMat)];
    this.arms = [new THREE.Mesh(armGeo, this.furMat), new THREE.Mesh(armGeo, this.furMat)];
    this.root.add(this.head, this.bodyGroup, ...this.hands, ...this.arms);
    this.bodyYaw = 0;
    this.root.scale.setScalar(opts.scale || 1);
    this.look = null; this._key = '';
    this.setHeadVisible(!this.local);
  }

  setHeadVisible(v) { this.head.visible = v; }

  setLook(look) {
    const key = JSON.stringify(look);
    if (key === this._key) return; this._key = key; this.look = look;
    const fur = new THREE.Color(look.color[0], look.color[1], look.color[2]);
    this.furMat.color.copy(fur);
    this.faceMat.map = faceTexture(look.face); this.faceMat.needsUpdate = true;
    // torso (per-face shirt colours)
    const old = this.bodyMesh.geometry;
    const b = new Batch();
    b.add(new THREE.IcosahedronGeometry(1, 2), null, mat([0, 0, 0], [0, 0, 0], [0.2, 0.27, 0.17]), shirtColorFn(look.shirt ? itemById[look.shirt] : null, fur));
    const body = b.build(); this.bodyMesh.geometry = body.geometry; old.dispose();
    // items
    for (const g of [this.headItems, this.bodyItems]) { for (const c of [...g.children]) { c.geometry.dispose(); g.remove(c); } }
    for (const slot of ['hat', 'glasses', 'extra']) {
      const id = look[slot]; const it = id && itemById[id]; if (!it) continue;
      const bb = new Batch(); it.build(bb); const mesh = bb.build();
      (slot === 'extra' && it.anchor === 'body' ? this.bodyItems : this.headItems).add(mesh);
    }
  }

  // place everything from tracked positions. head: Vector3, yaw: radians (facing = -z rotated by yaw), hands: [Vector3, Vector3]
  update(head, headYaw, handL, handR, dt = 0.016) {
    this.head.position.copy(head); this.head.rotation.y = headYaw;
    // torso yaw follows the head with some lag so it feels weighty
    let d = headYaw - this.bodyYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.bodyYaw += d * Math.min(1, dt * 8);
    this.bodyGroup.position.set(head.x, head.y - 0.38, head.z); this.bodyGroup.rotation.y = this.bodyYaw;
    const hands = [handL, handR];
    for (let i = 0; i < 2; i++) {
      this.hands[i].position.copy(hands[i]);
      // arm from shoulder to hand
      const sh = new THREE.Vector3((i === 0 ? -0.2 : 0.2), 0.12, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.bodyYaw).add(this.bodyGroup.position);
      const dir = hands[i].clone().sub(sh), len = dir.length();
      this.arms[i].position.copy(sh); this.arms[i].lookAt(hands[i]); this.arms[i].scale.set(1, 1, Math.max(0.01, len));
    }
  }

  dispose() {
    this.bodyMesh.geometry.dispose(); this.furMat.dispose(); this.faceMat.dispose();
    for (const g of [this.headItems, this.bodyItems]) for (const c of g.children) c.geometry.dispose();
  }
}

// a bust for shop podiums: head + torso wearing the look, no arms
export function makeBust(look, scale = 1.6) {
  const a = new Avatar({ scale });
  a.setLook(look);
  a.hands.forEach(h => (h.visible = false)); a.arms.forEach(h => (h.visible = false));
  a.update(new THREE.Vector3(0, 0.45, 0), 0, new THREE.Vector3(), new THREE.Vector3(), 1);
  a.bodyYaw = 0;
  return a;
}

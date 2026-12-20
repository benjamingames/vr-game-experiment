// Repairable mechanisms bolted onto the animatronic's endoskeleton (music box, fuse block,
// head servo bracket) and the loose parts that go in them (combs, fuses). Built in the model's
// body units, then attached to bones so they move with posing and animations.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './tex.js';

let MAT = null;
export function mats(size = 256) {
  if (MAT) return MAT;
  MAT = {
    wood: T.stdMat(T.woodTex(size), { rough: 0.55, bumpScale: 0.6, color: 0x9a6a46 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: 0.32 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb8bec6, metalness: 1, roughness: 0.28 }),
    rust: new THREE.MeshStandardMaterial({ color: 0xa0603a, metalness: 0.5, roughness: 0.75 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.1, roughness: 0.55 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xdde8f0, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.55 }),
    smoke: new THREE.MeshStandardMaterial({ color: 0x3a2e28, metalness: 0, roughness: 0.4, transparent: true, opacity: 0.85 }),
    wire: new THREE.MeshStandardMaterial({ color: 0xb23a2a, roughness: 0.5 }),
    ledRed: new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2010, emissiveIntensity: 2 }),
    ledGreen: new THREE.MeshStandardMaterial({ color: 0x003000, emissive: 0x20ff40, emissiveIntensity: 2 }),
    ledOff: new THREE.MeshStandardMaterial({ color: 0x202020, roughness: 0.4 }),
  };
  return MAT;
}

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cylX = (r, l, x = 0, y = 0, z = 0, seg = 16) => new THREE.CylinderGeometry(r, r, l, seg).rotateZ(Math.PI / 2).translate(x, y, z);
const nonIndexed = g => (g.index ? g.toNonIndexed() : g);
// Merge geometry lists into one mesh with one material per list (geometry groups).
function multi(lists, materials) {
  const geos = lists.map(l => mergeGeometries(l.map(nonIndexed), false));
  const g = mergeGeometries(geos, true); return new THREE.Mesh(g, materials);
}

// ---------- loose parts ----------
export function makeItem(kind) {
  const M = mats(); let mesh;
  if (kind === 'comb' || kind === 'comb_broken') {
    const broken = kind === 'comb_broken', plate = [box(0.12, 0.006, 0.022, 0, 0, 0.004)], teeth = [];
    for (let i = 0; i < 18; i++) {
      const x = -0.0535 + i * 0.0063;
      if (broken && [2, 5, 6, 11, 15].includes(i)) { teeth.push(box(0.004, 0.0028, 0.005, x, 0, -0.0095)); continue; } // snapped stubs
      const len = 0.02 - i * 0.0004; const t = box(0.004, 0.0028, len, x, 0, -0.007 - len / 2);
      if (broken && [8, 13].includes(i)) t.rotateX(0.35).translate(0, 0.004, 0); // bent
      teeth.push(t);
    }
    plate.push(cylX(0.003, 0.004, -0.05, 0.004, 0.006), cylX(0.003, 0.004, 0.05, 0.004, 0.006));
    mesh = multi([plate, teeth], broken ? [M.rust, M.rust] : [M.brass, M.steel]);
  } else if (kind === 'fuse' || kind === 'fuse_blown') {
    const blown = kind === 'fuse_blown';
    mesh = multi([[cylX(0.0075, 0.034)], [cylX(0.0082, 0.008, -0.019), cylX(0.0082, 0.008, 0.019)], [cylX(0.0012, 0.032)]],
      [blown ? M.smoke : M.glass, M.steel, blown ? M.rust : M.steel]);
  }
  mesh.userData.pick = { type: 'item', kind };
  mesh.userData.label = { comb: 'New music box comb', comb_broken: 'Broken music box comb', fuse: 'New fuse', fuse_blown: 'Blown fuse' }[kind];
  mesh.castShadow = true;
  mesh.geometry.computeBoundingBox(); mesh.geometry.computeBoundingSphere();
  const bb = mesh.geometry.boundingBox, s = [];
  for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) s.push(x, y, z);
  mesh.userData.samples = new Float32Array(s);
  return mesh;
}

// attach obj (built in body space at bodyPos) to bone
function mount(anim, m, obj) {
  const def = anim.def, bone = m.boneObj || anim.bones.find(b => b.name.startsWith(m.bone));
  obj.position.fromArray(m.pos); if (m.rot) obj.rotation.set(...m.rot); obj.scale.setScalar((def.moduleScale || 1) * (m.s || 1)); obj.updateMatrix();
  obj.applyMatrix4(anim.bodyMatrix);
  bone.attach(obj); obj.updateMatrixWorld(true);
}

export function buildModules(anim) {
  const M = mats(), L = anim.def.labels;
  const MT = anim.def.autoMounts ? autoMounts(anim) : anim.def.mounts;
  const out = { pickables: [], behind: { music: MT.music.behind, screws: MT.screws.behind } };

  // ---------------- music box on the spine ----------------
  const mb = new THREE.Group(); mb.name = 'MusicBox';
  const W = 0.18, H = 0.085, D = 0.11, th = 0.008;
  const shell = multi([[box(W, th, D, 0, -H / 2 + th / 2), box(W, H, th, 0, 0, -D / 2 + th / 2), box(W, H, th, 0, 0, D / 2 - th / 2), box(th, H, D, -W / 2 + th / 2), box(th, H, D, W / 2 - th / 2)],
    [box(W + 0.006, 0.006, D + 0.006, 0, -H / 2 - 0.003), box(0.05, 0.012, 0.002, 0, -0.012, D / 2 + 0.001)]], [M.wood, M.brass]);
  mb.add(shell);
  // bracket straps to the spine
  mb.add(multi([[box(0.02, 0.12, 0.05, -0.06, 0, -D / 2 - 0.02), box(0.02, 0.12, 0.05, 0.06, 0, -D / 2 - 0.02)]], [M.steel]));
  // cylinder with pins + bearings
  const cyl = new THREE.Group(); cyl.position.set(0, -0.005, -0.018);
  const pins = []; for (let i = 0; i < 70; i++) { const a = i * 2.39996, x = -0.05 + (i % 18) * 0.0059; pins.push(box(0.0015, 0.004, 0.0015, x, Math.cos(a) * 0.021, Math.sin(a) * 0.021).rotateX(0)); }
  const cm = multi([[cylX(0.019, 0.12, 0, 0, 0, 24)], pins], [M.brass, M.steel]);
  cyl.add(cm); mb.add(cyl);
  mb.add(multi([[cylX(0.004, 0.16, 0, -0.005, -0.018)], [box(0.006, 0.05, 0.03, -0.066, -0.02, -0.018), box(0.006, 0.05, 0.03, 0.066, -0.02, -0.018)]], [M.steel, M.brass]));
  // comb slot: a rail the comb screws onto
  mb.add(multi([[box(0.13, 0.01, 0.014, 0, -0.016, 0.028)]], [M.steel]));
  const combSlot = new THREE.Object3D(); combSlot.position.set(0, -0.006, 0.026); mb.add(combSlot);
  // lid on a hinge at the back top edge
  const lidPivot = new THREE.Group(); lidPivot.position.set(0, H / 2, -D / 2); mb.add(lidPivot);
  const lid = multi([[box(W + 0.006, 0.01, D + 0.004, 0, 0.005, D / 2)], [box(0.05, 0.002, 0.03, 0, 0.011, D / 2), box(0.03, 0.006, 0.006, 0, 0.002, D + 0.004)]], [M.wood, M.brass]);
  lid.userData.pick = { type: 'lid' }; lid.userData.label = 'Music box lid'; lidPivot.add(lid);
  // crank on the right side
  const crank = new THREE.Group(); crank.position.set(W / 2 + 0.002, -0.005, -0.018); mb.add(crank);
  const crankMesh = multi([[cylX(0.004, 0.02, 0.01), box(0.006, 0.05, 0.008, 0.02, 0.022, 0)], [cylX(0.007, 0.022, 0.032, 0.044, 0)]], [M.steel, M.plastic]);
  crankMesh.userData.pick = { type: 'crank' }; crankMesh.userData.label = 'Wind-up crank'; crank.add(crankMesh);
  // little wire harness to the spine
  mb.add(multi([[new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.07, -0.03, -0.05), new THREE.Vector3(-0.1, -0.06, -0.06), new THREE.Vector3(-0.09, -0.11, -0.05)]), 12, 0.003, 6)]], [M.wire]));
  mount(anim, MT.music, mb);
  out.music = { root: mb, lidPivot, lid, crank, crankMesh, cylinder: cyl, combSlot };
  out.pickables.push(lid, crankMesh);

  // ---------------- fuse block on the hip ----------------
  const fb = new THREE.Group(); fb.name = 'FuseBlock';
  fb.add(multi([[box(0.11, 0.07, 0.03)], [box(0.008, 0.02, 0.012, -0.024, 0, 0.019), box(0.008, 0.02, 0.012, 0.024, 0, 0.019)], [box(0.07, 0.012, 0.001, 0, -0.026, 0.0155)]], [M.plastic, M.brass, M.brass]));
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.005, 10, 8), M.ledRed); led.position.set(0.042, 0.024, 0.016); fb.add(led);
  const fuseSlot = new THREE.Object3D(); fuseSlot.position.set(0, 0, 0.024); fb.add(fuseSlot);
  mount(anim, MT.fuse, fb);
  out.fuse = { root: fb, slot: fuseSlot, led };

  // ---------------- servo bracket with screws on the endo head ----------------
  const br = new THREE.Group(); br.name = 'ServoBracket';
  br.add(multi([[box(0.15, 0.01, 0.09)], [box(0.04, 0.03, 0.03, 0.05, -0.02, 0.0)]], [M.steel, M.plastic]));
  const screws = [];
  for (const x of [-0.045, 0, 0.045]) {
    const s = multi([[new THREE.CylinderGeometry(0.009, 0.009, 0.004, 14).translate(0, 0.002, 0), new THREE.CylinderGeometry(0.0035, 0.0035, 0.03, 8).translate(0, -0.015, 0)], [box(0.012, 0.0015, 0.002, 0, 0.0042, 0)]], [M.steel, M.plastic]);
    const holder = new THREE.Group(); holder.position.set(x, 0.005, 0.01); holder.add(s); br.add(holder);
    s.userData.pick = { type: 'screw' }; s.userData.label = 'Loose screw (use Screwdriver)'; s.userData.word = L.screwItem;
    const screw = { mesh: s, holder, tight: true, t: 0 }; s.userData.pick.screw = screw; screws.push(screw); out.pickables.push(s);
  }
  mount(anim, MT.screws, br);
  out.screws = screws;
  return out;
}

// Place the music box, fuse block and servo bracket from measurements of the model (normalized space).
function autoMounts(anim) {
  const d = anim.def, t = anim.torso, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const hasPanel = !!anim.hinge('Chest panel');
  const music = hasPanel ? [0, t.ym, t.zc + (t.zf - t.zc) * 0.05] : [0, t.ym, t.zfAll + 0.03];
  const [, hz] = anim.zRange(d.hipY - 0.03, d.hipY + 0.03, 0.09);
  const fuse = [0, d.hipY, hz + 0.012];
  const [bz] = anim.zRange(d.headBack, d.headBack + 0.08, 0.07);
  const screws = [0, d.headBack + 0.04, bz - 0.01];
  const B = p => anim.nearestPieceBone(V(...p));
  return {
    music: { pos: music, boneObj: hasPanel ? anim.hinge('Chest panel').def.boneObj || B(music) : B(music), behind: hasPanel ? 'Chest panel' : null },
    fuse: { pos: fuse, boneObj: B(fuse) },
    screws: { pos: screws, rot: [-Math.PI / 2, 0, 0], boneObj: B([0, d.headBack + 0.06, bz + 0.03]) },
  };
}

export function setScrew(screw, tight, amt = tight ? 1 : 0) {
  screw.tight = tight;
  // loose: backed out 12 mm and tilted; tight: flush
  const k = 1 - amt; screw.mesh.position.y = 0.02 * k; screw.mesh.rotation.set(0.35 * k, screw.mesh.rotation.y, 0.12 * k);
  const w = screw.mesh.userData.word || 'screw';
  screw.mesh.userData.label = tight ? `${w[0].toUpperCase() + w.slice(1)} (tight)` : `Loose ${w} (use Screwdriver)`;
}

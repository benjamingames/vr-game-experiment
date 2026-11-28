// Sphere Tag: loads the two rigged GLB characters and prepares them for reuse.
//   gorilla     "Gilla (gilla vr)" by axo1829 (CC BY 4.0): the player character and all the NPCs
//   animatronic "robot (be the monster) gilla VR" by KaijuGamerPro (CC BY 4.0): you, in Be the Monster
// Each skinned mesh is split into parts (head, arms, torso halves) that share one skeleton. That is what lets a
// limb be hidden and replaced by a baked, physics-driven copy when it gets ripped off.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const CFG = {
  gorilla: { url: './models/gorilla.glb', scale: 1, splitY: 0.57 },
  animatronic: { url: './models/animatronic.glb', scale: 0.2 },
};
export const models = {};

export async function loadModels() {
  const loader = new GLTFLoader();
  const gltfs = await Promise.all(Object.keys(CFG).map(k => loader.loadAsync(CFG[k].url)));
  Object.keys(CFG).forEach((k, i) => { models[k] = prepare(k, gltfs[i]); });
  return models;
}

const sideOf = nm => (/_L(_|$)/.test(nm) ? 'L' : /_R(_|$)/.test(nm) ? 'R' : null);
function partOf(b) {
  for (let n = b; n && n.isBone; n = n.parent) {
    const nm = n.name;
    if (/^(neck|head|eye)/.test(nm)) return 'head';
    if (/^(upperarm|lowerarm|hand|index|pinkie|thumb|saw)/.test(nm)) { const s = sideOf(nm) || (/^saw/.test(nm) ? 'R' : null); if (s) return 'arm' + s; }
  }
  return 'torso';
}

function prepare(kind, gltf) {
  const cfg = CFG[kind], scene = gltf.scene; scene.updateMatrixWorld(true);
  const sms = []; scene.traverse(o => { if (o.isSkinnedMesh) sms.push(o); });
  const main = sms.reduce((a, b) => (a.geometry.attributes.position.count >= b.geometry.attributes.position.count ? a : b));
  const skel = main.skeleton, find = re => skel.bones.find(b => re.test(b.name));
  const names = { root: /^root_/, spine: /^spine_/, neck: /^neck_/, head: /^head_/, upperarmL: /^upperarm_L_/, lowerarmL: /^lowerarm_L_/, handL: /^hand_L_/, upperarmR: /^upperarm_R_/, lowerarmR: /^lowerarm_R_/, handR: /^hand_R_/, shoulderL: /^(shoulder|clavicle)_L_/, shoulderR: /^(shoulder|clavicle)_R_/ };
  const B = {}; for (const k in names) B[k] = find(names[k]);
  const wp = b => b.getWorldPosition(new THREE.Vector3());

  // orientation: which way is up / right in the file? Build a rotation that makes the body y-up, facing -z.
  const up = wp(B.neck).sub(wp(B.spine)).normalize();
  const right = wp(B.handR).sub(wp(B.handL)); right.addScaledVector(up, -right.dot(up)).normalize();
  const back = new THREE.Vector3().crossVectors(right, up);
  const frameQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back)).invert();
  const eyeBones = skel.bones.filter(b => /^eye_/.test(b.name));
  const eyeMid = eyeBones.length ? eyeBones.reduce((a, b) => a.add(wp(b)), new THREE.Vector3()).multiplyScalar(1 / eyeBones.length) : wp(B.head);
  const eyeLocal = eyeMid.clone().applyQuaternion(frameQ).multiplyScalar(cfg.scale);

  // classify vertices (dominant bone) and triangles into parts
  const geo = main.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, ix = geo.index.array;
  const boneParts = skel.bones.map(partOf);
  const vPart = new Array(pos.count), wpos = new Float32Array(pos.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } }
    vPart[i] = boneParts[bi];
    main.getVertexPosition(i, v).applyMatrix4(main.matrixWorld); wpos[i * 3] = v.x; wpos[i * 3 + 1] = v.y; wpos[i * 3 + 2] = v.z;
  }
  const tris = { head: [], armL: [], armR: [], torso: [], torsoU: [], torsoL: [] };
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2], pa = vPart[a], pb = vPart[b], pc = vPart[c];
    let p = pa === pb || pa === pc ? pa : pb === pc ? pb : pa;
    if (p === 'torso' && cfg.splitY) { const y = (wpos[a * 3 + 1] + wpos[b * 3 + 1] + wpos[c * 3 + 1]) / 3; p = y < cfg.splitY ? 'torsoL' : 'torsoU'; }
    tris[p].push(a, b, c);
  }
  const mkGeo = list => {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(list), 1)); g.userData.shared = true; return g;
  };
  const partDefs = [];
  for (const name of kind === 'gorilla' ? ['head', 'armL', 'armR', 'torsoU', 'torsoL'] : ['head', 'armL', 'armR', 'torso']) if (tris[name].length) partDefs.push({ name, geo: mkGeo(tris[name]) });

  // measurements for the gory bits (gorilla only): radius of the limb where it is cut, torso cross-section at the rip plane
  const meas = {};
  if (kind === 'gorilla') {
    const radiusAt = (part, origin, axis, t0, t1) => {
      let sum = 0, n = 0, p = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        if (vPart[i] !== part) continue; p.set(wpos[i * 3], wpos[i * 3 + 1], wpos[i * 3 + 2]).sub(origin);
        const t = p.dot(axis); if (t < t0 || t > t1) continue; sum += p.addScaledVector(axis, -t).length(); n++;
      }
      return n ? sum / n : 0.06;
    };
    for (const s of ['L', 'R']) { const a = wp(B['upperarm' + s]), ax = wp(B['lowerarm' + s]).sub(a).normalize(); meas['arm' + s] = radiusAt('arm' + s, a, ax, 0, 0.07) * 1.1; }
    const n0 = wp(B.neck), nax = wp(B.head).sub(n0).normalize(); meas.head = radiusAt('head', n0, nax, 0, 0.06) * 1.1;
    let x0 = 9, x1 = -9, z0 = 9, z1 = -9;
    for (let i = 0; i < pos.count; i++) { if (!vPart[i].startsWith('torso') && vPart[i] !== 'torso') continue; if (Math.abs(wpos[i * 3 + 1] - cfg.splitY) > 0.03) continue; x0 = Math.min(x0, wpos[i * 3]); x1 = Math.max(x1, wpos[i * 3]); z0 = Math.min(z0, wpos[i * 3 + 2]); z1 = Math.max(z1, wpos[i * 3 + 2]); }
    meas.torso = { rx: (x1 - x0) / 2, rz: (z1 - z0) / 2, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
    meas.torsoLocal = B.spine.worldToLocal(new THREE.Vector3(meas.torso.cx, cfg.splitY, meas.torso.cz));
    meas.headCenter = new THREE.Vector3(0, 0.91, 0.04); meas.torsoCenter = new THREE.Vector3(0, 0.58, 0);
  }

  // luminance-only copy of the fur texture so the wardrobe colour can tint it
  let grayMap = null; const img = main.material.map && main.material.map.image;
  if (img && kind === 'gorilla') {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data; let mean = 0;
    for (let i = 0; i < a.length; i += 4) { a[i] = a[i + 1] = a[i + 2] = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]; mean += a[i]; }
    mean /= a.length / 4; const k = 215 / mean;
    for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = Math.min(255, a[i] * k);
    g.putImageData(d, 0, 0);
    grayMap = new THREE.CanvasTexture(c); grayMap.flipY = false; grayMap.colorSpace = THREE.SRGBColorSpace; grayMap.anisotropy = 4;
    grayMap.wrapS = main.material.map.wrapS; grayMap.wrapT = main.material.map.wrapT;
  }
  return { kind, cfg, scene, main, others: sms.filter(m => m !== main), partDefs, frameQ, eyeLocal, meas, grayMap, tris, geo, B: Object.fromEntries(Object.entries(B).map(([k, b]) => [k, b.name])) };
}

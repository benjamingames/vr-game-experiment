// Lucy, a tuxedo cat. One skinned body with a painted-in-the-shader coat and short fur, legs placed by
// two-bone IK, and a small mind: she wanders, sits, visits the desk, and now and then swats the figures.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, ease = t => t * t * (3 - 2 * t);
export const KNOCK_CHANCE = .1;                 // each time she visits the desk
const COAT = `
float h31(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 coat(vec3 p,vec3 n){
  float j=(n3(p*vec3(420.,150.,420.))-.5)*.007+(n3(p*90.)-.5)*.006, ax=abs(p.x), w=0.;
  float e=.0016;
  if(p.z>.17&&p.y>.262){                                              // face: blaze, muzzle and chin
    float k=(p.y>.309)?mix(.0085,.0012,smoothstep(.309,.343,p.y)):mix(.030,.0095,smoothstep(.294,.311,p.y));
    w=max(w,smoothstep(e,-e,ax-k-j*.35)*step(.196,p.z)*step(p.y,.347));
    w=max(w,smoothstep(e,-e,p.y-.2935-j*.6));
  }
  float bib=mix(.012,.040,smoothstep(.150,.262,p.y));                  // throat and chest
  w=max(w,smoothstep(e,-e,ax-bib-j)*smoothstep(-.1,.25,n.z)*step(.105,p.z)*step(p.y,.297));
  w=max(w,smoothstep(e,-e,p.y-.166-j)*smoothstep(e,-e,ax-.022-j)*step(-.035,p.z)*step(p.z,.08));       // tummy
  if(p.z>.045)w=max(w,smoothstep(e,-e,p.y-.104-j*1.4)); else if(p.z<-.075&&p.z>-.175)w=max(w,smoothstep(e,-e,p.y-.036-j));   // socks
  vec3 blk=mix(vec3(.0075,.0072,.0080),vec3(.022,.019,.018),n3(p*vec3(700.,260.,260.))),wht=mix(vec3(.74,.72,.69),vec3(.90,.885,.86),n3(p*vec3(620.,300.,620.)));
  vec3 c=mix(blk,wht,clamp(w,0.,1.));
  float ear=smoothstep(.346,.351,p.y)*step(.0225,ax)*smoothstep(.25,.6,n.z)*smoothstep(.0085,.004,abs(ax-.0325-(p.y-.355)*.12)-.001)*smoothstep(.382,.374,p.y); c=mix(c,vec3(.50,.26,.23),ear*.85);
  if(p.z>.219){ float m=smoothstep(.0011,.0004,ax)*step(p.y,.3015)*step(.2935,p.y); float s=smoothstep(.0011,.0004,abs(p.y-.2922-ax*ax*20.)-.0001)*step(ax,.0125)*step(.0012,ax); c=mix(c,vec3(.16,.09,.08),max(m,s)*.8); }
  return c; }`;
function coatMaterial(layer, layers) {
  const m = new THREE.MeshStandardMaterial({ roughness: layer ? .82 : .7, metalness: 0 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;varying vec3 vN0;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vR=position;vN0=normal;
      ${layer ? `float L=${(layer / layers).toFixed(4)};float len=.0062;if(position.z>.185&&position.y>.27)len=.0021;if(position.y<.03)len=.0018;if(position.y>.342)len=.0016;if(position.z<-.18)len=.0075;
      vec3 comb=vec3(0.,-.35,-.75);transformed+=(normal*L+comb*L*L*.65)*len;` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;varying vec3 vN0;' + COAT).replace('#include <color_fragment>', `#include <color_fragment>
      vec3 q=vR; ${layer ? `vec3 cell=floor(vR*vec3(1250.,1250.,900.));float r=h31(cell+3.7);if(r<${(.12 + .86 * Math.pow(layer / layers, .8)).toFixed(4)})discard;q+=(vec3(r,h31(cell+9.1),r)-.5)*.0016;` : ''}
      diffuseColor.rgb=coat(q,normalize(vN0))*${(.62 + .5 * layer / Math.max(1, layers)).toFixed(3)};`);
  };
  m.customProgramCacheKey = () => 'lucy' + layer + '/' + layers; return m;
}

const VER = new URL(import.meta.url).search;
export async function loadCat(url) {
  const [d, buf] = await Promise.all([fetch(url + 'lucy.json' + VER).then(r => r.json()), fetch(url + 'lucy.bin' + VER).then(r => { if (!r.ok) throw new Error('Could not load Lucy'); return r.arrayBuffer(); })]);
  return new Cat(d, buf);
}

export class Cat {
  constructor(d, buf) {
    const n = d.verts; let o = 0; const g = new THREE.BufferGeometry(), at = (T, k, c, norm) => { const a = new T(buf, o, n * c); o += a.byteLength; g.setAttribute(k, new THREE.BufferAttribute(a, c, norm)); };
    at(Float32Array, 'position', 3, false); at(Int8Array, 'normal', 4, true); at(Uint8Array, 'skinIndex', 4, false); at(Uint8Array, 'skinWeight', 4, true); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, d.tris * 3), 1));
    this.group = new THREE.Group(); this.b = {}; this.rest = {}; const bones = d.bones.map(b => { const x = new THREE.Bone(); x.name = b.n; this.b[b.n] = x; this.rest[b.n] = V(...b.at); return x; });
    d.bones.forEach((b, i) => { bones[i].position.copy(this.rest[b.n]); if (b.p >= 0) { bones[i].position.sub(this.rest[d.bones[b.p].n]); bones[b.p].add(bones[i]); } });
    this.off = {}; for (const b of bones) this.off[b.name] = b.position.clone();
    this.group.add(bones[0]); this.group.updateMatrixWorld(true); const sk = new THREE.Skeleton(bones), LAYERS = 9;
    this.shells = []; for (let l = 0; l <= LAYERS; l++) { const m = new THREE.SkinnedMesh(g, coatMaterial(l, LAYERS)); m.frustumCulled = false; m.castShadow = l === 0; m.receiveShadow = true; m.bind(sk, new THREE.Matrix4()); m.userData.cat = this; this.group.add(m); this.shells.push(m); }
    this.face(); this.rigInit();
    this.yaw = 0; this.y = 0; this.gait = 0; this.phase = 0; this.sit = 0; this.crouch = 0; this.air = 0; this.pitch = 0; this.look = null; this.hy = 0; this.hp = 0; this.paw = { L: 0, R: 0 }; this.swing = { L: 0, R: 0 }; this.t = 0; this.blink = 2; this.speed = 0;
    this.doing = 'walking'; this.log = [];
  }
  face() {
    const h = this.b.head, r = this.rest.head, put = (o, x, y, z) => { o.position.set(x - r.x, y - r.y, z - r.z); h.add(o); return o; };
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#0b0a08'; x.fillRect(0, 0, 256, 256);
    const gr = x.createRadialGradient(128, 128, 8, 128, 128, 104); gr.addColorStop(0, '#d8e27a'); gr.addColorStop(.45, '#a9c64a'); gr.addColorStop(.85, '#6d9236'); gr.addColorStop(1, '#26330f'); x.fillStyle = gr; x.beginPath(); x.arc(128, 128, 104, 0, 7); x.fill();
    x.globalAlpha = .22; for (let i = 0; i < 90; i++) { const a = i / 90 * 6.283; x.strokeStyle = i % 2 ? '#eef2b0' : '#4c6a20'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(128 + Math.cos(a) * 26, 128 + Math.sin(a) * 26); x.lineTo(128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98); x.stroke(); } x.globalAlpha = 1; x.fillStyle = '#050505'; x.beginPath(); x.ellipse(128, 128, 17, 74, 0, 0, 7); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const eyeM = new THREE.MeshPhysicalMaterial({ map: t, roughness: .12, clearcoat: 1, clearcoatRoughness: .03 }), eg = new THREE.SphereGeometry(.0098, 28, 20), p = eg.attributes.position, u = eg.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getZ(i) > 0 ? .5 + p.getX(i) / .0205 : 0, p.getZ(i) > 0 ? .5 + p.getY(i) / .0205 : 0);
    this.eyes = [1, -1].map(s => { const e = new THREE.Mesh(eg, eyeM); put(e, s * .0198, .3172, .2158); e.rotation.y = s * .30; e.rotation.x = -.06; e.scale.set(1, .92, .8); return e; });
    // rims so the eyes sit in the face
    const rimM = new THREE.MeshStandardMaterial({ color: 0x060505, roughness: .5 }); for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.TorusGeometry(.0092, .0014, 8, 30), rimM); put(m, s * .0202, .3172, .2196); m.rotation.y = s * .30; m.scale.set(1.02, .90, 1); }
    const noseM = new THREE.MeshStandardMaterial({ color: 0xd58f84, roughness: .42 }), sh = new THREE.Shape(); sh.moveTo(0, -.0036); sh.bezierCurveTo(-.0016, -.002, -.0056, -.0002, -.0052, .0022); sh.bezierCurveTo(-.0044, .0038, -.0016, .0030, 0, .0030); sh.bezierCurveTo(.0016, .0030, .0044, .0038, .0052, .0022); sh.bezierCurveTo(.0056, -.0002, .0016, -.002, 0, -.0036);
    const ng = new THREE.ExtrudeGeometry(sh, { depth: .002, bevelSize: .0011, bevelThickness: .0014, bevelSegments: 4, curveSegments: 10 }), nose = new THREE.Mesh(ng, noseM); put(nose, 0, .3035, .2362); nose.rotation.x = -.28;
    const wm = new THREE.MeshBasicMaterial({ color: 0xf2f0ea }); const hair = (a, b, c2, w) => { const cu = new THREE.QuadraticBezierCurve3(V(...a), V(...b), V(...c2)), m = new THREE.Mesh(new THREE.TubeGeometry(cu, 10, w, 4), wm); put(m, 0, 0, 0); m.position.sub(r).add(r); m.position.copy(r).negate(); };
    for (const s of [1, -1]) { for (let i = 0; i < 6; i++) { const k = i / 5, y = .2975 - (i % 3) * .0026, z = .2285 - (i % 2) * .003; hair([s * .0125, y, z], [s * (.034 + k * .004), y + .008 - k * .012, z + .002], [s * (.060 + (i % 3) * .006), y + .004 - k * .024, z - .012 - k * .006], .00022); } for (let i = 0; i < 3; i++) hair([s * (.013 + i * .003), .328, .213], [s * (.016 + i * .005), .341, .219], [s * (.020 + i * .008), .352, .213], .00018); }
  }
  // ---- legs: solve in the side plane, as (y, z)
  rigInit() {
    const r = this.rest, sub = (a, b) => [r[a].y - r[b].y, r[a].z - r[b].z], psi = v => Math.atan2(v[1], v[0]), len = v => Math.hypot(...v);
    this.legs = [['f', 'L'], ['f', 'R'], ['h', 'L'], ['h', 'R']].map(([k, s]) => { const n = i => k + i + s, a = sub(n(2), n(1)), b = sub(n(3), n(2)), foot = k === 'f' ? .112 : -.122, c = psi([a[0] + b[0], a[1] + b[1]]); let bend = psi(a) - c; bend = Math.atan2(Math.sin(bend), Math.cos(bend)); return { k, s, n, L1: len(a), L2: len(b), p1: psi(a), p2: psi(b), bend: Math.sign(bend), foot, ank: [r[n(3)].y, r[n(3)].z - foot] }; });
  }
  solve(dt) {
    const B = this.b, O = this.off, rot = (a, y, z) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)], nrm = a => Math.atan2(Math.sin(a), Math.cos(a)), s = ease(this.sit), c = this.crouch, air = this.air, G = this.gait, ph = this.phase * Math.PI * 2;
    const breath = Math.sin(this.t * 1.7) * .0012 * (1 - G), hy = mix(.222 - c * .062, .088, s) + breath + Math.cos(ph * 2) * .0035 * G, hz = mix(-.105 - c * .012, -.088, s), Ah = mix(-this.pitch + c * .10, -.78, s) + Math.sin(ph * 2) * .015 * G;
    const As = Ah + mix(0, .02, s) - c * .06, Ac = As + mix(0, .20, s) - c * .10; B.hips.position.set(0, hy, hz); B.hips.rotation.set(Ah, 0, Math.sin(ph) * .035 * G); B.spine.rotation.set(As - Ah, Math.sin(ph) * .05 * G, 0); B.chest.rotation.set(Ac - As, -Math.sin(ph) * .05 * G, -Math.sin(ph) * .03 * G);
    let P = [hy, hz], q = rot(Ah, O.spine.y, O.spine.z); const Ps = [P[0] + q[0], P[1] + q[1]]; q = rot(As, O.chest.y, O.chest.z); const Pc = [Ps[0] + q[0], Ps[1] + q[1]];
    const starts = { fL: .25, fR: .75, hL: 0, hR: .5 }, ST = .62, STRIDE = .27 * ST;
    for (const l of this.legs) {
      const front = l.k === 'f', o = O[l.n(1)], A = front ? Ac : Ah, base = front ? Pc : P; q = rot(A, o.y, o.z); const H = [base[0] + q[0], base[1] + q[1]];
      let fz = l.foot, fy = 0, fa = 0; const f = (this.phase + starts[l.k + l.s]) % 1;
      if (f < ST) fz += (.5 - f / ST) * STRIDE * G; else { const u = (f - ST) / (1 - ST); fz += (-.5 + ease(u)) * STRIDE * G; fy += Math.sin(u * Math.PI) * (front ? .030 : .024) * G; fa = Math.sin(u * Math.PI) * (front ? .75 : -.35) * G; }
      if (front) { fz = mix(fz, H[1] + .012, s); } else { fz = mix(fz, hz + .098, s); fa = mix(fa, -.98, s); fy = mix(fy, .004, s); }
      if (air) { fz = mix(fz, front ? H[1] + .085 * (this.vy > 0 ? 1 : .5) : H[1] - (this.vy > 0 ? .10 : -.01), air); fy = mix(fy, H[0] - (front ? .125 : this.vy > 0 ? .185 : .12), air); fa = mix(fa, front ? .5 : -.5, air); }
      const pw = front ? this.paw[l.s] : 0; if (pw) { fz = mix(fz, H[1] + .135, pw); fy = mix(fy, H[0] + .015, pw); fa = mix(fa, -.35, pw); }
      const an = rot(fa, ...l.ank), T = [fy + an[0], fz + an[1]]; let dy = T[0] - H[0], dz = T[1] - H[1], d = Math.hypot(dy, dz); const D = clamp(d, Math.abs(l.L1 - l.L2) + .004, l.L1 + l.L2 - .0015), pt = Math.atan2(dz, dy), al = Math.acos(clamp((l.L1 ** 2 + D * D - l.L2 ** 2) / (2 * l.L1 * D), -1, 1)), a1 = pt + l.bend * al;
      const K = [H[0] + Math.cos(a1) * l.L1, H[1] + Math.sin(a1) * l.L1], a2 = Math.atan2(H[1] + Math.sin(pt) * D - K[1], H[0] + Math.cos(pt) * D - K[0]), t1 = nrm(a1 - l.p1), t2 = nrm(a2 - l.p2);
      const out = front ? this.swing[l.s] * pw : 0; B[l.n(1)].rotation.set(nrm(t1 - A), 0, (front ? 0 : s * (l.s === 'L' ? .16 : -.16)) + out * .5); B[l.n(1)].rotation.y = out; B[l.n(2)].rotation.x = nrm(t2 - t1); B[l.n(3)].rotation.x = nrm(fa - t2);
    }
    // head stays level and looks at things
    let wy = Math.sin(this.t * .31) * .35, wp = Math.sin(this.t * .23) * .08; if (this.look) { const v = this.look.clone(); this.group.worldToLocal(v); const hx = this.b.head; v.y -= hy + .13; v.z -= hz + .25; wy = clamp(Math.atan2(v.x, v.z), -1.15, 1.15); wp = clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -.75, .6); if (Math.abs(Math.atan2(v.x, v.z)) > 2.2) wy = 0; }
    const k = 1 - Math.exp(-dt * 5); this.hy = mix(this.hy, wy, k); this.hp = mix(this.hp, wp, k); const lift = mix(0, -.10, s) + c * .15; B.neck.rotation.set((-Ac) * .5 + this.hp * .35 + lift, this.hy * .4, 0, 'YXZ'); B.head.rotation.set((-Ac) * .5 + this.hp * .65 - lift + Math.sin(ph * 2) * .02 * G, this.hy * .6, 0, 'YXZ');
    // tail
    const up = mix(.55, -.72, s) - c * .5 - air * .4, seg = [up, mix(up + .28, -.42, s), mix(up + .30, -.06, s), mix(up + .1, .02, s), mix(up - .35, .04, s)]; let pr = Ah; seg.forEach((a, i) => { const w = Math.sin(this.t * 1.5 - i * .75) * (.05 + i * .035); const tb = B['t' + (i + 1)]; tb.rotation.set(a - pr, mix(w * 1.4, (i ? .55 : .25) + w, s), 0); pr = a; });
    if ((this.blink -= dt) < 0) this.blink = 2 + Math.random() * 5; const bl = this.blink < .14 ? Math.abs(this.blink - .07) / .07 : 1; for (const e of this.eyes) e.scale.y = .92 * Math.max(.06, bl * (this.content ? .45 : 1));
    this.group.rotation.y = this.yaw; this.group.position.y = this.y;
  }

  // ---- what she does. Each action is a generator that runs until it is finished.
  start(world) { this.w = world; this.greet(); }
  // begin beside the desk and hop up first, so whoever just arrived sees her straight away
  greet() {
    if (this.y > .01 || this.air) return;    // already up on the desk
    const [x, z] = NODES[0]; this.group.position.set(x, 0, z); this.node = 0; this.prev = -1; this.yaw = 1.2;
    this.sit = this.crouch = this.pitch = this.gait = 0; this.look = null; this.content = false; this.mind = this.arrive();
  }
  * arrive() { this.doing = 'walking'; yield* this.wait(1.2); yield* this.visit(undefined, -1); yield* this.live(); }
  update(dt) { this.t += dt; if (this.mind) { this.dt = dt; this.mind.next(); } this.solve(dt); }
  * wait(s) { while (s > 0) { s -= this.dt; this.gait = Math.max(0, this.gait - this.dt * 5); yield; } }
  * to(key, v, s) { const a = this[key]; for (let t = 0; t < s; t += this.dt) { this[key] = mix(a, v, ease(Math.min(1, t / s))); yield; } this[key] = v; }
  * face2(yaw, rate = 3.2) { for (let i = 0; i < 400; i++) { let d = yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < .03) break; const st = clamp(d, -rate * this.dt, rate * this.dt); this.yaw += st; this.phase += Math.abs(st) * .28; this.gait = Math.min(.55, this.gait + this.dt * 4); yield; } }
  * walk(x, z, speed = .42, near = .04) {
    const p = this.group.position; for (let i = 0; i < 4000; i++) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < near) break; let e = Math.atan2(dx, dz) - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); this.yaw += clamp(e, -2.6 * this.dt, 2.6 * this.dt);
      const v = speed * clamp(1.15 - Math.abs(e) * 1.1, .12, 1) * clamp(d / .16, .35, 1); const st = Math.min(d, v * this.dt); if (Math.abs(e) > 1.2) { p.x += Math.sin(this.yaw) * st; p.z += Math.cos(this.yaw) * st; } else { p.x += mix(Math.sin(this.yaw), dx / d, .5) * st; p.z += mix(Math.cos(this.yaw), dz / d, .5) * st; }
      this.phase = (this.phase + st / .27 + Math.abs(e) * this.dt * .1) % 1; this.gait = Math.min(clamp(v / .3, .5, 1), this.gait + this.dt * 5); yield; }
  }
  * leap(x, y, z) {
    const p = this.group.position, a = V(p.x, this.y, p.z), b = V(x, y, z); yield* this.face2(Math.atan2(x - p.x, z - p.z)); this.look = b.clone().setY(y + .1); yield* this.wait(.25); yield* this.to('crouch', 1, .32); yield* this.wait(.12);
    const peak = Math.max(a.y, b.y) + (y > a.y ? .11 : .05), vy0 = Math.sqrt(2 * 9.81 * (peak - a.y)), T = vy0 / 9.81 + Math.sqrt(2 * (peak - b.y) / 9.81);
    for (let t = 0; t < T; t += this.dt) { const u = t / T; this.vy = vy0 - 9.81 * t; this.y = a.y + vy0 * t - 4.905 * t * t; p.x = mix(a.x, b.x, u); p.z = mix(a.z, b.z, u); this.crouch = Math.max(0, 1 - u * 6); this.air = Math.min(1, u * 7, (1 - u) * 6); this.pitch = clamp(this.vy * .32, -.62, .85) * this.air; yield; }
    p.x = x; p.z = z; this.y = y; this.air = 0; this.pitch = 0; this.crouch = .75; yield* this.to('crouch', 0, .28); this.look = null;
  }
  * roam() {
    const opts = EDGES[this.node].filter(n => n !== this.prev && this.w.free(NODES[this.node], NODES[n])), n = (opts.length ? opts : EDGES[this.node])[Math.random() * (opts.length || EDGES[this.node].length) | 0]; this.prev = this.node; yield* this.walk(...NODES[n]); this.node = n;
  }
  * route(goal) { const from = this.node, seen = { [from]: -1 }, q = [from]; while (q.length) { const n = q.shift(); if (n === goal) break; for (const m of EDGES[n]) if (!(m in seen)) { seen[m] = n; q.push(m); } } const path = []; for (let n = goal; n !== from && n !== undefined; n = seen[n]) path.unshift(n); for (const n of path) { yield* this.walk(...NODES[n]); this.prev = this.node; this.node = n; } }
  * live() {
    while (true) {
      this.doing = 'walking'; for (let i = 2 + (Math.random() * 3 | 0); i > 0; i--) { yield* this.roam(); if (Math.random() < .3) { this.doing = 'sitting'; yield* this.wait(.3); yield* this.to('sit', 1, .9); this.look = this.w.viewer(); yield* this.wait(3 + Math.random() * 4); this.content = true; yield* this.wait(1.4); this.content = false; this.look = null; yield* this.to('sit', 0, .7); this.doing = 'walking'; } }
      yield* this.visit();
    }
  }
  * visit(force, from) {
    const side = from || (Math.random() < .5 ? -1 : 1), D = this.w.desk, sx = side * (D.w / 2 - .2), z = .2; this.doing = 'visiting the desk'; yield* this.route(side < 0 ? 0 : 4);
    if (!this.w.clear(sx, z)) { yield* this.face2(Math.atan2(sx - this.group.position.x, z - this.group.position.z)); yield* this.to('sit', 1, .8); this.look = V(sx, D.y + .1, 0); yield* this.wait(4); this.look = null; yield* this.to('sit', 0, .6); return; }
    yield* this.leap(sx, D.y, z);
    const naughty = force !== undefined ? force : Math.random() < KNOCK_CHANCE; this.log.push(naughty); let out = side;
    if (naughty) { this.doing = 'being naughty'; out = yield* this.swat(side); }
    else { yield* this.face2(-side * 1.25); yield* this.to('sit', 1, .8); for (let i = 0; i < 3; i++) { const f = this.w.targets(); this.look = f.length ? f[Math.random() * f.length | 0].at : this.w.viewer(); yield* this.wait(1.6 + Math.random() * 1.6); } this.look = null; yield* this.to('sit', 0, .7); yield* this.walk(sx, z, .2, .03); }
    yield* this.leap(out * 1.65, 0, .2); this.node = out < 0 ? 0 : 4; this.prev = -1;
  }
  * swat(side) {
    const dir = -side, D = this.w.desk, edge = D.w / 2 - .2; const list = this.w.targets().filter(t => t.upright).sort((a, b) => (a.at.x - b.at.x) * dir).slice(0, 5); let hit = 0;
    for (const t of list) {
      const now = this.w.targets().find(f => f.fig === t.fig); if (!now || !now.upright) continue; const paw = dir < 0 ? 'R' : 'L', stand = V(clamp(now.at.x - dir * .15, -edge, edge), 0, clamp(now.at.z + .235, .12, D.d / 2 - .1));
      this.look = now.at; yield* this.walk(stand.x, stand.z, .3, .03); yield* this.face2(Math.atan2(now.at.x - this.group.position.x, now.at.z - this.group.position.z) - (paw === 'L' ? .25 : -.25)); yield* this.wait(.5 + Math.random() * .5);
      this.swing[paw] = paw === 'L' ? .55 : -.55; yield* this.pawTo(paw, 1, .22); yield* this.wait(.12); const from = this.swing[paw];
      for (let u = 0, done = false; u < .16; u += this.dt) { this.swing[paw] = mix(from, -from * 1.3, u / .16); if (!done && u > .05) { done = true; this.w.hit(now.fig, V(dir * .55, .12, -1).normalize()); hit++; } yield; }
      yield* this.pawTo(paw, 0, .22); this.swing[paw] = 0; yield* this.wait(.5);
    }
    this.look = null; const out = this.group.position.x * dir > 0 ? dir : side; yield* this.walk(out * edge, .2, .32, .04); return out;
  }
  * pawTo(p, v, s) { const a = this.paw[p]; for (let t = 0; t < s; t += this.dt) { this.paw[p] = mix(a, v, ease(Math.min(1, t / s))); yield; } this.paw[p] = v; }
}
// where she walks: round the room, in front of the desk and behind it
export const NODES = [[-1.65, .2], [-1.45, .78], [0, 1.75], [1.45, .78], [1.65, .2], [1.75, 2.7], [-1.75, 2.7], [0, 3], [-1.6, -.74], [1.6, -.74], [-.9, 1.5], [.9, 1.5]];
const EDGES = [[1, 8], [0, 3, 10], [10, 11, 7], [1, 4, 11], [3, 9], [11, 7], [10, 7], [5, 6, 2], [0, 9], [4, 8], [1, 2, 6], [3, 2, 5]];

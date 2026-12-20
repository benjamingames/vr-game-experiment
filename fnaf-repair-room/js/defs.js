// Animatronic definitions: model, size, which parts are armor/suit, where the repairable
// mechanisms mount (in the model's own "body space"), and optional hinged parts.
export const DEFS = {
  mangle: {
    key: 'mangle', name: 'MANGLE', title: 'Mangle', url: './models/mangle.glb', scale: 1.0, lift: 0.08,
    moduleScale: 1, armorWord: 'armor',
    mounts: {
      music: { bone: 'Spine_Bn', pos: [0, 1.0, 0.17] },
      fuse: { bone: 'Hip_Bn', pos: [0, 0.6, 0.12] },
      screws: { bone: 'Endo_Head_Bn', pos: [-0.81, 1.495, 0.14], rot: [0, 0, 0] },
    },
    labels: { music: 'MUSIC BOX (chest)', fuse: 'FUSE (hip block)', screws: 'ENDO HEAD BRACKET', screwItem: 'screw' },
    roles: { head: 'Head_Bn', jaw: ['Jaw_Bn', 'Endo_Jaw_Bn'], armL: 'L_Arm_01', armR: 'R_Arm_01', chest: 'Spine_Bn' },
  },
  springtrap: {
    key: 'springtrap', name: 'SPRINGTRAP', title: 'Springtrap', url: './models/springtrap.glb', scale: 0.0213, lift: 0.08,
    moduleScale: 35.5, armorMaterials: ['acmat_2'], armorTest: ([r, g, b]) => g >= r * 0.92, eyeMaterials: ['acmat_0'], armorWord: 'suit', eyeGlow: 0xd8ffe0,
    // joints in model units (about 1 unit = 2 cm), y up, facing +z; [name, parent, joint, tip]
    rig: [
      ['Hips', null, [0, 42, -1], [0, 46, -1]],
      ['Spine', 'Hips', [0, 46, -1], [0, 54, -1]],
      ['Chest', 'Spine', [0, 54, -1], [0, 65, -1]],
      ['Neck', 'Chest', [0, 65, -1], [0, 69, -1]],
      ['Head', 'Neck', [0, 69, -0.5], [0, 86, 0]],
      ['Jaw', 'Head', [0, 72.5, -1], [0, 68, 5]],
      ['Ear_L', 'Head', [3, 82, 0], [10, 96, 1]],
      ['Ear_R', 'Head', [-3, 82, 0], [-7, 88, 0]],
      ['Shoulder_L', 'Chest', [3, 63, -1], [10, 62, -1]],
      ['UpperArm_L', 'Shoulder_L', [10, 62, -1], [21.4, 62, -1]],
      ['Forearm_L', 'UpperArm_L', [21.4, 62, -1], [33, 62, -1]],
      ['Hand_L', 'Forearm_L', [33, 62, -1], [45, 62, -1]],
      ['Shoulder_R', 'Chest', [-3, 63, -1], [-10, 62, -1]],
      ['UpperArm_R', 'Shoulder_R', [-10, 62, -1], [-21.4, 62, -1]],
      ['Forearm_R', 'UpperArm_R', [-21.4, 62, -1], [-33, 62, -1]],
      ['Hand_R', 'Forearm_R', [-33, 62, -1], [-45, 62, -1]],
      ['Thigh_L', 'Hips', [5, 42, -1], [5, 25, -1]],
      ['Shin_L', 'Thigh_L', [5, 25, -1], [5, 7, -1]],
      ['Foot_L', 'Shin_L', [5, 7, -1], [5, 0, 5]],
      ['Thigh_R', 'Hips', [-5, 42, -1], [-5, 25, -1]],
      ['Shin_R', 'Thigh_R', [-5, 25, -1], [-5, 7, -1]],
      ['Foot_R', 'Shin_R', [-5, 7, -1], [-5, 0, 5]],
    ],
    boneNames: { Hips: 'Hips', Spine: 'Belly', Chest: 'Chest', Neck: 'Neck', Head: 'Head', Jaw: 'Jaw', Ear_L: 'Left ear', Ear_R: 'Right ear', Shoulder_L: 'Left shoulder', Shoulder_R: 'Right shoulder', UpperArm_L: 'Left upper arm', UpperArm_R: 'Right upper arm', Forearm_L: 'Left forearm', Forearm_R: 'Right forearm', Hand_L: 'Left hand', Hand_R: 'Right hand', Thigh_L: 'Left thigh', Thigh_R: 'Right thigh', Shin_L: 'Left shin', Shin_R: 'Right shin', Foot_L: 'Left foot', Foot_R: 'Right foot' },
    chainStop: /^Hips$/, hipBone: /^Hips$/,
    hinges: [
      // the face of the suit head (and the front of the snout/jaw shell) swings up like a visor
      { name: 'Mask', bone: 'Head', material: 'acmat_2', mesh: 'Object_5', axis: 'x', open: -1.75, pivot: [0, 84.5, 1.0],
        select: c => c.y > 66.5 && c.y < 84.5 && c.z > 1.2 && Math.abs(c.x) < 7.2 },
      // the front of the suit torso opens like a door, hinged on his left side
      { name: 'Chest panel', bone: 'Chest', material: 'acmat_2', mesh: 'Object_5', axis: 'y', open: 1.9, pivot: [9.3, 56, 2.0],
        select: c => c.y > 47 && c.y < 66 && c.z > 1.5 && Math.abs(c.x) < 9.5 },
    ],
    mounts: {
      music: { bone: 'Chest', pos: [0, 55.5, 3.2], behind: 'Chest panel' },
      fuse: { bone: 'Hips', pos: [0, 43.5, 6.6] },
      screws: { bone: 'Head', pos: [5.6, 74.5, 2.2], rot: [0, 0, -Math.PI / 2], s: 0.6, behind: 'Mask' },
    },
    labels: { music: 'MUSIC BOX (inside chest)', fuse: 'FUSE (hip block)', screws: 'SPRINGLOCKS (cheek, behind mask)', screwItem: 'springlock screw' },
    roles: { head: 'Head', jaw: ['Jaw'], armL: 'UpperArm_L', armR: 'UpperArm_R', chest: 'Chest' },
  },
};

// ---- the rest use "normalized" body space: height 1, feet at y=0, centred, facing +z ----
// Simple skeleton for models without one. p: fractions of height (x is to the model's left).
function humanoid(p) {
  const L = (n, s) => n + '_' + s, rig = [
    ['Hips', null, [0, p.hip, 0], [0, p.chest, 0]],
    ['Spine', 'Hips', [0, p.hip + 0.01, 0], [0, p.chest, 0]],
    ['Chest', 'Spine', [0, p.chest, 0], [0, p.neck, 0]],
    ['Neck', 'Chest', [0, p.neck, 0], [0, p.head, 0]],
    ['Head', 'Neck', [0, p.head, 0], [0, p.top, 0]],
    ['Jaw', 'Head', [0, p.jaw[0], 0], [0, p.jaw[0] - 0.04, p.jaw[1]]],
  ];
  if (p.ears) for (const [s, k] of [['L', 1], ['R', -1]]) rig.push([L('Ear', s), 'Head', [k * p.ears[0], p.ears[1], 0], [k * p.ears[2], p.ears[3], 0]]);
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const X = v => [k * v[0], v[1], v[2] || 0];
    rig.push([L('Shoulder', s), 'Chest', X([0.03, p.sh[1]]), X(p.sh)],
      [L('UpperArm', s), L('Shoulder', s), X(p.sh), X(p.el)],
      [L('Forearm', s), L('UpperArm', s), X(p.el), X(p.wr)],
      [L('Hand', s), L('Forearm', s), X(p.wr), X(p.tip)],
      [L('Thigh', s), 'Hips', X([p.legX, p.hip]), X([p.legX, p.knee])],
      [L('Shin', s), L('Thigh', s), X([p.legX, p.knee]), X([p.legX, p.ankle])],
      [L('Foot', s), L('Shin', s), X([p.legX, p.ankle]), X([p.legX, 0, 0.06])]);
  }
  return rig;
}
const staticRoles = { head: 'Head', jaw: ['Jaw'], armL: 'UpperArm_L', armR: 'UpperArm_R', chest: 'Chest' };
const skinRoles = {
  head: /^(bip_head|Head_Bn|Head_jnt)/, jaw: [/^(bip_jaw|Jaw_Bn|Jaw_jnt)/, /^bip_endojaw/],
  armL: /^(bip_upperarm_L|L_Arm_01|L_Shoulder_jnt)/, armR: /^(bip_upperarm_R|R_Arm_01|R_Shoulder_jnt)/, chest: /^(bip_spine_0|Spine1_jnt|Spine_Bn)/,
};
const bot = (key, title, url, height, o) => ({
  key, name: title.toUpperCase(), title, url, height, lift: 0.08, norm: true, armorWord: 'suit',
  roles: o.rig ? staticRoles : skinRoles, autoMounts: true, ...o,
  labels: {
    music: o.autoPanel && o.autoPanel.panel !== false ? 'MUSIC BOX (inside chest)' : 'MUSIC BOX (on chest)',
    fuse: 'FUSE (hip block)', screws: 'NECK SERVO (back of head)', screwItem: 'screw',
  },
});

Object.assign(DEFS, {
  freddy: bot('freddy', 'Freddy', './models/freddy.glb', 2.0, {
    endoTest: n => /Endo|Wire|^material$|material_13/.test(n), eyeTest: n => n === 'material_13',
    autoPanel: { band: [0.42, 0.6, 0.13] }, hipY: 0.42, headBack: 0.8 }),
  fredbear: bot('fredbear', 'Fredbear', './models/fredbear.glb', 2.0, {
    endoTest: n => /Endo/.test(n), eyeTest: n => /Blackeye/.test(n),
    autoPanel: { band: [0.42, 0.6, 0.13] }, hipY: 0.42, headBack: 0.8 }),
  golden_freddy: bot('golden_freddy', 'Withered Golden Freddy', './models/withered_golden_freddy.glb', 2.0, {
    endoTest: n => /Endo|Wire|^Dark$/.test(n), eyeTest: n => n === 'Dark_2',
    rig: humanoid({ hip: 0.42, chest: 0.55, neck: 0.66, head: 0.7, top: 1, jaw: [0.76, 0.1], sh: [0.15, 0.64], el: [0.18, 0.48], wr: [0.18, 0.34], tip: [0.17, 0.24], legX: 0.06, knee: 0.22, ankle: 0.06, ears: [0.06, 0.88, 0.12, 0.97] }),
    autoPanel: { band: [0.44, 0.63, 0.13] }, hipY: 0.42, headBack: 0.76 }),
  spring_bonnie: bot('spring_bonnie', 'Spring Bonnie', './models/spring_bonnie.glb', 2.3, {
    endoTest: n => /Endo|Piston|Pneumatic|Wire|BLACKPLASTIC|Material\.001|^material$|Yellow/.test(n), eyeTest: n => /^Eye|iris|Transparent_eye/.test(n),
    rig: humanoid({ hip: 0.44, chest: 0.56, neck: 0.72, head: 0.76, top: 0.9, jaw: [0.8, 0.06], sh: [0.13, 0.7], el: [0.28, 0.7], wr: [0.42, 0.7], tip: [0.51, 0.7], legX: 0.06, knee: 0.25, ankle: 0.06, ears: [0.04, 0.88, 0.07, 1.0] }),
    autoPanel: { band: [0.45, 0.66, 0.11] }, hipY: 0.44, headBack: 0.8 }),
  lefty: bot('lefty', 'Lefty', './models/lefty.glb', 2.0, {
    endoTest: n => /Endo|^material_1$/.test(n), eyeTest: n => /Pupil|^material$/.test(n),
    rig: humanoid({ hip: 0.38, chest: 0.52, neck: 0.68, head: 0.72, top: 0.96, jaw: [0.78, 0.1], sh: [0.13, 0.64], el: [0.17, 0.48], wr: [0.17, 0.36], tip: [0.17, 0.26], legX: 0.06, knee: 0.2, ankle: 0.05, ears: [0.08, 0.92, 0.1, 1.0] }),
    autoPanel: { band: [0.4, 0.64, 0.11] }, hipY: 0.39, headBack: 0.78 }),
  foxy: bot('foxy', 'Foxy', './models/foxy.glb', 2.1, {
    endoTest: n => /Endo|Wire/.test(n), eyeTest: n => /GEye/.test(n),
    autoPanel: { band: [0.46, 0.62, 0.1], panel: false }, hipY: 0.42, headBack: 0.8 }),
  toy_bonnie: bot('toy_bonnie', 'Toy Bonnie', './models/toy_bonnie.glb', 2.1, {
    endoTest: () => false, eyeTest: n => /Eye/.test(n),
    autoPanel: { band: [0.4, 0.56, 0.11] }, hipY: 0.4, headBack: 0.7 }),
  glamrock_freddy: bot('glamrock_freddy', 'Glamrock Freddy', './models/glamrock_freddy.glb', 2.4, {
    endoTest: n => /Endo|Interior/.test(n), eyeTest: n => /Eye/.test(n),
    autoPanel: { band: [0.46, 0.66, 0.15] }, hipY: 0.45, headBack: 0.8 }),
  burntrap: bot('burntrap', 'Burntrap', './models/burntrap.glb', 2.2, {
    endoTest: () => true, eyeTest: n => /eyes/.test(n),
    autoPanel: { band: [0.5, 0.66, 0.1], panel: false }, hipY: 0.45, headBack: 0.8 }),
});

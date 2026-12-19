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
    clips: { ok: 'Idle', bad: 'Haywire' },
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
    clips: null,
  },
};

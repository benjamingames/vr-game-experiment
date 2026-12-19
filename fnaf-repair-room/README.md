# FNAF Repair

A parts-and-service room where broken animatronics come in for repair. Runs in a desktop browser
and on the Meta Quest 3 (WebXR). No build step: plain ES modules plus three.js r170 in `lib/`.

The first animatronic is **Mangle** (`models/mangle.glb`).

## What you can do
- **Hand tool:** grab any part of the endoskeleton to pose it (CCD IK up to 3 bones), carry loose parts, open the music box lid, wind the crank.
- **Pull Apart tool:** yank off any piece (the GLB is split into ~400 rigid islands, each riding its bone). Bring a piece back near its glowing outline to snap it on.
- **Screwdriver:** hold on a loose screw to tighten it.
- Console buttons: POWER TEST, REMOVE ARMOR (pops all painted shell parts off to show the endo), REASSEMBLE, RESET POSE, TURN (turntable), NEW JOB.

## Repairs (Mangle)
1. Music box on her spine: open the lid, pull the broken comb, take a new one from the blue COMBS bin, close the lid, wind the crank.
2. Fuse block on her hip: pull the blown fuse, put in a new one from the orange FUSES bin.
3. Servo bracket on her endo head: tighten the three loose screws.
Then POWER TEST plays her Idle animation and the music box tune. Unfinished repairs make her go haywire.

Mangle's endoskeleton is already exposed, so she has no torso cover to open. Animatronics with a full
torso can get an opening chest panel when their model is added.

## Files
- `js/main.js`: renderer, desktop + VR input, grabbing, repairs, power test, UI
- `js/mangle.js`: GLB split into rigid pieces, per-bone merged rendering, armor detection, IK
- `js/modules.js`: music box, fuse block, servo bracket, combs and fuses
- `js/world.js`: the room (all textures are generated in code by `js/tex.js`)
- `js/audio.js`: all sounds synthesized with WebAudio

URL options: `?quality=low|high`.

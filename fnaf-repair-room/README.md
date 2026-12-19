# FNAF Repair

A parts-and-service room where broken animatronics come in for repair. Runs in a desktop browser
and on the Meta Quest 3 (WebXR). No build step: plain ES modules plus three.js r170 in `lib/`.

Animatronics: **Mangle** (`models/mangle.glb`) and **Springtrap** (`models/springtrap.glb`). Press NEXT BOT on the console to switch, or open the game with `?bot=mangle` / `?bot=springtrap`. New ones are added in `js/defs.js`.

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

## Repairs (Springtrap)
Springtrap's model has no skeleton, so `js/defs.js` gives him one (hips, spine, chest, neck, head, jaw, ears, arms, legs).
His suit head's face is cut out as a **mask** that swings up to show what's underneath, and the front of his suit torso
is cut out as a **chest panel** that opens like a door.
1. Music box inside his chest: open the chest panel, then same steps as Mangle.
2. Fuse block on his hip.
3. Springlocks on his cheek, behind the mask: open the mask and tighten the three screws.
He has no animations in the model, so his power test uses procedural motion (looking around, talking, lowering his arms; glitching when broken).

Mangle's endoskeleton is already exposed, so she has no torso cover to open.

## Files
- `js/main.js`: renderer, desktop + VR input, grabbing, repairs, power test, UI
- `js/animatronic.js`: GLB split into rigid pieces, per-bone merged rendering, auto-rig for static models, hinged parts, armor detection, IK
- `js/defs.js`: per-animatronic settings (size, rig, hinges, where the repair parts mount)
- `js/modules.js`: music box, fuse block, servo bracket, combs and fuses
- `js/world.js`: the room (all textures are generated in code by `js/tex.js`)
- `js/audio.js`: all sounds synthesized with WebAudio

URL options: `?quality=low|high`.

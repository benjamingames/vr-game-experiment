# Desk Poser

Six jointed action figures on a desk in an ordinary room. Pose every joint with a mouse, controllers or bare hands. Static ES modules, no build step.

| | Pose a joint | Pick up a whole figure | Other |
|---|---|---|---|
| **PC** | drag an arm, leg, head, jaw or mask | drag the hips to lift or throw it; Shift + drag slides it | drag empty space to look, scroll to zoom |
| **Controllers** | trigger | grip | left stick walks, right stick turns |
| **Hands** | pinch | make a fist round it | push the desk buttons with a fingertip |

- `js/figure.js`: loads a figure, keeps its joint limits, and turns the joints toward a pulled point.
- `js/room.js`: the room and desk buttons, all generated in code.
- `js/physics.js`: rigid bodies (Rapier). One hull per piece, real weight and balance; joints grip and hold the pose.
- `js/cat.js`: Lucy the tuxedo cat (original model): coat and fur shader, leg IK, and what she does. `KNOCK_CHANCE` is her chance of swatting the figures on each desk visit.
- `js/main.js`: mouse, controllers, hands, saving (this browser only).
- `figures/`: packed meshes (10 bytes a vertex, then 32-bit indices) and `figures.json` with the joints, exported from the printable designs. `solid.bin` holds a distance grid per piece, so joints stop where parts would push into each other. `lucy.*` is the cat's skinned mesh.
- Add `?test` to the address to get `window.__desk` for debugging.

## Credits

Five figures are edited from CC BY 4.0 models (cut into jointed parts, recolored and simplified):
"RynFox FNAF 1 Freddy Vlast" and "Shrek" by HarrisonHag1, "Nightmare Fredbear (FNaF HW)" by Captian Allen,
"Fnaf Ar - Springtrap" by 2021nostanislaw, and "two time" by amogusstrikesback2, all on Sketchfab. The license covers the meshes, not the characters.
Unofficial fan project. three.js is MIT licensed; Rapier is Apache 2.0 (`lib/rapier-LICENSE.txt`).

## Updates

The deploy workflow writes its run number into `BUILD` in `index.html`. Every script and data file is requested with that number, and an open page reloads itself when the site has a newer one (never during a VR session). Leave `BUILD = 0` in the repo.

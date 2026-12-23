# Desk Poser

Five jointed action figures on a desk in an ordinary room. Pose every joint with a mouse, controllers or bare hands. Static ES modules, no build step.

| | Pose a joint | Pick up a whole figure | Other |
|---|---|---|---|
| **PC** | drag an arm, leg, head, jaw or mask | drag the hips, or Shift + drag, to slide it | drag empty space to look, scroll to zoom |
| **Controllers** | trigger | grip | left stick walks, right stick turns |
| **Hands** | pinch | make a fist round it | push the desk buttons with a fingertip |

- `js/figure.js`: loads a figure, keeps its joint limits, and turns the joints toward a pulled point.
- `js/room.js`: the room and desk buttons, all generated in code.
- `js/main.js`: mouse, controllers, hands, dropping, saving (this browser only).
- `figures/`: packed meshes (10 bytes a vertex, then 32-bit indices) and `figures.json` with the joints, exported from the printable designs.
- Add `?test` to the address to get `window.__desk` for debugging.

## Credits

Four figures are edited from CC BY 4.0 models (cut into jointed parts, recolored and simplified):
"RynFox FNAF 1 Freddy Vlast" and "Shrek" by HarrisonHag1, "Nightmare Fredbear (FNaF HW)" by Captian Allen, and
"Fnaf Ar - Springtrap" by 2021nostanislaw, all on Sketchfab. The license covers the meshes, not the characters.
Unofficial fan project. three.js is MIT licensed.

# VR Game Experiments

WebXR games for the Meta Quest 3 (they also run in a desktop browser).
Each game lives in its own folder and is published together on GitHub Pages.

**Play:** https://benjamingames.github.io/vr-game-experiment/

| Game | Folder | Play |
|---|---|---|
| **VR Ball Room** (the original concept: throwing toys, RC car, toy stations, Monke Mode, and the cake maze) | [`vr-ball-game/`](vr-ball-game/) | [/vr-ball-game/](https://benjamingames.github.io/vr-game-experiment/vr-ball-game/) |
| **VR Ball Room: Procedural** (same game with no asset files: all textures, models, sky and lighting are generated in code) | [`vr-ball-room-procedural/`](vr-ball-room-procedural/) | [/vr-ball-room-procedural/](https://benjamingames.github.io/vr-game-experiment/vr-ball-room-procedural/) |
| **A Game About Digging a Hole** (single-file game: layered rock strata, instanced grass, spoil heap, spatial audio, Dig Log board, volume and graphics settings) | [`diggingahole/`](diggingahole/) | [/diggingahole/](https://benjamingames.github.io/vr-game-experiment/diggingahole/) |
| **Animatronic Repair Shop** (collect broken animatronic parts from the pizzeria stage, rebuild them in your garage; no build step) | [`fnaf-repair/`](fnaf-repair/) | [/fnaf-repair/](https://benjamingames.github.io/vr-game-experiment/fnaf-repair/) |
| **FNAF Repair** (Parts & Service room: 11 animatronics to pose and pull apart, remove armor, open chest panels and Springtrap's mask, fix music boxes, fuses and screws; desktop and VR; no build step) | [`fnaf-repair-room/`](fnaf-repair-room/) | [/fnaf-repair-room/](https://benjamingames.github.io/vr-game-experiment/fnaf-repair-room/) |
| **Boss Arena** (circular metal stage, fence and gates, smiley-ball crowd, Minecraft player vs Springtrap and the Demogorgon; no build step) | [`boss-arena/`](boss-arena/) | [/boss-arena/](https://benjamingames.github.io/vr-game-experiment/boss-arena/) |
| **FNAF Morphs** (VR only: wear Spring Bonnie / Springtrap in the FNAF 1 pizzeria, ≡ menu to pick morphs, springlock failure after 1:30; no build step) | [`fnaf-morphs/`](fnaf-morphs/) | [/fnaf-morphs/](https://benjamingames.github.io/vr-game-experiment/fnaf-morphs/) |
| **Sphere Tag** (Gorilla-style locomotion; stump forest, tiny metal-house town with the Gorilla Store, zipline canyon; Be the Monster mode with gore in Backrooms, Caves and Haunted House maps; wardrobe with RGB sliders and random faces; infinite test coins; no build step) | [`sphere-tag/`](sphere-tag/) | [/sphere-tag/](https://benjamingames.github.io/vr-game-experiment/sphere-tag/) |
| **Desk Poser** (five jointed action figures to pose on a desk; hand tracking, controllers or mouse; no build step) | [`desk-poser/`](desk-poser/) | [/desk-poser/](https://benjamingames.github.io/vr-game-experiment/desk-poser/) |
| **Orb Blaster** (Unity 6.6 + WebXR Export: shoot floating orbs against a 60 s timer, desktop and VR. Committed as a prebuilt WebGL build because GitHub Actions cannot build Unity; the Unity project lives in `C:\projects\unity\OrbBlaster` on the dev PC) | [`orb-blaster/`](orb-blaster/) | [/orb-blaster/](https://benjamingames.github.io/vr-game-experiment/orb-blaster/) |

## How publishing works

Every push to `main` runs `.github/workflows/deploy-pages.yml`, which builds
`vr-ball-game/` and `vr-ball-room-procedural/`, copies `diggingahole/`, `fnaf-repair/`, `fnaf-repair-room/`, `boss-arena/`, `fnaf-morphs/`, `sphere-tag/` and `desk-poser/` as-is, adds the landing page (`index.html`),
and publishes everything as one Pages site.

## Helper scripts

`tools/` has scripts for the procedural game: `build.sh`, `serve.sh`, `shot.sh`, `views.sh`, `dump.sh`. See `vr-ball-room-procedural/PROCEDURAL_GUIDE.md`.

## Adding another game

1. Make a new folder at the repo root (a single `index.html` works).
2. Add a copy step for it in the workflow's "Assemble site" step.
3. Add a card for it in the root `index.html` and a row in this table.

### Credits
Sphere Tag uses two CC BY 4.0 models from Sketchfab: "Gilla (gilla vr)" by axo1829 and "robot (be the monster) gilla VR" by KaijuGamerPro.

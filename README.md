# MONSOON 2099: CHOW KIT

An endless survival game on a fictional stretch of Jalan Tuanku Abdul Rahman in Kuala Lumpur. The street, vehicles, hantu, and first-person props are original procedural meshes. Web Audio mixes synthesized effects with optional local score and radio clips.

## Run

Use Node 22.12 or newer and a WebGL 2 browser. A GPU with hardware acceleration is recommended. Run `npm ci` and `npm run dev` to play locally.

- `npm test` checks the counter window, rescue timing, lifelines, and audio queue.
- `npm run verify` checks the asset set, validates every GLB, loads it with Three.js, checks the bounds and hantu joints, and enforces the 10 MB model budget.
- `npm run build` type-checks the source and produces a static Vite site in `dist/`.
- `npm run preview` serves the production output locally.

The Vercel configuration builds from the repository root. All generated assets are included. Deployment requires only the Node build.

## Play

Survive each wave. Walk over cyan ammo packs and orange Teh Tarik medkits to replenish supplies. Chaining kills within 3.25 seconds builds a streak. Clear a wave for health, ammunition, and a short break. Personal records and settings stay in the current browser.

When a hantu winds up, the red arc points toward it. Dodge as the arc turns gold to call down Kilat. The strike chains through nearby hantu and refunds the stamina spent on that dodge.

Each wave opens a rescue window of up to 18 seconds. Reach the gold SOS ring and stay inside for 1.65 seconds while defending yourself. The winch lifts the survivor, lightning hits the street, and you bank one automatic revive at 35 HP. Lifelines carry between waves and cap at one.

| Action | Input |
|---|---|
| Move and sprint | W A S D and Shift |
| Dodge in movement direction or backstep | Q |
| Toggle shoulder / first-person view | V |
| Aim and fire | Mouse and left click, or hold Space |
| Switch weapon | 1 for pulse rifle, 2 for shotgun, 3 for incendiary flare, or scroll |
| Reload | R |
| Flashlight | F |
| Pause | Escape or P |

If the browser denies pointer lock, click at the target and drag with the right mouse button to look around. The left and right arrow keys also turn the camera. On touchscreens, drag the left stick to move and push past the dashed ring to sprint. Drag the scene to aim or hold and drag fire to aim while shooting. The gold tick on the stamina bar marks the 28% cost of a dodge.

High quality uses a live reflection each frame and extra wet-surface highlights. Performance mode reduces the rendering resolution, distant detail, rain density, and mirror refresh rate. It is selected automatically for touch devices and recognized software renderers unless a saved preference overrides it.

## Rebuild artwork

- Run `npm run models` with Blender on PATH to regenerate `public/models/` from `tools/city.py`. The exporter was tested with Blender 3.0.1, its glTF add-on, and NumPy.
- Run `python tools/textures.py` with Pillow, NumPy, and SciPy for the seeded storm, pavement, and ink textures.
- During development, open `/tools/cover.html` in a 2400 × 1420 viewport at 1× pixel density. After the tab reads “Rendered”, capture the canvas to PNG and run `python tools/grade.py capture.png` to create the menu backdrop. The live menu adds rain, lightning, embers, and typography over the graded render.

The playable scene uses instanced geometry, a shared pathfinding field, animated joint transforms, and a mirrored camera for the flood water. There are no external asset requests during play.

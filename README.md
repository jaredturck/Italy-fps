# Italy FPS

An Italian first-person game environment built in Blender and displayed with React, Tailwind CSS and Three.js. The working title lives in `src/data/site.js`.

## Run the website

Use Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Click the game canvas to capture the mouse.

- **W / A / S / D** or **arrow keys** move the player.
- **Hold Shift** to walk at half speed.
- **Mouse** turns the camera.
- **Left click** fires one shot after the game has focus. Hold it for continuous rifle fire. The first click captures the mouse.
- **Q** switches between the AK-47 and AWP.
- **G** equips or stows smoke. While equipped, **left click** makes a short throw and **right click** makes a long throw. Aim with the mouse to change the arc. Each click throws one prop.
- **R** reloads. An empty magazine reloads automatically when a fuller one is available.
- **Right mouse** aims with the AK-47 while held. With the AWP, each click cycles through unscoped, 2.5× and 10× views.
- **Space** jumps when grounded.
- **Esc** pauses the game and opens settings. Adjust mouse sensitivity or reset it to the default, then use **Resume game** to return to play. The setting is saved in local storage. If pointer capture is unavailable, drag to look.

The player collides with buildings, walls, the fountain, planters, trees and benches. The physics simulation handles gravity, landing, wall sliding and map boundaries. The Map and Architecture pages show the plan and Blender renders.

Smoke props bounce and roll on the map before releasing a growing cloud. The cloud obscures the view and NPC sight lines while remaining walkable. It fades after 16 seconds. Smoke is currently available for repeated practice throws. Throw speeds, timing and cloud size are configured in `src/game/smokeSimulation.js`.

Run the tests with `npm test`.

Rifle shots follow a stylized 30-shot camera pattern with small randomized spread. Mouse movement can offset the pattern, and the view recovers after a short pause. Pattern and cadence settings live in `src/game/sprayMotion.js` and `src/game/fireControl.js`. The sniper remains single-shot. Each shot produces a brief flash and a damped view kick. Shots leave persistent marks on near-vertical surfaces along the center of the view. The game uses immediate ray checks for marks and NPC hits. It does not simulate projectile travel.

The rifle starts with 30 loaded rounds and 60 in reserve. The sniper starts with 5 loaded rounds and 15 in reserve. The HUD shows loaded and reserve rounds. Reloading retains partly used magazines and selects the fullest available one. Switching weapons cancels an in-progress reload without changing its ammunition.

For a production build and local preview, run `npm run build` and `npm run preview`. Configure production hosting to serve `index.html` for `/map` and `/architecture`.

## NPC navigation and health

Ridge, Dune and Slate spawn at random walkable positions and repeatedly choose new patrol destinations. A* routes use the baked triangular surface in `src/data/navmesh.json`. Its off-surface jump links have clearance checks against the map collision layout. Rebuild it after changing the layout with

```sh
npm run build:navmesh
```

NPCs take location-based game damage and respawn after eight seconds. The player HUD displays health out of 100. NPCs patrol, react to a visible player, engage with variable game accuracy, and search briefly after losing sight of the player. Stationary players become easier to hit over time. Encounter tuning lives in `src/game/npcBehavior.js`.

The AWP deals 100 game damage to the head or body and 80 to the legs or feet. The AK-47 deals 100 to the head, 34 to the body and 20 to the legs or feet.

## Character models

The Player, Ridge, Dune and Slate are original rigged humanoid models. The player is integrated into the first-person view, with animated arms, a walking leg cycle visible when looking down, and spring-based jump and landing motion. Ridge, Dune and Slate appear as roaming NPCs in the map.

- Editable studio scene — `assets/blender/characters.blend`
- Runtime models — `public/models/characters/`
- Studio lineup — `public/architecture/character-lineup.webp`, also shown on the Architecture page
- Procedural source — `tools/build_characters.py`

Each GLB includes a named humanoid skeleton, skinned exterior parts and an embedded camouflage texture. The rigs share joint names for future NPC animation. To rebuild the models and render the lineup, run

```sh
CHARACTER_PREVIEW=1 blender -b -t 6 --python-exit-code 1 --python tools/build_characters.py
python3 tools/prepare_web_assets.py
```

The second command requires Pillow. Without `CHARACTER_PREVIEW=1`, Blender exports the models and saves the scene without rendering.

## Blender environment

- Editable scene — `assets/blender/italian-quarter.blend`
- Browser export — `public/models/italian-quarter.glb`
- Procedural source — `tools/build_map.py`
- Navigation layout — `src/data/map-layout.json`, generated with the scene
- Published gallery images — `public/architecture/` (WebP)

The map follows the footprints in the original `map1.tiff` plan. Building heights, materials and architectural details are interpretations of the plan. Buildings are exterior shells with decorative doors and windows. Interiors are not modeled.

The scene includes paved streets, six buildings, tiled roofs, façades, shutters, balconies, courtyard walls, a fountain, four trees, benches and lanterns. The .blend file has named collections and presentation cameras. The GLB omits cameras and lights.

## Rebuild the map

The repository excludes large Blender files, GLB exports, original references and full-resolution PNG renders. The website includes smaller WebP previews. On a fresh clone, generate the Blender scene and browser model before running the game. With Blender installed and available as `blender`, run from the project root

```sh
MAP_RENDER=1 blender -b -t 6 --python-exit-code 1 --python tools/build_map.py
blender -b assets/blender/italian-quarter.blend -t 6 --python-exit-code 1 --python tools/render_assets.py
```

The first command replaces the generated .blend, GLB and navigation layout. `MAP_RENDER=1` also renders the aerial and courtyard views. The second command renders individual gallery subjects without changing the saved .blend file. Changes to the plan coordinates in the script require a rebuild. Manual edits to the .blend file can be exported from Blender directly, but navigation footprints must also be kept in sync.

To update the published WebP previews after rendering, install Pillow in your Python environment and run `python3 tools/prepare_web_assets.py`. The conversion preserves the original files.

## Add gallery renders

Place project-owned WebP renders in `public/architecture/` and add an entry to `src/data/architecture.js` with a title, image path, alt text and description.

Only project-owned artwork is published. The local `images/` directory is blocked from Vite's file server and is excluded from production output.

## Vesper 72 game prop

The Vesper 72 is an original, stylized AK-inspired exterior prop. It is a static visual asset with no functional internals or animation rig.

- Editable Blender scene — `assets/blender/vesper-72.blend`
- Static game export — `public/models/vesper-72.glb`
- Studio preview — `public/architecture/vesper-72-studio.webp`
- Procedural source — `tools/build_fps_prop.py`

The Blender scene keeps the exterior pieces and studio setup editable. The GLB contains separate exterior and magazine visuals with no studio objects. The game displays the prop on the right side of the first-person view with subtle movement-driven bobbing. Holding the right mouse button smoothly centers the open rear notch and front marker. The prop is rendered separately from the world to avoid clipping against nearby surfaces.

Rebuild the scene and export from the project root with

```sh
PROP_RENDER=1 blender -b -t 6 --python-exit-code 1 --python tools/build_fps_prop.py
python3 tools/prepare_web_assets.py
```

The second command requires Pillow and converts the studio PNG to WebP. Blender files and most GLB exports follow the repository's existing ignore rules. The runtime Vesper 72 GLB is included in version control.

## Alpine 90 scoped game prop

The AWP-inspired Alpine 90 is an original, static exterior model with a separate first-person scope overlay. The overlay displays magnification and vertical field of view. The 2.5× and 10× levels are tuned for the courtyard and surrounding streets. Switching weapons resets the scope to its unscoped state.

- Editable Blender scene — `assets/blender/alpine-90.blend`
- Runtime model — `public/models/alpine-90.glb`
- Studio preview — `public/architecture/alpine-90-studio.webp`
- Procedural source — `tools/build_scoped_prop.py`

Rebuild the model and preview with

```sh
PROP_RENDER=1 blender -b -t 6 --python-exit-code 1 --python tools/build_scoped_prop.py
python3 tools/prepare_web_assets.py
```

## Sky and atmosphere

The scene uses a procedural Mediterranean sky with cloud layers, a sun glow and two rings of distant hills. Its source is `src/game/mediterraneanSky.js`. No external panorama is required.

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
- **Mouse** turns the camera.
- **Space** jumps when grounded.
- **Esc** releases the mouse. If pointer capture is unavailable, drag to look.

The player collides with buildings, walls, the fountain, planters, trees and benches. The physics simulation handles gravity, landing, wall sliding and map boundaries. The Map and Architecture pages show the plan and Blender renders.

Run the physics tests with `npm test`.

For a production build and local preview, run `npm run build` and `npm run preview`. Configure production hosting to serve `index.html` for `/map` and `/architecture`.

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

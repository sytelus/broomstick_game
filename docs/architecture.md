# Architecture and validation

The application is a client-side ES-module game. Vite handles development and bundling; Three.js handles WebGL rendering. It needs no application server, database, account, or API key after the static files have been built.

## Module map

| File | Responsibility |
| --- | --- |
| `src/main.js` | Flight state, input, camera, chapter transitions, collection, dialogs, and the animation loop. |
| `src/campaign.js` | Stable chapter IDs, metadata, lengths, routes, charm placements, progress and swept collision checks. |
| `src/flight-path.js` | Chapter-specific follow-camera composition. |
| `src/progress.js` | Versioned browser-save serialization and validation. |
| `src/world-resources.js` | Eviction and GPU-resource cleanup for the two-world scenery cache. |
| `src/rendering.js` | Quality presets and the render pipeline: shadows, subtle bloom, and output color conversion. |
| `src/atmosphere.js` | Daylight environment, sky, chapter lighting, fog, and atmospheric motion. |
| `src/meadow.js` | Countryside composition, terrain surfaces, cottages, fences, flowers, and animated props. |
| `src/vegetation.js` | Reusable texture loading, seeded generation, vegetation geometry, spatial batching, and wind behavior. |
| `src/rider.js` | Articulated courier, bag, bow, cat, broom, GPU cloth deformation, and spring-based motion. |
| `src/chapters.js` | Railway, coast, city/race variants, obstacles and stable-key factory. |
| `src/highlands.js`, `src/homecoming.js` | Flower hills, reusable rural vegetation, moonlit villages and the final cottage landing. |
| `src/storm.js` | Wave-matched storm sea, rain, cloud ceiling, lightning and mild wind. |
| `src/pasture.js` | Grazing cattle and simple animal motion in the opening meadow. |
| `src/airliner.js` | Passing passenger jet and contrails above the cloud ocean. |
| `src/city-fireworks.js` | Instanced airborne fireworks for city and circuit. |
| `src/forest.js` | Continuous spline trees/roots, real undergrowth, moss, and luminous insects. |
| `src/clouds.js` | Bounded 3D density field, raymarched cloud lighting, and sampling quality. |
| `src/wet-road.js` | Bounded-resolution planar street reflections with an asphalt finish and Low-quality fallback. |
| `index.html`, `src/style.css` | Accessible controls, dialogs, and responsive layout. |
| `public/assets/` | Checked-in textures, generated cutouts, daylight HDR, and their source manifest. |
| `public/fonts/` | Local font files and SIL Open Font License notices. |

The source reference video and intermediate captures are not runtime dependencies. Local `artifacts/`, `dist/`, and `node_modules/` are ignored by Git.

## Scene contracts

Environment constructors return a Three.js `group` and an `update(time, dt, playerPosition)` method; implementations may ignore unused arguments. Treat the passed player vector as read-only. They can also expose legacy spherical `colliders`, static `obstacles`, dynamic `getObstacles()`, `groundHeight(x, z)`, `wind(time, playerPosition)`, and `setQuality(quality)`. Box obstacles use `{min:{x,y,z},max:{x,y,z}}` or flat `minX/maxX/...` fields. Swept collision checks prevent tunneling through thin objects during boost. The controller caches chapters and swaps their groups into the scene. Keep the route along negative Z, with the initial position near Z=85, when extending an existing chapter.

`createRider()` returns `{ group, update }`. The controller moves and banks the outer group. Rider updates accept absolute time plus `bank`, `pitch`, and `speed`; optional `acceleration` and `lift` provide more direct motion cues. The model already has a seated forward lean. Its internal pivots keep the hands near the handle while the torso, head, bag, cloth, and feet respond independently. Springs reset on time rewinds or long gaps.

Vegetation uses repeated geometry and spatial batches so invisible sections can be culled. Preserve seeded placement when tuning scenery: stable layouts make visual comparisons useful. Keep fine repeated geometry in instances or merged batches rather than introducing one draw call per leaf, petal, or roof tile.

The cloud module generates its broad density and detail textures locally and raymarches one bounded box. Quality changes the sample count without rebuilding density. The optional airliner follows chapter progress and provides moving collision bounds; the storm reuses the density volume with `aircraft:false`. Software rendering caps the sample count; `render=full` in a review URL exercises the uncapped pipeline. The railway uses its own elapsed-time origin, initialized beside the rider and reset when a chapter restart moves the rider back to the start. The circuit portal uses player progress for its late reveal. City and race have independent local animation clocks. Atmosphere uses stable chapter IDs, with a genuinely overcast storm preset that disables the sunny HDR background. Reduced-motion system preferences disable storm lightning.

The cache retains only the current and previous world. Eviction calls the chapter's custom disposal hook, releases each instanced mesh's transform/color buffers, then disposes unused geometries, materials and textures (including shader-uniform textures). Resources shared with the retained world are protected. Do not clear the whole renderer or dispose resources still used by another retained scene.

Chapter configuration, route lengths and charm counts live in `campaign.js`; UI counters and captures derive from them. Do not reintroduce hard-coded six-chapter assumptions. Reference URLs accept stable names, e.g. `?review=1&chapter=storm`. Numeric review indexes now follow the ten-chapter order; the old v3 screenshot metadata records the historical six-chapter order.

Save writes are throttled to five seconds plus meaningful events. `progress.js` validates IDs and clamps coordinates. Saved progress is optional; storage failures do not stop the flight. Fades use a generation token so home/restart/map input cancels an obsolete pending transition. Manual arrival at the portal and landing circle requires alignment; cinematic mode can finish without earning delivery stamps.

## Rendering and asset changes

Quality settings trade pixel density and expensive effects, rather than changing game rules. Test a rendering change in High and Low; some problems only appear with shadows or the postprocessing pipeline enabled. Keep color conversion in the intended output pass so HDR lighting and ordinary color textures are not converted twice.

Hardware renderers use the compositor for High and Balanced, with a multisampled target and restrained bloom. Low uses the direct renderer. Detected software renderers also use direct rendering at every preset and cap shadow maps at 768 pixels to avoid expensive offscreen multisampling. Direct rendering retains the renderer's tone mapping and output color space. This compatibility path preserves scene geometry but changes effects and shadow fidelity.

The city road adds one mirrored scene pass at 768px in native High or 512px in Balanced/software rendering. Its material softens and darkens the reflection into wet asphalt. Sky and moon are excluded from that pass; recursion and extra shadow-map rendering are disabled. Low keeps the non-reflective road.

Color textures use sRGB; normal and roughness maps use linear data. Vegetation cutouts need a valid alpha channel and carefully chosen alpha testing. Oversized transparent cards can be expensive even when the triangle count is small. Add or replace files in `public/assets/` and update `sources.json` at the same time.

The current static URLs assume deployment at the origin root. For a future subdirectory deployment, change the asset URL strategy and Vite base together, then check a built preview under that prefix.

## Validation strategy

`npm test` runs four focused suites with a temporary local server:

- `tests/campaign.mjs`: reference-setting coverage, bounded routes, unique charms, save corruption handling and swept collision.
- `tests/controls.mjs`: desktop and touch input, pause/resume, chapter selection, and dialog layout.
- `tests/transitions.mjs`: save-preserving map selection, fade cancellation, and portal alignment at the race exit.
- `tests/journey.mjs`: first charm, save/reload, duplicate prevention, final landing, honest partial-route results, and a fresh restart.

`tests/helpers.mjs` centralizes browser launch and error reporting. The default browser is the version installed by Playwright; `CHROMIUM_PATH` is an optional override. `tests/run.mjs` owns the Vite listener on 127.0.0.1:4174 and shuts it down on completion or interruption. A busy port causes a clear failure rather than testing an unrelated app.

The functional tests use Low quality and replace WebGL draw methods with no-ops before the app starts. Scene construction, loaders, input handlers, timers, DOM behavior, and game state still execute. They do not exercise the bloom/output-pass shaders or validate rendered pixels and GPU speed. Keep this distinction explicit when reporting validation.

`npm run test:render` is an optional real-draw eviction/revisit smoke check. It owns port4176, renders coast/storm/meadow/city switches in Low quality, checks the two-world cache and browser errors, and closes its server/browser afterward. It creates no screenshots or video. It can be slow under software WebGL and is not part of routine CI.

For a visual change, use a real browser render separately:

1. Open the meadow in High quality and compare foliage silhouettes, light direction, path composition, and rider scale with the reference.
2. Start a flight, steer, rise, and boost. Check the rider's hand placement, spring response, dress, bow, and broom motion from more than one angle.
3. Visit each chapter and look for missing textures, bad transparency, incorrect lighting, or camera clipping.
4. Try Balanced and Low at a mobile-sized viewport; verify the interface remains reachable and the scene remains readable.
5. Run `npm run build` after the final source changes.

Capture only the images or short recordings needed to assess the change. Routine functional tests should remain small and should not generate video or large screenshot sets. A software renderer is useful for compatibility checks, but its speed is not representative of a hardware-accelerated browser.

The opt-in `npm run capture` command performs real draws at fixed poses and records camera/rendering metadata. It constructs only the requested chapter. See [Reference matching](fidelity.md) for repeatable URLs, pose overrides, and comparison landmarks.

## Scope for future work

All chapters now have richer geometry or rendering, but none is certified as an exact visual match. Authored animation, stronger environmental composition, and matched environment assets remain the next steps, especially for the coast and city. Full open-world navigation and triangle-accurate collision would be separate gameplay work; the present experience is a guided forward flight.

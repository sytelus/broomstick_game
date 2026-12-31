# Architecture and validation

The application is a client-side ES-module game. Vite handles development and bundling; Three.js handles WebGL rendering. It needs no application server, database, account, or API key after the static files have been built.

## Module map

| File | Responsibility |
| --- | --- |
| `src/main.js` | Flight state, input, camera, chapter transitions, collection, dialogs, and the animation loop. |
| `src/campaign.js` | Stable chapter IDs, metadata, lengths, routes, charm placements, progress and swept collision checks. |
| `src/flight-path.js` | Chapter-specific follow-camera composition. |
| `src/reference-motion.js`, `src/cinematic-playback.js` | Source-time timeline, cinematic pose/velocity sampling and deterministic review. |
| `src/flight-dynamics.js`, `src/actor-motion.js` | Frame-rate-independent manual response and source-timed encounters. |
| `src/rider-motion.js`, `src/flight-wake.js` | Deterministic skeletal/prop responses and a bounded water-skim slipstream. |
| `src/progress.js` | Versioned browser-save serialization and validation. |
| `src/world-resources.js` | Eviction and GPU-resource cleanup for the two-world scenery cache. |
| `src/rendering.js` | Quality presets, N8AO contact shading, SMAA, bloom, and one final output conversion. |
| `src/atmosphere.js` | Daylight environment, two-cascade SunLight, chapter lighting, sky, fog, and atmospheric motion. |
| `src/meadow.js` | Countryside composition, terrain surfaces, cottages, fences, flowers, and animated props. |
| `src/model-assets.js` | Local glTF/Meshopt/KTX2 loading, three tree detail levels, instancing, wind and safe async disposal. |
| `src/trail-surface.js` | Modeled wheel ruts, blended soil/turf materials and irregular water pockets. |
| `src/vegetation.js` | Reusable texture loading, seeded generation, vegetation geometry, spatial batching, and wind behavior. |
| `src/rider.js` | Skinned glTF courier, blended flight clips, small additive responses, and procedural broom/cat props. |
| `src/chapters.js` | Railway and stable-key environment factory. |
| `src/chapter-utils.js` | Shared instancing, geometry, seeded randomness and obstacle helpers. |
| `src/coast.js`, `src/coast-surfaces.js`, `src/coast-vessels.js` | Fractured cliff/village layout, sea shading, detailed liner and cargo ships. |
| `src/city.js` | City/race dispatch and preserved street-race environment. |
| `src/harbor-city.js`, `src/city-facades.js`, `src/harbor-water.js` | Waterfront skyline, facade atlases, marina and bounded planar water reflections. |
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
| `public/models/`, `public/codecs/` | Checked-in model detail levels, embedded materials, local Basis transcoder and licenses. |
| `src/vendor/n8ao/` | Pinned CC0 standalone AO pass, upstream provenance and documented adapter patch. |
| `public/fonts/` | Local font files and SIL Open Font License notices. |

The source reference video and intermediate captures are not runtime dependencies. Local `artifacts/`, `dist/`, and `node_modules/` are ignored by Git.

Frame submission pauses until critical model, texture and sky initialization has
finished. This prevents partially loaded dense scenery from filling a software
renderer queue before decoding can finish. Chapter changes retain the previous
frame while the next world's `ready` promise settles.

## Scene contracts

Motion updates receive **chapter-local seconds**, including on a cached world
revisit. The optional fourth argument to `update(time, dt, player, motion)` is
the cinematic sample, with absolute `sourceTime`, travel and animation effort.
Actors sample these directly rather than remember their first update time: that
first update may be a seek into the scene. Cinematic railway and race updates
do not keep first-frame epochs. Manual railway encounters alone anchor beside
the player on resume/recovery. The airliner uses a source-timed cinematic
encounter and retains progress-based behavior in manual play.

Cinematic poses and camera framing are absolute samples, with a short entry
blend on takeover. Camera/rider roll blends on handoff; the cloud revolution
compensates the rider about the actual view axis. Completion retains the final
framing. Chapter overflow time carries forward; loading, pauses and hidden tabs
do not advance the clock. Manual velocity and displacement use an exact
exponential response for held inputs, producing equal 30/60/120 Hz displacement.
Wind remains sampled at display rate. The 160 m altitude limit accommodates
manual takeover during the city's aerial approach without an altitude jump.

Environment constructors return a Three.js `group` and an `update(time, dt, playerPosition)` method; implementations may ignore unused arguments. Treat the passed player vector as read-only. They can also expose legacy spherical `colliders`, static `obstacles`, dynamic `getObstacles()`, `groundHeight(x, z)`, `wind(time, playerPosition)`, and `setQuality(quality)`. An optional `ready` promise must resolve only after model decoding, texture transcoding and scene attachment. Flight advancement and review captures wait for it. A generation token ignores readiness from previously selected chapters; the map remains usable while loading. Box obstacles use `{min:{x,y,z},max:{x,y,z}}` or flat `minX/maxX/...` fields. Swept collision checks prevent tunneling through thin objects during boost. The controller caches chapters and swaps their groups into the scene. Keep the route along negative Z, with the initial position near Z=85, when extending an existing chapter.

`createRider()` returns `{ group, ready, update, dispose }`. The controller moves
and banks the outer group. The local GLB contains a 29-bone deformation rig and
Hover/Cruise/Boost animation clips; loading and attachment complete before `ready`
resolves. Rider updates use absolute time and speed to sample/blend the flight
clips, with small additive head, bag and hem responses to bank/pitch. The baked
clips include hand IK; the runtime does not stack a second full-body animation on
them. Time rewinds and repeated paused frames must produce repeatable poses.
The outlined meshes share the source skeleton. Broom and cat remain separate
procedural props. [Editable character sources](../public/models/rider/README.md)
include the Blender file and build script; Blender is not needed to run the game.

Vegetation uses repeated geometry and spatial batches so invisible sections can be culled. Authored tree models cache compressed bytes only; each world owns its parsed GPU resources. Their three detail levels are selected per tree and grouped into spatial instance batches. Low skips the finest model level. Custom depth/distance materials use the same wind displacement as visible leaves, and the field disposal hook owns those materials. Preserve seeded placement when tuning scenery: stable layouts make visual comparisons useful. Keep fine repeated geometry in instances or merged batches rather than introducing one draw call per leaf, petal, or roof tile.

The cloud module generates its broad density and detail textures locally and raymarches one bounded box. Quality changes the sample count without rebuilding density. The optional airliner follows chapter progress and provides moving collision bounds; the storm reuses the density volume with `aircraft:false`. Software rendering caps the sample count; `render=full` in a review URL exercises the uncapped pipeline. The railway uses chapter-local time in manual play and a source-timed cinematic encounter. The circuit portal uses player progress for its late reveal. City and race receive the same chapter-local clock contract. Atmosphere uses stable chapter IDs, with a genuinely overcast storm preset that disables the sunny HDR background. Reduced-motion system preferences disable storm lightning.

The cache retains only the current and previous world. Eviction calls the chapter's custom disposal hook, releases each instanced mesh's transform/color buffers, then disposes unused geometries, materials and textures (including shader-uniform textures). Resources shared with the retained world are protected. Do not clear the whole renderer or dispose resources still used by another retained scene.

Chapter configuration, route lengths and charm counts live in `campaign.js`; UI counters and captures derive from them. Do not reintroduce hard-coded six-chapter assumptions. Reference URLs accept stable names, e.g. `?review=1&chapter=storm`. Numeric review indexes now follow the ten-chapter order; the old v3 screenshot metadata records the historical six-chapter order.

Save writes are throttled to five seconds plus meaningful events. `progress.js` validates IDs and clamps coordinates. Saved progress is optional; storage failures do not stop the flight. Fades use a generation token so home/restart/map input cancels an obsolete pending transition. Manual arrival at the portal and landing circle requires alignment; cinematic mode can finish without earning delivery stamps.

## Rendering and asset changes

Quality settings trade pixel density and expensive effects, rather than changing game rules. Test a rendering change in High and Low; some problems only appear with shadows or the postprocessing pipeline enabled. Keep color conversion in the intended output pass so HDR lighting and ordinary color textures are not converted twice.

High and Balanced use a half-float linear compositor: N8AO beauty/depth with half-resolution spatial AO, bloom, restrained color finish, SMAA and a single OutputPass. Temporal AO accumulation is disabled for animated foliage; AO is bypassed in the storm and cloud volumes. Native SunLight renders two shadow cascades at 2048px per cascade in High and 1024px in Balanced. The main camera refreshes shadows once per changed frame, while reflection/AO auxiliary passes reuse them. Low uses direct rendering without shadows or postprocessing. Detected software renderers use direct rendering and cap shadow maps at 768px unless `render=full` explicitly requests the full pipeline. Direct rendering retains tone mapping and output color space. This compatibility path preserves geometry but changes effects and shadow fidelity. See [the research and tradeoffs](rendering-research.md).

The race road adds one mirrored scene pass at 768px in native High or 512px in Balanced/software rendering. Its material softens and darkens the reflection into wet asphalt. Low keeps the non-reflective road. Harbor water has its own bounded reflection target (768/512/256px by quality) and breaks the reflected skyline into ripples. Sky and moon are excluded from reflection passes; recursion and extra shadow-map rendering are disabled. Each world releases its targets when evicted.

Color textures use sRGB; normal and roughness maps use linear data. Vegetation cutouts need a valid alpha channel and carefully chosen alpha testing. Oversized transparent cards can be expensive even when the triangle count is small. Add or replace files in `public/assets/` and update `sources.json` at the same time.

The current static URLs assume deployment at the origin root. For a future subdirectory deployment, change the asset URL strategy and Vite base together, then check a built preview under that prefix.

## Validation strategy

`npm test` runs focused pure and browser suites with a temporary local server:

- `tests/campaign.mjs`: reference-setting coverage, bounded routes, unique charms, save corruption handling and swept collision.
- `tests/controls.mjs`: desktop and touch input, pause/resume, chapter selection, and dialog layout.
- `tests/transitions.mjs`: save-preserving map selection, fade cancellation, and portal alignment at the race exit.
- `tests/journey.mjs`: first charm, save/reload, duplicate prevention, final landing, honest partial-route results, and a fresh restart.
- `tests/motion.mjs`, `tests/rider-motion.mjs`: source timing, monotonic travel, full roll, input integration, boarding and deterministic pose responses.
- `tests/motion-playback.mjs`: asset-ready seek/rewind checks for every chapter, actor/camera/rider repeatability and grip constraints.

`tests/helpers.mjs` centralizes browser launch and error reporting. The default browser is the version installed by Playwright; `CHROMIUM_PATH` is an optional override. `tests/run.mjs` owns the Vite listener on 127.0.0.1:4174 and shuts it down on completion or interruption. A busy port causes a clear failure rather than testing an unrelated app. Functional tests, still capture and render-revisit tools each use a separate Vite optimization cache so concurrent tooling cannot invalidate another server's dependency URLs.

The functional tests use Low quality and replace WebGL draw methods with no-ops before the app starts. Scene construction, loaders, input handlers, timers, DOM behavior, and game state still execute. They do not exercise the bloom/output-pass shaders or validate rendered pixels and GPU speed. Keep this distinction explicit when reporting validation.

`npm run test:render` is an optional real-draw eviction/revisit smoke check. It owns port4176, renders coast/storm/meadow/city switches in Low quality, checks the two-world cache and browser errors, and closes its server/browser afterward. It starts from a frozen review frame and submits one real frame after each chapter finishes loading; it does not replace GPU draw methods. It creates no screenshots or video. It can be slow under software WebGL and is not part of routine CI.

For a scoped scenery change, pass chapter names to limit the revisit sequence:
`npm run test:render -- city race coast city` checks the new harbor, preserved
race, and reconstruction of both worlds after eviction. The initial view is coast.

For a visual change, use a real browser render separately:

1. Open the meadow in High quality and compare foliage silhouettes, light direction, path composition, and rider scale with the reference.
2. Start a flight, steer, rise, and boost. Check the rider's hand placement, clip transitions, dress, bow, and broom motion from more than one angle.
3. Visit each chapter and look for missing textures, bad transparency, incorrect lighting, or camera clipping.
4. Try Balanced and Low at a mobile-sized viewport; verify the interface remains reachable and the scene remains readable.
5. Run `npm run build` after the final source changes.

Capture only the images or short recordings needed to assess the change. Routine functional tests should remain small and should not generate video or large screenshot sets. A software renderer is useful for compatibility checks, but its speed is not representative of a hardware-accelerated browser.

The opt-in `npm run capture` command performs real draws at fixed poses and records camera/rendering metadata. It constructs only the requested chapter. See [Reference matching](fidelity.md) for repeatable URLs, pose overrides, and comparison landmarks.

`npm run capture:reference` uses six coast/city checkpoints shared with the
camera module. `npm run compare:reference` lays the resulting renders beside
timestamped frames from a local reference video. It never downloads media or
extracts audio. See [the coast/city review](coast-city-review.md).

## Scope for future work

All chapters now have richer geometry or rendering, but none is certified as an exact visual match. Authored animation, stronger environmental composition, and matched environment assets remain the next steps, especially for the coast and city. Full open-world navigation and triangle-accurate collision would be separate gameplay work; the present experience is a guided forward flight.

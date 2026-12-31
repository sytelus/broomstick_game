# Magic Delivery · broomstick_game

A playable Three.js broom-flight game inspired by [this cinematic reference](https://x.com/askklaus/status/2138261673022804210). Fly through ten environments, collect wind charms, or watch the journey in cinematic mode.

The complete route now includes the flower highlands, ocean storm, a separate street race, and a moonlit homecoming. Follow waypoint hints, collect 40 charms, fly through the portal, and land at the cottage. Progress saves locally; **Continue** resumes your flight. Locally hosted glTF woodland, cascaded sunlight shadows, contact shading, volumetric clouds, wet-road reflections, and a skinned animated courier bring the environments to life. This is an independent reconstruction; exact visual parity has not been achieved.

![The meadow, with dense vegetation, a cottage, a windmill, and the broom rider](docs/images/graphics/meadow.jpg)

## Clone and run

Use **Node.js 22.12 or newer** and npm. The `.nvmrc` selects Node 22 for people using nvm.

```sh
git clone https://github.com/sytelus/broomstick_game.git
cd broomstick_game
npm ci
npm run dev
```

Open **http://localhost:3000** in a browser with WebGL2 enabled. All runtime models, texture decoders, textures, vegetation cutouts, the daylight environment, and fonts are committed to this repository. A regular Git clone includes them; Git LFS and the reference video are not required.

Choose **High** for the most detail, **Balanced** for a lighter rendering load, or **Low** for compatibility. The quality selector remembers your choice on that browser. You can also open `http://localhost:3000/?quality=high` to select a preset explicitly.

Hardware acceleration is recommended. Balanced automatically uses lower-resolution shadows and skips postprocessing on detected software renderers. **High now always enables the full shading path**, even on those machines, with at least 1.25× internal resolution, contact shading and SMAA. This can be slow without a GPU; software-rendered captures are not a hardware frame-rate measurement.

The rural tree models add about 21 MB to the initial meadow asset load. Quality
presets reduce drawing and effects, rather than downloading different asset packs.

## Controls

**Watch the journey** runs a reference-timed, three-minute sequence: opening
cat boarding, changing flight pace, cliff dive, full cloud roll and final stop.
Press **C** to take control or resume the cinematic path. Manual flight retains
its roughly six-minute cruise pace and collection objectives.

| Input | Action |
| --- | --- |
| W / S or ↑ / ↓ | Rise / dive |
| A / D or ← / → | Steer |
| Shift | Hold to boost |
| C | Toggle cinematic autopilot |
| P / Escape | Pause / resume |
| R | Restart the current chapter |
| H | Hide / show the interface and charms |
| M | Toggle ambient wind |

Touch screens have a drag joystick and a hold-to-boost button. Collect 40 wind charms across ten chapters. At the circuit exit, line up with the golden portal around 14m; at the final cottage, center the broom over the lit circle and descend below 6m. The journey map opens any chapter directly. Restarting a chapter preserves previously collected charms; starting a new adventure resets the score. Cinematic mode follows every chapter automatically without earning charms or route stamps. Bumps return you to a nearby checkpoint. A full journey takes roughly six minutes at cruise speed.

## Build and test

```sh
npm run build
npm run preview
```

The production bundle is written to `dist/`. Preview it at **http://localhost:4173**. Serve `dist/` over HTTP at the site root; opening `dist/index.html` directly from the filesystem is not supported. Hosting under a URL subdirectory needs a separate base-path adjustment.

Install the test browser once, then run the functional suite:

```sh
npx playwright install chromium
npm test
```

`npm test` starts its own Vite server on **127.0.0.1:4174**, runs the focused suites sequentially, and closes the server afterward. Port 4174 must be free. On Linux, Playwright may also require system browser dependencies; its installation error identifies the needed setup. An existing Chromium can be selected with the optional `CHROMIUM_PATH` environment variable.

The checks cover campaign routes, save validation, swept collision, keyboard/touch controls, all ten chapters, pause, collection, save/reload, and the final landing. They bypass GPU draw calls to keep functional testing inexpensive; they do **not** certify image quality or frame rate. Real-render review is separate: `npm run capture` saves fixed scene views, and optional `npm run test:render` checks rendering across scenery eviction and revisits. Tests write small JSON reports to the ignored `artifacts/` directory and do not record screenshots or video. CI runs dependency installation, the fast campaign/motion/rider checks, and the production build without downloading browsers.

## Project guide

- [Graphics detail pass](docs/graphics-detail-pass.md): reviewed asset changes, quality-setting fix, screenshots and remaining visual gaps.
- [Motion audit](docs/motion-reference-audit.md): observed movement in all ten settings and timestamp uncertainty.
- [Motion pass results](docs/motion-results.md): verified changes, representative renders and remaining work.
- [Motion timeline](docs/motion-timeline.md) and [rider motion](docs/rider-motion.md): cameras, timing, poses and limitations.
- [Motion comparison](docs/motion-review.md): small real-render sequences and a synchronized local reference viewer.

- [Environment coverage and gameplay](docs/environments.md): every visible setting, reference timestamps, route rules, saving, and completion.
- [Architecture and validation](docs/architecture.md): module responsibilities, extension points, and visual-review steps.
- [Rendered screenshots](docs/visual-review.md): checked-in chapter views, capture conditions, and remaining visual gaps.
- [Coast and city comparison](docs/coast-city-review.md): timestamped targets, final captures and the local side-by-side viewer.
- [Camera reference](docs/camera-reference.md): dive/harbor shots, continuous routes and reduced-motion behavior.
- [Rendering research](docs/rendering-research.md): current engine comparison, implemented techniques, and deferred tradeoffs.
- [Reference provenance](docs/reference-provenance.md): what is verified about the clip and current character tooling.
- [Reference matching](docs/fidelity.md): comparison landmarks and the opt-in real-render capture tool.
- [Editable rider](public/models/rider/README.md): Blender source, reproducible export, and flight animation clips.
- [Assets and provenance](docs/assets.md): included files, source licenses, and replacement guidance.
- [Asset manifest](public/assets/sources.json): individual sources for the checked-in images and HDR environment.

## Current limits

The original source code, models, textures, and animation clips were not available. All settings visible in the supplied video are represented, but architecture, terrain, the character, and motion remain reconstructions. Authored CC0 tree models replace the rural canopy approximations, but they are not the original trees. Manual chapters use fades; cinematic chapters switch at observed source intervals, excluding asset-loading time. The source's continuous environmental transitions are still missing. Collision uses coarse bounds rather than exact mesh surfaces, and the original soundtrack is not included; ambient wind and pickup effects are synthesized locally.

Coast and harbor have dedicated scenes, detailed architecture and vessels, water shading, and reference-directed cameras. Motion now includes deterministic timing, stronger flight poses, hand-grip constraints and coordinated encounters. Exact parity still needs authored dismount/standing/wave, racing-driver and airplane contact animations, articulated cat paws, and matching street/glass-tower geometry. Increasing mesh counts alone will not reproduce the reference. Hardware frame-rate validation remains separate from software-rendered visual checks.

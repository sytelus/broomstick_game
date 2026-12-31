# Magic Delivery · broomstick_game

A playable Three.js broom-flight game inspired by [this cinematic reference](https://x.com/askklaus/status/2138261673022804210). Fly through six environments, collect wind charms, or watch the journey in cinematic mode.

The latest visual pass concentrates on the meadow and forest, dense vegetation, daylight lighting, and an articulated rider. The other chapters remain simpler. This is an independent reconstruction, with the fidelity limits described below.

![The meadow, with dense vegetation, a cottage, a windmill, and the broom rider](docs/images/meadow-v2.jpg)

## Clone and run

Use **Node.js 22.12 or newer** and npm. The `.nvmrc` selects Node 22 for people using nvm.

```sh
git clone https://github.com/sytelus/broomstick_game.git
cd broomstick_game
npm ci
npm run dev
```

Open **http://localhost:3000** in a browser with WebGL2 enabled. All runtime textures, generated vegetation cutouts, the daylight environment, and fonts are committed to this repository. A regular Git clone includes them; Git LFS and the reference video are not required.

Choose **High** for the most detail, **Balanced** for a lighter rendering load, or **Low** for compatibility. The quality selector remembers your choice on that browser. You can also open `http://localhost:3000/?quality=high` to select a preset explicitly.

Hardware acceleration is recommended. Detected software renderers keep the detailed scene but use lower-resolution shadows and skip postprocessing; their frame rate is not representative of a GPU-equipped machine.

## Controls

| Input | Action |
| --- | --- |
| W / S or ↑ / ↓ | Rise / dive |
| A / D or ← / → | Steer |
| Shift | Hold to boost |
| C | Toggle cinematic autopilot |
| P / Escape | Pause / resume |
| R | Restart the current chapter |
| H | Hide / show the interface |
| M | Toggle ambient wind |

Touch screens have a drag joystick and a hold-to-boost button. Collect 24 wind charms across the six chapters. The journey map opens any chapter directly. Restarting a chapter preserves previously collected charms; starting a new adventure resets the score. Cinematic mode follows the route without collecting charms.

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

`npm test` starts its own Vite server on **127.0.0.1:4174**, runs the two focused suites sequentially, and closes the server afterward. Port 4174 must be free. On Linux, Playwright may also require system browser dependencies; its installation error identifies the needed setup. An existing Chromium can be selected with the optional `CHROMIUM_PATH` environment variable.

The checks cover keyboard/touch controls, chapter selection, pause, charm collection, and completion. They bypass GPU draw calls to keep functional testing inexpensive; they do **not** certify image quality or frame rate. Real-render review is separate. Tests write two small JSON reports to the ignored `artifacts/` directory and do not record screenshots or video. CI runs dependency installation and the production build without downloading browsers.

## Project guide

- [Architecture and validation](docs/architecture.md): module responsibilities, extension points, and visual-review steps.
- [Rendered screenshots](docs/visual-review.md): checked-in meadow and forest views, with capture conditions and remaining visual gaps.
- [Assets and provenance](docs/assets.md): included files, source licenses, and replacement guidance.
- [Asset manifest](public/assets/sources.json): individual sources for the checked-in images and HDR environment.

## Current limits

The original source code, models, and textures were not available. The meadow, forest, rider, and lighting have received the detailed pass; the railway, ocean, cloud, and city chapters still use simpler scenery. The route advances forward through chapters joined by fades. Collision handling is limited, and the original soundtrack is not included; ambient wind and pickup effects are synthesized locally.

The next substantial fidelity gain would come from authored character animation and detailed environment assets for the remaining chapters. Increasing mesh counts alone will not reproduce the reference's composition, materials, or motion.

# Magic Delivery · broomstick_game

A playable Three.js broom-flight game inspired by [this cinematic reference](https://x.com/askklaus/status/2138261673022804210). Fly through six environments, collect wind charms, or watch the journey in cinematic mode.

The latest iteration replaces flat grass cards with curved blades, rebuilds the forest around continuous trunks and roots, adds a softer cel-shaded courier, and improves the steel railway, ships, city, and lighting. Clouds use a raymarched density field. This is an independent reconstruction; exact visual parity has not been achieved.

![The meadow, with dense vegetation, a cottage, a windmill, and the broom rider](docs/images/v3/meadow.jpg)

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
| H | Hide / show the interface and charms |
| M | Toggle ambient wind |

Touch screens have a drag joystick and a hold-to-boost button. Collect 24 wind charms across the six chapters. The journey map opens any chapter directly. Restarting a chapter preserves previously collected charms; starting a new adventure resets the score. Cinematic mode follows chapter-specific dives and climbs without collecting charms.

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
- [Rendered screenshots](docs/visual-review.md): checked-in chapter views, capture conditions, and remaining visual gaps.
- [Reference matching](docs/fidelity.md): comparison landmarks and the opt-in real-render capture tool.
- [Assets and provenance](docs/assets.md): included files, source licenses, and replacement guidance.
- [Asset manifest](public/assets/sources.json): individual sources for the checked-in images and HDR environment.

## Current limits

The original source code, models, textures, and animation clips were not available. All six chapters have received a visual pass, but architecture, terrain, the character, and motion remain procedural approximations. The route advances forward through chapters joined by fades. Collision handling is limited, and the original soundtrack is not included; ambient wind and pickup effects are synthesized locally.

The next substantial fidelity gain would come from matching authored character animation and environment assets, especially the coast and city. Increasing mesh counts alone will not reproduce the reference's composition, materials, or motion. Hardware frame-rate validation remains separate from the software-rendered visual checks.

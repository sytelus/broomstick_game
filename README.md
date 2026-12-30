# Magic Delivery

A playable, procedural WebGL reconstruction of the broom-flight sequence shared at https://x.com/askklaus/status/2138261673022804210.

## Run

```sh
npm install
npm run dev
```

Open the Vite development server on port 3000. `npm run build` creates a standalone production bundle in `dist`; `npm run preview` serves that bundle on port 3000.

The Cloud preview is registered to restart automatically when this environment wakes.

## Play

- **W / S** or **↑ / ↓**: rise / dive
- **A / D** or **← / →**: steer
- **Shift**: boost
- **C**: toggle cinematic autopilot
- **P / Escape**: pause / resume
- **R**: restart the current chapter
- **H**: hide / show the interface
- **M**: toggle ambient wind

Touch devices have a drag joystick and a hold-to-boost button. Fly through 24 golden wind charms over six chapters. The journey map lets you visit any chapter. Cinematic mode follows the route without collecting charms.

## Implementation

Three.js renders a fully procedural rider, landscape, architecture, sea, sky, and animated details. No video footage is used to render the game. Terrain, foliage, flowers, buildings, and props are batched or instanced. Ambient wind and pickup effects use Web Audio after the sound button is activated. Fonts are served locally.

- `src/main.js`: flight controls, camera, collection, chapters and UI
- `src/rider.js`: courier, cat, broom and cloth animation
- `src/meadow.js`: countryside, cottage, flowers and windmill
- `src/chapters.js`: railway, forest, sea, clouds and city
- `src/atmosphere.js`: sky, lighting, fog and clouds
- `src/style.css`: responsive interface

## Reference and scope

The linked clip is a cinematic reference; original code and assets were not available. This is an independently constructed, stylized approximation of its six environments and third-person broom flight, with playable controls and charm collection added. It is not an exact asset-for-asset or frame-for-frame replica. Chapter changes use fades, and the current flight is a guided forward route rather than an unrestricted open world. Only major countryside objects have soft collision handling. The clip's soundtrack is not included; this build uses nonmusical wind effects.

DM Sans and Italiana are from Google Fonts and are licensed under the SIL Open Font License. Three.js and Vite are MIT licensed. See dependency packages for their licenses.

## Validation

With the development server running, `npm test` runs the desktop/mobile control checks and the collection/completion checks. Set `CHROMIUM_PATH` if Chromium is not at `/usr/bin/chromium`, and `TEST_BASE_URL` for a server other than localhost:3000. The functional tests bypass GPU draw calls to isolate game state and input behavior from software rasterizer performance. Real-render scene screenshots are checked separately. Test reports are written to the ignored `artifacts/` folder.

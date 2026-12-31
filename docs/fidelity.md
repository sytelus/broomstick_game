# Reference matching

The visual target is [the supplied video](https://x.com/askklaus/status/2138261673022804210). The original game's source, models, animation clips, camera settings, and level files have not been supplied. This project reconstructs visible scenes; exact parity has **not** been established.

## Compare the same scene

Use the opt-in real-render capture tool after installing the Playwright browser:

```sh
npm ci
npx playwright install chromium
npm run capture -- meadow forest
```

Available chapter names are `meadow`, `railway`, `forest`, `highlands`, `coast`, `storm`, `clouds`, `city`, `race`, and `homecoming`. The [environment coverage audit](environments.md) maps all ten to the full reference. With no arguments, only meadow and forest are captured. The tool owns localhost port 4175, closes its server/browser afterward, and writes one JPEG and one small JSON record per requested scene to ignored `artifacts/visual-review/`. It performs real GPU draws. It is separate from the fast functional test suite.

`CHROMIUM_PATH` can select an existing Chromium. `CAPTURE_RENDER=full` forces the full rendering pipeline even on software WebGL, and may be slow. `CAPTURE_DIR` selects the output folder. The JSON records the actual rendering path, camera, quality, viewport, and scene state so compatibility captures are not mistaken for hardware performance measurements.

Set `CAPTURE_TRAVEL`, `CAPTURE_ALTITUDE`, `CAPTURE_X`, `CAPTURE_TIME`, or `CAPTURE_SPEED` to review a specific pose. For example, `CAPTURE_TRAVEL=240 CAPTURE_ALTITUDE=10 npm run capture -- race` checks the street-level racing section.

`CAPTURE_CAMERA=cinematic` selects authored coast/city framing. With no explicit
position overrides, review poses follow the chapter route at the requested travel.
`npm run capture:reference` captures six named coast/city targets. See
[the side-by-side comparison workflow](coast-city-review.md) for timestamped
local reference frames, the HTML viewer and recorded remaining differences.

An equivalent browser URL is:

```
http://localhost:3000/?review=1&chapter=meadow&travel=0&time=1.5&quality=high
```

The review view waits for assets, renders one fixed frame, and hides interface/charm overlays. Optional `x`, `altitude`, and `speed` parameters can specify another pose; `camera=cinematic` enables composed framing and rider orientation. Remove `review=1` to return to the interactive game. In normal flight, **H** toggles the interface and charms for an unobstructed view.

## Scene landmarks

These are qualitative review targets, not claimed similarity scores. Compare silhouettes and layout before increasing detail counts.

| Chapter | Reference landmarks | Review focus |
| --- | --- | --- |
| Meadow · opening | Narrow pale wheel-rut lane, fine upright grass, scattered poppies/daisies, cottage left of the rider, windmill farther right, distant wooded ridges | Grass must not look like repeated rectangular cards. Check cottage roof orientation, landmark scale, rider/broom silhouette, and warm light with cool shadows. |
| Railway · around 18s | Steam locomotive beside the rider, tall dark steel lattice trestle, deep wooded valley | Bridge construction, train wheels/rods and scale, haze depth, camera's relation to the track. |
| Forest · around 36s | Huge irregular roots and trunks, enclosed canopy, blue atmospheric light, butterflies | Organic branching silhouettes, textured earth, overhead structure, depth instead of a flat colored lane. |
| Highlands · around 39–55s | Open pink-flower hills and pale winding track | Fine flowers, low flight, uninterrupted rolling terrain. |
| Coast · around 55–75s | Layered cliffs, sea stacks, large liner/container ship, small sailboats, bright wakes | Ocean reflection, hull/deck detail, relative vessel scale, flight moving from overview to sea level. |
| Storm · around 76–91s | Heavy rain, dark rough sea, low ceiling, distant lightning | Overcast sky, moving waves and rain, climb toward the cloud break. |
| Clouds · around 90–110s | Lavender-blue cloud sea with large vertical formations, bright edges and an airliner | Continuous cloud blanket, tall shapes, color/light depth, avoid obvious stacks of flat discs. |
| City · around 115–138s | Moonlit marina, dense warm windows, racing street below, illuminated cars and barriers | Building/facade rhythm, waterfront scale, road surface, overview-to-low-flight camera progression. |
| Circuit · around 138–166s | Open-wheel cars, floodlights, barriers, fireworks, golden portal | Street-level pace, traffic and reachable portal. |
| Homecoming · around 166–179s | Moonlit country hills, warm cottage, lanterns and landing | A complete return flight and visible delivery destination. |

## Acceptance and remaining work

A build or test pass does not mean a scene matches the video. Render every changed scene, compare landmark positions, inspect motion, and write down remaining discrepancies. Do not describe a chapter as an exact replica while geometry, materials, animation, lighting, or camera behavior still differ.

The biggest remaining constraints are the unavailable original assets/animation and the difference between a procedural reconstruction and the reference's authored composition. Full reproduction would require matching those assets and camera trajectories, then validating comparable moving views on a hardware-accelerated browser. Added detail alone is not an acceptance criterion.

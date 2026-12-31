# Coast and city reference iteration

This pass compares six reproducible game views with frames from the
[requested clip](https://x.com/askklaus/status/2138261673022804210).
It improves composition, materials and motion; **exact parity is not achieved**.
The source contains edits between shots. The connected flight route is an
authored interpretation rather than a recovered original camera track.

## Changes guided by comparison

- **Coast:** high cliff reveal, close descent and low liner pass; fractured
  limestone with a locally stored CC0 cliff scan and stepped town facades; recessed ship decks, lifeboats, railings,
  deck fittings and container stacks; deeper blue water, irregular wave detail,
  foam and wakes. Seaward light exposes the cliff relief.
- **City:** architecture concentrated to the left of an open marina; varied
  window atlases and tower silhouettes; yachts, piers, promenade lights, island
  castle and a distant liner; broken water reflections and moonlit clouds.
  The street-race chapter remains a separate environment.
- **Motion:** continuous coast/city routes, distance-driven framing and banking,
  shot-specific rider scale and orientation. Manual flight retains player control.
  Reduced-motion preferences suppress camera roll and soften dive framing.

The first real-render pass exposed pale, repetitive coast water, an incorrectly
gray harbor reflection material, overly regular cliff strata and incorrect
rider screen proportions. Further material, geometry and camera passes addressed
those findings. Geometry counts alone are not evidence of fidelity.

The side-by-side review also prompted a higher opening view above the plateau
and replacement of the stretched ground texture with a real cliff scan. Its
color, normal and roughness maps share an eight-meter world-space scale.

## Reproduce the comparison

Install dependencies and a Playwright browser as described in the README.
Capture real High-quality draws, including effects on software renderers:

```sh
CAPTURE_RENDER=full CAPTURE_DIR=docs/images/v6 npm run capture:reference
```

Optionally set `CHROMIUM_PATH=/path/to/chromium` to use an existing browser.
The tool owns port **4175**, creates six JPEGs and small JSON records, and closes
its server/browser. For one shot, use
`npm run capture:reference -- city-marina-reveal`.

With **ffmpeg** installed and your local reference video available:

```sh
REFERENCE_VIDEO=/absolute/path/to/reference-silent.mp4 npm run compare:reference
```

Open `artifacts/coast-city-comparison/index.html`, or serve it with
`npm run dev` at `http://localhost:3000/artifacts/coast-city-comparison/`.
The viewer places unchanged reference frames and unchanged game captures side
by side, with timestamps, camera metadata and reproducible game links.
`CAPTURE_DIR` selects alternate captures; `COMPARE_DIR` changes the output path.
No video is downloaded and no audio is extracted. Reference media and
intermediate comparisons stay outside Git; the viewer generator, shot manifest,
final game renders and all runtime assets are checked in.

For moving views, start the game, choose **Coast** or **The moonlit harbor** in
the journey map, then press **C** for cinematic flight and **H** for a clear view.
Compare the coast's reveal/dive/ship pass with 55–76 s and the city waterfront
with 127 s. The longer playable routes and transitions are extrapolated; their
duration does not reproduce the edited clip's timing.

## Final game views

| Shot | Reference target | Capture |
| --- | ---: | --- |
| Cliff reveal | 58 s | [Image](images/v6/coast-cliff-reveal.jpg) · [Metadata](images/v6/coast-cliff-reveal.json) |
| Cliff dive | 64 s | [Image](images/v6/coast-cliff-dive.jpg) · [Metadata](images/v6/coast-cliff-dive.json) |
| Liner pass | 70 s | [Image](images/v6/coast-liner-pass.jpg) · [Metadata](images/v6/coast-liner-pass.json) |
| Skyline arrival | 119 s | [Image](images/v6/city-skyline-arrival.jpg) · [Metadata](images/v6/city-skyline-arrival.json) |
| Marina reveal | 127 s | [Image](images/v6/city-marina-reveal.jpg) · [Metadata](images/v6/city-marina-reveal.json) |
| Harbor continuation | 127 s, reused deliberately | [Image](images/v6/city-harbor-overflight.jpg) · [Metadata](images/v6/city-harbor-overflight.json) |

Arrival is a waterfront interpretation of the source's high city view. Both
marina views use the same source composition at different route positions.
These are not six recovered original shots. Framing measurements and coordinates
live in [the camera notes](camera-reference.md).

## Remaining differences

Close glass-tower and enclosed-street flybys around 123–132 s are not yet
reproduced by the waterfront route. Skyline shapes, cliff geology, ships, island,
water optics and character silhouette still differ from the original assets.
The rider retains the existing locally authored skinned animation; camera banking
and orientation improve the shot but do not replace missing original animation.
Matching those authored forms is the next art task, not a reason to change engines.

Software-rendered captures establish visible output and shader loading, not
hardware frame rate. Fast functional tests bypass GPU draws; real-render revisit
checks separately exercise disposal and shader reconstruction.

## Validation

- `npm test`: 40 checks across campaign math, desktop/touch controls, saves,
  completion and transitions. Coast/city checks include their nonzero entry
  positions and settled cinematic motion along the authored curve.
- `npm run test:render` and the focused `city race coast city` sequence:
  actual WebGL frames across eviction/reconstruction, bounded two-world cache,
  and zero browser errors.
- Six High/full-pipeline captures, with loaded-asset status and camera values
  recorded next to each JPEG. Asset-loading errors now invalidate captures.
- The local comparison viewer checks all twelve images and six game-pose links.

Build and playback need no original video, external asset service or API key.

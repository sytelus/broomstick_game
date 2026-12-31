# Motion pass: results and next work

This pass improves the observed sequence throughout the ten environments. It
does **not** establish exact equivalence to the source clip or its controls.
The source audit, timeline, comparison tool and animation implementation are
checked in so another machine can continue the same work.

## Changes checked against the clip

- Replaced uniform cinematic cruising with a 180-second source timeline,
  including the opening boarding hold and the final stop.
- Added composed cameras throughout, the complete counterclockwise cloud roll
  with an upright rider, a side-on race shot, and a front-facing ending hold.
- Iterated the coast after comparing source 62/64/66/70/74 s: delayed the dive,
  moved closer to the cliff and liner, added a small water-skim slipstream,
  and reframed the climb from below. The first upward camera attempt cropped
  the rider; the corrected view keeps the whole rider visible.
- Replaced the city's uninterrupted marina flight with an actual aerial dive,
  passage between existing buildings, rooftop crossing, marina reveal and
  close hotel-face pass. This uses a clearance-checked corridor through the
  current city; it is still different architecture from the source.
- Added stronger flight poses, directional cloth/prop response, grip-preserving
  arm IK, and visible cat boarding. Corrected the outer broom pitch convention
  so its nose points upward during climbs and downward during dives.
- Coordinated train, airliner and lead-car encounters. Manual control retains
  independent cruise/boost behavior and smooth cinematic handoff.

## Validation

- `npm test`: **46 focused checks passed**, including keyboard/touch controls,
  all chapters, saves, completion, pause, deterministic seeking and rewind.
  The browser tests bypass GPU drawing and do not certify visual fidelity.
- The control suite was rerun with explicit nose-up/nose-down assertions.
- Actual High/full WebGL captures covered 22 initial reference samples,
  followed by focused coast, city, boarding and aircraft/race iterations.
  Successful captures reported no browser, HTTP or asset errors.
- The three-dimensional rider pose check retained both grips within
  0.000001 m and produced identical bone quaternions after repeated paused
  samples and rewind/reseek.
- Held-input displacement agrees at 30/60/120 Hz; the cinematic sampler is
  independent of frame history. Pauses and hidden-tab time are excluded;
  real hardware latency and frame rate have not been measured here.
- Production build passed. Its existing large-bundle warning remains.

Representative game renders are below. Original source frames and intermediate
comparisons stay in ignored `artifacts/`; use the [portable comparison tool](motion-review.md)
with a local silent reference to regenerate them. The images are evidence of
the current reconstruction, not an exact-match claim.

![Close liner pass, source time 70 seconds](images/motion/liner-pass.jpg)
![Shipping-lane climb, source time 74 seconds](images/motion/shipping-climb.jpg)
![Airliner underpass, source time 110 seconds](images/motion/airliner-underpass.jpg)

## Remaining work, in priority order

1. Author dismount, standing, broom-hand attachment, grounded cat and farewell
   animation. Current ending stops and turns a seated rider; it does not wave.
2. Author airplane foot contact and the racing-driver hand interaction with
   matching moving targets. Current encounters only establish their staging.
3. Replace the unrigged cat's body-only jump with articulated paws and a ground
   run. Its visible early bound currently compensates for camera/grass occlusion.
4. Match the city's street, glass tower and circuit geometry, plus continuous
   transitions between environments. The current cinematic switches chapters.
5. Match the remaining water/wave flow, cloud distribution, lighting and exact
   character silhouette, then review dense short sequences on a real GPU.

The clip alone cannot reveal input latency, steering coefficients or the
original collision/physics model. A matching cinematic and responsive controls
are independently testable goals; neither proves identical gameplay behavior.

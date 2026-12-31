# Reference-timed flight

The cinematic journey now follows a **180-second source-time timeline across all ten environments**. It holds for the opening cat arrival, changes pace through each scene, performs the complete cloud horizon roll, switches to a side view during the race, and stops for the homecoming. These are authored matches to visible beats, **not recovered original physics or proof of identical controls**. See the [frame audit](motion-reference-audit.md) for evidence and uncertainty.

## Timing and authored behavior

| Environment | Source time | Implemented motion |
| --- | --- | --- |
| Meadow | 0–15 s | Three-second stationary hold, takeoff acceleration, low lane chase, departure climb. |
| Railway | 15–26 s | Close engine-side view, lift over the locomotive, peel away and descend toward trees. |
| Forest | 26–39 s | Continuous travel through alternating banks, a wider trunk-passing view, exit climb. |
| Highlands | 39–54 s | Fast low skim, roughly −35° horizon bank near 48 s, level crossing near 49.5 s, opposite bank near 52 s. |
| Coast | 54–77 s | Slow cliff reveal, sharp dive, recovery over water, liner pass, shipping-lane climb. |
| Storm | 77–90 s | Distant wave-skimming framing closes in, then upward pitch into sunlight. |
| Clouds | 90–116 s | Full counterclockwise horizon revolution at 93.4–96 s with separately compensated rider, aircraft-side framing, underbelly view, tunnel approach. |
| City | 116–138 s | Aerial dive into the hotel/skyline corridor, rooftop crossing to the marina, close hotel-face pass and boulevard descent. |
| Race | 138–166 s | Tight vehicle-height chase, side-on view near 150–154 s, return behind the rider and climb toward the portal. |
| Homecoming | 166–180 s | Rapid aerial descent, progressive braking, turn toward the camera at 173–175 s, stationary hold through the ending. |

The original transitions often blend across 1–3 seconds. Boundaries are useful semantic markers, not hard-cut detection. The title at approximately 180–185.4 seconds is outside the playable flight timeline. The connected routes, their world scale and most geometry remain this project's reconstruction.

## Source of truth and API

- [`src/reference-motion.js`](../src/reference-motion.js) owns source intervals, **time → travel** keys, semantic animation effort and named beats. `REFERENCE_MOTION` follows `CHAPTERS` order. Travel is bounded and monotonic, with continuous velocity at interior keys; it only stops at the explicitly authored opening and ending holds.
- `sampleReferenceMotion(chapterIndex, localSeconds)` returns local/source time, travel, analytic speed and acceleration, progress, `finished`, `animationSpeed`, and landing/wave timing signals. **Advance a chapter on `finished`, not `travel === length`**: the final destination is reached at 175 s and held until 180 s.
- `referenceTimeAtTravel(chapterIndex, travel)` returns the first local time at a distance. At a hold it returns the beginning of the hold; a precise paused pose needs an explicit time.
- [`src/flight-path.js`](../src/flight-path.js) owns bounded Hermite cinematic routes and composed camera/rider keys. Ordinary manual routes and charm objectives remain in `campaign.js`. Cinematic overrides include the railway's rise-then-descent the coast's delayed dive, tighter cliff/liner clearance and shipping climb, and the city's aerial/corridor/marina/facade route. Manual camera profiles retain their viewing distances/FOV and restrained input response.
- `sampleFlightCamera(chapterIndex, travel, { mode: "cinematic", sourceTime, reducedMotion })` returns camera offsets/FOV/roll and rider bank/yaw/pitch. Pass `sourceTime` for the city dive, full cloud roll and stationary homecoming turn. Without it, time is inferred from travel.
- `riderScreenRoll` is a separate **unwrapped** angle for view-axis compensation. It must not be fed into skeletal bank posing. Camera `roll` includes that angle; reduced motion zeros both. The scalar remains at −2π after the cloud maneuver instead of resetting through an extra visible spin.

Route metres per second are deliberately separate from `animationSpeed` (0–24 Hover/Cruise/Boost effort). The existing environments have different lengths than the unmeasured source spaces; world speed cannot be treated as the original speed, nor used to trigger an automatic cinematic FOV boost. Camera FOV comes from the composed shot.

## Review and maintenance

Run `npm ci`, then `npm run dev -- --host 0.0.0.0`. Deterministic review URLs take **chapter-local** motion seconds:

```text
/?review=1&chapter=meadow&motion=2
/?review=1&chapter=highlands&motion=9
/?review=1&chapter=coast&motion=10
/?review=1&chapter=clouds&motion=4.6
/?review=1&chapter=city&motion=1
/?review=1&chapter=race&motion=14
/?review=1&chapter=homecoming&motion=10
```

Compare short moving windows as well as stills, particularly the 93.4–96 s roll, the 150–156 s racing interaction and the landing. Legacy `CAMERA_REVIEW_SHOTS` remain static composition checkpoints for the previous coast/city comparison; they are not all timing anchors. In particular, the legacy city-arrival screenshot pairs travel 0 with source 119 s, while the new timeline begins the city descent at 116 s and reaches travel 35 at 119 s. The coast's existing 58/64/70 s checkpoints remain at travel 20/115/185.

To tune a beat, first update its local-second/travel pair in `reference-motion.js`, then adjust the corresponding distance-keyed shot in `flight-path.js`. Keep times strictly increasing and distances nondecreasing. Add an explicit flat segment only for a visible hold. Use source-time curves for motion that continues after travel stops. Check finite values, monotonic distance, endpoint duration, continuous speed and seek reproducibility before producing another capture; these checks do not require recording large videos.

## Known gaps

The original ending includes a true dismount, standing legs, vertically held broom, cat walking on the ground and a farewell wave. The current Hover/Cruise/Boost rig does not contain those authored actions. Landing/wave timing signals preserve the intended staging for future animation work; a stationary seated rider is not an exact match. The race also has a specific rider/driver hand interaction around 153–155 s that needs a dedicated clip and actor staging.

Camera timing alone cannot recreate curling storm waves, a full aircraft encounter, near-glass city flow, exact foliage motion, original scene scale or unavailable source models. Those need separate asset/scene work. Manual input response, collision behavior and latency cannot be identified from a montage without recorded inputs; keep their tuning independently testable rather than claiming that a matched cinematic establishes identical gameplay feel.

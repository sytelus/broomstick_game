# Coast and harbor camera reference

The camera pass uses the locally available **silent** 1280×720 reference video.
The sampled frames are visual composition references, not recovered camera
calibration or level coordinates. The source cuts between views; the playable
route joins those ideas into a continuous flight. Source media stays outside the
repository. It is not required to build or run the game.

## What changed

- The coast begins above the cliff, descends beside it, settles into a water pass
  beside the liner, and climbs toward the cargo shipping lane. Follow distance
  grows from approximately 10 m to 15 m in the dive, reproducing the reference's
  much smaller rider during the water pass. The opening reveal looks down about
  15 degrees with a 14-degree bank toward the open water, matching the source's
  horizon sloping downward to the right. The following dive levels that bank
  while steepening the downward view.
- The harbor follows a high waterfront corridor. A restrained shoulder offset
  leaves the rider slightly left of center, opening the marina and island view
  to the right while retaining the skyline on the left. After the aerial entry,
  the camera levels to approximately two degrees below horizontal; the sea
  horizon stays near the middle of the image instead of above the upper third.
- Camera positions, targets, field of view, banking, and cinematic rider pose are
  sampled by chapter distance. There is no arbitrary side-to-side orbit in these
  shots. Their desired framing sequence is independent of playback speed.
- Coast and city routes use shape-preserving cubic Hermite interpolation. This
  shares velocity between adjacent route segments while keeping altitude and
  lateral bounds within their authored endpoints. Other chapters keep their
  existing interpolation and stable save IDs.
- Live cinematic flight samples these two route positions directly. Entering
  cinematic mode away from the route preserves the current position as an
  offset, then decays that offset with a 0.5-second time constant. A chapter
  restart or selection clears the offset and spawns at the route's first X/Y.
  This avoids a separate position damper making the cliff dive several meters
  late. Terrain clearance still applies after sampling the route.
- Manual play retains steering control. Its camera reduces the shoulder offset,
  limits steep downward framing, and uses the player's bank. Reduced motion
  removes camera roll and also limits the dive angle.

## Review checkpoints

`CAMERA_REVIEW_SHOTS` in `src/flight-path.js` is the machine-readable manifest.
Use the chapter's review URL with `travel` and `camera=cinematic`. The rider
position should default to `routePose`, with no separate `x` or `y` override.
All coordinates below are world meters; rider Z is `85 - travel`.

| Chapter / shot | Travel | Rider X / Y | Reference time | Composition to inspect |
| --- | ---: | ---: | ---: | --- |
| Coast / cliff reveal | 20 | −41.50 / 74.00 | 58 s | Grass plateau fills the upper left, cliff drops below it, ships sit below the rider; rider about 47% of frame height, slightly right of center. |
| Coast / cliff dive | 115 | −38.34 / 12.10 | 64 s | High downward view along a close cliff wall; rider about 34% of frame height. |
| Coast / liner pass | 185 | −11.36 / 5.47 | 70 s | Rider about 22% of frame height; large liner immediately right; low horizon and broad water foreground. |
| City / skyline arrival | 0 | 30 / 58 | 119 s | Downward view over the illuminated city and waterfront. The playable view is a waterfront arrival, not the source's enclosed street. |
| City / marina reveal | 150 | 30.34 / 46.87 | 127 s | Rider left of center; dense skyline left; warm boulevard and piers below; island and moon to the right. |
| City / harbor overflight | 265 | 38.85 / 33.66 | 127 s | Continuation of the marina composition at lower altitude. This deliberately reuses the same source view, not a claimed second source shot. |

Screen proportions are approximate observations, including the broom silhouette;
they are useful framing targets, not automated pixel-equality scores. A camera
match still depends on landscape silhouettes, ship dimensions, water shading,
lighting, rider geometry, and secondary animation matching the same shot.

## Integration

`sampleFlightCamera(chapterIndex, travel, options)` returns `null` for unchanged
chapters. For coast/city it returns:

```js
{
  offset: [x, y, z],     // camera relative to rider; +Z is behind
  lookOffset: [x, y, z], // look target relative to rider; −Z is forward
  fov, roll,            // degrees for FOV, radians for rotations
  riderBank, riderYaw, riderPitch
}
```

Options are `mode`, `bank`, `vx`, `vy`, and `reducedMotion`. Only
`mode: "cinematic"` applies the authored rider pose and full authored camera
movement. In normal flight the rider uses the player's velocity and bank.
The renderer remains responsible for damping, input, and projecting the camera.
Review mode pauses at the requested route position and snaps the camera to the
authored shot. Live coast/city cinematics carry the camera and look target along
with each frame's rider translation before smoothing their changing offsets.
This avoids a persistent speed-dependent follow-distance error after settling,
while keeping transitions between camera keyframes smooth. A temporary entry
offset can remain after switching from manual flight; a review still checks the
intended composition, while a live pass checks those transitions. Returning to
manual control keeps the current position and restores input-driven banking
and pitch.

Keep the camera and scene coordinates coordinated when editing landmarks:
coastal cliff edge is near X −67, liner center is approximately X 36 / Z −88,
city shoreline is X 10, and harbor island center is X 110 / Z −345. The safe
city corridor is X 10–44 above Y 24. Do not move the route through visual
architecture simply to force a still-frame composition.

## Remaining reference differences

The reference city montage includes enclosed street and glass-tower flybys at
approximately 123 s and 131 s. The current city route emphasizes the connected
waterfront; it does not reproduce those separate enclosed street shots. The
following race chapter remains its own setting. An additional inner-city route
would require coordinated street geometry and collision clearances, rather than
only turning the camera toward existing buildings.

Run `node tests/campaign.mjs` to verify bounded routes, continuous waypoint
velocity, finite review cameras, reduced-motion roll, and existing save/collision
behavior. Visual assessment should compare the unchanged source frame beside
the corresponding generated frame, with the same aspect ratio and no crop.
The existing controls test also selects coast/city, checks their nonzero route
entry positions, and briefly advances cinematic flight to check the live route.

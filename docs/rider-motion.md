# Rider motion

The rider now responds to acceleration, vertical motion and turning. Source-timed pose accents cover the opening cat jump, forest/highland speed crouches, coast dive, cloud wing-pass rise and racing crouch. These are hand-calibrated reconstructions from the silent reference, not recovered animation data or an exact match.

## Runtime contract

`createRider().update(time, inputs)` samples an absolute pose. `time` is seconds. The outer flight controller continues to own world position, heading, pitch and bank.

| Input | Meaning |
| --- | --- |
| `speed` | Perceived flight speed, metres/second. Do not pass scenery travel speed that has been scaled to fit a chapter. |
| `bank`, `pitch` | Outer rider angles in radians. Head, passenger and loose parts compensate for them. |
| `turnRate` | Heading change in radians/second. Drives the anticipatory glance and lateral load. |
| `lift`, `acceleration` | Vertical speed and forward acceleration in metres/second and metres/second². Drive tuck, braking and trailing parts. |
| `chapterId`, `referenceTime` | Optional source chapter and absolute source seconds. Supplying both enables reference-only events. Omit `referenceTime` in manual flight. |
| `animationPhase` | Optional absolute clip time in seconds; defaults to `time`. |
| `reducedMotion` | Disables periodic flutter and freezes the cyclic base clip while keeping deliberate steering/posture changes. |
| `ambientFill` | Existing material readability control; independent of pose. |

`src/rider-motion.js` is a pure sampler. It returns clip weights, rider-space bone rotations, straw response, cat position/rotation and diagnostic response values. The finite inputs are bounded, clip weights sum to one, and the sampler has no random or previous-frame state. This is useful for direct time seeking and stable side-by-side captures.

## Pose application

The locally stored GLB remains the editable 29-bone courier with Hover/Cruise/Boost clips. Torso tuck and leg trailing are layered over those clips. Two analytic arm chains keep both wrists on their authored broom grips as the torso leans; the sampled wrist orientations are preserved. Bones receive their offsets in rider coordinates, because exported hem, hair and bow bone axes point in different local directions.

Every frame restores the previous unmodified sampled quaternions **before** `AnimationMixer.setTime()`. Three.js can skip writing unchanged tracks, so restoring all modified bones (including IK arms) is necessary to prevent a paused pose from accumulating rotation. Updates and rewinds remain deterministic. `rider.group.userData.character.gripError` reports the maximum wrist error in world metres. `character.motion` and `group.userData.motion` expose tuck, load and boarding phase for review tooling.

The cat sits behind the saddle, as in the source, instead of on the forward handle. At source 0–3.55 s it approaches from the foreground left, bounds across the clear lane edge, jumps onto the rear broom and settles. The early bound is already airborne at 1.5 s: the current desktop camera places a grounded foreground cat below its bottom edge, and the denser verge grass also obscures it. This staging keeps the action visible but does not exactly reproduce the source's lower run. Lowering the initial hover/camera height would allow a more grounded approach. The cue assumes the authored meadow starting altitude of 2.7 m; if that starting layout changes, recalibrate the ground offset in `sampleCatBoarding()`.

Cloth, hair, bow, bag, tail and straw use directional load with small, phase-offset wind flutter. This approximates the response to a turn or speed change; it is not a cloth simulation or a measured spring-response fit. Continuous controller inputs provide the large-scale easing.

## Reference observations and remaining differences

- **0–3 s:** cat boards from the left; launch follows. The current unrigged cat moves as a body with a separate tail, so the paw run/jump articulation is still missing.
- **32–33, 43–45, 50–51, 62–64, 138–149 s:** much lower aerodynamic posture than ordinary cruising. Tuck now changes with these actions instead of only blending almost-identical idle clips.
- **106–108 s:** rider rises around the airplane wing pass. An upright accent is included; precise foot contact and the aircraft interaction need authored contact animation.
- **153–155 s:** rider reaches toward a racing driver. This pass does not fabricate that handshake; it needs a matching moving interaction target and contact clip.
- **174–178 s:** actual dismount, standing turn, vertical broom, ground cat and wave. The current seated mesh/rig and three flight clips cannot reproduce that sequence coherently using a hand wave alone. Add a dedicated standing/dismount clip and broom-hand attachment before implementing it. The separate camera timeline may already frame the turn/stop.

`tools/build-rider.py` stores the seated mesh and flight animation sources. Its legs and dress are modeled in the seated silhouette, so a robust standing sequence will require checking/reweighting the skirt and leg deformation, then authoring the dismount and foot contacts. It is feasible within the existing bone count, but is a separate asset/animation task rather than another flight offset.

## Checks

Run `node tests/rider-motion.mjs` for inexpensive pure sampling checks. Real-render pose checks additionally compare the GLB's upright/dive poses, wrist constraints, repeated paused samples and rewound samples. The initial software-render check measured grip error below 0.000001 m and identical bone quaternions on repeated/rewound samples. Render artifacts are local ignored files under `artifacts/rider-motion/`; they are evidence from the current build, not required runtime assets.

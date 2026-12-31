# Courier silhouette and material pass

The original clip uses a clearly illustrated rider over a richly lit environment. The useful comparison is the rider's silhouette, canvas construction, fabric value and brush mass at the actual follow-camera size. Adding subdivisions alone does not address those differences.

## What changed

- Rebuilt the two satchel pockets as shallow, rounded rectangular canvas patches with separate folded flaps, fine seam lines and small snaps. The lower compartment now uses the same tailored construction. The earlier spherical patches read as padded circular objects.
- Replaced cylindrical shoulder straps with flat woven strips and separate narrow edge stitching. Their path now sits over the chest instead of passing through the front of the dress.
- Widened the bob and shortened its vertical sides while retaining nape coverage. Recut the ribbon into asymmetric angular folded loops. The cloth paint is a deeper indigo, with a slightly stronger colored outline around hair, fabric and canvas.
- Added small eye whites, dark irises, glints and eyebrows to make front views readable without a face texture. A restrained albedo-tinted material floor keeps skin and canvas readable under backlighting.
- Built a closed, finely ribbed, golden straw envelope for the broom. Its swept fan supplies the volume; 22 fine tapered reeds and 22 finer edge strands supply the irregular edges. The previous disconnected fibers made the brush look like a wire whisk. The sweep now transforms the authored smooth normals instead of recomputing them on batched, unindexed triangles; that earlier recomputation caused hard faceting and dark channels between reeds.

The editable source remains `tools/build-rider.py`, with both its exported `courier.glb` and native `courier.blend` checked in. The procedural broom remains in `src/rider.js`. No textures or external character models are required.

## Comparison and verification

The local silent reference was reviewed at the meadow opening, the coast dive around 64 seconds and the front-facing ending around 176 seconds. It remains local review material and is not packaged with the game.

Before and after renders use the same isolated camera, lighting and sampled pose: time 0.7, speed 16, 1000 × 800 pixels. Rear, front and three-quarter views were inspected. The first revision exposed too much of the rear head, so its nape coverage was corrected before the final export. Broom rib amplitude was reduced after the first render showed overly hard grooves. A real full-renderer meadow capture at local/source time 1.5 seconds then showed that the brush was too large, so its length and width were reduced, its broad overlays were replaced with fine reeds, and the end was thinned and frayed. The final compact brush and tailored pockets were checked at the actual game-camera size.

The final character has 50,716 source triangles, 26,366 source vertices, eight material groups and the existing 29 deformation bones. The isolated rider, props and outlines render in 23 draws and 105,820 triangles. The added brush envelope is one material batch; the reduced bundle count partly offsets its cost.

Checks performed:

- Browser loading and shader compilation: no errors or invalid transforms.
- Existing `Hover`, `Cruise` and `Boost` clips and all 29 bone names retained.
- One hundred repeated updates at the same timestamp produced identical quaternions. Rewinding and seeking produced the same pose.
- Runtime hand-to-handle error in the checked boost/dive pose was below 0.0000001 world units.
- `node tests/rider-motion.mjs` passed finite blending, directional response, boarding, deterministic seeks and reduced-motion checks.

The pass changes visual meshes and materials only; it does not retune the camera, flight controller, pose sampling or IK solver.

## Reproduce a game comparison

Use the regular Node setup from the repository README, then:

```sh
npm ci
CHROMIUM_PATH=/usr/bin/chromium \
  CAPTURE_PORT=4187 \
  CAPTURE_DIR=artifacts/rider-review \
  node scripts/capture-motion.mjs meadow --times 1.5
```

Set `CHROMIUM_PATH` to your installed browser. To also produce a local reference image, supply `REFERENCE_VIDEO=/absolute/path/to/reference-silent.mp4`. The capture script never downloads media. Asset rebuilding requires Blender 4.3.2; normal play and builds do not. See the [asset README](../public/models/rider/README.md) for the export command and rig contract.

## Remaining visual gaps

This is a closer authored reconstruction, not the original model. The source face proportions, precise cloth folds, hair silhouette under every camera angle and hand-drawn surface variation still need artistic comparison. The cat and shoes remain simpler than the source. The original ending's full standing wave/dismount is not implemented by this visual pass. Fidelity should continue to be judged with matching camera poses and reference times, rather than a triangle-count target.

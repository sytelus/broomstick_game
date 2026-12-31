# Meadow detail pass

This pass targets the opening country lane (source 0–15 seconds). It changes the scene's surfaces and silhouettes, not just the render resolution. Exact visual parity with the original clip is still unproven: tree crown shapes, landmark framing and overall light require further comparison in moving views.

## Changed details

- **Sward:** reusable nine-blade tufts now contain bowed fine blades and two lower, broader leaves. Root-to-tip shading, patch-scale height/color variation, low clover/dock rosettes and a middle-distance cutout layer break the former uniform upright needles. Tall grass stays out of the two wheel tracks; short, interrupted growth remains between them. Shared grass geometry also improves the forest/highland ground cover.
- **Wildflowers:** four broad, folded poppy petals form a shallow cup; daisies have thirteen separate narrow petals. Vertex shading gives the centers and petal edges different values. Flower heights, purple floret groups and sizes are staged to stay readable above the verge instead of disappearing inside grass.
- **Trail:** the modeled surface is 4.8 m wide with irregular turf blending, a broken grassy spine, neutral shallow water and visible pebbles. It retains the route center and existing wheel-rut positions. Physics and the collision corridor are unchanged.
- **Fence:** weathered posts have gently chipped/twisted tops, softened edges, slightly bowed rails and small lane-facing fasteners. The positions and collision behavior stay unchanged.
- **Cottage:** the hero facade has shallow irregular limestone courses, with geometry grouped by four material tones. Windows have individual reflective panes, deep frames and sills; slatted shutters rotate off the facade and have visible braces/fasteners. Existing clay roof tiles are retained. New stone color is not multiplied by the dark source wall photo, which would make the blocks almost black.
- **Supporting scenery:** smoke uses more overlapping soft puffs; opening hay rolls are moved back beside the cottage and laundry; distant pines use one broken branch silhouette instead of four stacked cones, with normal lighting and distance fog.

## Resource and asset ownership

No external assets were downloaded for this pass. The ground, bark, wall, dirt and roof maps are existing local CC0 files. The already-repository-hosted `meadow-grass.png` is reused only in the middle distance; close vegetation remains curved geometry. That image was generated earlier for this project, not part of the CC0 collection. See [asset provenance](assets.md) and [the per-file manifest](../public/assets/sources.json).

Geometry is deterministic and seeded. The principal grass placement loop falls from 30,000 to 27,000 candidates; the additional low-leaf and distant-sward layers share instanced geometry/materials in longitudinal cells. Flowers, fences and distant trees also remain instanced. The static cottage details are baked by material. Auxiliary textures remain properties of their owning materials so normal world collection can find/dispose them. Model loading, readiness, cancellation and the tree LOD/disposal code are unchanged.

Keep normalized geometry parameters in `[0,1]` before fractional powers. The new clover leaf profile initially revealed a Float32 edge case: a PlaneGeometry vertex just beyond the theoretical edge produced a negative sine raised to `0.6`. The full-render capture caught NaN bounds; the final profile clamps its parameter.

## Reproduce the review

Use the existing deterministic motion capture tool; a local silent copy of the reference is optional and never a runtime dependency:

```sh
CHROMIUM_PATH=/usr/bin/chromium \
CAPTURE_PORT=4188 \
CAPTURE_DIR=artifacts/meadow-fidelity \
REFERENCE_VIDEO=/absolute/path/to/reference-silent.mp4 \
node scripts/capture-motion.mjs meadow --times 0,1.5
```

Open the resulting `artifacts/meadow-fidelity/index.html` to compare the same source time. See [motion review](motion-review.md) for portable browser installation and all options. Captures use real full WebGL rendering and wait for model assets. Browser/HTTP errors fail the run; screenshot inspection is still needed to judge the visual result. Software-renderer timings are not hardware frame-rate measurements.

The implementation was iterated against the source at 0 seconds. The first capture exposed overly broad foreground leaves and black new cottage blocks; the subsequent pass narrows the fine blades and fixes limestone color. The remaining large difference is the source's more rounded, dense, softly lit tree crowns. Raising foliage counts alone will not solve that asset-shape and illumination mismatch.

## Recorded verification

The final focused capture is `artifacts/meadow-fidelity-v2/index.html` (source/local 0 seconds, 800 × 450, full renderer, High). It completed with no browser or asset errors and recorded 621 draw calls / 10,425,693 rendered triangles across the active render passes. The concurrent global rendering pass used a pixel ratio of 1.25. These are a debugging snapshot, not a hardware performance result or an isolated A/B benchmark.

`node --check` passes for all three changed source modules; `git diff --check` passes. A direct geometry check verified finite position, normal and color arrays for the shared grass tuft (117 vertices, 99 triangles). No new test suite or external dependency was introduced.

## Tree-canopy follow-up

The opening's nearest tree instances already select LOD0; the problem is not simply insufficient model detail. Inspection of all three GLBs found authored grayscale vertex occlusion, strongly green leaf color maps with little blue, individual leaf cards, and a blue wind weight ranging from `.35` at the leaf root to `1` at the tip. Dark atlas values were multiplied by vertex occlusion, canopy shadows and the final ambient-occlusion pass. Together with aligned leaf edges, this emphasized dark horizontal shelves.

`src/model-assets.js` now treats that combination specifically. This shared shader/geometry treatment applies to the authored trees in **meadow, highlands and homecoming**, not just the opening review frame. The procedural forest canopy is separate; its ground grass uses the shared grass geometry described above. Nighttime homecoming still derives scattering from its actual light levels:

- Leaf albedo keeps its texture variation but gently compresses dark contrast and balances the pigment toward a less saturated green. This runs before lighting, not as a whole-screen tint.
- Crown normals contribute more of the broad lighting direction; the normal-map strength is reduced so repeated card relief does not dominate the crown.
- Thin-leaf indirect scattering uses the actual scene irradiance with a soft blue-green tint. It has no emissive term and disappears when the scene illumination is zero.
- Existing leaf tips receive a deterministic static curl of at most 19 cm in model coordinates, weighted to leave their roots fixed on the twigs. This modest deformation breaks aligned card edges without changing tree placement, adding crown masses or increasing triangle/instance counts. Normals and bounds are recomputed.

The curl is baked into the geometry parsed for every LOD. The visible, depth and shadow meshes share that geometry and still use the same authored wind. Alpha thresholds, texture ownership, model readiness/cancellation, instancing, LOD selection and disposal behavior are unchanged. The original `.35` visible/shadow alpha threshold is retained because simply increasing it would lose fine leaves in smaller mip levels and thin the crown.

The matched source-0 comparison is `artifacts/meadow-fidelity-v2/` before the tree change and `artifacts/meadow-canopy-v2/` after it. Both captures use full High rendering at 800 × 450 / pixel ratio 1.25. Both completed with assets ready, no browser errors, 621 draw calls and 10,425,693 rendered triangles. An intermediate `meadow-canopy-v1` separates the shading treatment from the final tip curl.

Visual inspection shows more readable blue-green shaded leaves and softer crown shading, with less uniformly dark shelf contrast. The curl subtly breaks leaf-edge alignment. It does **not** replace the model's branching architecture: the reference still has fuller rounded crowns and different sunlit lobe shapes. That remaining silhouette difference requires further authored asset work, not a larger blanket ambient-light value or a new graphics engine.

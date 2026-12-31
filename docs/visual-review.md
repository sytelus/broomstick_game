# Rendered review · iteration 3

These are actual 1280 × 720 browser renders of the application, captured with High quality and the **full rendering pipeline**. Chromium used SwiftShader; `render=full` explicitly enabled the normal High compositor, shadows, and cloud sampling. These images validate rendered output, not hardware frame rate. Adjacent JSON files record each camera and rendering path.

The [reference-matching guide](fidelity.md) documents repeatable captures and comparison landmarks. Exact visual parity has not been established.

## Meadow

![Meadow flight](images/v3/meadow.jpg)

Curved grass blades replace the flat ground cards. Smaller varied flowers, layered shrubs, weathered fences, individual roof tiles, and forested ridges improve the composition. The follow camera places the courier and cottage closer to the opening reference frame. Plant distribution, terrain, and building details still differ.

## Railway

![Railway flight](images/v3/railway.jpg)

A steel lattice trestle spans the wooded valley. The locomotive starts beside the rider and moves independently, with wheel rods and steam. Train proportions, valley geometry, and the camera trajectory remain reconstructed.

## Forest

![Forest flight](images/v3/forest.jpg)

Continuous spline trunks and flowing roots replace segmented tree shapes. The ground uses real grass and fern geometry, moss, and leaf litter; there is no flat colored lane. Blue atmospheric depth and sparse luminous insects support the reference's forest mood. The original forest layout is not reproduced exactly.

## Coast

![Coastal flight](images/v3/coast.jpg)

Water uses a filtered directional wave spectrum, reflections, and irregular foam. Joined cliffs, a coastal village, larger ships, glazing, deck railings, and rigged sailboats replace the earlier simple scene. The cliff forms and ship assets remain visibly procedural.

## Clouds

![Cloud-sea flight](images/v3/clouds.jpg)

A bounded 3D density field replaces solid cloud stacks. Raymarching provides soft silhouettes, depth shading, gaps, and taller distant billows. The reference's exact weather field, sun position, and moving cloud composition are not available.

## City

![City flight](images/v3/city.jpg)

The city adds facade details, rooftops, marina boats, racecars, barriers, balloons, a late golden portal, and softened planar reflections on wet asphalt. A higher opening camera descends toward street level in cinematic mode. Architecture, street layout, and lighting still need authored reference-matched assets for literal parity.

![City street-level flight and the late portal reveal](images/v3/street/city.jpg)

This additional pose uses travel 190m and altitude 8m to check the racing section and portal reveal.

## Character and motion

The courier now has softer cel shading, a textured canvas bag, attached pocket/bow outlines, a curved bob, an asymmetric wind-driven dress, bent seated limbs, and a sweeping straw fan. Camera paths include chapter-specific dives and climbs. Facial proportions, cloth behavior, and animation remain procedural approximations rather than the original rig and clips.

Earlier screenshots remain under `images/*-v2.jpg` as a record of the previous iteration. They used the software compatibility path and a different viewport, so they are qualitative history rather than pixel-aligned benchmarks.

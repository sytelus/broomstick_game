# City harbor construction

The city chapter and race chapter deliberately use separate environments. The
reference changes from an elevated marina flight and close skyline flybys to a
low waterfront street race. `src/city.js` dispatches the existing race world and
its spiral portal, while `src/harbor-city.js` owns the elevated harbor.

## Coordinates and flight clearance

The rider travels toward negative Z. The shoreline runs along X=10, the road
center is X=-8, and the dense skyline is west of X=-20. The marina is on the
positive-X side. The authored city path stays in X=10..44 above Y=24, clear of
boat masts and promenade lamps. A close stepped, rounded glass tower at (-15, 35) stops
at X=-3.5, allowing a facade flyby without a wall across the flight lane.

The citadel island is at (110, -345); the passenger liner is at (255, -344).
The outer breakwater is X=184. These are world-space landmarks and retain
parallax as the rider moves. They are not attached to the camera. The seabird
is an animated companion ahead of the rider; its wings articulate separately.

## Rendering

- `city-facades.js` generates six seeded 512×1024 albedo/emission atlas pairs.
  Windows contain frames, mullions, blinds and variation in room lighting.
  An instanced vertex hook uses each building's dimensions to keep windows
  approximately 2.4 m wide and floors 3 m tall. Roof faces suppress emission.
  Cornices, corner posts, balconies, parapets and rooftop equipment remain
  physical geometry so close flybys have depth.
- `harbor-city.js` batches repeated architecture and marine fittings by
  geometry/material. Yacht hulls are curved meshes with separate cabins,
  glazing, railings, fenders, running lights and occasional rigged masts.
  Pier lengths, boat dimensions and empty berths vary using a fixed seed. A fogged heightfield
  behind the city provides the distant headland.
- `harbor-water.js` uses one planar reflection target for the entire harbor.
  Animated normal sampling distorts the reflection; a short anisotropic blur
  breaks reflected windows into ribbons. The procedural moon glint supplements
  the reflection. Quality selects a 256, 512 or 768 pixel target; software
  rendering caps the high setting at 512. Reflection recursion is prevented,
  celestial backgrounds are omitted, and temporary visibility changes are
  restored even if rendering fails. `dispose()` releases the target.

All facade textures and geometry in these modules are authored procedurally in
this repository. The existing local ground texture is reused for harbor masonry.
There are no remote runtime assets and no added music.

## Reference and limits

The marina hero composition is the reference's approximately 127-second view.
Its skyline occupies the left side, marina fills the lower right, and a lit
island and liner anchor the distance. The clip also contains a steep aerial
bank and close street cuts. The playable chapter interpolates a continuous
waterfront path; it does not reproduce all of those edited camera cuts.

This is a detailed reconstruction from visible frames. The original models,
materials, lighting rig and production scene are unavailable. Future work can
replace individual building/boat families with authored local meshes while
keeping the layout, batching, collision and quality interfaces unchanged.

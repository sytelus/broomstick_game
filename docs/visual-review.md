# Rendered review · complete journey

The ten chapters cover every distinct environment observed in the full reference clip. See the [coverage audit and game rules](environments.md) for timestamps, playable extensions and completion conditions. This is environment coverage, **not a claim of exact visual parity**.

These are actual 1280 × 720 browser renders captured in High quality using the full rendering pipeline. Chromium used SwiftShader; the adjacent JSON files record the camera, chapter and rendering settings. These validate visual output, not hardware frame rate. Source assets, shaders and all generated scenery are local to the repository.

## 1 · Meadow

![Meadow flight](images/v4/meadow.jpg)

Dense curved grass, varied flowers, cottage, windmill, laundry, grazing cattle and wooded ridges establish the departure. The route continues for 300m. Terrain and vegetation placement remain reconstructed.

## 2 · Railway

![Railway flight](images/v4/railway.jpg)

The steam train runs independently beside a lattice trestle over a wooded valley. A 320m route provides a bridge-side dive and climb. Collision bounds cover the solid bridge/train structures.

## 3 · Whispering woods

![Forest flight](images/v4/forest.jpg)

Continuous trunks and roots, textured terrain, ferns, grass and luminous wings fill a 320m enclosed forest route.

## 4 · Flowering highlands

![Flowering highlands](images/v4/highlands.jpg)

The previously missing open flower hills are now a full 320m chapter: pink flowering banks, winding track, rocks, tree belts and layered ridges. Fine vegetation carries the close view; textured terrain supports the distance.

## 5 · Coast

![Coastal flight](images/v4/coast.jpg)

Cliffs, coastal village, sea stacks, large ships and rigged sailboats frame a 360m route. The ships and cliff forms remain procedural reconstructions.

## 6 · Storm

![Storm crossing](images/v4/storm.jpg)

Dark rolling water, heavy rain, low volumetric cloud, distant lightning and gentle crosswinds form the missing 340m weather crossing. The storm disables the sunny HDR background. Wave-height checks keep the broom above the surface.

## 7 · Cloud ocean

![Cloud ocean](images/v4/clouds.jpg)

The 340m route rises above the weather through soft volumetric billows. A passing passenger jet and contrails recreate the cloud sequence's prominent moving landmark.

![Airliner passing above the clouds](images/v4/flyby/clouds.jpg)

The flyby capture uses travel180m, altitude30m and time20s.

## 8 · Moonlit harbor

![Moonlit harbor](images/v4/city.jpg)

Skyline, marina, rooftops, balloons and airborne fireworks now have their own 320m overflight, with no prematurely visible portal.

## 9 · Midnight circuit

![Midnight circuit](images/v4/race.jpg)

A separate 320m street race has overtaking traffic, starting grid, floodlights, barriers, wet reflections and fireworks. The late golden portal requires the player to line up near 14m altitude before proceeding home.

## 10 · Homecoming

![Moonlit countryside](images/v4/homecoming.jpg)

The portal leads into a 280m rural descent with hills, hedges, villages and a familiar cottage.

![Final cottage approach](images/v4/arrival/homecoming.jpg)

The final approach is marked by lanterns and a visible landing circle. The returning windmill and laundry tie the ending to the opening countryside. Manual flight ends when the player centers the broom over the circle and descends below 6m.

## Remaining visual work

The game now has all visible settings and a playable beginning-to-end loop. Character animation, exact terrain/architecture, original camera motion and asset fidelity still differ from the video. Hardware performance needs separate testing; software-rendered screenshots do not establish a frame-rate target.

Historical iterations remain in `images/v3/` and `images/*-v2.jpg`. V3 used a six-chapter index order; current review URLs should use stable names such as `chapter=storm`.

# Authored broom courier

`courier.glb` is a local, editable character asset created for this project. It contains a connected dress and sleeve surface, shaped head with painted eyes and eyebrows, a broad bob, angular folded ribbon, tailored canvas satchel and woven straps, bent legs, hands, a deformation rig, vertex-painted colors and three baked flight clips. The existing broom and cat remain procedural props in `src/rider.js`.

The model is a visual reconstruction, not an extracted original asset. No downloaded character model, reference-video frame, soundtrack, external texture, generator account or remote inference service is used to build or run it. This directory's project-authored files have no separate license declaration; the CC0 tree notices in the parent directory apply to those tree assets only.

![Three-quarter rider and broom proof](preview.png)

## Use the checked-in asset

Normal game development needs only the documented Node workflow:

```sh
npm ci
npm run dev
```

Blender is **not a runtime or npm-build dependency**. The browser loads the checked-in GLB and uses its embedded vertex colors; there are no additional image requests for the character.

## Rebuild or edit

The asset builder was tested with **Blender 4.3.2**. Blender's action/export APIs can change across versions; a different release should be checked before relying on its output.

From the repository root:

```sh
blender --background --threads 1 --factory-startup --python tools/build-rider.py
```

This creates `courier.blend`, `courier.glb` and `build-info.json` in this directory. It uses Blender's bundled Python only. Geometry, colors and poses are deterministic; binary file metadata need not be byte-identical between saves. The `.blend` is compressed and backup `.blend1` files are disabled by the builder.

Before committing a rebuilt asset, refresh its preview and the byte sizes/hashes
in this directory's `manifest.json` and `public/assets/sources.json`.

The readable source of truth is [`tools/build-rider.py`](../../../tools/build-rider.py). Major editing points are:

- `RINGS` and the dress-surface construction control the continuous torso, armholes, sleeves, broad folds and asymmetric hem. `dress_weights()` assigns the pelvis, chest, arm and hem influences.
- `hair_shape()` and the fringe panels control the broad bob silhouette and nape coverage. The ribbon is a thin folded surface, rather than a thick volume.
- `COLORS`, `cloth_paint()`, `hair_paint()` and `canvas_paint()` author broad color variation into the `Paint` attribute. Blender's Color Attribute paint tools can also edit that attribute.
- `bag_surface()` controls the soft satchel shell; `canvas_patch()` creates shallow rounded rectangular pockets with folded flaps. The straps are flat woven strips with separate edge stitching. Forearms, clasped hands, shins and slippers use explicit seated landmarks.
- The final rig/actions section creates the deform bones and exports the `Hover`, `Cruise` and `Boost` actions. Arm IK constraints keep the hands on fixed handle targets; the glTF exporter bakes those constraints into ordinary bone transforms.

For manual art edits, open `courier.blend` and save the edited source before exporting. Re-running the builder overwrites manual `.blend` edits, so important manual changes should either be incorporated into the script or kept in a clearly named separate source file. Export selected character meshes and `CourierRig` as GLB, using Actions, forced animation sampling, skins and vertex colors. Do not include the hand-target helpers as visible objects.

## Asset and animation contract

| Property | Checked-in asset |
| --- | --- |
| Mesh triangles | 50,716, before runtime outlines and procedural props |
| Mesh vertices | 26,366 in the Blender source; GLB may split vertices at attribute boundaries |
| Materials | 8 shared material groups |
| Deformation bones | 29, including 8 hem bones |
| Clips | `Hover`, `Cruise`, `Boost` |
| Runtime geometry | 23 draws and 105,820 triangles including current broom, cat and outlines in the isolated reference view |
| Coordinates | Game Y-up, forward `-Z`, saddle at the origin; Blender coordinates are converted by the builder/exporter |

The `Paint` vertex colors are linear values. At runtime, `src/rider.js` replaces the exported materials with a feathered toon ramp, adds restrained skeleton-sharing outlines, and blends clips by flight speed. Full Hover is used at speed 0, full Cruise at 9.5, and full Boost at 24. The animation mixer uses absolute time so chapter changes and deterministic captures remain repeatable.

The current API is `createRider() → { group, ready, update, dispose }`. Wait for `ready` before displaying or capturing the character. `update(time, { speed, bank, pitch, ambientFill })` leaves outer movement and banking to the flight controller. `group.userData.character` records the asset URL, bone count, clip names, current clip weights and ambient fill. Bone names are sanitized by the glTF loader: Blender `Hem.0` becomes runtime `Hem0`.

`ambientFill` defaults to zero. Dark forest, storm and night chapters use a small value around `0.12`, adding the painted albedo multiplied by this amount to the toon material's emissive contribution. This is illustrated readability art direction, not simulated global illumination: it keeps navy fabric and tan canvas recognizable where the toon shader receives little direct light. It is color-tinted rather than white emission. Skin also receives a constant 0.10 paint floor and canvas 0.035, so their base colors remain legible under backlighting; other materials retain a zero daytime floor. Each material has a separate shader program cache key.

Small additive head, bag and hem rotations are applied after animation. Their unmodified quaternions are restored before the next mixer update: Three.js can skip writing a track whose sampled value is unchanged, so relying on `setTime()` alone would accumulate offsets while paused.

The broom in `src/rider.js` uses one closed, ribbed, vertex-painted straw envelope, 22 fine tapered reeds and 22 fine edge fibers. The solid fan supplies its silhouette; the separate fibers supply frayed edges. This reduces the disconnected wire appearance while retaining the existing brush animation and merged material batches.

See [`docs/rider-visual-fidelity.md`](../../../docs/rider-visual-fidelity.md) for the current visual comparison and remaining gaps.

## Validation and limits

The exported asset was loaded and rendered in a real browser with all eight meshes recognized as `SkinnedMesh`. The isolated check found no browser/shader errors or invalid transforms. One hundred repeated updates at an identical timestamp produced no quaternion drift; rewinding time produced the same pose. Clip weights were checked at the game's actual idle/cruise/boost speeds. Baked hand targets stayed within 0.000001 m across sampled times and clips.

After a mesh or export change, inspect rear, front and three-quarter views, watch all three clips, and then review the actual game follow-camera view. The small face, cloth folds, bow and backpack are authored approximations; these files do not claim to reproduce the original video's underlying geometry or animation exactly.

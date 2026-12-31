# Rendering decision · December 2026

The reference needs matching assets, lighting, composition and motion. An engine
upgrade does not reconstruct those inputs. We retain the playable browser build
and use current rendering features that fit its existing shaders and ten scenes.
This is an implementation decision, not a claim of exact visual parity.

## Engines checked

| Candidate | Current primary documentation | Decision for this project |
| --- | --- | --- |
| Three.js r188 | [Release](https://github.com/mrdoob/three.js/releases/tag/r188), [migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide#187--188) | Adopted and pinned. Its WebGL renderer retains our custom GLSL, instancing and compositor while adding native sunlight cascades. |
| Three.js WebGPURenderer / TSL | [Renderer guide](https://threejs.org/manual/pages/webgpurenderer), [GTAO](https://threejs.org/docs/pages/GTAONode.html), [SSGI](https://threejs.org/docs/pages/SSGINode.html) | A future backend migration, not a switch. Current ShaderMaterial, onBeforeCompile and EffectComposer work would need conversion. Async initialization and fallback also need validation. WebGPU alone does not change the authored image. |
| Babylon.js 9.40.0 | [Release](https://github.com/BabylonJS/Babylon.js/releases/tag/9.40.0) | A viable browser engine with a broader integrated toolset. Rebuilding the game around it would spend effort on API migration without supplying the missing models or motion. |
| Unreal Engine 5.9 | [Release notes](https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-5-9-release-notes) | Strong candidate for a separately scoped native game. Its experimental WebAssembly/WebGPU target uses mobile rendering tiers and does not support Nanite, Virtual Shadow Maps or hardware ray tracing. Native-renderer demonstrations are not evidence of equivalent browser output. |
| Godot 4.8 | [Release](https://github.com/godotengine/godot/releases/tag/4.8-stable), [web export](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) | Useful editor and animation workflow. Browser export uses WebGL2 Compatibility, not Forward+/Mobile. A rewrite would not automatically improve this project's foliage or image matching. |

The version numbers above are a research snapshot, not a promise to track latest
releases automatically. The lockfile is the reproducible dependency definition.

## Techniques implemented

**Native cascaded sunlight.** [SunLight](https://threejs.org/docs/pages/SunLight.html)
fits two shadow regions to the camera. This gives nearby cloth, foliage and props
more useful shadow resolution than one large fixed orthographic shadow. Wind
deformation is included in the new trees' custom shadow materials. Main-camera
shadow captures are refreshed once per changed frame; auxiliary reflection and
transparency passes reuse them. Low quality disables shadows.

The visible photographic HDR is preserved. Its exceptional solar hotspot is
bounded to 8 linear luminance only in the temporary image used to prefilter diffuse/specular ambient
lighting, preventing the environment from adding a second unshadowed sun over
the shadow-casting light. Ordinary sky values and the displayed sky are untouched.

**Depth-aware contact shading.** [N8AO 2.1.2](https://github.com/N8python/n8ao)
reads the scene's actual beauty depth, including alpha-clipped and deformed
geometry. Full-rendering High/Balanced use half-resolution AO with spatial denoising; temporal
accumulation is disabled because the rider and leaves move even when the camera
does not. AO is disabled over the storm/cloud volumes, where screen-space surface
occlusion is inappropriate. SMAA, restrained bloom and one final OutputPass
complete the linear-color pipeline. Detected software renderers skip postprocessing
unless `render=full` explicitly requests it; Low always uses the direct renderer.

The N8AO package's optional postprocessing adapter would pull a peer dependency
whose current stable release excludes Three r188. We therefore vendor only the
CC0 standalone Three pass and its dependencies, with a documented adapter-removal
patch in [src/vendor/n8ao/README.md](../src/vendor/n8ao/README.md). There is no
forced npm peer resolution or runtime CDN dependency.

**Authored vegetation with measured detail levels.** The meadow, highlands and
homecoming use locally hosted CC0 maple, beech and chestnut glTF assets from
[tevy.dev](https://tevy.dev/docs). Meshopt compresses geometry; KTX2/Basis compresses
textures. Three model detail levels, spatial instancing, frustum culling and
lower-detail distant trees control cost. The asset manifest pins source URLs,
sizes and SHA-256 hashes. GPU resources belong to each world; the shared cache
holds only compressed bytes so eviction cannot invalidate another chapter.

**Layered ground materials.** The opening lane has geometrically depressed wheel
ruts, metre-scaled photographic normal/roughness maps, a broken grass spine,
irregular turf blending, smaller embedded stones and irregular clear-coated water
pockets. It uses the existing environment map, without another full-scene planar
reflection pass for each puddle.

Character authoring and the original clip's uncertain provenance are documented
in [reference-provenance.md](reference-provenance.md). The current tooling research
includes TRELLIS.2, hosted Hy3D 3.6, Tripo H3.5 and conventional rigging workflows.
No generation provider was used or represented as authenticated access.

## Techniques deliberately deferred

- Three's [LightMapper](https://threejs.org/docs/pages/LightMapper.html) is a WebGPU
  feature and does not cover the scene's instanced/skinned geometry as a drop-in.
- [LightProbeGridWebGL](https://threejs.org/docs/pages/LightProbeGridWebGL.html)
  offers local indirect-light probes. Baking many cubemaps at startup would
  increase loading cost; a useful adoption needs a deliberate offline bake and
  chapter-specific probe layout. The present build does not claim probe GI.
- Real-time cloth simulation, facial rigging and millions of character polygons
  are lower priorities than a correct silhouette, hand placement and hem motion.
- A native engine migration remains an option if downloadable delivery becomes
  acceptable. It should be tested with the same assets and camera before moving
  the entire game.

## What still prevents an exact match

No original source project, character rig, asset bundle or camera track was
verified. A video also leaves hidden surfaces unspecified. The coastal ships,
city architecture, terrain silhouettes and some vegetation still need individual
art direction; current coverage of all ten settings does not establish fidelity.

Use fixed real-render captures and visible landmarks to judge each change. The
JSON beside each screenshot records backend, effects, quality, camera and draw
statistics. Functional tests deliberately bypass rasterization. Software WebGL
checks catch shader failures but cannot establish hardware frame rate, native
engine performance, or pixel equivalence to the reference.

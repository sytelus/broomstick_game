# Assets and provenance

All assets needed at runtime are stored in this repository. The application does not fetch them from the original video, an image-generation service, or a texture host while playing.

The per-file record is [public/assets/sources.json](../public/assets/sources.json). Keep that manifest synchronized with additions and replacements.

| Files | Origin | Status |
| --- | --- | --- |
| `ground-*.jpg` | Poly Haven `aerial_grass_rock` | CC0-1.0 color, OpenGL normal, and roughness maps. |
| `path-*.jpg` | Poly Haven `forest_ground_04` | CC0-1.0 color, OpenGL normal, and roughness maps. |
| `dirt-*.jpg` | Poly Haven `stony_dirt_path` | CC0-1.0 color, OpenGL normal, and roughness maps. |
| `cottage-*.jpg` | Poly Haven `plastered_stone_wall` | CC0-1.0 color and OpenGL normal maps. |
| `roof-*.jpg` | Poly Haven `clay_roof_tiles` | CC0-1.0 texture pair retained for future roof refinement. |
| `bark-*.jpg` | Poly Haven `bark_willow` | CC0-1.0 color, OpenGL normal, and roughness maps. |
| `moon-color.jpg` | NASA CGI Moon Kit, LROC/LOLA | Local 2K lunar albedo; NASA media guidelines, credit and hash in the manifest. [Source and usage](../public/assets/moon-README.md). |
| `daylight.hdr` | Poly Haven `kloofendal_48d_partly_cloudy` | CC0-1.0 daylight environment. |
| `coast-rock-*.jpg` | Poly Haven `marble_cliff_01`, Amal Kumar | CC0-1.0 cliff scan: 2K color/OpenGL normal, 1K roughness, 6.28 MB combined. [Material provenance](../public/assets/coast-rock-README.md). |
| `leafy-branch.png` | Generated specifically for this project | Local canopy cutout; provenance is recorded separately from the CC0 assets. |
| `meadow-grass.png` | Generated specifically for this project | Middle-distance sward cutout; close meadow/forest vegetation uses grass-blade and leaf geometry. |
| `public/fonts/*` | Google Fonts: DM Sans and Italiana | SIL Open Font License; notices are included alongside the fonts. |
| `public/models/{sugar-maple,european-beech,horse-chestnut}/lod*.glb` | tevy.dev, pinned version 1 | CC0-1.0 models; three detail levels with embedded KTX2 textures and Meshopt geometry. Source URLs, byte sizes and SHA-256 hashes are in the manifest. About 20.91 MB combined. |
| `public/codecs/basis/*` | Basis Universal, distributed with Three r188 | Apache-2.0 transcoder and included license; runs locally in workers. Meshopt's decoder is bundled from Three. |
| `src/vendor/n8ao/*` | N8AO 2.1.2 | CC0-1.0 standalone ambient-occlusion pass. Upstream archive/hash and the small adapter-removal patch are documented alongside the source. |
| `public/models/rider/*`, `tools/build-rider.py` | Authored locally for this project | Editable Blender source, exported skinned GLB, three flight clips, build script and [separate hash manifest](../public/models/rider/manifest.json). No Blender dependency at runtime. |
| Other environment geometry, broom and cat | Project source modules | Procedural meshes generated in the browser, including the highlands, homecoming, cattle and airliner. |
| `src/coast*.js`, `src/harbor-city.js`, `src/city-facades.js`, `src/harbor-water.js` | Authored locally for this project | Cliff/vessel/harbor geometry, seeded facade atlases, sea normals and ship labels; reuse existing local CC0 surface textures. No external model or texture service is required. |
| Canvas weave, cattle patches, water normals, cloud density/noise | Project source modules | Small procedural textures generated locally; no external generator is contacted while playing. |

Poly Haven's license information is at https://polyhaven.com/license. The original clip's footage, soundtrack, source code, and models are not distributed here. The application code currently has no separate repository-wide license declaration; the asset notices above are not a license for the entire project.

## Replacing an asset

1. Put the file under `public/assets/` or `public/models/` and update its manifest entry with the source and license/provenance.
2. Keep color-space handling correct: color maps are sRGB, while normal and roughness maps are linear data.
3. For vegetation, preserve alpha and test the silhouette against both bright sky and dark foliage. Verify shadow behavior as well as the visible cutout.
4. Check a production build. It should contain the asset under `dist/assets/` or the corresponding copied public path, without depending on an absolute path from a developer's computer.

The files are ordinary Git objects rather than LFS pointers. This makes a normal clone self-contained. Avoid committing intermediate image exports, duplicate resolutions that are not used, or reference-video downloads. Texture resolution and transparency overdraw should be budgeted alongside polygon counts.

## Model ownership and loading

`src/model-assets.js` configures GLTFLoader with the bundled Meshopt decoder and
locally hosted Basis transcoder. Each environment parses its own geometry and
materials; only compressed model bytes are shared. Its `ready` promise includes
mesh decoding, texture transcoding and scene attachment. Cancellation must dispose
late results rather than attaching them to an evicted world. Custom wind shadow
materials are released by the model field's disposal hook.

The trees use alpha-masked leaf clusters rather than sorted transparent surfaces.
Keep all three detail levels consistent when changing scale, origin, material or
wind deformation. An upstream maximum triangle count includes seasonal variants;
the loader selects summer foliage, so the visible count is lower.

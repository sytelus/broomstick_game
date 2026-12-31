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
| `daylight.hdr` | Poly Haven `kloofendal_48d_partly_cloudy` | CC0-1.0 daylight environment. |
| `leafy-branch.png` | Generated specifically for this project | Local canopy cutout; provenance is recorded separately from the CC0 assets. |
| `meadow-grass.png` | Earlier generated prototype | Preserved with its provenance; the meadow/forest now use real grass-blade geometry. |
| `public/fonts/*` | Google Fonts: DM Sans and Italiana | SIL Open Font License; notices are included alongside the fonts. |
| Courier and environment geometry | Project source modules | Procedural meshes generated in the browser, including the highlands, homecoming, cattle and airliner. |
| Canvas weave, cattle patches, water normals, cloud density/noise | Project source modules | Small procedural textures generated locally; no external generator is contacted while playing. |

Poly Haven's license information is at https://polyhaven.com/license. The original clip's footage, soundtrack, source code, and models are not distributed here. The application code currently has no separate repository-wide license declaration; the asset notices above are not a license for the entire project.

## Replacing an asset

1. Put the file under `public/assets/` and update its manifest entry with the source and license/provenance.
2. Keep color-space handling correct: color maps are sRGB, while normal and roughness maps are linear data.
3. For vegetation, preserve alpha and test the silhouette against both bright sky and dark foliage. Verify shadow behavior as well as the visible cutout.
4. Check a production build. It should contain the asset under `dist/assets/` or the corresponding copied public path, without depending on an absolute path from a developer's computer.

The files are ordinary Git objects rather than LFS pointers. This makes a normal clone self-contained. Avoid committing intermediate image exports, duplicate resolutions that are not used, or reference-video downloads. Texture resolution and transparency overdraw should be budgeted alongside polygon counts.

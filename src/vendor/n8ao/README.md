# Vendored N8AO 2.1.2

Source: https://github.com/N8python/n8ao, npm release 2.1.2. License: CC0-1.0; the complete upstream license is in `LICENSE`. `UPSTREAM.json` pins the source archive and SHA-256.

We use the Three.js `EffectComposer` adapter only. The release imports and re-exports the unrelated `N8AOPostPass` adapter, pulling in the `postprocessing` peer package even when unused. Its current peer range excludes our pinned Three r188. To keep clean, reproducible installs without forcing incompatible peers, that one import/re-export and the unused adapter file are omitted. No shading code is changed.

App configuration and resource cleanup live in `../../rendering.js`; do not edit upstream shaders for application tuning. Neural model files are upstream dependencies; neural denoising is not enabled in our quality presets. For an update, unpack the new npm release, repeat the two-line patch, update provenance, and run actual WebGL checks of foliage, transparent clouds, and reflected roads.

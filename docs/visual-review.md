# Rendered screenshots

These are actual browser renders of the checked-in application, not reference frames or concept images. Both were captured at 1100 × 700 with High selected in headless Chromium using SwiftShader. Software-renderer compatibility settings therefore apply: capped pixel density and shadow resolution, without bloom. These captures do not validate hardware-only postprocessing. A hardware-accelerated browser is the intended way to judge motion and performance.

## Meadow

![Meadow flight with branching trees, dense flowers, a cottage, windmill, laundry, and an articulated courier](images/meadow-v2.jpg)

The scene uses locally stored leaf and grass cutouts, textured branching trees, layered flowers and hedges, photographic ground materials, and daylight HDR illumination. The rider has articulated limbs and spring-driven secondary motion; that animation cannot be assessed from a still image.

## Forest

![Forest flight beneath large trees, with grass, roots, butterflies, and cool mist](images/forest-v2.jpg)

The forest shares the detailed vegetation materials and adds large trunks, roots, undergrowth, atmospheric shafts, and butterflies.

## Remaining differences

This is still a procedural reconstruction. Vegetation repetition and card silhouettes remain visible, buildings have simpler shapes, and character motion is procedural rather than an authored animation rig. The railway, coast, clouds, and city need further environment work. These screenshots record the current result; they do not establish exact visual parity with the reference video.

For another review, run the project, choose a chapter from the journey map, and wait for the opening fade to disappear. Use the same viewport and quality setting when comparing revisions. The developer hooks `window.__flight.freezeFrame()` and `window.__flight.resumeFrames()` can hold and resume a rendered frame for capture; they are separate from the in-game pause control.

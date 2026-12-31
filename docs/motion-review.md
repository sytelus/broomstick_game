# Reviewing motion against the source

The motion capture tool produces a small sequence of **real WebGL renders** at explicit source times, optional matching frames from a local reference video, and an HTML comparison with a scrubber. It uses the same trajectory, camera, rider and actors as cinematic playback. It does not bypass drawing, record a large movie, download media or extract audio.

The [motion audit](motion-reference-audit.md) records the observed movement and uncertainty. The implementation's [motion timeline](motion-timeline.md) maps source time to the reconstructed route. Matching a few frames does not prove that manual controls or the motion between samples match; use short, closely spaced samples for an individual movement beat.

## Run a bounded capture

After `npm ci` and installing a Playwright Chromium browser (`npx playwright install chromium`), run from the repository root:

```sh
node scripts/capture-motion.mjs clouds
```

For a side-by-side comparison, supply a local copy of the silent source:

```sh
REFERENCE_VIDEO=/absolute/path/to/reference-silent.mp4 \
  node scripts/capture-motion.mjs clouds
```

Reference extraction requires FFmpeg on `PATH`. The source file stays where it is; only a bounded number of stills are extracted, with audio disabled. Without `REFERENCE_VIDEO`, the HTML still provides the game sequence and metadata, with a clearly empty reference panel.

The script starts its own temporary Vite server, waits for every scene's assets, seeks the runtime to each requested moment, renders it, captures the image, and closes the server/browser. Browser errors, HTTP failures, missing assets, incorrect source time and failed reference extraction cause a nonzero exit. Check `capture.json` for the recorded failure if a capture stops. A failed rerun removes the previous HTML entry page so stale successful results are not mistaken for new captures.

Open **`artifacts/motion-review/index.html`** after a successful run, or serve it through the normal development server at `/artifacts/motion-review/index.html`. Choose a chapter, scrub the samples, or play them with their source timing. Playback holds each still until the next sample; it does not invent intermediate frames. The live-pose link opens the same reproducible moment when a development server is running.

## Choose chapters and times

With no chapter arguments, the default run captures 22 frames:

| Chapter | Chapter-local seconds | Intended check |
| --- | --- | --- |
| Meadow | 0, 1.5, 3.2, 5 | Cat arrival, held launch, acceleration |
| Coast | 8, 10, 12, 16, 20 | Dive, recovery, liner pass, shipping climb |
| Clouds | 3.4, 4.3, 4.9, 5.3, 6 | Full camera/world roll, rider compensation |
| City | 0, 5, 11, 17, 21 | Aerial descent, street canyon, marina, façade, track |
| Homecoming | 8, 10, 12 | Arrival, front-facing hold, wave |

All ten chapter names are accepted. Chapters without a preset use their start, midpoint and end. There is a hard limit of **30 frames per run**. Split larger reviews into separate output directories instead of increasing the limit.

```sh
# A focused four-frame coast review; --times uses chapter-local seconds.
REFERENCE_VIDEO=/absolute/path/to/reference-silent.mp4 \
  CAPTURE_DIR=artifacts/motion-review-coast \
  node scripts/capture-motion.mjs coast --times 7.5,8,8.5,9

# Check the race's matching-speed interaction with a small sequence.
node scripts/capture-motion.mjs race --times 12,14,15,16,17,18
```

`--times` applies to every selected chapter and rejects values outside any selected chapter's duration. The metadata records both chapter-local time and actual `motion.sourceTime` returned by the runtime, so comparison frames follow the current timeline rather than a separate duplicated timestamp table.

## Capture settings and evidence

Defaults are **800 × 450, High quality, full rendering**, one device pixel per CSS pixel. These are still real renders on software Chromium; they do not measure hardware frame rate. Use `CAPTURE_RENDER=auto` for the application's normal software-renderer compatibility path when inspecting timing at lower rendering cost. Record that distinction when comparing results.

| Environment variable | Default / allowed values |
| --- | --- |
| `REFERENCE_VIDEO` | Optional absolute or working-directory-relative local file; never a URL |
| `CAPTURE_DIR` | `artifacts/motion-review`; must be a subdirectory of ignored `artifacts/` |
| `CAPTURE_WIDTH`, `CAPTURE_HEIGHT` | `800`, `450`; bounded to 320–1920 and 180–1080 |
| `CAPTURE_QUALITY` | `high`; also `balanced`, `low` |
| `CAPTURE_RENDER` | `full`; also `auto` |
| `CAPTURE_PORT` | `4177`; another unused local port may be supplied |
| `CAPTURE_TIMEOUT_MS` | `180000`; 1000–600000 |
| `CHROMIUM_PATH` | Optional installed Chromium executable |

`capture.json` stores the source commit, whether the worktree was dirty, browser version, viewport, requested rendering mode, actual source time and the full runtime state for every sample. This includes camera transforms, rider/actor state, route progress, asset readiness and renderer features. An uncommitted worktree is explicitly identified; its commit hash alone cannot reproduce those edits.

Generated game frames, source frames, HTML and metadata all stay under ignored `artifacts/`. Reusing a directory overwrites samples with matching names but does not delete unrelated files; the HTML and manifest reference only the current successful run. The tool and this documentation are portable repository files. Reference media is optional review input and is never a runtime dependency.

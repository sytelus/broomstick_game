# Reference motion audit

This is a visual observation record, not a claim that the original game's physics have been recovered. It covers the silent copy of the [reference clip](https://x.com/askklaus/status/2138261673022804210): **185.400 seconds, 1280 × 720, 30 fps, 5,562 frames**. The scene fades out during 179 seconds; an animated title occupies approximately 180–185.4 seconds.

The strongest matching targets are the **sequence of movement beats, their duration, the rider's size and position in the frame, the camera's pitch/roll, and relative movement past landmarks**. A video does not reveal input latency, acceleration in world units, collision rules, or the original control mapping. Those remain authored gameplay choices.

## Timing and transitions

These are semantic chapter boundaries, with transition windows rather than spurious frame-exact cuts. A new environment often appears while the previous one remains visible. The previously documented `0/15/26/39/55/76/91/115/138/166/179` partition is useful for indexing, but does not locate every visible environment transition exactly.

| Chapter | Useful source interval (seconds) | Transition evidence and motion beats |
| --- | --- | --- |
| Meadow | 0–15 | **0–3:** nearly stationary rear view while the cat joins. **4–6:** lift, posture change and increasing dust. **7–13:** pronounced forward acceleration/low lane flight; nearby fences and vegetation sweep past. **14–15:** bank toward the railway; train already visible by 12. |
| Railway | 15–26 | **15–16:** grass beside track becomes the high viaduct. **17–19:** close carriage/locomotive-side pass. **20–22:** rider advances beside and past the engine. **23–24:** bridge/train fall away to the left; **25–26:** descending toward canopy. |
| Forest | 26–39 | **26–28:** canopy entry and dimming. **29–30:** full blue magical forest. **31–34:** alternating lateral weaves with a much more horizontal rider at 32–33. **35:** waterfall/large-trunk pass. **36–38:** continued low forward flow and bright exit. Full open grass at **39**. |
| Highlands | 39–54 | **39–42:** open meadow crest/descent. **43–45:** low fast flower skim, crouched rider and strong near-ground streaking. **46–49:** long bank in one direction; **50–53:** reversal into the opposite bank. **53–54:** pull up; the coast first becomes visible at 54. |
| Coast | 54–77 | **54–61:** broad high cliff reveal with a comparatively held composition. **62–64:** abrupt, continuous-looking dive down the cliff; camera pitches toward the water and rider becomes much smaller. **65–69:** low water skim with white wake/streaking. **70–72:** close parallel pass along liner's side. **73–76:** rising/stepping over shipping traffic. Dark storm world is established at **77**. |
| Storm | 77–90 | **77–79:** near-wave flight. **80–82:** move through the curling wave/near-water enclosure. **83–85:** regain a level horizon in rain. **86–89:** sustained upward climb into bright cloud; fully above the layer at **90**. |
| Clouds | 90–116 | **90–93:** level cloud-top flight. **93.4–96.0:** one full world/camera roll, detailed below. **96.5–99:** sideways glide/bank; **100–103:** level forward view. **104–108:** passenger aircraft enters and rider passes alongside/over the wing. **110–111:** underbelly overhead, then aircraft recedes. **112–115:** purple cloud-tunnel descent. City emerges at **116**. |
| City | 116–138 | **116–119:** steep aerial descent/reveal. **120–125:** low street canyon; the nearby façades move much faster than the distant skyline. **126:** transition through the street opening. **127–129:** marina reveal. **130–133:** turn and very close glass façade run. **134–136:** pull away/down toward track; **137–138:** track entry. |
| Race | 138–166 | **138–143:** follow among cars, near vehicle height. **144–149:** rise over the field then dip/bank along track bends. **150–156:** side-on camera keeps the rider and red car in a relatively stable shared composition; hand interaction at 153–155. **157–159:** climb out over city/coast. **160–162:** fireworks view. **163–165:** portal forms and fills the view; **166:** other side begins to appear. |
| Homecoming | 166–180 | **166–168:** high aerial portal exit and rapid descent. **169–171:** lane approach, low mist. **172–173:** deceleration/arrival. **174:** rider turns; **175:** faces the viewer, upright and effectively stationary. **176–178:** farewell wave. **179:** scene darkens; **180:** title on black. |

The visual audit used exact one-second frame samples across the entire clip, then 5 fps sampling for the cloud roll and approximately 3.3 fps for the highlands banks. Ordinary beat endpoints should be treated as approximately ±0.5–1 second. Named transitions can span 1–3 seconds.

## The full cloud roll must not become a small bank

At approximately **93.4–96.0 seconds**, the background makes a complete counterclockwise revolution on screen. The rider remains approximately upright in the frame. This is a composed camera/character effect, not a conventional airplane roll where the rider rotates rigidly with the world.

Approximate **unwrapped image rotation**, positive meaning clockwise on screen:

| Source time | Image rotation relative to the beginning |
| --- | ---: |
| 93.4 s | 0° |
| 93.8 s | −30° |
| 94.2 s | −90° |
| 94.6 s | −170° |
| 95.0 s | −240° |
| 95.2 s | −270° |
| 95.6 s | −320° |
| 96.0 s | −360° |

These angles are visual estimates from the cloud/sea horizon, not camera calibration. They establish one full revolution and its direction. The average rotation is roughly 140°/s; the middle is faster than the ends. Use an unwrapped authored angle curve, since shortest-arc interpolation between 0° and 360° would erase the movement. Convert the screen convention to the renderer's convention explicitly. Keep this cinematic effect separate from normal playable steering and from any reduced-motion option.

Other clear roll beats are smaller: the highlands image tilts counterclockwise by roughly 30–40° around 47.5–48 seconds, crosses back through level around 49.5, and tilts clockwise roughly 30–40° around 51.5–52.5. It returns toward level for the coast reveal. The coast reveal uses a sustained approximately 10–20° clockwise horizon tilt, then a downward pitch that removes the horizon during the dive. Terrain slopes are not always a reliable horizon, so these smaller values are approximate.

## Relative motion and actors

- **Cat:** approaches from the left of the lane in the opening, joins the broom around 2–3 seconds, and becomes a travel companion. Starting the route at full speed loses this entire interaction.
- **Train:** the rider progresses from behind/along the cars to the locomotive, then passes it and leaves the bridge. The train needs its own translation and moving steam; moving only the player past a frozen train gives a different relative-motion cue.
- **Foliage and flowers:** nearby plants sweep rapidly beneath/alongside the rider in the forest and especially 43–53 seconds. Distant terrain moves slowly. The perceived speed comes from depth-dependent motion and closeness to terrain, not simply a wider field of view.
- **Ships and waves:** the liner is a close, large parallel wall at 70–72 seconds, followed by an elevated shipping-traffic view. The storm's moving crests, spray and curling water matter independently of the camera path. A static water plane cannot supply these cues.
- **Aircraft:** a distinct encounter at 104–111 seconds, including wing-relative and underbelly views. It is not a small distant sky decoration.
- **City actors:** balloons enter the near street view around 124–125 seconds; gulls cross the skyline/marina view around 126–128; fireworks grow and disappear above the city later. Their motion should follow the source clock, not random restart phases.
- **Race cars:** move with and around the rider. The 150–156-second side view matches speeds long enough for the hand interaction: arm out around 153, driver glove reaching at 154, release around 155. This is a specific staging beat, not another rear chase shot.
- **Home:** the end needs a true arrival, front-facing pose and wave. Continuing forward while showing a generic cruise animation cannot match it.

## Cuts, morphs and what can be measured

No clear hard cut was found by the whole-clip FFmpeg scene-change pass at a threshold of 0.15. The maximum score was approximately **0.104 at 78.7 seconds**, during the storm. This is corroborating evidence, not proof that the entire clip is one physical camera take: smooth edits, transitions and changing geometry can preserve low frame differences. Several passages have montage-like changes in scale and composition, notably the cliff dive, city route and portal.

Do not derive world velocity from scene-score values, blur streaks or isolated pixel displacement. Unknown focal length, camera motion, moving subjects, altered scene scale and transitions make that underdetermined. Reliable measurable targets here are source time, screen direction, full-roll count, approximate framing and landmark ordering. Recovering exact controls would require original gameplay/input data; reproducing the visible sequence does not establish identical manual handling.

## Implementation priorities and blind spots

1. Drive cinematic playback from a **source-time timeline** with authored progress curves. A fixed 9.5-world-unit cruise over the existing 3,220-unit route lasts about 339 seconds before other holds, whereas the visible scene sequence is about 180 seconds. Uniformly doubling speed would still lose the opening hold, coast reveal, dive, car interaction and landing.
2. Separate **trajectory, camera framing, character pose and actor clocks**. The original deliberately keeps or changes these relationships at different times. In particular, the cloud roll needs rider compensation and the race needs a side camera with matched car motion.
3. Replace generic sinusoidal camera orbit with the observed beat curves. Long horizon holds and carefully timed reversals carry more of the feel than continual camera wandering.
4. Use continuous speed-dependent camera effects. A sudden FOV target change at a speed threshold can create an artificial zoom beat absent from the source. Preserve rider screen size deliberately during fast passages.
5. Avoid a stop at every path waypoint. Segment-by-segment zero-velocity easing creates a repeated surge/stop rhythm; the source's forest, meadow and city passages continue flowing between turns. Author stops only where visible.
6. Make time behavior reproducible: pause must freeze simulation, animation, actors and camera together; seeking to a source time should reproduce the same composition; low frame rate should not slow the authored timeline or produce a large integration jump. Test these properties in a small deterministic suite, rather than generating large video recordings.
7. Give manual flight a separate, understandable tuning model for acceleration, braking, vertical response and bank. Visible cinematics can guide its character, but the clip alone cannot certify that the controls feel exactly like an unknown original implementation.

## Repeating the audit

The source video and generated contact sheets are local reference material under ignored `artifacts/motion-audit/`; they are not required to run the game and are not committed to the public repository. A local copy of the silent reference was used at `/workspace/reference/reference-silent.mp4`. See [reference provenance](reference-provenance.md) for the source and asset policy.

Example whole-clip, exact-second contact sheets (requires FFmpeg with `drawtext`):

```sh
mkdir -p artifacts/motion-audit
ffmpeg -i /path/to/reference-silent.mp4 \
  -vf "select='not(mod(n,30))',scale=320:180,drawtext=text='%{pts\\:hms}':fontcolor=white:fontsize=17:box=1:boxcolor=black@0.6:x=5:y=5,tile=6x6" \
  -an -fps_mode vfr artifacts/motion-audit/labeled-%02d.jpg
```

The audit's useful review moments are **0, 3, 7, 17, 21, 32, 44, 48, 52, 58, 63, 67, 71, 81, 89, 93.4–96.0, 107, 110, 117, 123, 127, 132, 141, 154, 164, 171, 175 and 177 seconds**. Compare short moving windows at these points; still screenshots alone miss the full roll and matching-speed interactions.

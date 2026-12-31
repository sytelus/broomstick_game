/**
 * Rider-space pose samples. No clock, previous frame or random state is read:
 * the same inputs produce the same pose when paused, rewound or captured.
 * Distances/angles use metres/radians; speed, lift and acceleration describe
 * the rider's perceived movement, not a chapter's scaled scenery travel.
 */
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const smooth = (min, max, value) => {
  const t = clamp((value - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
};
const envelope = (time, start, peak, release, end) =>
  smooth(start, peak, time) * (1 - smooth(release, end, time));

/** Source-time accents supplement the physical response only in reference mode. */
function referenceTuck(chapter, time) {
  if (time === undefined) return { tuck: 0, upright: 0 };
  const sections = {
    forest: [[28.4, 30.1, 33, 34.8]],
    highlands: [[41.8, 43, 45.2, 46.4], [49, 50, 51.3, 52.4]],
    coast: [[60.8, 62, 64.1, 65.6]],
    race: [[138, 139.4, 148.8, 150.3]],
  };
  return {
    tuck: Math.max(0, ...(sections[chapter] ?? []).map((range) => envelope(time, ...range))),
    upright: chapter === "clouds" ? envelope(time, 104.8, 106, 108, 109.2) : 0,
  };
}

function sampleCatBoarding(chapter, referenceTime) {
  if (chapter !== "meadow" || referenceTime === undefined || referenceTime >= 3.55) {
    return { position: [0, 0, 0], rotation: [0, 0, 0], compression: 1, phase: "mounted" };
  }
  // The source cat runs along the left verge, then jumps onto the REAR of the
  // broom at approximately 2–3 s. A quintic arc has zero velocity at touchdown.
  const t = Math.max(0, referenceTime);
  const u = clamp((t - .5) / 2.5, 0, 1);
  const travel = u * u * u * (u * (u * 6 - 15) + 10);
  const arc = Math.sin(Math.PI * u) ** 2;
  const approach = smooth(0, 1.55, t);
  const landing = envelope(t, 2.87, 3.08, 3.13, 3.55);
  return {
    // The early bound reaches the clear lane edge by 1.5 s. A grounded cat at
    // this foreground depth falls below the current desktop camera's frame;
    // lifting during approach keeps the entire boarding action readable.
    position: [(-4.2 + approach * 2.1) * (1 - travel), -2.7 * (1 - travel) + arc * .72, (3 - approach * .8) * (1 - travel)],
    rotation: [-arc * .46 + landing * .12, -(1 - travel) * .85, -arc * .17],
    compression: 1 - landing * .13,
    phase: t < .5 ? "approaching" : t < 3 ? "jumping" : "settling",
  };
}

export function sampleRiderMotion(time, inputs = {}) {
  const t = Math.max(0, finite(time));
  const speed = clamp(finite(inputs.speed), 0, 60);
  const bank = clamp(finite(inputs.bank), -1.2, 1.2);
  const pitch = clamp(finite(inputs.pitch), -.9, .9);
  const lift = clamp(finite(inputs.lift), -30, 30);
  const acceleration = clamp(finite(inputs.acceleration), -20, 20);
  const turn = clamp(finite(inputs.turnRate), -1.5, 1.5);
  const referenceTime = inputs.referenceTime != null && Number.isFinite(Number(inputs.referenceTime))
    ? Math.max(0, Number(inputs.referenceTime)) : undefined;
  const cue = referenceTuck(inputs.chapterId, referenceTime);
  const flight = smooth(2, 9.5, speed);
  const fast = smooth(12, 24, speed);
  const dive = smooth(1.5, 13, -lift);
  const climb = smooth(1.5, 12, lift);
  const thrust = Math.max(0, acceleration / 20);
  const braking = Math.max(0, -acceleration / 20);
  const tuck = clamp(Math.max(fast * .56, dive * .9, cue.tuck) + thrust * .18 + climb * .12, 0, 1)
    * (1 - cue.upright * .85);
  const boost = clamp(Math.max(fast, tuck * .86), 0, 1);
  const wind = clamp(speed / 24, 0, 1.35);
  const flutter = inputs.reducedMotion ? 0 : 1;
  // Two mild wake frequencies; the large movement comes from directional load,
  // never from a perpetual full-body sine wave. Each material has its own phase.
  const wake = (phase) => flutter && wind
    ? wind * (Math.sin(t * 4.3 - phase) * .65 + Math.sin(t * 6.7 - phase * .8) * .35) : 0;
  const lateralLoad = clamp(bank * .22 + turn * .32, -.55, .55);
  const longitudinalLoad = clamp(acceleration * .009 - lift * .004, -.22, .22);
  const rotations = {
    Pelvis: [-tuck * .1 + braking * .025, 0, -turn * .018],
    Chest: [-tuck * .46 + braking * .055 - climb * .018, -turn * .025, -turn * .035],
    Head: [tuck * .15 - pitch * .16, -turn * .15, -bank * .24],
    Bag: [longitudinalLoad * .35 + wake(.8) * .009, turn * .025, -lateralLoad * .22],
  };
  for (const [side, sign] of [["L", 1], ["R", -1]]) {
    rotations[`Hair${side}`] = [wind * .028 + longitudinalLoad * .24 + wake(sign * .65) * .018, 0, -lateralLoad * .16];
    rotations[`Bow${side}`] = [wind * .04 + longitudinalLoad * .28 + wake(sign * .7 + 1) * .025, 0, -lateralLoad * .18 + wake(sign + 2) * .01];
    rotations[`Shin${side}`] = [-tuck * .18 + longitudinalLoad * .12, 0, -lateralLoad * .07];
    rotations[`Foot${side}`] = [-tuck * .09, 0, -lateralLoad * .025];
  }
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    // All segments trail the same airflow in rider space; local bone axes in the
    // glTF differ by ~180 degrees and cannot be used as a shared wind direction.
    rotations[`Hem${i}`] = [
      -wind * .055 - longitudinalLoad * .36 - dive * .045 + wake(i * .5) * .018,
      0,
      -lateralLoad * .25 + wake(i * .55 + 1) * .012 * Math.cos(angle),
    ];
  }
  const boarding = sampleCatBoarding(inputs.chapterId, referenceTime);
  return {
    clipTime: inputs.reducedMotion ? 0 : Number.isFinite(inputs.animationPhase) ? Math.max(0, inputs.animationPhase) : t,
    weights: { Hover: 1 - flight, Cruise: flight * (1 - boost), Boost: flight * boost },
    rotations,
    brushRotation: [-longitudinalLoad * .18 + wind * .014 + wake(2.2) * .006, -turn * .045, -lateralLoad * .07],
    cat: {
      ...boarding,
      rotation: [boarding.rotation[0] - tuck * .09 + braking * .04, boarding.rotation[1] - turn * .12, boarding.rotation[2] - bank * .3],
      tailRotation: [longitudinalLoad * .35, turn * .22, -lateralLoad * .65 + wake(2.8) * .025],
    },
    response: { tuck, dive, climb, wind, lateralLoad, longitudinalLoad, boarding: boarding.phase },
  };
}

import { CHAPTERS, sampleFlightKeyframes } from "./campaign.js";

// Observed times, not recovered physics. Source changes are soft (±1 s).
// Travel keys: [chapter-local seconds, existing route metres]. Animation
// keys use a separate 0..24 effort scale; world distance is not source speed.
const definitions = [
  { id: "meadow", sourceStart: 0, sourceEnd: 15,
    travel: [[0,0],[3,0],[4,2],[7,48],[11,174],[15,300]],
    animation: [[0,0],[3,0],[4,2],[7,12],[11,16],[15,16]],
    beats: [[0,"Cat arrival / stationary broom"],[3,"Boarding and takeoff"],[7,"Lane acceleration"],[12,"Open-country departure"]] },
  { id: "railway", sourceStart: 15, sourceEnd: 26,
    travel: [[0,0],[3,66],[5,130],[7,198],[9,266],[11,320]],
    animation: [[0,16],[3,19],[5,22],[7,20],[9,17],[11,13]],
    beats: [[0,"Trestle approach"],[3,"Run beside locomotive"],[5,"Rise over engine"],[7,"Peel into trees"]] },
  { id: "forest", sourceStart: 26, sourceEnd: 39,
    travel: [[0,0],[3,55],[6,126],[8,187],[10,242],[13,320]],
    animation: [[0,13],[3,11],[6,14],[8,16],[10,14],[13,18]],
    beats: [[0,"Conifer approach"],[3,"Blue woodland descent"],[6,"Root slalom"],[10,"Climb through opening"]] },
  { id: "highlands", sourceStart: 39, sourceEnd: 54,
    travel: [[0,0],[3,55],[7,142],[10,215],[13,284],[15,320]],
    animation: [[0,20],[3,23],[7,24],[10,23],[13,20],[15,16]],
    beats: [[0,"Low grass skim"],[8.5,"Flower-field bank"],[10.5,"Cross level"],[13,"Opposite bank"]] },
  { id: "coast", sourceStart: 54, sourceEnd: 77,
    travel: [[0,0],[4,20],[7,45],[10,115],[12,145],[16,185],[19,250],[23,360]],
    animation: [[0,14],[4,13],[7,17],[10,24],[12,24],[16,21],[19,19],[23,19]],
    beats: [[0,"Clifftop reveal"],[7,"Commit to dive"],[10,"Steep descent"],[12,"Water recovery"],[16,"Liner pass"],[19,"Shipping-lane climb"]] },
  { id: "storm", sourceStart: 77, sourceEnd: 90,
    travel: [[0,0],[3,72],[7,174],[9,226],[11,291],[13,340]],
    animation: [[0,19],[3,17],[7,18],[9,22],[11,20],[13,13]],
    beats: [[0,"Ship-side wave skim"],[4,"Open-water rain"],[8,"Pitch above weather"],[11,"Break into sunlight"]] },
  { id: "clouds", sourceStart: 90, sourceEnd: 116,
    travel: [[0,0],[4,40],[7,83],[14,165],[17,207],[21,265],[23,293],[26,340]],
    animation: [[0,13],[4,15],[7,14],[14,14],[17,19],[21,21],[23,18],[26,20]],
    beats: [[0,"Cloud breakout"],[3.4,"Full horizon roll"],[14,"Airliner alongside"],[20,"Under aircraft"],[23,"Violet cloud tunnel"]] },
  { id: "city", sourceStart: 116, sourceEnd: 138,
    travel: [[0,0],[3,35],[6,85],[9,125],[11,150],[15,215],[19,275],[22,320]],
    animation: [[0,21],[3,20],[6,18],[9,15],[11,14],[15,17],[19,20],[22,22]],
    beats: [[0,"Aerial dive"],[4,"Street canyon"],[11,"Harbor reveal"],[15,"Waterfront"],[20,"Circuit entry"]] },
  { id: "race", sourceStart: 138, sourceEnd: 166,
    travel: [[0,0],[4,43],[8,93],[12,146],[16,198],[20,244],[24,290],[28,320]],
    animation: [[0,23],[4,24],[8,24],[12,22],[16,24],[20,23],[24,21],[28,17]],
    beats: [[0,"Tight car chase"],[8,"Overtake"],[12,"Side-on racing shot"],[19,"Leave circuit"],[24,"Golden portal"]] },
  { id: "homecoming", sourceStart: 166, sourceEnd: 180,
    travel: [[0,0],[2,70],[4,155],[6,230],[7,260],[8,276],[9,280],[14,280]],
    animation: [[0,17],[2,15],[4,12],[6,7],[7,4],[8,1],[9,0],[14,0]],
    beats: [[0,"Portal exit"],[3,"Lane descent"],[6,"Brake for arrival"],[9,"Landed hold"],[10,"Source farewell"],[13,"Source fade"]] },
];

export const REFERENCE_MOTION = definitions.map((definition, index) => ({
  ...definition, duration: definition.sourceEnd - definition.sourceStart,
  length: CHAPTERS[index].length,
}));
export const REFERENCE_FLIGHT_DURATION = REFERENCE_MOTION.at(-1).sourceEnd;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const smoothstep = (start, end, value) => {
  const t = clamp((value - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
};

// Analytic derivatives of the shared monotone Hermite interpolation. Velocity
// is continuous at interior keys, including holds; acceleration is piecewise
// continuous. This avoids finite-difference jitter and frame-rate dependence.
function sampleTravel(points, seconds) {
  const time = clamp(seconds, points[0][0], points.at(-1)[0]);
  let end = points.findIndex((point, index) => index > 0 && point[0] >= time);
  if (end < 0) end = points.length - 1;
  const a = points[end - 1], b = points[end];
  const span = b[0] - a[0], t = (time - a[0]) / span;
  const slope = index => {
    if (index === 0) return (points[1][1] - points[0][1]) / (points[1][0] - points[0][0]);
    if (index === points.length - 1) return (points[index][1] - points[index - 1][1]) / (points[index][0] - points[index - 1][0]);
    const before = points[index][0] - points[index - 1][0];
    const after = points[index + 1][0] - points[index][0];
    const incoming = (points[index][1] - points[index - 1][1]) / before;
    const outgoing = (points[index + 1][1] - points[index][1]) / after;
    if (incoming * outgoing <= 0) return 0;
    const w1 = 2 * after + before, w2 = after + 2 * before;
    return (w1 + w2) / (w1 / incoming + w2 / outgoing);
  };
  const m0 = slope(end - 1), m1 = slope(end);
  const travel = clamp(sampleFlightKeyframes(points, time)[0], points[0][1], points.at(-1)[1]);
  const speed = ((6 * t * t - 6 * t) * a[1] + (-6 * t * t + 6 * t) * b[1]) / span
    + (3 * t * t - 4 * t + 1) * m0 + (3 * t * t - 2 * t) * m1;
  const acceleration = ((12 * t - 6) * a[1] + (-12 * t + 6) * b[1]) / (span * span)
    + ((6 * t - 4) * m0 + (6 * t - 2) * m1) / span;
  return { travel, speed: Math.max(0, speed), acceleration };
}

/**
 * Chapter-local cinematic clock. `speed` is route metres/second;
 * `animationSpeed` is a 0..24 effort signal for Hover/Cruise/Boost. Never infer
 * animation or FOV boost from route-scaled speed. Completion is time-based:
 * homecoming arrives before its landed hold ends. Manual flight is unchanged.
 */
export function sampleReferenceMotion(chapterIndex, seconds) {
  const profile = REFERENCE_MOTION[chapterIndex] || REFERENCE_MOTION[0];
  const time = clamp(Number.isFinite(seconds) ? seconds : 0, 0, profile.duration);
  const homecoming = profile.id === "homecoming";
  return {
    ...sampleTravel(profile.travel, time),
    time,
    sourceTime: profile.sourceStart + time,
    duration: profile.duration,
    progress: time / profile.duration,
    finished: time >= profile.duration,
    animationSpeed: clamp(sampleFlightKeyframes(profile.animation, time)[0], 0, 24),
    landingProgress: homecoming ? smoothstep(6, 9, time) : 0,
    landed: homecoming && time >= 9,
    waveProgress: homecoming ? smoothstep(10, 11, time) : 0,
  };
}

/** Return the first local time at a distance, including the start of a hold. */
export function referenceTimeAtTravel(chapterIndex, travel) {
  const profile = REFERENCE_MOTION[chapterIndex] || REFERENCE_MOTION[0];
  const distance = clamp(Number.isFinite(travel) ? travel : 0, 0, profile.length);
  if (distance === 0) return 0;
  let low = 0, high = profile.travel.find(point => point[1] >= distance)[0];
  for (let iteration = 0; iteration < 40; iteration++) {
    const middle = (low + high) / 2;
    if (sampleTravel(profile.travel, middle).travel < distance) low = middle;
    else high = middle;
  }
  return high;
}

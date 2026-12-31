import { CHAPTERS, sampleFlightKeyframes } from "./campaign.js";
import { REFERENCE_MOTION, referenceTimeAtTravel } from "./reference-motion.js";

// Camera and route use the same stable chapter keys as scenery and saved games.
const profiles = {
  meadow: { height: 3.05, distance: 9.6, lookHeight: -1.5, lookAhead: 15, fov: 54 },
  railway: { height: 4.7, distance: 10.5, lookHeight: -2, lookAhead: 14, fov: 58 },
  forest: { height: 2.2, distance: 9.2, lookHeight: 1, lookAhead: 14, fov: 59 },
  highlands: { height: 3.8, distance: 10.5, lookHeight: -.6, lookAhead: 18, fov: 58 },
  coast: { height: 4.6, distance: 12, lookHeight: -1, lookAhead: 16, fov: 60 },
  storm: { height: 2.6, distance: 10, lookHeight: 1.2, lookAhead: 18, fov: 60 },
  clouds: { height: 2.4, distance: 10.5, lookHeight: 1, lookAhead: 18, fov: 58 },
  city: { height: 5, distance: 11, lookHeight: -2, lookAhead: 18, fov: 58 },
  race: { height: 2.8, distance: 9.8, lookHeight: .8, lookAhead: 19, fov: 61 },
  homecoming: { height: 3.05, distance: 9.6, lookHeight: -1, lookAhead: 15, fov: 54 },
};
export const CAMERA_PROFILES = CHAPTERS.map(chapter => profiles[chapter.id]);
// The reference rises over the engine at 20 s, then peels into the forest.
// The manual railway route/charm positions stay in campaign.js unchanged.
const cinematicRoutes = {
  railway: [[0,-1.8,23],[66,-3.2,20],[130,-1.5,27],[198,-5,25],[266,-9,17],[320,-2,10]],
  // Reviewed against source 62/64/70/74 s: hold above the lip, hug the
  // cliff, pass close to the liner, then rise over the shipping lane.
  coast: [[0,-38,78],[20,-41.5,74],[45,-45,67],[90,-49,45],
    [115,-47.5,18],[145,-26,5.2],[185,14,5.8],[205,16,7],
    [250,40,33],[280,44,49],[360,44,30]],
  // Clear corridor between hotel backs and the skyline, then over the roofs
  // to the harbor and close along the hotel faces. Manual charms stay put.
  city: [[0,-43,125],[30,-43,80],[55,-41,27],[70,-40.5,20],
    [85,-40.5,22],[100,-40,45],[125,-5,52],[150,34,48],
    [175,23,42],[200,-10,32],[215,-15,26],[250,-15,24],
    [275,-12,20],[320,-8,12]],
};
export function cinematicPose(chapterIndex, travel) {
  const chapter = CHAPTERS[chapterIndex] || CHAPTERS[0];
  const [x, y] = sampleFlightKeyframes(cinematicRoutes[chapter.id] || chapter.route, travel);
  return { x, y };
}

const shot = (travel, offset, look, fov, roll = 0, bank = 0, yaw = 0, pitch = 0) =>
  ({ travel, offset, look, fov, roll, bank, yaw, pitch });

// Distances are chapter travel in metres, independent of frame rate and speed.
// Camera/target offsets are relative to the rider; +Z is behind the broom.
// The reference changes its lens distance through the cliff dive: the rider is
// large in the reveal but much smaller during the high-speed water pass. City
// framing instead keeps a close, slightly off-centre rider above the marina.
const shots = {
  meadow: [
    shot(0, [0, 2.9, 8.7], [0, -.7, -13], 54),
    shot(2, [0, 2.8, 8.8], [0, -.5, -14], 54, 0, 0, 0, -.03),
    shot(48, [.1, 2.45, 9.6], [0, -.2, -19], 58, -.015, -.04, .02, -.07),
    shot(174, [.2, 2.2, 10.1], [0, .1, -23], 60, .025, .06, -.03, -.06),
    shot(300, [0, 3.2, 10], [0, .7, -22], 59, 0, 0, 0, -.13),
  ],
  railway: [
    shot(0, [1.1, 3.5, 10], [-.5, -1.8, -18], 59, -.04, -.08, .02, .03),
    shot(66, [4.5, 2.5, 8.5], [-2, -2.7, -16], 62, -.28, -.3, .12, .08),
    shot(130, [1.1, 4.6, 8.8], [-.8, -5, -17], 60, .08, .16, -.08, -.14),
    shot(198, [-1.8, 3.6, 9.8], [1.7, -1.5, -20], 61, .13, .22, -.15, -.08),
    shot(266, [-.7, 3.2, 10], [1, -3, -22], 59, .05, .1, -.08, .13),
    shot(320, [0, 2.8, 10], [0, -.5, -19], 58, 0, 0, 0, .04),
  ],
  forest: [
    shot(0, [0, 2.8, 10], [0, -.8, -19], 58, 0, 0, 0, .06),
    shot(55, [1.2, 2.4, 9.3], [-1, -1.1, -20], 59, -.12, -.2, .1, .08),
    shot(126, [-1.1, 2.1, 9.5], [1.4, -.6, -20], 61, .17, .28, -.13, -.06),
    shot(187, [1.4, 3.4, 11.2], [-1.2, -2.4, -21], 60, -.22, -.33, .14, .11),
    shot(242, [-.8, 2.5, 9.6], [.7, 2, -20], 61, .1, .2, -.09, -.18),
    shot(320, [0, 2.4, 10], [0, 1.3, -24], 61, 0, 0, 0, -.1),
  ],
  highlands: [
    shot(0, [0, 2.5, 10], [0, .3, -24], 62, -.12, -.16, .03, -.02),
    shot(55, [.8, 2.4, 10.8], [-.8, .2, -27], 64, -.25, -.23, .12, .03),
    shot(142, [2.2, 3, 11.8], [-1.6, -.3, -26], 65, -.4, -.3, .22, .02),
    shot(180, [2.8, 3, 11.9], [-1.4, -.2, -26], 65, -.61, -.35, .2, .01),
    shot(227, [0, 2.8, 11.7], [0, -.2, -25], 64, 0, 0, 0, 0),
    shot(284, [-2.4, 3.2, 11.2], [1.8, .3, -24], 62, .61, .36, -.2, -.04),
    shot(320, [-1, 3.4, 10.5], [1, 1, -23], 59, .1, .12, -.08, -.16),
  ],
  coast: [
    { travel: 0, offset: [-3.3, 3.4, 10.4], look: [3, -4.7, -22], fov: 58, roll: .18, bank: .12, yaw: .08, pitch: .05 },
    { travel: 20, offset: [-3.62, 3.44, 9.97], look: [3.75, -4.86, -21], fov: 58.4, roll: .25, bank: .18, yaw: .073, pitch: .115 },
    { travel: 50, offset: [-1, 7, 10.2], look: [-.3, -11, -20], fov: 59, roll: .12, bank: .08, yaw: .06, pitch: .22 },
    { travel: 105, offset: [-.2, 11.5, 10], look: [-.2, -20, -20], fov: 62, roll: .09, bank: .25, yaw: -.12, pitch: .48 },
    { travel: 115, offset: [-.2, 10.25, 9.5], look: [-.2, -19.5, -21.4], fov: 62.6, roll: .094, bank: .248, yaw: -.131, pitch: .428 },
    { travel: 145, offset: [2.4, 4.4, 15.5], look: [2.5, -.2, -30], fov: 64, roll: .1, bank: .22, yaw: -.15, pitch: .1 },
    { travel: 185, offset: [2.6, 4, 15.25], look: [2.4, .75, -31.75], fov: 64, roll: -.12, bank: -.25, yaw: .38, pitch: 0 },
    { travel: 205, offset: [2.6, 4, 15.3], look: [2.4, .75, -32], fov: 64, roll: -.055, bank: -.12, yaw: .25, pitch: -.04 },
    { travel: 270, offset: [-4, -4, 18], look: [-10, 2, -25], fov: 62, roll: -.035, bank: -.3, yaw: -.2, pitch: -.45 },
    { travel: 360, offset: [0, 5, 18], look: [0, 1, -30], fov: 60, roll: 0, bank: 0, yaw: 0, pitch: -.03 },
  ],
  storm: [
    shot(0, [0, 3.5, 15.5], [0, .2, -28], 63, -.025, -.06, .02, .02),
    shot(72, [.6, 3.1, 13.8], [-.5, .7, -26], 62, .07, .13, -.04, -.02),
    shot(174, [-.4, 2.7, 10.4], [.4, .8, -23], 61, -.06, -.14, .05, -.03),
    shot(226, [.2, 1.9, 10.8], [0, 8, -24], 62, .025, .05, 0, -.36),
    shot(291, [0, 1.8, 11.1], [0, 10, -25], 61, 0, 0, 0, -.43),
    shot(340, [0, 2.6, 10.5], [0, 2.5, -23], 59, 0, 0, 0, -.11),
  ],
  clouds: [
    shot(0, [0, 2.6, 10.5], [0, 2.5, -23], 59, 0, 0, 0, -.1),
    shot(40, [.1, 2.6, 10.8], [0, .2, -25], 60, 0, -.04, .02, -.03),
    shot(83, [.3, 2.7, 11.1], [0, -.5, -25], 60, -.04, -.06, .03, .02),
    shot(165, [-1.9, 2.9, 9.2], [1.4, -.8, -19], 60, -.16, -.17, .12, .01),
    shot(207, [-3.7, 3.4, 8.9], [2.5, -1.1, -17], 62, -.2, -.21, .14, .04),
    shot(265, [-.4, 1.6, 9.8], [.5, 4.5, -22], 64, -.04, -.08, .05, -.16),
    shot(293, [0, 2.3, 10.1], [0, 1.5, -24], 62, .06, .08, -.04, -.06),
    shot(340, [0, 3.5, 10.8], [0, -5, -23], 62, -.04, -.06, .02, .16),
  ],
  city: [
    { travel: 0, offset: [.5, 7.75, 13.75], look: [.2, -9.5, -29], fov: 59, roll: -.035, bank: -.08, yaw: .09, pitch: .12 },
    { travel: 85, offset: [.6, 5.2, 11], look: [-.3, -6, -29], fov: 58, roll: .025, bank: .1, yaw: -.06, pitch: .04 },
    { travel: 150, offset: [1.4, 2.21, 9.98], look: [2.02, .82, -30], fov: 59, roll: .035, bank: .1, yaw: -.07, pitch: -.04 },
    { travel: 215, offset: [2.05, 2.11, 10.56], look: [-4, .66, -31], fov: 60, roll: -.025, bank: -.08, yaw: -.15, pitch: .07 },
    { travel: 265, offset: [1.63, 2.08, 10.37], look: [-3, .64, -31], fov: 60, roll: -.04, bank: -.12, yaw: -.1, pitch: .04 },
    { travel: 320, offset: [.4, 2.5, 11], look: [.8, .5, -28], fov: 59, roll: 0, bank: 0, yaw: .02, pitch: .02 },
  ],
  race: [
    shot(0, [0, 1.6, 6.2], [0, -.5, -14], 66, -.04, -.08, .02, .03),
    shot(43, [1.1, 1.5, 5.7], [-.7, -.4, -14], 68, .07, .18, -.08, .04),
    shot(93, [-1.7, 1.8, 6.2], [1.2, -.3, -14], 67, -.1, -.25, .13, .01),
    shot(146, [-8.6, 2.5, 3.8], [.2, -.4, -1], 59, -.03, -.08, .04, -.02),
    shot(174, [-9.2, 2.7, 3.1], [.2, -.3, -1], 58, .02, .08, -.03, -.02),
    shot(198, [-4.4, 2.4, 5.8], [.8, .1, -9], 62, .09, .17, -.07, -.06),
    shot(244, [.4, 2, 9.5], [0, 6, -21], 63, .03, .07, -.02, -.36),
    shot(290, [0, 2.4, 10.5], [0, 4, -24], 61, 0, 0, 0, -.22),
    shot(320, [0, 3, 10.3], [0, -.3, -23], 60, 0, 0, 0, .02),
  ],
  homecoming: [
    shot(0, [0, 5.6, 10.5], [0, -7, -22], 59, -.03, -.07, .02, .19),
    shot(70, [.3, 4.2, 10], [0, -5, -21], 58, -.02, -.05, .02, .16),
    shot(155, [0, 3.1, 9.2], [0, -2.7, -18], 56, .02, .05, -.02, .12),
    shot(230, [0, 2.7, 8.8], [0, -.8, -14], 54, 0, 0, 0, .03),
    shot(260, [0, 2.7, 8.7], [0, -.5, -12], 54, 0, 0, 0, -.05),
    shot(276, [0, 2.7, 8.7], [0, -.5, -12], 54, 0, 0, 0, -.04),
    shot(280, [0, 2.7, 8.7], [0, -.5, -12], 54),
  ],
};
const curves = Object.fromEntries(Object.entries(shots).map(([chapter, frames]) => [chapter,
  frames.map(frame => [frame.travel, ...frame.offset, ...frame.look, frame.fov, frame.roll, frame.bank, frame.yaw, frame.pitch]),
]));

// Keep the angle unwrapped. Interpolating equivalent angles modulo 2π would
// erase the complete reference roll. The rider receives a separate screen-axis
// compensation; its ordinary bank remains small and does not drive a full turn
// into the skeleton's bank pose. Negative is counterclockwise on screen here.
const cloudSpin = [
  [90, 0], [93.4, 0], [93.8, -Math.PI / 6], [94.2, -Math.PI / 2],
  [94.6, -Math.PI * 170 / 180], [95, -Math.PI * 240 / 180],
  [95.2, -Math.PI * 1.5], [95.6, -Math.PI * 320 / 180],
  [96, -Math.PI * 2], [116, -Math.PI * 2],
];
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * Every cinematic chapter has an authored follow shot. Ordinary play keeps
 * the established profile and follows input with a restrained horizon.
 * `reducedMotion` removes roll and reduces the steep dive view in either mode.
 * Optional `sourceTime` retains time-only beats when travel is stationary.
 */
export function sampleFlightCamera(chapterIndex, travel, { mode = "playing", bank = 0, vx = 0, vy = 0, reducedMotion = false, sourceTime } = {}) {
  const id = CHAPTERS[chapterIndex]?.id;
  const curve = curves[id];
  if (!curve) return null;
  const cinematic = mode === "cinematic";
  if (!cinematic && id !== "coast" && id !== "city") {
    const profile = profiles[id];
    return {
      offset: [clamp(-vx * .16, -1.8, 1.8), profile.height, profile.distance],
      lookOffset: [clamp(vx * .16, -1.8, 1.8), profile.lookHeight + clamp(vy * .05, -.7, .7), -profile.lookAhead],
      fov: profile.fov,
      roll: reducedMotion ? 0 : clamp(bank * .1, -.05, .05),
      riderBank: bank, riderYaw: -vx * .018, riderPitch: -vy * .025,
      riderScreenRoll: 0,
    };
  }
  const values = sampleFlightKeyframes(curve, travel);
  const offset = values.slice(0, 3), lookOffset = values.slice(3, 6);
  const referenceTime = Number.isFinite(sourceTime) ? sourceTime
    : REFERENCE_MOTION[chapterIndex].sourceStart + referenceTimeAtTravel(chapterIndex, travel);
  if (cinematic && id === "city") {
    const dive = sampleFlightKeyframes([[116, 1], [117, .9], [118, .45], [119, 0], [138, 0]], referenceTime)[0];
    offset[1] += (8.5 - offset[1]) * dive;
    offset[2] += (10 - offset[2]) * dive;
    lookOffset[1] += (-18 - lookOffset[1]) * dive;
    lookOffset[2] += (-18 - lookOffset[2]) * dive;
    values[10] += dive * .32;
    values[6] += dive * 3;
  }
  if (cinematic && id === "homecoming") {
    values[9] = sampleFlightKeyframes([[166, 0], [173, 0], [174, Math.PI * .5], [175, Math.PI], [180, Math.PI]], referenceTime)[0];
  }
  if (!cinematic || reducedMotion) {
    offset[0] *= .45;
    offset[1] = Math.min(offset[1], 4.8);
    lookOffset[0] = lookOffset[0] * .45 + Math.max(-1.8, Math.min(1.8, vx * .16));
    lookOffset[1] = Math.max(-3, lookOffset[1]) + Math.max(-.7, Math.min(.7, vy * .05));
  }
  const riderScreenRoll = cinematic && !reducedMotion && id === "clouds"
    ? sampleFlightKeyframes(cloudSpin, referenceTime)[0] : 0;
  return {
    offset,
    lookOffset,
    fov: values[6],
    roll: reducedMotion ? 0 : cinematic ? values[7] + riderScreenRoll : Math.max(-.05, Math.min(.05, bank * .1)),
    riderBank: cinematic ? values[8] : bank,
    riderYaw: cinematic ? values[9] : -vx * .018,
    riderPitch: cinematic ? values[10] : -vy * .025,
    riderScreenRoll,
  };
}

// Stable framing checkpoints for local review URLs and side-by-side artifacts.
export const CAMERA_REVIEW_SHOTS = [
  { chapter: "coast", name: "cliff-reveal", travel: 20, referenceTime: 58 },
  { chapter: "coast", name: "cliff-dive", travel: 115, referenceTime: 64 },
  { chapter: "coast", name: "liner-pass", travel: 185, referenceTime: 70 },
  { chapter: "city", name: "skyline-arrival", travel: 0, referenceTime: 119 },
  { chapter: "city", name: "marina-reveal", travel: 150, referenceTime: 127 },
  { chapter: "city", name: "harbor-overflight", travel: 265, referenceTime: 127 },
];

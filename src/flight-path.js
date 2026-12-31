import { CHAPTERS, routePose, sampleFlightKeyframes } from "./campaign.js";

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
export const cinematicPose = routePose;

// Distances are chapter travel in metres, independent of frame rate and speed.
// Camera/target offsets are relative to the rider; +Z is behind the broom.
// The reference changes its lens distance through the cliff dive: the rider is
// large in the reveal but much smaller during the high-speed water pass. City
// framing instead keeps a close, slightly off-centre rider above the marina.
const shots = {
  coast: [
    { travel: 0, offset: [-3.3, 3.4, 10.4], look: [3, -4.7, -22], fov: 58, roll: .18, bank: .12, yaw: .08, pitch: .05 },
    { travel: 20, offset: [-3.62, 3.44, 9.97], look: [3.75, -4.86, -21], fov: 58.4, roll: .25, bank: .18, yaw: .073, pitch: .115 },
    { travel: 50, offset: [-1, 7, 10.2], look: [-.3, -11, -20], fov: 59, roll: .12, bank: .08, yaw: .06, pitch: .22 },
    { travel: 105, offset: [-.2, 11.5, 10], look: [-.2, -20, -20], fov: 62, roll: .09, bank: .25, yaw: -.12, pitch: .48 },
    { travel: 115, offset: [-.2, 10.25, 9.5], look: [-.2, -19.5, -21.4], fov: 62.6, roll: .094, bank: .248, yaw: -.131, pitch: .428 },
    { travel: 145, offset: [2.4, 4.4, 15.5], look: [2.5, -.2, -30], fov: 64, roll: .1, bank: .22, yaw: -.15, pitch: .1 },
    { travel: 185, offset: [2.6, 4, 15.25], look: [2.4, .75, -31.75], fov: 64, roll: -.015, bank: -.037, yaw: .38, pitch: 0 },
    { travel: 205, offset: [2.6, 4, 15.3], look: [2.4, .75, -32], fov: 64, roll: -.055, bank: -.12, yaw: .25, pitch: -.04 },
    { travel: 270, offset: [1, 4.4, 17], look: [1, 3, -32], fov: 61, roll: -.035, bank: -.08, yaw: .05, pitch: -.24 },
    { travel: 360, offset: [0, 5, 18], look: [0, 1, -30], fov: 60, roll: 0, bank: 0, yaw: 0, pitch: -.03 },
  ],
  city: [
    { travel: 0, offset: [.5, 7.75, 13.75], look: [.2, -9.5, -29], fov: 59, roll: -.035, bank: -.08, yaw: .09, pitch: .12 },
    { travel: 85, offset: [.6, 5.2, 11], look: [-.3, -6, -29], fov: 58, roll: .025, bank: .1, yaw: -.06, pitch: .04 },
    { travel: 150, offset: [1.4, 2.21, 9.98], look: [2.02, .82, -30], fov: 59, roll: .035, bank: .1, yaw: -.07, pitch: -.04 },
    { travel: 215, offset: [2.05, 2.11, 10.56], look: [1.43, .66, -31], fov: 60, roll: -.025, bank: -.08, yaw: .04, pitch: .07 },
    { travel: 265, offset: [1.63, 2.08, 10.37], look: [2.23, .64, -31], fov: 60, roll: -.04, bank: -.12, yaw: .09, pitch: .04 },
    { travel: 320, offset: [.4, 2.5, 11], look: [.8, .5, -28], fov: 59, roll: 0, bank: 0, yaw: .02, pitch: .02 },
  ],
};
const curves = Object.fromEntries(Object.entries(shots).map(([chapter, frames]) => [chapter,
  frames.map(frame => [frame.travel, ...frame.offset, ...frame.look, frame.fov, frame.roll, frame.bank, frame.yaw, frame.pitch]),
]));

/**
 * Sample a composed follow shot. Return null for unchanged chapters so their
 * existing camera behavior is preserved. `mode: "cinematic"` enables the
 * authored dive, roll and rider orientation; ordinary play still follows the
 * user's steering and keeps a restrained shoulder offset and horizon.
 * `reducedMotion` removes roll and reduces the steep dive view in either mode.
 */
export function sampleFlightCamera(chapterIndex, travel, { mode = "playing", bank = 0, vx = 0, vy = 0, reducedMotion = false } = {}) {
  const curve = curves[CHAPTERS[chapterIndex]?.id];
  if (!curve) return null;
  const values = sampleFlightKeyframes(curve, travel);
  const offset = values.slice(0, 3), lookOffset = values.slice(3, 6);
  const cinematic = mode === "cinematic";
  if (!cinematic || reducedMotion) {
    offset[0] *= .45;
    offset[1] = Math.min(offset[1], 4.8);
    lookOffset[0] = lookOffset[0] * .45 + Math.max(-1.8, Math.min(1.8, vx * .16));
    lookOffset[1] = Math.max(-3, lookOffset[1]) + Math.max(-.7, Math.min(.7, vy * .05));
  }
  return {
    offset,
    lookOffset,
    fov: values[6],
    roll: reducedMotion ? 0 : cinematic ? values[7] : Math.max(-.05, Math.min(.05, bank * .1)),
    riderBank: cinematic ? values[8] : bank,
    riderYaw: cinematic ? values[9] : -vx * .018,
    riderPitch: cinematic ? values[10] : -vy * .025,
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

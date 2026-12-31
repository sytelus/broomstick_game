import { CAMERA_REVIEW_SHOTS } from "../src/flight-path.js";

// Shared visual targets, not inferred original world coordinates.
export const REFERENCE_URL =
  "https://x.com/askklaus/status/2138261673022804210";
export const REFERENCE_SHOTS = CAMERA_REVIEW_SHOTS.map((shot) => ({
  id: `${shot.chapter}-${shot.name}`,
  chapter: shot.chapter,
  travel: shot.travel,
  referenceTime: shot.referenceTime,
  camera: "cinematic",
  time: 12,
  speed: 9.5,
}));

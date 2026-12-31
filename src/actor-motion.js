import { sampleFlightKeyframes } from "./campaign.js";

// Camera-relative encounters observed in the clip. These are authored scene
// coordinates; they do not imply that the source's world scale was recovered.
const airlinerEncounter = [
  [101, 125, -25, -105], [104, 55, -18, -40],
  [107, 26, 0, 0], [110, 0, 15, -2], [113, 0, 42, -105],
];
export function sampleAirlinerEncounter(sourceTime) {
  return {
    visible: sourceTime >= 101 && sourceTime <= 113,
    offset: sampleFlightKeyframes(airlinerEncounter, sourceTime),
  };
}

export function trainPosition(time, motion) {
  // The engine stays beside the faster, route-scaled cinematic flight, then
  // falls behind as the rider lifts over it. Manual play retains its own pace.
  return motion ? 93 - motion.travel * .94 : 93 - time * 9.2;
}

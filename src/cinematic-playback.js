import { sampleReferenceMotion } from "./reference-motion.js";
import { cinematicPose, sampleFlightCamera } from "./flight-path.js";

/** Sample, never integrate, authored motion. Scrubbing, pause and different
 * display rates therefore produce the same pose and camera at the same time.
 * World metres are an artistic scale, not recovered physical measurements.
 */
export function sampleCinematicPlayback(chapter, seconds, reducedMotion = false) {
  const motion = sampleReferenceMotion(chapter, seconds);
  const before = sampleReferenceMotion(chapter, Math.max(0, motion.time - .005));
  const after = sampleReferenceMotion(chapter, motion.time + .005);
  const interval = Math.max(.0001, after.time - before.time);
  const pose = cinematicPose(chapter, motion.travel);
  const previousPose = cinematicPose(chapter, before.travel);
  const nextPose = cinematicPose(chapter, after.travel);
  const cameraOptions = { mode: "cinematic", reducedMotion, sourceTime: motion.sourceTime };
  const camera = sampleFlightCamera(chapter, motion.travel, cameraOptions);
  const previousCamera = sampleFlightCamera(chapter, before.travel, { ...cameraOptions, sourceTime: before.sourceTime });
  const nextCamera = sampleFlightCamera(chapter, after.travel, { ...cameraOptions, sourceTime: after.sourceTime });
  const yawDelta = nextCamera.riderYaw - previousCamera.riderYaw;
  return {
    motion,
    pose,
    camera,
    vx: (nextPose.x - previousPose.x) / interval,
    vy: (nextPose.y - previousPose.y) / interval,
    turnRate: Math.atan2(Math.sin(yawDelta), Math.cos(yawDelta)) / interval,
    animationAcceleration: (after.animationSpeed - before.animationSpeed) / interval,
  };
}

import assert from "node:assert/strict";
import { CHAPTERS } from "../src/campaign.js";
import { REFERENCE_MOTION, REFERENCE_FLIGHT_DURATION, sampleReferenceMotion, referenceTimeAtTravel } from "../src/reference-motion.js";
import { sampleCinematicPlayback } from "../src/cinematic-playback.js";
import { advanceVelocity, boostInfluence } from "../src/flight-dynamics.js";
import { sampleAirlinerEncounter } from "../src/actor-motion.js";

assert.equal(REFERENCE_FLIGHT_DURATION, 180);
for (const [index, profile] of REFERENCE_MOTION.entries()) {
  assert.equal(profile.id, CHAPTERS[index].id);
  if (index) assert.equal(profile.sourceStart, REFERENCE_MOTION[index - 1].sourceEnd);
  let last = 0;
  for (let t = 0; t <= profile.duration; t += .05) {
    const frame = sampleCinematicPlayback(index, t);
    assert(frame.motion.travel >= last - 1e-8 && frame.motion.travel <= profile.length + 1e-8);
    assert(frame.motion.animationSpeed >= 0 && frame.motion.animationSpeed <= 24);
    assert([frame.pose.x, frame.pose.y, frame.vx, frame.vy, frame.turnRate,
      frame.camera.fov, frame.camera.roll, ...frame.camera.offset, ...frame.camera.lookOffset].every(Number.isFinite));
    assert.equal(frame.motion.sourceTime, profile.sourceStart + frame.motion.time);
    last = frame.motion.travel;
  }
  assert(sampleReferenceMotion(index, profile.duration).finished);
  const middle = sampleReferenceMotion(index, profile.duration / 2);
  assert(Math.abs(referenceTimeAtTravel(index, middle.travel) - middle.time) < 1e-7);
}
assert.equal(sampleReferenceMotion(0, 2.9).travel, 0);
assert.equal(sampleReferenceMotion(9, 10).travel, 280);
assert(!sampleReferenceMotion(9, 10).finished, "Arrival must retain the ending hold");
const spin = t => sampleCinematicPlayback(6, t).camera.riderScreenRoll;
assert(Math.abs(Math.abs(spin(6) - spin(3.4)) - Math.PI * 2) < 1e-8);
assert.equal(sampleCinematicPlayback(6, 4.8, true).camera.roll, 0);
assert.equal(sampleCinematicPlayback(6, 4.8, true).camera.riderScreenRoll, 0);
assert(sampleAirlinerEncounter(110).offset[1] > 0);
assert(!sampleAirlinerEncounter(94).visible);
console.log("PASS all ten timelines retain source timing, holds, encounters and the full cloud roll");

function integrate(hz) {
  let velocity = 0, position = 0;
  for (let i = 0; i < 4 * hz; i++) {
    const step = advanceVelocity(velocity, i < 2 * hz ? 9 : 0, 4, 1 / hz);
    position += step.distance;
    velocity = step.value;
  }
  return { position, velocity };
}
const baseline = integrate(60);
for (const hz of [30, 120]) {
  const result = integrate(hz);
  assert(Math.abs(result.position - baseline.position) < 1e-10);
  assert(Math.abs(result.velocity - baseline.velocity) < 1e-10);
}
assert(Math.abs(boostInfluence(15.001) - boostInfluence(14.999)) < .001);
assert.equal(advanceVelocity(4, 9, 4, 0).value, 4);
console.log("PASS held-input travel is identical at 30/60/120 Hz; boost framing has no threshold pop");

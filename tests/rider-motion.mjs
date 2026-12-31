import assert from "node:assert/strict";
import { sampleRiderMotion } from "../src/rider-motion.js";

function assertFinite(value) {
  if (typeof value === "number") assert(Number.isFinite(value));
  else if (Array.isArray(value)) value.forEach(assertFinite);
  else if (value && typeof value === "object") Object.values(value).forEach(assertFinite);
}
for (const speed of [0, 3, 9.5, 14, 24, 60, Infinity, NaN]) {
  const pose = sampleRiderMotion(NaN, { speed, lift: -Infinity, turnRate: Infinity });
  assertFinite(pose);
  assert(Math.abs(Object.values(pose.weights).reduce((a, b) => a + b, 0) - 1) < 1e-12);
}

const cruise = sampleRiderMotion(63, { speed: 14 });
const diveInputs = { speed: 24, lift: -14, bank: .3, turnRate: .2, acceleration: 4, chapterId: "coast", referenceTime: 63 };
const dive = sampleRiderMotion(63, diveInputs);
assert(dive.rotations.Chest[0] < cruise.rotations.Chest[0] - .35, "Diving must visibly tuck the torso");
assert(dive.response.tuck === 1);
assert(dive.rotations.Head[2] < 0 && dive.cat.rotation[2] < 0, "Head and cat counterbalance the bank");
const left = sampleRiderMotion(9, { speed: 14, bank: -.3, turnRate: -.2, reducedMotion: true });
const right = sampleRiderMotion(9, { speed: 14, bank: .3, turnRate: .2, reducedMotion: true });
assert.equal(left.cat.tailRotation[2], -right.cat.tailRotation[2]);
assert.equal(left.rotations.Bag[2], -right.rotations.Bag[2]);

const before = sampleRiderMotion(0, { chapterId: "meadow", referenceTime: 0 });
const approach = sampleRiderMotion(1.5, { chapterId: "meadow", referenceTime: 1.5 });
const jumping = sampleRiderMotion(2.4, { chapterId: "meadow", referenceTime: 2.4 });
const mounted = sampleRiderMotion(4, { chapterId: "meadow", referenceTime: 4 });
assert(before.cat.position[0] < -2 && before.cat.position[1] < -2, "Cat starts on the left ground verge");
assert(approach.cat.position[0] > -1.6 && approach.cat.position[0] < -1.2, "Early bound reaches the clear left lane edge");
assert(approach.cat.position[1] > -1.4 && approach.cat.position[2] > 1.3, "Early bound stays visible above the trail and in the foreground");
assert(jumping.cat.position[0] > before.cat.position[0] && jumping.cat.position[0] < 0);
assert(jumping.cat.position[1] > before.cat.position[1]);
assert.deepEqual(mounted.cat.position, [0, 0, 0]);
assert.deepEqual(sampleRiderMotion(0, { chapterId: "meadow" }).cat.position, [0, 0, 0], "Manual flight must not trigger boarding");
assert.deepEqual(sampleRiderMotion(0, { chapterId: "coast", referenceTime: 0 }).cat.position, [0, 0, 0]);

sampleRiderMotion(145, { chapterId: "race", referenceTime: 145, speed: 30 });
assert.deepEqual(sampleRiderMotion(63, diveInputs), dive, "Seeking must be independent of evaluation order");
assert.deepEqual(sampleRiderMotion(8, { speed: 15, reducedMotion: true }), sampleRiderMotion(88, { speed: 15, reducedMotion: true }), "Reduced motion suppresses idle flutter and cyclic clips");
console.log("PASS rider motion: finite blends, directional reactions, boarding, seek determinism, reduced motion");

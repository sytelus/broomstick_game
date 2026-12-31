import assert from "node:assert/strict";
import { CHAPTERS, TOTAL_CHARMS, charmRoute, routePose, journeyProgress, intersectsObstacle, intersectsSphere } from "../src/campaign.js";
import { parseProgress, serializeProgress } from "../src/progress.js";
import { sampleFlightCamera, CAMERA_REVIEW_SHOTS } from "../src/flight-path.js";

assert.deepEqual(CHAPTERS.map(chapter => chapter.id), ["meadow", "railway", "forest", "highlands", "coast", "storm", "clouds", "city", "race", "homecoming"]);
const ids = new Set();
for (const [index, chapter] of CHAPTERS.entries()) {
  for (let travel = 0; travel <= chapter.length; travel += 2) {
    const pose = routePose(index, travel);
    assert(Number.isFinite(pose.x) && Number.isFinite(pose.y));
    assert(Math.abs(pose.x) <= (chapter.width || 48));
    assert(pose.y >= 1.7 && pose.y <= 80);
  }
  for (const charm of charmRoute(index)) {
    assert(charm.travel > 0 && charm.travel < chapter.length);
    ids.add(charm.id);
  }
  if (index < CHAPTERS.length - 1)
    assert.equal(journeyProgress(index, chapter.length), journeyProgress(index + 1, 0));
}
assert.equal(ids.size, TOTAL_CHARMS);
assert.equal(journeyProgress(9, CHAPTERS[9].length), 1);
console.log("PASS all reference settings have bounded routes, unique charms and continuous progress");

// Route joins must carry continuous velocity instead of stopping at every shot.
for (const id of ["coast", "city"]) {
  const index = CHAPTERS.findIndex(chapter => chapter.id === id), epsilon = .001;
  for (const [distance] of CHAPTERS[index].route.slice(1, -1)) {
    const before = routePose(index, distance - epsilon), at = routePose(index, distance), after = routePose(index, distance + epsilon);
    for (const axis of ["x", "y"])
      assert(Math.abs((at[axis] - before[axis]) / epsilon - (after[axis] - at[axis]) / epsilon) < .001);
  }
}
const coastIndex = CHAPTERS.findIndex(chapter => chapter.id === "coast");
assert(Math.abs(routePose(coastIndex, 100.01).y - routePose(coastIndex, 99.99).y) > .002);
for (const shot of CAMERA_REVIEW_SHOTS) {
  const index = CHAPTERS.findIndex(chapter => chapter.id === shot.chapter);
  const camera = sampleFlightCamera(index, shot.travel, { mode: "cinematic" });
  assert([...camera.offset, ...camera.lookOffset, camera.fov, camera.roll, camera.riderBank, camera.riderYaw, camera.riderPitch].every(Number.isFinite));
  assert(camera.offset[2] >= 9 && camera.fov >= 50 && camera.fov <= 70);
  assert.equal(sampleFlightCamera(index, shot.travel, { mode: "cinematic", reducedMotion: true, bank: .8 }).roll, 0);
}
assert.equal(sampleFlightCamera(0, 50).fov, 54);
console.log("PASS coast/city camera shots remain finite, reduce motion and carry route velocity across joins");

const state = { chapter: 5, travel: 123, x: -3, y: 12, elapsed: 60, bumps: 2, collected: new Set([0, 7]), completed: new Set(["meadow"]) };
const restored = parseProgress(serializeProgress(state));
assert.deepEqual(restored, { ...state, finished: false });
assert.equal(parseProgress(serializeProgress({ ...state, y: 125 })).y, 125,
  "Taking control in the high city approach must survive save/reload without an altitude snap");
assert.equal(parseProgress("broken"), null);
assert.equal(parseProgress('{"version":99,"chapter":"meadow"}'), null);
const damaged = parseProgress('{"version":1,"chapter":"race","travel":99999,"x":999,"y":-999,"collected":[0,0,-1,999,"2"],"completed":["storm","bogus"]}');
assert.equal(damaged.travel, 320);
assert.equal(damaged.x, 7);
assert.equal(damaged.y, 1.7);
assert.deepEqual([...damaged.collected], [0]);
assert.deepEqual([...damaged.completed], ["storm"]);
console.log("PASS saved progress round-trips and rejects corrupt or out-of-range data");

const wall = { min: { x: -1, y: 0, z: -.1 }, max: { x: 1, y: 4, z: .1 } };
assert(intersectsObstacle({ x: 0, y: 2, z: 10 }, { x: 0, y: 2, z: -10 }, wall));
assert(!intersectsObstacle({ x: 3, y: 2, z: 10 }, { x: 3, y: 2, z: -10 }, wall));
assert(!intersectsObstacle({ x: 0, y: 6, z: 10 }, { x: 0, y: 6, z: -10 }, wall));
assert(intersectsSphere({ x: 0, y: 2, z: 2 }, { x: 0, y: 2, z: -2 }, { x: 0, y: 2, z: 0, radius: .2 }));
assert(!intersectsSphere({ x: 2, y: 2, z: 2 }, { x: 2, y: 2, z: -2 }, { x: 0, y: 2, z: 0, radius: .2 }));
console.log("PASS swept collision catches thin obstacles during boosted flight");

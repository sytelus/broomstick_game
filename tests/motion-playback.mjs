import { createHarness, flightState, assert } from "./helpers.mjs";
import { REFERENCE_MOTION } from "../src/reference-motion.js";
import { SAVE_KEY } from "../src/progress.js";

const test = await createHarness("motion-playback-checks");
try {
  const page = await test.newPage({ query: { review: "1", motion: "0", chapter: "meadow" } });
  await page.evaluate(() => document.body.classList.remove("hud-hidden"));
  const seek = async time => {
    await page.evaluate(value => window.__flight.seekMotion(value), time);
    return flightState(page);
  };
  await test.check("reference hover and boarding hold are deterministic", async () => {
    const initial = await seek(0), held = await seek(2.5), departed = await seek(5);
    assert.equal(initial.travel, 0);
    assert.equal(held.travel, 0);
    assert(departed.travel > 0);
    const repeated = await seek(2.5);
    assert.deepEqual(repeated.camera, held.camera);
    assert.deepEqual(repeated.character.motion, held.character.motion);
  });
  await test.check("all chapters seek and rewind without asset or pose drift", async () => {
    for (const [index, chapter] of REFERENCE_MOTION.entries()) {
      await page.locator("#chapter-menu").click();
      await page.locator(".chapter-card").nth(index).click();
      await page.waitForFunction(() => window.__flight.getState().assetsReady);
      const middle = await seek(chapter.duration / 2);
      const end = await seek(chapter.duration);
      const repeated = await seek(chapter.duration / 2);
      assert.deepEqual(repeated.camera, middle.camera, `${chapter.id}: camera rewind`);
      assert.deepEqual(repeated.character.motion, middle.character.motion, `${chapter.id}: rider rewind`);
      assert.deepEqual(repeated.actors, middle.actors, `${chapter.id}: actor rewind`);
      assert.equal(end.motion.sourceTime, chapter.sourceEnd);
      assert(end.motion.finished);
      assert(middle.motion.terrainClearance >= 1.7 - 1e-8);
      assert(middle.character.gripError < .001, `${chapter.id}: hands stay on broom`);
      assert(middle.cachedWorlds <= 2);
    }
  });
  await page.close();
  await test.check("cinematic ending holds, pauses and preserves its final framing", async () => {
    const origin = new URL(process.env.TEST_BASE_URL || "http://127.0.0.1:4174").origin;
    const finale = await test.newPage({ storageState: { cookies: [], origins: [{ origin, localStorage: [{
      name: SAVE_KEY, value: JSON.stringify({ version: 1, chapter: "homecoming", travel: 275, x: 0, y: 4,
        elapsed: 0, bumps: 0, collected: [], completed: [], finished: false }),
    }] }] } });
    await finale.locator("#continue").click();
    await finale.keyboard.press("c");
    await finale.waitForFunction(() => window.__flight.getState().motion?.landed);
    await finale.keyboard.press("p");
    const held = await flightState(finale);
    await finale.waitForTimeout(250);
    assert.equal((await flightState(finale)).motion.time, held.motion.time);
    await finale.keyboard.press("Escape");
    await finale.waitForFunction(() => window.__flight.getState().mode === "complete");
    const completed = await flightState(finale);
    assert(completed.motion.finished);
    assert.equal(completed.camera.mode, "cinematic");
    assert.equal(completed.completed.length, 0, "Watching must not award manual route stamps");
    await finale.context().close();
  });
} finally {
  await test.close();
}

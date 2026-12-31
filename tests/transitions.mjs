import { assert, createHarness, flightState } from './helpers.mjs';
import { CHAPTERS } from '../src/campaign.js';
import { SAVE_KEY, parseProgress } from '../src/progress.js';

// Seed near boundaries: these checks exercise real UI/state transitions without
// spending several minutes flying every route or producing screenshot artifacts.
const test = await createHarness('transition-results');
const origin = new URL(process.env.TEST_BASE_URL || 'http://127.0.0.1:4174').origin;

async function seededPage(index, overrides = {}) {
  const save = {
    version: 1, chapter: CHAPTERS[index].id, travel: CHAPTERS[index].length - 0.1,
    x: 0, y: CHAPTERS[index].alt, elapsed: 180, bumps: 0, collected: [],
    completed: CHAPTERS.slice(0, index).map(chapter => chapter.id), finished: false,
    ...overrides,
  };
  return test.newPage({
    storageState: { cookies: [], origins: [{
      origin, localStorage: [{ name: SAVE_KEY, value: JSON.stringify(save) }],
    }] },
  });
}

try {
  await test.check('welcome map preserves saved charms and completed routes', async () => {
    const page = await seededPage(2, {
      travel: 105, x: 2, y: 11, collected: [0, 1, 8], completed: ['meadow', 'railway'],
    });
    try {
      await page.locator('#explore').click();
      const meadowRecord = await page.locator('.chapter-card').nth(0).locator('.chapter-record').textContent();
      assert(meadowRecord.includes('Route complete') && meadowRecord.includes('2/4'));
      await page.locator('.chapter-card').nth(4).click();
      const state = await flightState(page);
      assert.equal(state.chapterId, 'coast');
      assert.equal(state.collected, 3);
      assert.deepEqual(state.completed, ['meadow', 'railway']);
      const save = parseProgress(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY));
      assert.deepEqual([...save.collected], [0, 1, 8]);
      assert.deepEqual([...save.completed], ['meadow', 'railway']);
      await page.locator('#home').click();
      await page.locator('#watch').click();
      assert.equal((await flightState(page)).collected, 3, 'A scenic tour must preserve saved records');
      await page.locator('#take-controls').click();
      assert.equal((await flightState(page)).collected, 3, 'Taking the broom must preserve those records');
    } finally { await page.context().close(); }
  });

  await test.check('restart cancels a pending chapter fade', async () => {
    const page = await seededPage(0, { y: 8 });
    try {
      // Arm the UI event before starting: a polling test can miss a 650ms fade
      // while software WebGL compiles the next chapter's shaders.
      await page.evaluate(() => {
        const overlay = document.getElementById('transition');
        const observer = new MutationObserver(() => {
          if (!overlay.classList.contains('active')) return;
          observer.disconnect();
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r', bubbles: true }));
          window.__restartDuringFade = true;
        });
        observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });
      });
      await page.locator('#continue').click();
      await page.waitForFunction(() => window.__restartDuringFade === true);
      await page.waitForTimeout(900);
      const state = await flightState(page);
      assert.equal(state.chapterId, 'meadow');
      assert.equal(state.mode, 'play');
      assert(state.travel < 15, 'The delayed callback must not advance the restarted route');
      assert.equal(await page.locator('#transition').evaluate(element => element.classList.contains('active')), false);
    } finally { await page.context().close(); }
  });

  await test.check('race waits for portal alignment and saves the next route', async () => {
    const page = await seededPage(8, { y: 3 });
    try {
      await page.locator('#continue').click();
      await page.waitForFunction(() => window.__flight.getState().travel >= 320);
      await page.waitForTimeout(900);
      assert.equal((await flightState(page)).chapterId, 'race');
      await page.keyboard.down('w');
      await page.waitForFunction(() => window.__flight.getState().chapterId === 'homecoming');
      await page.keyboard.up('w');
      const state = await flightState(page);
      assert(state.completed.includes('race'));
      assert(state.cachedWorlds <= 2);
      const save = parseProgress(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY));
      assert.equal(CHAPTERS[save.chapter].id, 'homecoming');
      assert(save.completed.has('race'));
      assert.equal(save.finished, false);
    } finally { await page.context().close(); }
  });
} finally {
  await test.close();
}

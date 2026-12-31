import { assert, createHarness, flightState } from './helpers.mjs';

const test = await createHarness('collection-finish-results');
try {
  const page = await test.newPage();
  const state = () => flightState(page);
  await page.locator('#start').click();

  await test.check('first wind charm pickup', async () => {
    await page.waitForFunction(() => window.__flight.getState().travel >= 52,
      null, { timeout: 60_000 });
    const current = await state();
    assert.equal(current.chapter, 0);
    assert.equal(current.collected, 1, 'Default flight should collect the first charm once');
    assert.equal(await page.locator('#collected').textContent(), '1');
  });
  await test.check('saved flight continues after reload', async () => {
    await page.locator('#pause').click();
    const before = await state();
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true');
    assert(await page.locator('#continue').isVisible());
    await page.locator('#continue').click();
    const resumed = await state();
    assert.equal(resumed.chapter, before.chapter);
    assert.equal(resumed.collected, before.collected);
    assert(Math.abs(resumed.travel - before.travel) < 3);
  });
  await test.check('restart preserves score without duplicate pickup', async () => {
    await page.keyboard.press('r');
    const restarted = await state();
    assert.equal(restarted.collected, 1);
    assert(restarted.travel < 2);
    await page.keyboard.down('Shift');
    await page.waitForFunction(() => window.__flight.getState().travel >= 55,
      null, { timeout: 60_000 });
    await page.keyboard.up('Shift');
    assert.equal((await state()).collected, 1, 'The same charm must not be awarded twice');
  });
  await test.check('final chapter finishes', async () => {
    await page.locator('#chapter-menu').click();
    await page.locator('.chapter-card').nth(9).click();
    // Arrival requires steering down to the cottage's landing circle.
    await page.keyboard.down('s');
    await page.waitForFunction(() => window.__flight.getState().y < 4.5);
    await page.keyboard.up('s');
    await page.keyboard.down('Shift');
    await page.waitForFunction(() => window.__flight.getState().mode === 'complete',
      null, { timeout: 90_000 });
    await page.keyboard.up('Shift');
    const completed = await state();
    assert.equal(completed.chapter, 9);
    assert(completed.travel >= completed.chapterLength);
    assert(completed.completed.includes("homecoming"));
    assert(await page.locator("#finish-summary").textContent().then(text => text.includes("remaining routes")));
    assert(completed.paused);
    assert(await page.locator('#finish-dialog').isVisible());
    assert.equal(Number(await page.locator('#finish-score').textContent()), completed.collected);
  });
  await test.check('dismissing completion does not restart the flight', async () => {
    await page.keyboard.press('Escape');
    const before = await state();
    assert.equal(before.mode, 'complete');
    assert(!before.paused);
    await page.waitForTimeout(1_000);
    const after = await state();
    assert.equal(after.mode, 'complete');
    assert.equal(after.travel, before.travel);
    assert(!(await page.locator('#finish-dialog').isVisible()));
  });
  await test.check('home starts a fresh adventure after completion', async () => {
    await page.locator('#home').click();
    assert.equal((await state()).mode, 'welcome');
    await page.locator('#start').click();
    const fresh = await state();
    assert.equal(fresh.mode, 'play');
    assert.equal(fresh.chapter, 0);
    assert.equal(fresh.collected, 0);
  });
} finally {
  await test.close();
}

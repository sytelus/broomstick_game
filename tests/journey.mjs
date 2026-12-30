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
    await page.locator('.chapter-card').nth(5).click();
    await page.keyboard.down('Shift');
    await page.waitForFunction(() => window.__flight.getState().mode === 'complete',
      null, { timeout: 90_000 });
    await page.keyboard.up('Shift');
    const completed = await state();
    assert.equal(completed.chapter, 5);
    assert(completed.travel >= 270);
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

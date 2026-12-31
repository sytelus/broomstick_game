import { assert, createHarness, flightState } from './helpers.mjs';
import { CHAPTERS, routePose } from '../src/campaign.js';
import { cinematicPose } from '../src/flight-path.js';

const test = await createHarness('flight-test-results');
try {
  const page = await test.newPage();
  const state = () => flightState(page);

  await test.check('welcome loads', async () => {
    const loaded = await state();
    assert.equal(loaded.mode, 'welcome');
    assert.equal(loaded.assetsReady, true);
    assert.deepEqual(loaded.assetErrors, []);
    assert(await page.locator('#start').isVisible());
  });
  await test.check('High honors full rendering and switching back restores the cheaper preset', async () => {
    await page.locator('#quality').selectOption('high');
    const high = await state();
    assert.equal(high.compatibilityRendering, false);
    assert.equal(high.renderingFeatures.ambientOcclusion, 'N8AO 2.1.2');
    assert.equal(high.renderingFeatures.antialiasing, 'SMAA');
    assert(high.renderingFeatures.pixelRatio >= 1.25);
    assert.equal(high.renderingFeatures.shadowResolution, 2048);
    await page.locator('#quality').selectOption('low');
    const low = await state();
    assert.equal(low.renderingFeatures.ambientOcclusion, 'off');
    assert.equal(low.renderingFeatures.cascadedShadows, false);
  });
  await test.check('start flight', async () => {
    await page.locator('#start').click();
    await page.waitForFunction(() => window.__flight.getState().travel > 0.2);
    assert.equal((await state()).mode, 'play');
    assert(await page.locator('#chapter-name').isVisible());
  });
  await test.check('unobstructed view hides interface and charms together', async () => {
    await page.keyboard.press('h');
    assert(await page.evaluate(() => document.body.classList.contains('hud-hidden')));
    assert.equal((await state()).charmsVisible, false);
    await page.keyboard.press('h');
    assert(!(await page.evaluate(() => document.body.classList.contains('hud-hidden'))));
    assert.equal((await state()).charmsVisible, true);
  });
  await test.check('steer right and rise', async () => {
    const before = await state();
    await page.keyboard.down('d');
    await page.keyboard.down('w');
    await page.waitForFunction(({ x, y }) => {
      const current = window.__flight.getState();
      return current.x > x + 0.7 && current.y > y + 0.5;
    }, before);
    const [qx, qy, qz, qw] = (await state()).camera.riderQuaternion;
    assert(2 * (qw * qx - qy * qz) > 0, 'The -Z broom nose must point upward while rising');
    await page.keyboard.up('d');
    await page.keyboard.up('w');
  });
  await test.check('steer left and dive', async () => {
    const before = await state();
    await page.keyboard.down('a');
    await page.keyboard.down('s');
    await page.waitForFunction(({ x, y }) => {
      const current = window.__flight.getState();
      return current.x < x - 0.5 && current.y < y - 0.4;
    }, before);
    const [qx, qy, qz, qw] = (await state()).camera.riderQuaternion;
    assert(2 * (qw * qx - qy * qz) < 0, 'The -Z broom nose must point downward while diving');
    await page.keyboard.up('a');
    await page.keyboard.up('s');
  });
  await test.check('boost increases speed', async () => {
    await page.keyboard.down('Shift');
    await page.waitForFunction(() => window.__flight.getState().speed > 16);
    await page.keyboard.up('Shift');
  });
  await test.check('pause freezes travel', async () => {
    await page.locator('#pause').click();
    const before = await state();
    await page.waitForTimeout(500);
    const after = await state();
    assert(after.paused);
    assert.equal(after.travel, before.travel);
  });
  await test.check('resume flight', async () => {
    const before = await state();
    await page.locator('#resume').click();
    await page.waitForFunction(travel => window.__flight.getState().travel > travel + 0.3,
      before.travel);
    assert(!(await state()).paused);
  });
  await test.check('restart chapter', async () => {
    await page.keyboard.press('r');
    const current = await state();
    assert(current.travel < 2);
    assert.equal(current.collected, 0);
  });
  await test.check('cinematic toggles', async () => {
    await page.keyboard.press('c');
    assert.equal((await state()).mode, 'cinematic');
    assert(await page.locator('#cinema-caption').isVisible());
    assert(!(await page.locator('#chapter-name').isVisible()));
    await page.locator('#take-controls').click();
    assert.equal((await state()).mode, 'play');
  });
  await test.check('help pauses and dismisses', async () => {
    await page.locator('#help').click();
    assert(await page.locator('#help-dialog').isVisible());
    assert((await state()).paused);
    await page.locator('.close-help').click();
    assert(!(await state()).paused);
  });
  const chapterCount = (await state()).chapterCount;
  assert.equal(chapterCount, 10);
  for (let chapter = 0; chapter < chapterCount; chapter++) {
    await test.check(`select chapter ${chapter + 1}`, async () => {
      await page.locator('#chapter-menu').click();
      await page.locator('.chapter-card').nth(chapter).click();
      await page.waitForFunction(expected => window.__flight.getState().chapter === expected,
        chapter);
      const current = await state();
      assert(!current.paused);
      assert.equal(current.mode, 'play');
      assert(current.cachedWorlds <= 2, 'Scenery cache must stay bounded');
      if (['coast', 'city'].includes(CHAPTERS[chapter].id)) {
        const entry = routePose(chapter, 0);
        assert(Math.hypot(current.x - entry.x, current.y - entry.y) < .05,
          'Coast/city must spawn at the safe route entry, not at X zero');
        await page.waitForFunction(() => window.__flight.getState().assetsReady);
        await page.keyboard.press('c');
        const entered = await state();
        await page.waitForFunction(({ time, travel }) => {
          const next = window.__flight.getState();
          return next.time > time + 2.5 && next.travel > travel + .8;
        }, entered);
        const flying = await state(), expected = cinematicPose(chapter, flying.travel);
        assert.equal(flying.mode, 'cinematic');
        const startPose = cinematicPose(chapter, entered.travel);
        const remainingEntry = Math.hypot(entered.x - startPose.x, entered.y - startPose.y)
          * Math.exp(-2 * (flying.time - entered.time));
        assert(Math.hypot(flying.x - expected.x, flying.y - expected.y) < remainingEntry + .08,
          'Cinematic flight must follow its curve with only the explicit entry blend remaining');
        await page.locator('#take-controls').click();
      }
    });
  }
  await test.check('pause keyboard and escape', async () => {
    await page.keyboard.press('p');
    assert((await state()).paused);
    await page.keyboard.press('Escape');
    assert(!(await state()).paused);
  });
  await page.close();

  const mobile = await test.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const mobileState = () => flightState(mobile);
  await test.check('mobile welcome layout', async () => {
    const layout = await mobile.evaluate(() => ({
      width: innerWidth,
      contentWidth: document.documentElement.scrollWidth,
      watchRight: document.querySelector('#watch').getBoundingClientRect().right,
    }));
    assert(layout.contentWidth <= layout.width, 'Horizontal overflow');
    assert(layout.watchRight <= layout.width, 'Watch button exceeds viewport');
  });
  await mobile.locator('#start').tap();
  await test.check('mobile controls displayed', async () => {
    assert(await mobile.locator('#joystick').isVisible());
    assert(await mobile.locator('#touch-boost').isVisible());
    assert(!(await mobile.locator('.control-strip').isVisible()));
  });
  const touch = await mobile.context().newCDPSession(mobile);
  await test.check('mobile touch joystick steers and rises', async () => {
    const bounds = await mobile.locator('#joystick').boundingBox();
    const before = await mobileState();
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: bounds.x + bounds.width / 2 + 25,
        y: bounds.y + bounds.height / 2 - 25, id: 1 }],
    });
    await mobile.waitForFunction(({ x, y }) => {
      const current = window.__flight.getState();
      return current.x > x + 0.4 && current.y > y + 0.3;
    }, before);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  });
  await test.check('mobile boost', async () => {
    const bounds = await mobile.locator('#touch-boost').boundingBox();
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: bounds.x + bounds.width / 2,
        y: bounds.y + bounds.height / 2, id: 2 }],
    });
    await mobile.waitForFunction(() => window.__flight.getState().speed > 16);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  });
  await test.check('mobile map fits viewport and closes', async () => {
    await mobile.locator('#chapter-menu').tap();
    const bounds = await mobile.locator('#map-dialog').boundingBox();
    assert(bounds.width <= 390);
    assert(bounds.y >= 0);
    await mobile.locator('#map-dialog .close-dialog').tap();
    assert(!(await mobileState()).paused);
  });
} finally {
  await test.close();
}

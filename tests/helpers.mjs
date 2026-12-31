import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from '@playwright/test';

export { assert };

/** Functional checks intentionally omit rasterization; see docs/architecture.md. */
function bypassGpuDraws() {
  const contexts = [window.WebGLRenderingContext, window.WebGL2RenderingContext];
  const draws = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'];
  for (const context of contexts) {
    if (!context) continue;
    for (const method of draws) {
      if (context.prototype[method]) context.prototype[method] = () => {};
    }
  }
}

export async function createHarness(reportName) {
  await fs.mkdir('artifacts', { recursive: true });
  const results = [];
  const errors = [];
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ['--enable-unsafe-swiftshader'],
  });

  async function newPage({ query = {}, ...options } = {}) {
    const context = await browser.newContext({
      viewport: { width: 960, height: 600 },
      deviceScaleFactor: 0.6,
      ...options,
    });
    await context.addInitScript(bypassGpuDraws);
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const url = new URL(process.env.TEST_BASE_URL || 'http://127.0.0.1:4174');
    url.searchParams.set('quality', 'low');
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    await page.goto(url.href, { waitUntil: 'networkidle', timeout: 60_000 });
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true',
      null, { timeout: 60_000 });
    return page;
  }

  async function check(name, run) {
    try {
      const detail = await run();
      results.push({ name, pass: true, detail });
      console.log(`PASS ${name}`);
    } catch (error) {
      results.push({ name, pass: false, error: error.message });
      console.error(`FAIL ${name}: ${error.message}`);
      throw error; // Fail fast rather than producing a cascade of input-state failures.
    }
  }

  async function close() {
    await browser.close();
    await fs.writeFile(`artifacts/${reportName}.json`, JSON.stringify({
      results,
      errors,
      rendering: 'GPU draw calls bypassed; real-render visual review is separate.',
    }, null, 2));
    const failed = results.some(result => !result.pass) || errors.length > 0;
    console.log(`${results.filter(result => result.pass).length} checks passed; ${errors.length} browser errors.`);
    if (errors.length) console.error(errors.join('\n'));
    if (failed) process.exitCode = 1;
  }

  return { browser, newPage, check, close };
}

export function flightState(page) {
  return page.evaluate(() => window.__flight.getState());
}

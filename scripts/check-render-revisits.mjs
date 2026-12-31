import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { CHAPTERS } from "../src/campaign.js";

// Opt-in real GPU draws verify that evicted/recreated scenery still renders.
// This is deliberately separate from the inexpensive functional suite.
const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const requested = process.argv.slice(2);
const revisitChapters = requested.length
  ? requested.map((name) =>
      CHAPTERS.findIndex((chapter) => chapter.id === name),
    )
  : [5, 0, 5, 7, 0, 4];
if (revisitChapters.some((index) => index < 0))
  throw Error("Use stable chapter names for render revisits");
const server = await createServer({
  root: projectRoot,
  cacheDir: "node_modules/.vite-render-check",
  server: { host: "127.0.0.1", port: 4176, strictPort: true, hmr: false },
  logLevel: "warn",
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
    headless: true,
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    viewport: { width: 800, height: 450 },
    deviceScaleFactor: 0.6,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.setDefaultTimeout(180000);
  // Review mode waits for assets and automatically freezes after one real draw.
  // Starting an animated welcome meadow can fill SwiftShader's command queue
  // before Playwright gets a chance to freeze it.
  console.log("Loading the initial coast frame");
  await page.goto("http://127.0.0.1:4176/?review=1&chapter=coast&quality=low", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(
    () => document.documentElement.dataset.ready === "true",
  );
  await page.evaluate(() => {
    window.__flight.freezeFrame();
    document.body.classList.remove("hud-hidden");
  });
  for (const index of revisitChapters) {
    console.log(`Loading revisit chapter ${index}`);
    await page.locator("#chapter-menu").click();
    await page.locator(".chapter-card").nth(index).click();
    await page.waitForFunction((expected) => {
      const state = window.__flight.getState();
      return (
        state.chapter === expected &&
        (state.assetsReady || state.assetErrors.length > 0)
      );
    }, index);
    const loadingState = await page.evaluate(() => window.__flight.getState());
    if (loadingState.assetErrors.length)
      throw Error(loadingState.assetErrors.join("\n"));
    await page.evaluate(async () => {
      window.__flight.resumeFrames();
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      window.__flight.freezeFrame();
    });
    const state = await page.evaluate(() => window.__flight.getState());
    if (!state.drawCalls || state.cachedWorlds > 2)
      throw Error("Invalid rendered state");
    console.log(
      `Real render revisit: ${state.chapterId}, ${state.drawCalls} draws, ${state.cachedWorlds} cached`,
    );
  }
  if (errors.length) throw Error(errors.join("\n"));
  console.log(
    "PASS actual WebGL draws across scenery eviction and revisits; zero browser errors",
  );
} finally {
  await browser?.close();
  await server.close();
}

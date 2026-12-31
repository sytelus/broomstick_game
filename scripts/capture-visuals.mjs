import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { CHAPTERS } from "../src/campaign.js";

// Small, opt-in real-render captures. No frame recording or GPU stubs.
const root = fileURLToPath(new URL("../", import.meta.url));
const names = CHAPTERS.map(chapter => chapter.id);
const selected = process.argv.slice(2);
const chapters = selected.length
  ? selected.map((name) => names.indexOf(name))
  : [0, 2];
if (chapters.some((index) => index < 0)) {
  throw new Error(`Use chapter names: ${names.join(", ")}`);
}
const output = path.resolve(
  root,
  process.env.CAPTURE_DIR || "artifacts/visual-review",
);
const errors = [];
let server;
let browser;
try {
  await fs.mkdir(output, { recursive: true });
  server = await createServer({
    root,
    cacheDir: "node_modules/.vite-capture",
    server: { host: "127.0.0.1", port: 4175, strictPort: true, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
    args: ["--enable-unsafe-swiftshader"],
  });
  for (const chapter of chapters) {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(180_000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const url = new URL("http://127.0.0.1:4175/");
    for (const [key, value] of Object.entries({
      review: "1",
      chapter: String(chapter),
      quality: "high",
      travel: "0",
      time: "1.5",
    }))
      url.searchParams.set(key, value);
    for (const key of ["travel", "time", "x", "altitude", "speed"]) {
      const value = process.env[`CAPTURE_${key.toUpperCase()}`];
      if (value !== undefined) {
        if (!Number.isFinite(Number(value)))
          throw new Error(`Invalid capture ${key}: ${value}`);
        url.searchParams.set(key, value);
      }
    }
    if (process.env.CAPTURE_RENDER === "full")
      url.searchParams.set("render", "full");
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () => document.documentElement.dataset.ready === "true",
    );
    const state = await page.evaluate(() => window.__flight.getState());
    await page.screenshot({
      path: path.join(output, `${names[chapter]}.jpg`),
      type: "jpeg",
      quality: 93,
      timeout: 180_000,
    });
    await fs.writeFile(
      path.join(output, `${names[chapter]}.json`),
      JSON.stringify(
        { viewport: { width: 1280, height: 720 }, state },
        null,
        2,
      ),
    );
    console.log(
      `Captured ${names[chapter]}: ${state.drawCalls} draws, ${state.triangles} triangles, ${state.compatibilityRendering ? "compatibility" : "full"} renderer`,
    );
    await page.close();
  }
  if (errors.length) throw new Error(errors.join("\n"));
} finally {
  await browser?.close();
  await server?.close();
}

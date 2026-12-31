import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { REFERENCE_MOTION } from "../src/reference-motion.js";

// Opt-in, real WebGL samples. At most 30 images, one browser page per chapter.
// Local reference frames are optional; this tool never downloads media or audio.
const root = fileURLToPath(new URL("../", import.meta.url));
const run = promisify(execFile);
const defaults = {
  meadow: [0, 1.5, 3.2, 5],
  coast: [8, 10, 12, 16, 20],
  clouds: [3.4, 4.3, 4.9, 5.3, 6],
  city: [0, 5, 11, 17, 21],
  homecoming: [8, 10, 12],
};
const profiles = new Map(REFERENCE_MOTION.map((profile) => [profile.id, profile]));
const args = process.argv.slice(2);
if (args.includes("--help")) {
  console.log(`Usage: node scripts/capture-motion.mjs [chapter ...] [--times 0,1.5,3]

Default: 22 frames across meadow, coast, clouds, city and homecoming.
Chapters: ${[...profiles.keys()].join(", ")}
--times applies chapter-local seconds to every selected chapter (maximum 30 total).

Optional environment:
  REFERENCE_VIDEO=/absolute/path/to/reference-silent.mp4
  CAPTURE_DIR=artifacts/motion-review  (must stay under artifacts/)
  CAPTURE_WIDTH=800 CAPTURE_HEIGHT=450 CAPTURE_QUALITY=high
  CAPTURE_RENDER=full  (or auto) CAPTURE_PORT=4177
  CAPTURE_TIMEOUT_MS=180000 CHROMIUM_PATH=/path/to/chromium

See docs/motion-review.md. No media is fetched and no audio is extracted.`);
  process.exit(0);
}

let times;
const selected = [];
for (let index = 0; index < args.length; index++) {
  const arg = args[index];
  if (arg === "--times") {
    if (times || !args[index + 1]) throw new Error("Use --times once with comma-separated local seconds.");
    times = args[++index].split(",").map((value) => value.trim() === "" ? NaN : Number(value));
    if (times.some((time) => !Number.isFinite(time) || time < 0))
      throw new Error("Motion times must be finite, non-negative seconds.");
    times = [...new Set(times)].sort((a, b) => a - b);
  } else if (profiles.has(arg)) selected.push(arg);
  else throw new Error(`Unknown argument ${arg}. Use --help for chapters and options.`);
}
const chapters = [...new Set(selected.length ? selected : Object.keys(defaults))];
const plan = chapters.map((chapter) => {
  const profile = profiles.get(chapter);
  const samples = times || defaults[chapter] || [0, profile.duration / 2, profile.duration];
  if (samples.some((time) => time > profile.duration))
    throw new Error(`${chapter} lasts ${profile.duration}s; a requested local time is outside that interval.`);
  return { chapter, profile, times: samples };
});
const frameCount = plan.reduce((total, chapter) => total + chapter.times.length, 0);
if (frameCount > 30) throw new Error(`Requested ${frameCount} frames; the limit is 30. Split the review into smaller runs.`);

function integer(name, fallback, low, high) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < low || value > high)
    throw new Error(`${name} must be an integer from ${low} to ${high}.`);
  return value;
}
const viewport = {
  width: integer("CAPTURE_WIDTH", 800, 320, 1920),
  height: integer("CAPTURE_HEIGHT", 450, 180, 1080),
};
const port = integer("CAPTURE_PORT", 4177, 1024, 65535);
const timeout = integer("CAPTURE_TIMEOUT_MS", 180_000, 1000, 600_000);
const quality = process.env.CAPTURE_QUALITY || "high";
const render = process.env.CAPTURE_RENDER || "full";
if (!["low", "balanced", "high"].includes(quality)) throw new Error("CAPTURE_QUALITY must be low, balanced or high.");
if (!["full", "auto"].includes(render)) throw new Error("CAPTURE_RENDER must be full or auto.");
const output = path.resolve(root, process.env.CAPTURE_DIR || "artifacts/motion-review");
const relativeOutput = path.relative(path.join(root, "artifacts"), output);
if (!relativeOutput || relativeOutput.startsWith("..") || path.isAbsolute(relativeOutput))
  throw new Error("CAPTURE_DIR must be a subdirectory of the ignored artifacts/ directory.");
const video = process.env.REFERENCE_VIDEO ? path.resolve(process.env.REFERENCE_VIDEO) : null;
if (video) {
  if (!(await fs.stat(video)).isFile()) throw new Error("REFERENCE_VIDEO must name a local file.");
  await run("ffmpeg", ["-version"], { maxBuffer: 256_000 });
}

const errors = new Set();
const report = {
  schemaVersion: 1,
  createdAt: new Date().toISOString(),
  status: "running",
  referenceVideo: video ? path.basename(video) : null,
  viewport,
  requestedQuality: quality,
  requestedRender: render,
  plannedFrames: frameCount,
  frames: [],
};
let server;
let browser;
const failOnErrors = () => {
  if (errors.size) throw new Error([...errors].join("\n"));
};
try {
  await fs.mkdir(output, { recursive: true });
  // Remove only this tool's entry page: a failed rerun must not show a stale success.
  await fs.rm(path.join(output, "index.html"), { force: true });
  report.sourceCommit = (await run("git", ["rev-parse", "HEAD"], { cwd: root })).stdout.trim();
  report.workingTreeDirty = Boolean((await run("git", ["status", "--porcelain"], { cwd: root })).stdout.trim());
  server = await createServer({
    root,
    cacheDir: "node_modules/.vite-motion-capture",
    server: { host: "127.0.0.1", port, strictPort: true, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ["--enable-unsafe-swiftshader"],
  });
  report.browser = browser.version();
  for (const item of plan) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    page.setDefaultTimeout(timeout);
    page.on("pageerror", (error) => errors.add(`${item.chapter}: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") errors.add(`${item.chapter}: ${message.text()}`);
    });
    page.on("requestfailed", (request) => errors.add(`${item.chapter}: ${request.url()} ${request.failure()?.errorText}`));
    page.on("response", (response) => {
      if (response.status() >= 400) errors.add(`${item.chapter}: HTTP ${response.status()} ${response.url()}`);
    });
    const url = new URL(`http://127.0.0.1:${port}/`);
    Object.entries({ review: "1", motion: "0", chapter: item.chapter, quality }).forEach(([key, value]) => url.searchParams.set(key, value));
    if (render === "full") url.searchParams.set("render", "full");
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
    failOnErrors();
    for (const time of item.times) {
      const state = await page.evaluate((seconds) => {
        window.__flight.seekMotion(seconds);
        return window.__flight.getState();
      }, time);
      failOnErrors();
      if (!state.assetsReady || state.assetErrors?.length)
        throw new Error(`${item.chapter}: assets incomplete: ${(state.assetErrors || []).join(", ")}`);
      if (!state.motion || Math.abs(state.motion.sourceTime - (item.profile.sourceStart + time)) > 1e-5)
        throw new Error(`${item.chapter}: seek did not produce the requested source time ${item.profile.sourceStart + time}.`);
      const id = `${item.chapter}-${time.toFixed(3).replace(".", "-")}`;
      const frame = {
        id, chapter: item.chapter, localTime: time, sourceTime: state.motion.sourceTime,
        gameImage: `${id}.jpg`, referenceImage: video ? `${id}-reference.jpg` : null,
        state,
      };
      await page.screenshot({ path: path.join(output, frame.gameImage), type: "jpeg", quality: 90, timeout });
      failOnErrors();
      if (video) {
        // An out-of-range seek can exit FFmpeg without writing an image. Do not
        // accidentally accept a reference frame left by an earlier successful run.
        await fs.rm(path.join(output, frame.referenceImage), { force: true });
        await run("ffmpeg", [
          "-hide_banner", "-loglevel", "error", "-ss", String(frame.sourceTime), "-i", video,
          "-an", "-frames:v", "1", "-vf", `scale=${viewport.width}:${viewport.height}:force_original_aspect_ratio=decrease`,
          "-q:v", "2", "-y", path.join(output, frame.referenceImage),
        ], { timeout, maxBuffer: 256_000 });
      }
      if (frame.referenceImage && !(await fs.stat(path.join(output, frame.referenceImage))).size)
        throw new Error(`No reference frame was extracted at ${frame.sourceTime}s.`);
      report.frames.push(frame);
      console.log(`${item.chapter} local ${time}s / source ${frame.sourceTime}s: ${state.drawCalls} draws, ${state.compatibilityRendering ? "compatibility" : "full"} renderer`);
    }
    await page.close();
  }
  failOnErrors();
  report.status = "complete";
  await fs.writeFile(path.join(output, "index.html"), comparisonPage(report));
  console.log(`Motion review: ${path.join(output, "index.html")} (${report.frames.length} samples)`);
} catch (error) {
  report.status = "failed";
  report.failure = error.message;
  throw error;
} finally {
  report.errors = [...errors];
  try {
    await fs.writeFile(path.join(output, "capture.json"), JSON.stringify(report, null, 2));
  } finally {
    await browser?.close();
    await server?.close();
  }
}

function comparisonPage(capture) {
  const data = JSON.stringify(capture).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Motion reference comparison</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#10141c;color:#e7eaf0;font:16px/1.5 system-ui}
main{max-width:1800px;margin:auto;padding:24px}h1{font-size:28px;margin:0 0 8px}p{color:#b9c4d2}
.controls{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:24px 0 12px}button,select{font:inherit;padding:7px 12px;background:#253246;color:inherit;border:1px solid #53627a;border-radius:6px}
input[type=range]{width:100%;margin:12px 0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}figure{margin:0}.image{aspect-ratio:16/9;background:#080a0e;display:grid;place-items:center}img{width:100%;height:100%;object-fit:contain}figcaption{padding-top:8px}a{color:#9bd2ff}.muted{color:#a9b6c7}#details{font-variant-numeric:tabular-nums}button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid #9bd2ff;outline-offset:3px}@media(max-width:800px){.pair{grid-template-columns:1fr}main{padding:16px}}
</style>
<main>
<h1>Motion reference comparison</h1>
<p>Real game renders beside matching frames from your local silent reference. Scrub or play the sampled sequence. Only the listed moments are captured; playback holds each still until the next source timestamp, with no generated in-between frames. This review does not establish identical controls or full-speed performance.</p>
<div class="controls">
<label>Chapter <select id="chapter"></select></label>
<button id="previous" aria-label="Previous sample">←</button><button id="play">Play samples</button><button id="next" aria-label="Next sample">→</button>
<label>Playback <select id="speed"><option value="0.25">¼ speed</option><option value="0.5">½ speed</option><option value="1" selected>Source timing</option></select></label>
<span id="position" aria-live="polite"></span>
</div>
<input id="scrubber" type="range" min="0" value="0" step="1" aria-label="Motion sample">
<div class="pair">
<figure><div class="image"><img id="reference" alt="Original reference frame"><span id="missing" hidden>No local reference supplied</span></div><figcaption id="referenceCaption"></figcaption></figure>
<figure><div class="image"><img id="game" alt="Current game render"></div><figcaption id="gameCaption"></figcaption></figure>
</div>
<p id="details"></p>
<p><a id="live" target="_blank" rel="noopener">Open this game pose</a> · <a href="capture.json">Capture metadata</a></p>
<p class="muted">The source is never downloaded by this tool. Images and metadata remain in ignored artifacts/. Use the live pose link while the development server is running.</p>
</main>
<script type="application/json" id="capture">${data}</script>
<script>
const capture=JSON.parse(document.querySelector('#capture').textContent);
const byId=id=>document.getElementById(id);
const names=[...new Set(capture.frames.map(frame=>frame.chapter))];
for(const name of names){const option=document.createElement('option');option.value=name;option.textContent=name;byId('chapter').append(option)}
let frames=[],index=0,timer=null,playing=false;
const number=value=>Number(value).toFixed(2).replace(/\\.?0+$/,'');
function stop(){clearTimeout(timer);playing=false;byId('play').textContent='Play samples'}
function show(){
 const frame=frames[index];byId('scrubber').value=index;
 byId('position').textContent=(index+1)+' / '+frames.length+' · source '+number(frame.sourceTime)+'s';
 byId('game').src=frame.gameImage;
 byId('reference').hidden=!frame.referenceImage;byId('missing').hidden=Boolean(frame.referenceImage);
 if(frame.referenceImage)byId('reference').src=frame.referenceImage;
 byId('referenceCaption').textContent='Original clip · '+number(frame.sourceTime)+'s';
 byId('gameCaption').textContent=frame.chapter+' · local '+number(frame.localTime)+'s';
 const state=frame.state;
 byId('details').textContent='Travel '+number(state.travel)+'m · camera FOV '+number(state.camera.fov)+'° · '+state.drawCalls+' draws · '+state.quality+' / '+(state.compatibilityRendering?'compatibility':'full')+' · '+capture.viewport.width+' × '+capture.viewport.height;
 const origin=location.protocol==='http:'||location.protocol==='https:'?location.origin:'http://localhost:3000';
 const query=new URLSearchParams({review:'1',motion:String(frame.localTime),chapter:frame.chapter,quality:capture.requestedQuality});
 if(capture.requestedRender==='full')query.set('render','full');
 byId('live').href=origin+'/?'+query;
 byId('previous').disabled=index===0;byId('next').disabled=index===frames.length-1;
}
function chapter(){stop();frames=capture.frames.filter(frame=>frame.chapter===byId('chapter').value);index=0;byId('scrubber').max=frames.length-1;show()}
function advance(){
 if(index>=frames.length-1){stop();return}
 const delay=(frames[index+1].localTime-frames[index].localTime)*1000/Number(byId('speed').value);
 timer=setTimeout(()=>{index++;show();advance()},delay);
}
byId('chapter').onchange=chapter;
byId('scrubber').oninput=()=>{stop();index=Number(byId('scrubber').value);show()};
byId('previous').onclick=()=>{stop();index=Math.max(0,index-1);show()};
byId('next').onclick=()=>{stop();index=Math.min(frames.length-1,index+1);show()};
byId('play').onclick=()=>{if(playing){stop();return}if(index===frames.length-1)index=0;playing=true;byId('play').textContent='Pause';show();advance()};
byId('speed').onchange=()=>{if(playing){clearTimeout(timer);advance()}};
document.addEventListener('keydown',event=>{if(event.target.matches('input,select,button'))return;if(event.key==='ArrowLeft')byId('previous').click();if(event.key==='ArrowRight')byId('next').click()});
chapter();
</script>
</html>`;
}

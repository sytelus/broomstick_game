import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { REFERENCE_SHOTS, REFERENCE_URL } from "./reference-shots.mjs";

// Local-only comparison: never downloads video or extracts audio. Reference
// stills stay in ignored artifacts; the game needs no reference media.
const run = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const video = process.env.REFERENCE_VIDEO;
if (!video)
  throw new Error(
    "Set REFERENCE_VIDEO to your local reference video. No media is downloaded.",
  );
await fs.access(video);
const captures = path.resolve(
  root,
  process.env.CAPTURE_DIR || "docs/images/v6",
);
const output = path.resolve(
  root,
  process.env.COMPARE_DIR || "artifacts/coast-city-comparison",
);
await fs.mkdir(output, { recursive: true });
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const cards = [];
const extracted = new Set();
for (const shot of REFERENCE_SHOTS) {
  const reference = `reference-${shot.referenceTime}.jpg`;
  if (!extracted.has(reference))
    await run("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-ss",
      String(shot.referenceTime),
      "-i",
      path.resolve(video),
      "-frames:v",
      "1",
      "-q:v",
      "2",
      "-y",
      path.join(output, reference),
    ]);
  extracted.add(reference);
  await fs.copyFile(
    path.join(captures, `${shot.id}.jpg`),
    path.join(output, `${shot.id}.jpg`),
  );
  const report = JSON.parse(
    await fs.readFile(path.join(captures, `${shot.id}.json`), "utf8"),
  );
  const query = new URLSearchParams({
    review: "1",
    chapter: shot.chapter,
    camera: shot.camera,
    travel: String(shot.travel),
    time: String(shot.time),
    quality: "high",
  });
  cards.push(`<article id="${escape(shot.id)}">
<h2>${escape(shot.id.replaceAll("-", " "))}</h2>
<div class="pair">
<figure>
<img src="${reference}" alt="Original reference at ${shot.referenceTime} seconds">
<figcaption>Original clip · ${shot.referenceTime}s</figcaption>
</figure>
<figure>
<img src="${shot.id}.jpg" alt="Current real game render">
<figcaption>Current game · ${shot.travel}m · FOV ${report.state.camera.fov.toFixed(1)}° · ${report.state.drawCalls} draws</figcaption>
</figure>
</div>
<p>
<a data-game-query="${escape(query)}" href="http://localhost:3000/?${query}" target="_blank" rel="noopener">Open reproducible game pose</a> · ${report.state.assetsReady ? "All local assets loaded" : "Assets incomplete"}</p>
</article>`);
}
const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Coast and city · reference comparison</title>
<style>body{margin:0;background:#10141c;color:#e7eaf0;font:16px/1.5 system-ui}
header,main{max-width:1800px;margin:auto;padding:24px}
h1{font-size:28px}
h2{font-size:20px;text-transform:capitalize}
p{color:#b9c4d2}
a{color:#9bd2ff}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
figure{margin:0}
img{width:100%;display:block;aspect-ratio:16/9;object-fit:contain;background:#000}
figcaption{padding:8px 0;color:#c9d3df}
article{padding:12px 0 28px;border-bottom:1px solid #303744}
@media(max-width:800px){.pair{grid-template-columns:1fr}}</style>
<header>
<h1>Coast and city · reference comparison</h1>
<p>Unaltered frames from your local copy of <a href="${REFERENCE_URL}">the original clip</a>, beside deterministic game renders. These are composition targets, not a claim of exact parity. The clip contains cuts; both harbor views intentionally use the 127s reference. Source video and extracted stills are not game dependencies.</p>
</header>
<main>${cards.join("\n")}</main>
<script>if(location.protocol === "http:" || location.protocol === "https:"){document.querySelectorAll("[data-game-query]").forEach(a => {a.href = location.origin + "/?" + a.dataset.gameQuery;});}</script>
</html>`;
await fs.writeFile(path.join(output, "index.html"), html);
console.log(`Comparison: ${path.join(output, "index.html")}`);

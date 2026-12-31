import "./style.css";
import * as THREE from "three";
import { createRider } from "./rider.js";
import { createMeadow } from "./meadow.js";
import { createChapter } from "./chapters.js";
import { createAtmosphere } from "./atmosphere.js";
import { createRendering, QUALITY_PRESETS } from "./rendering.js";
import { cinematicPose, CAMERA_PROFILES, sampleFlightCamera } from "./flight-path.js";
import {
  CHAPTERS as chapters, TOTAL_CHARMS, START_Z, charmRoute,
  journeyProgress, intersectsObstacle, intersectsSphere,
} from "./campaign.js";
import { SAVE_KEY, parseProgress, serializeProgress } from "./progress.js";
import { disposeWorld } from "./world-resources.js";
import { createHighlands } from "./highlands.js";
import { createHomecoming } from "./homecoming.js";
import { createStorm } from "./storm.js";
import { configureModelAssets } from "./model-assets.js";
const $ = (id) => document.getElementById(id);
const parameters = new URLSearchParams(location.search);
// Review mode freezes a reproducible real render after all local assets load.
// It never replaces the WebGL draw calls used by ordinary visual comparisons.
const reviewMode = parameters.get("review") === "1";
const reviewCamera = reviewMode && parameters.get("camera") === "cinematic";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
// Blend into autopilot when engaged away from the authored path.
const cinematicEntry = { x: 0, y: 0 };
// Illustrated characters retain their painted colors in deep canopy/night shots.
// This affects only the courier's material floor, never the environment lighting.
const RIDER_AMBIENT_FILL = { forest: .12, storm: .12, city: .12, race: .12, homecoming: .12 };
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas: $("world"),
    antialias: true,
    powerPreference: "high-performance",
  });
} catch (error) {
  $("webgl-error").hidden = false;
  $("loading").style.display = "none";
  throw error;
}
const gl = renderer.getContext(),
  debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
const softwareRenderer =
  debugInfo &&
  /swiftshader|llvmpipe|software/i.test(
    gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL),
  );
const compatibilityRendering =
  softwareRenderer && parameters.get("render") !== "full";
const resolutionCap = softwareRenderer ? 0.7 : innerWidth < 700 ? 1.25 : 1.5;
renderer.setPixelRatio(Math.min(devicePixelRatio, resolutionCap));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !softwareRenderer;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
configureModelAssets(renderer);
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(
    54,
    innerWidth / innerHeight,
    0.15,
    1600,
  );
THREE.Cache.enabled = true;
let texturesReady = false;
let skyReady = false;
let riderReady = false;
let environmentReady = false;
let environmentVersion = 0;
const assetErrors = [];
THREE.DefaultLoadingManager.onStart = () => {
  texturesReady = false;
};
THREE.DefaultLoadingManager.onLoad = () => {
  texturesReady = true;
};
THREE.DefaultLoadingManager.onError = (url) => {
  const asset = new URL(url, location.href);
  const label = /^https?:$/.test(asset.protocol) ? asset.pathname : "Embedded asset";
  reportAssetError(label, new Error("Asset loading failed"));
};
const atmosphere = createAtmosphere(scene, renderer, {
    softwareRenderer: compatibilityRendering,
  }),
  rider = createRider();
scene.add(rider.group);
Promise.resolve(rider.ready).then(() => {
  riderReady = true;
}).catch((error) => {
  reportAssetError("Rider", error);
  riderReady = true;
});
Promise.resolve(atmosphere.ready).finally(() => {
  skyReady = true;
});
const rendering = createRendering(
  renderer,
  scene,
  camera,
  compatibilityRendering,
);
const requestedQuality = parameters.get("quality");
let savedQuality;
try {
  savedQuality = localStorage.getItem("broomstick-quality");
} catch {}
let quality =
  requestedQuality ||
  savedQuality ||
  (softwareRenderer || innerWidth < 700 ? "balanced" : "high");
if (!QUALITY_PRESETS[quality]) quality = "balanced";
rendering.setQuality(quality);
atmosphere.setQuality?.(quality);
$("quality").value = quality;
$("quality").onchange = () => {
  quality = $("quality").value;
  rendering.setQuality(quality);
  atmosphere.setQuality?.(quality);
  environment?.setQuality?.(quality);
  try {
    localStorage.setItem("broomstick-quality", quality);
  } catch {}
};
const worlds = new Map();
let environment;
const clock = new THREE.Clock();
const state = {
  mode: "welcome",
  chapter: 0,
  travel: 0,
  x: 0,
  y: 2.7,
  vx: 0,
  vy: 0,
  speed: 0,
  collected: new Set(),
  completed: new Set(),
  elapsed: 0,
  bumps: 0,
  paused: false,
  transition: false,
  bank: 0,
  pitch: 0,
  time: 0,
};
let transitionVersion = 0;
let saveElapsed = 0;
let savedProgress = null;
try { savedProgress = parseProgress(localStorage.getItem(SAVE_KEY)); } catch {}
// The welcome map must show and preserve saved records even when the player
// chooses a chapter directly instead of using Continue.
function restoreRecords(save) {
  if (!save) return;
  state.collected = new Set(save.collected);
  state.completed = new Set(save.completed);
  state.elapsed = save.elapsed;
  state.bumps = save.bumps;
}
restoreRecords(savedProgress);
const keys = new Set();
let touchX = 0,
  touchY = 0,
  touchBoost = false,
  toastTimer = 0,
  collisionCooldown = 0,
  activeDialog = null;
const rings = new THREE.Group();
scene.add(rings);
let ringData = [];
const gold = new THREE.MeshStandardMaterial({
  color: "#ffe6a2",
  emissive: "#ffc94f",
  emissiveIntensity: 0.8,
  metalness: 0.5,
  roughness: 0.25,
});
const dotGeo = new THREE.SphereGeometry(0.045, 4, 3);
const ringGeo = new THREE.TorusGeometry(2, 0.035, 5, 64),
  gemGeo = new THREE.OctahedronGeometry(0.27, 0);
const particlesGeo = new THREE.BufferGeometry();
const particleCount = 130,
  particlePos = new Float32Array(particleCount * 3),
  particleLife = new Float32Array(particleCount);
particlesGeo.setAttribute(
  "position",
  new THREE.BufferAttribute(particlePos, 3),
);
const particles = new THREE.Points(
  particlesGeo,
  new THREE.PointsMaterial({
    color: "#ffe8a0",
    size: 0.09,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
);
particles.frustumCulled = false;
scene.add(particles);
let particleCursor = 0;
function sparkle(x, y, z, n = 18) {
  for (let i = 0; i < n; i++) {
    let k = particleCursor++ % particleCount;
    particlePos[k * 3] = x + (Math.random() - 0.5) * 2;
    particlePos[k * 3 + 1] = y + (Math.random() - 0.5) * 2;
    particlePos[k * 3 + 2] = z + (Math.random() - 0.5) * 2;
    particleLife[k] = 0.8 + Math.random();
  }
}
function setupRings() {
  rings.clear();
  ringData = [];
  for (const waypoint of charmRoute(state.chapter)) {
    const group = new THREE.Group();
    const { x, z, id } = waypoint;
    const y = Math.max(waypoint.y, (environment.groundHeight?.(x, z) || 0) + 3);
    group.position.set(x, y, z);
    const ring = new THREE.Mesh(ringGeo, gold);
    group.add(ring);
    const gem = new THREE.Mesh(gemGeo, gold);
    gem.position.y = 2.5;
    group.add(gem);
    for (let j = 0; j < 12; j++) {
      const dot = new THREE.Mesh(dotGeo, gold);
      const a = (j / 12) * Math.PI * 2;
      dot.position.set(Math.cos(a) * 2, Math.sin(a) * 2, 0);
      group.add(dot);
    }
    rings.add(group);
    group.visible = !state.collected.has(id);
    ringData.push({
      group,
      gem,
      id,
      x,
      y,
      z,
      collected: state.collected.has(id),
    });
  }
}
function setChapter(index) {
  // Invalidate delayed fades when the player restarts or selects another chapter.
  transitionVersion++;
  state.transition = false;
  $("transition").classList.remove("active");
  const chapter = chapters[index];
  state.chapter = index;
  state.travel = 0;
  const entry = cinematicPose(index, 0);
  state.x = entry.x;
  state.y = entry.y;
  state.vx = state.vy = 0;
  state.bank = state.pitch = 0;
  cinematicEntry.x = cinematicEntry.y = 0;
  state.speed = 0;
  renderer.shadowMap.needsUpdate = true;
  if (environment) scene.remove(environment.group);
  if (!worlds.has(index)) {
    const options = {
      softwareRenderer: compatibilityRendering, quality,
      lightning: !matchMedia("(prefers-reduced-motion: reduce)").matches,
    };
    const builders = {
      meadow: createMeadow, highlands: createHighlands,
      storm: createStorm, homecoming: createHomecoming,
    };
    const create = builders[chapter.id];
    worlds.set(index, create ? create(options) : createChapter(chapter.id, options));
  }
  environment = worlds.get(index);
  const version = ++environmentVersion;
  environmentReady = false;
  Promise.resolve(environment.ready).then(() => {
    if (version === environmentVersion) environmentReady = true;
  }).catch((error) => {
    if (version !== environmentVersion) return;
    reportAssetError(chapter.name, error);
    // Keep the map and retry/reload controls usable after a failed download.
    environmentReady = true;
  });
  // Keep only the current and previous chapter; visiting ten scenes stays bounded.
  worlds.delete(index);
  worlds.set(index, environment);
  while (worlds.size > 2) {
    const oldest = worlds.keys().next().value;
    const retired = worlds.get(oldest);
    worlds.delete(oldest);
    disposeWorld(retired, [...worlds.values()]);
  }
  environment.setQuality?.(quality);
  scene.add(environment.group);
  atmosphere.set(chapter.id);
  rendering.setChapter?.(chapter.id);
  setupRings();
  $("chapter-name").textContent = chapters[index].name;
  $("cinema-name").textContent = chapters[index].name;
  $("chapter-subtitle").textContent = chapters[index].subtitle;
  $("chapter-kicker").textContent =
    `CHAPTER ${String(index + 1).padStart(2, "0")} / ${chapters.length}`;
  rider.group.position.set(state.x, state.y, START_Z);
  cameraAnchor.set(state.x, state.y, START_Z);
  camera.position.set(state.mode === "welcome" ? -7.2 : state.x, state.y + 4.8, 99);
  camera.lookAt(state.mode === "welcome" ? 1 : state.x, state.y + 1, 62);
  renderer.toneMappingExposure = ["city", "race", "homecoming"].includes(chapter.id) ? 1.1 : chapter.id === "storm" ? .95 : 1.08;
  collisionCooldown = 2;
  updateObjective();
  updateMap();
}
function reportAssetError(label, error) {
  const message = `${label} could not finish loading. Reload to retry.`;
  assetErrors.push(message);
  console.error(message, error);
  toast(message);
}
function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2700);
}
function setMode(mode) {
  if (mode === "cinematic" && state.mode !== "cinematic") {
    const target = cinematicPose(state.chapter, state.travel);
    cinematicEntry.x = state.x - target.x;
    cinematicEntry.y = state.y - target.y;
  }
  state.mode = mode;
  document.body.classList.toggle("playing", mode !== "welcome");
  document.body.classList.toggle("cinematic", mode === "cinematic");
  $("welcome").classList.toggle("hidden", mode !== "welcome");
  $("hud").hidden = mode !== "play";
  $("cinema-caption").hidden = mode !== "cinematic";
  $("cinema-exit").hidden = mode !== "cinematic";
  rings.visible =
    mode === "play" && !document.body.classList.contains("hud-hidden");
}
function closeDialog() {
  if (activeDialog) {
    activeDialog.close();
    activeDialog = null;
  }
  state.paused = false;
  keys.clear();
  touchX = touchY = 0;
  touchBoost = false;
}
function openDialog(id) {
  if (activeDialog) activeDialog.close();
  activeDialog = $(id);
  activeDialog.showModal();
  state.paused = true;
  keys.clear();
  touchX = touchY = 0;
  touchBoost = false;
  persist();
}
function begin(mode = "play", index = 0, fresh = true) {
  closeDialog();
  if (fresh && mode === "play") {
    state.collected.clear();
    state.completed.clear();
    state.elapsed = state.bumps = 0;
  }
  setMode(mode);
  setChapter(index);
  $("collected").textContent = state.collected.size;
  if (mode === "play") { toast(chapters[index].objective); persist(); }
}
function home() {
  persist();
  closeDialog();
  restoreRecords(savedProgress);
  setMode("welcome");
  setChapter(0);
  document.body.classList.remove("hud-hidden");
  updateContinue();
}
function cinematic() {
  persist();
  if (state.mode === "welcome") begin("cinematic");
  else {
    setMode(state.mode === "cinematic" ? "play" : "cinematic");
    if (state.mode === "play") toast("The broom is yours");
  }
}
function updateContinue() {
  $("continue").hidden = !savedProgress;
  if (savedProgress)
    $("continue").textContent = savedProgress.finished ? "Revisit your saved journey" : `Continue · ${chapters[savedProgress.chapter].name}`;
}
function persist(finished = false) {
  if (reviewMode || (state.mode !== "play" && !(finished && state.mode === "complete"))) return;
  const raw = serializeProgress(state, finished);
  try { localStorage.setItem(SAVE_KEY, raw); savedProgress = parseProgress(raw); } catch {}
  saveElapsed = 0;
}
function continueJourney() {
  if (!savedProgress) return;
  const save = savedProgress;
  closeDialog();
  restoreRecords(save);
  setMode("play");
  if (save.finished) {
    const remaining = chapters.findIndex(chapter => !save.completed.has(chapter.id));
    setChapter(Math.max(0, remaining));
  } else {
    setChapter(save.chapter);
    state.travel = save.travel;
    state.x = save.x;
    state.y = save.y;
  }
  $("collected").textContent = state.collected.size;
  updateObjective();
  toast("Welcome back · Your journey is saved on this browser");
}
function updateMap() {
  document.querySelectorAll(".chapter-card").forEach((card, i) => {
    const count = charmRoute(i).filter(charm => state.collected.has(charm.id)).length;
    card.setAttribute("aria-current", String(i === state.chapter));
    card.querySelector(".chapter-record").textContent = `${state.completed.has(chapters[i].id) ? "✓ Route complete" : "Open route"} · ${count}/4 charms`;
  });
}
function updateObjective() {
  const chapter = chapters[state.chapter];
  const remaining = ringData.filter(ring => !ring.collected && ring.z < START_Z - state.travel + 2);
  const next = remaining[0];
  $("objective").textContent = chapter.objective;
  if (chapter.id === "homecoming" && state.travel > chapter.length - 32) {
    $("waypoint").textContent = "Landing circle · Center the broom and descend below 6m";
  } else if (chapter.id === "race" && state.travel > chapter.length - 32) {
    $("waypoint").textContent = "Golden portal · Center the broom at 14m altitude";
  } else if (next) {
    const dx = next.x - state.x;
    const dy = next.y - 1.2 - state.y;
    const direction = `${dx > 2 ? "right" : dx < -2 ? "left" : "ahead"}${dy > 2 ? " · rise" : dy < -2 ? " · dive" : ""}`;
    $("waypoint").textContent = `Next charm ${Math.max(0, Math.round(START_Z - state.travel - next.z))}m · ${direction}`;
  } else $("waypoint").textContent = `${Math.max(0, Math.ceil(chapter.length - state.travel))}m to ${chapter.id === "race" ? "the portal" : "the next place"}`;
}
function recoverFlight() {
  state.travel = Math.max(0, Math.floor((state.travel - 1) / 60) * 60);
  const pose = cinematicPose(state.chapter, state.travel);
  state.x = pose.x;
  state.y = Math.max(pose.y, (environment.groundHeight?.(pose.x, START_Z - state.travel) || 0) + 1.7);
  state.speed = 3;
  state.vx = state.vy = 0;
  state.bumps++;
  collisionCooldown = 3;
  toast("A little turbulence · Back at the last checkpoint");
  persist();
}
async function nextChapter() {
  if (state.transition) return;
  const token = ++transitionVersion;
  state.transition = true;
  const wasPlaying = state.mode === "play";
  if (wasPlaying) state.completed.add(chapters[state.chapter].id);
  $("transition").classList.add("active");
  await new Promise(resolve => setTimeout(resolve, 650));
  if (token !== transitionVersion) return;
  if (state.chapter === chapters.length - 1) {
    setMode("complete");
    state.speed = 0;
    $("finish-score").textContent = state.collected.size;
    const allPlaces = state.completed.size === chapters.length;
    $("finish-title").textContent = allPlaces ? "Home, with a story to tell." : wasPlaying ? "A safe arrival." : "A world well traveled.";
    $("finish-summary").textContent = wasPlaying
      ? `${state.completed.size} of ${chapters.length} routes completed · ${Math.floor(state.elapsed / 60)}m ${Math.floor(state.elapsed % 60)}s flying · ${state.bumps} recoveries. ${allPlaces ? "The delivery is home." : "Visit the journey map to finish the remaining routes."}`
      : "Your scenic tour has reached home. Take the broom to collect charms and complete the delivery route.";
    if (wasPlaying) persist(true);
    openDialog("finish-dialog");
    $("transition").classList.remove("active");
    state.transition = false;
  } else {
    setChapter(state.chapter + 1);
    if (wasPlaying) persist();
    toast(chapters[state.chapter].objective);
  }
}
// Soft wind and nonmusical flight effects start only after a user gesture.
let audioContext,
  windGain,
  windFilter,
  soundEnabled = false;
function initAudio() {
  if (audioContext) return;
  audioContext = new AudioContext();
  const buffer = audioContext.createBuffer(
      1,
      audioContext.sampleRate * 3,
      audioContext.sampleRate,
    ),
    d = buffer.getChannelData(0);
  let prev = 0;
  for (let i = 0; i < d.length; i++) {
    prev = (prev + Math.random() * 0.04 - 0.02) / 1.02;
    d[i] = prev * 3.5;
  }
  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  windFilter = audioContext.createBiquadFilter();
  windFilter.type = "lowpass";
  windFilter.frequency.value = 450;
  windGain = audioContext.createGain();
  windGain.gain.value = 0;
  source
    .connect(windFilter)
    .connect(windGain)
    .connect(audioContext.destination);
  source.start();
}
function toggleAudio() {
  try {
    initAudio();
    soundEnabled = !soundEnabled;
    audioContext.resume();
    $("audio").classList.toggle("sound-on", soundEnabled);
    $("audio").setAttribute(
      "aria-label",
      soundEnabled ? "Mute ambient sound" : "Enable ambient sound",
    );
    windGain.gain.setTargetAtTime(
      soundEnabled ? 0.18 : 0,
      audioContext.currentTime,
      0.3,
    );
  } catch {
    toast("Audio is unavailable in this browser");
  }
}
function pickupSound() {
  if (!soundEnabled || !audioContext) return;
  const b = audioContext.createBuffer(
      1,
      audioContext.sampleRate * 0.25,
      audioContext.sampleRate,
    ),
    d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++)
    d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4) * 0.25;
  const s = audioContext.createBufferSource();
  s.buffer = b;
  const f = audioContext.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 2600;
  f.Q.value = 2;
  s.connect(f).connect(audioContext.destination);
  s.start();
}
$("start").onclick = () => begin();
$("continue").onclick = continueJourney;
$("finish-map").onclick = () => { updateMap(); openDialog("map-dialog"); };
$("watch").onclick = () => begin("cinematic");
$("home").onclick = (e) => {
  e.preventDefault();
  home();
};
$("audio").onclick = toggleAudio;
$("fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast("Fullscreen is unavailable here");
  }
};
$("help").onclick = () => openDialog("help-dialog");
$("explore").onclick = () => { updateMap(); openDialog("map-dialog"); };
$("chapter-menu").onclick = () => { updateMap(); openDialog("map-dialog"); };
$("pause").onclick = () => openDialog("pause-dialog");
$("resume").onclick = closeDialog;
$("restart").onclick = () => {
  closeDialog();
  if (state.mode === "complete") setMode("play");
  setChapter(state.chapter);
  persist();
};
$("back-home").onclick = home;
$("finish-home").onclick = home;
$("fly-again").onclick = () => begin();
$("cinematic-toggle").onclick = cinematic;
$("exit-cinema").onclick = cinematic;
$("take-controls").onclick = cinematic;
document
  .querySelectorAll(".close-dialog,.close-help")
  .forEach((b) => (b.onclick = closeDialog));
document.querySelectorAll("dialog").forEach((d) => {
  d.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeDialog();
  });
  d.addEventListener("click", (e) => {
    if (e.target === d) {
      const r = d.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        closeDialog();
    }
  });
});
chapters.forEach((c, i) => {
  const b = document.createElement("button");
  b.className = "chapter-card";
  b.innerHTML = `<span class="chapter-number">${String(i + 1).padStart(2, "0")}</span><span class="chapter-symbol">${c.symbol}</span><strong>${c.name}</strong><small>${c.tag}</small><span class="chapter-record"></span>`;
  b.onclick = () => begin("play", i, false);
  document.querySelector(".chapter-grid").appendChild(b);
});
window.addEventListener("keydown", (e) => {
  if (
    ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(
      e.code,
    )
  )
    e.preventDefault();
  if (e.repeat) {
    keys.add(e.code);
    return;
  }
  if (e.code === "Escape" || e.code === "KeyP") {
    if (activeDialog) closeDialog();
    else if (state.mode !== "welcome") openDialog("pause-dialog");
    return;
  }
  if (activeDialog) return;
  if (e.code === "KeyC") {
    cinematic();
    return;
  }
  if (e.code === "KeyR" && state.mode !== "welcome") {
    if (state.mode === "complete") setMode("play");
    setChapter(state.chapter);
    persist();
    return;
  }
  if (e.code === "KeyH" && state.mode !== "welcome") {
    document.body.classList.toggle("hud-hidden");
    rings.visible =
      state.mode === "play" && !document.body.classList.contains("hud-hidden");
    return;
  }
  if (e.code === "KeyM") {
    toggleAudio();
    return;
  }
  if (e.code === "Enter" && state.mode === "welcome") {
    begin();
    return;
  }
  keys.add(e.code);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => {
  keys.clear();
  touchX = touchY = 0;
  touchBoost = false;
  if (state.mode === "play" && !state.paused && !state.transition)
    openDialog("pause-dialog");
});
const joystick = $("joystick");
let joyPointer = null;
function moveJoy(e) {
  const r = joystick.getBoundingClientRect();
  touchX = THREE.MathUtils.clamp(
    (e.clientX - r.left - r.width / 2) / 34,
    -1,
    1,
  );
  touchY = THREE.MathUtils.clamp(
    -(e.clientY - r.top - r.height / 2) / 34,
    -1,
    1,
  );
  joystick.firstElementChild.style.transform = `translate(${touchX * 25}px,${-touchY * 25}px)`;
}
joystick.onpointerdown = (e) => {
  joyPointer = e.pointerId;
  joystick.setPointerCapture(e.pointerId);
  moveJoy(e);
};
joystick.onpointermove = (e) => {
  if (e.pointerId === joyPointer) moveJoy(e);
};
joystick.onpointerup = joystick.onpointercancel = () => {
  joyPointer = null;
  touchX = touchY = 0;
  joystick.firstElementChild.style.transform = "";
};
$("touch-boost").onpointerdown = (e) => {
  touchBoost = true;
  e.currentTarget.setPointerCapture(e.pointerId);
};
$("touch-boost").onpointerup = $("touch-boost").onpointercancel = () =>
  (touchBoost = false);
window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  rendering.resize(innerWidth, innerHeight);
});
const desiredCamera = new THREE.Vector3(),
  lookTarget = new THREE.Vector3(),
  currentLook = new THREE.Vector3(0, 3.7, 62),
  cameraAnchor = new THREE.Vector3(),
  cameraTranslation = new THREE.Vector3();
document.querySelectorAll("[data-total-charms]").forEach(el => el.textContent = TOTAL_CHARMS);
$("chapter-count").textContent = `01 — ${chapters.length}`;
updateContinue();
window.addEventListener("pagehide", () => persist());
let frames = 0;
let previousSpeed = 0;
let captureFrozen = false;
function update(dt, snapCamera = false) {
  const moving =
    (state.mode === "play" || state.mode === "cinematic") &&
    environmentReady && riderReady &&
    !state.paused &&
    !state.transition;
  const t = state.time;
  if (moving) {
    const boost =
      (keys.has("ShiftLeft") || keys.has("ShiftRight") || touchBoost) &&
      state.mode === "play";
    const chapter = chapters[state.chapter];
    const before = { x: state.x, y: state.y + 1, z: START_Z - state.travel };
    const waitingAtExit = ["homecoming", "race"].includes(chapter.id) && state.travel >= chapter.length;
    state.speed = THREE.MathUtils.damp(state.speed, waitingAtExit ? 0 : boost ? 24 : 9.5, 2.3, dt);
    state.travel = Math.min(chapter.length, state.travel + state.speed * dt);
    if (state.mode === "play") { state.elapsed += dt; saveElapsed += dt; }
    if (state.mode === "play") {
      const dx =
        (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
        (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) +
        touchX;
      const dy =
        (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
        (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) +
        touchY;
      const wind = environment.wind?.(t, rider.group.position) || { x: 0, y: 0 };
      state.vx = THREE.MathUtils.damp(state.vx, dx * 9 + wind.x, 4, dt);
      state.vy = THREE.MathUtils.damp(state.vy, dy * 7 + wind.y, 4, dt);
      const width = chapter.width || 48;
      state.x = THREE.MathUtils.clamp(state.x + state.vx * dt, -width, width);
      state.y = THREE.MathUtils.clamp(state.y + state.vy * dt, 1.7, 80);
      if (environment.groundHeight)
        state.y = Math.max(
          state.y,
          environment.groundHeight(state.x, 85 - state.travel) + 1.7,
        );
    } else {
      const target = cinematicPose(state.chapter, state.travel);
      if (chapter.id === "coast" || chapter.id === "city") {
        // A second position damper would lag the cliff dive by several metres.
        // The continuous curve already supplies smooth motion after entry.
        cinematicEntry.x *= Math.exp(-dt * 2);
        cinematicEntry.y *= Math.exp(-dt * 2);
        const x = target.x + cinematicEntry.x, y = target.y + cinematicEntry.y;
        state.vx = (x - state.x) / Math.max(dt, .001);
        state.vy = (y - state.y) / Math.max(dt, .001);
        state.x = x;
        state.y = y;
      } else {
        state.vx = (target.x - state.x) * 2;
        state.vy = (target.y - state.y) * 1.5;
        state.x = THREE.MathUtils.damp(state.x, target.x, 2, dt);
        state.y = THREE.MathUtils.damp(state.y, target.y, 1.5, dt);
      }
    }
    state.bank = THREE.MathUtils.damp(state.bank, -state.vx * 0.045, 4, dt);
    state.pitch = THREE.MathUtils.damp(
      state.pitch,
      -state.vy * 0.025 - (boost ? 0.12 : 0),
      4,
      dt,
    );
    let z = START_Z - state.travel;
    // Terrain clearance applies in both manual and cinematic flight.
    state.y = Math.max(state.y, (environment.groundHeight?.(state.x, z) ?? 0) + 1.7);
    if (collisionCooldown <= 0 && state.mode === "play") {
      const after = { x: state.x, y: state.y + 1, z };
      const obstacle = (environment.getObstacles?.() || environment.obstacles || [])
        .some(bounds => intersectsObstacle(before, after, bounds));
      const tree = (environment.colliders || []).some(c => intersectsSphere(before, after, c));
      if (obstacle || tree) { recoverFlight(); z = START_Z - state.travel; }
    }
    if (state.mode === "play")
      for (const r of ringData) {
        if (
          !r.collected &&
          Math.abs(z - r.z) < 2.1 &&
          Math.hypot(state.x - r.x, state.y + 1.2 - r.y) < 2.7
        ) {
          r.collected = true;
          r.group.visible = false;
          state.collected.add(r.id);
          $("collected").textContent = state.collected.size;
          sparkle(r.x, r.y, r.z, 35);
          pickupSound();
          toast(`Wind charm found · ${state.collected.size} / ${TOTAL_CHARMS}`);
          persist();
        }
      }
    if (boost && frames % 3 === 0) sparkle(state.x, state.y + 0.1, z + 3, 2);
    if (saveElapsed >= 5) persist();
    if (state.travel >= chapter.length) {
      const landing = chapter.id !== "homecoming" || (Math.abs(state.x) < 4.5 && state.y < 6);
      const portal = chapter.id !== "race" || Math.hypot(state.x, state.y - 14) < 7;
      if (state.mode === "cinematic" || (landing && portal)) nextChapter();
    }
  }
  collisionCooldown = Math.max(0, collisionCooldown - dt);
  const z = 85 - state.travel;
  const cinematicCamera = state.mode === "cinematic" || reviewCamera;
  const framing = state.mode === "welcome" ? null : sampleFlightCamera(
    state.chapter, state.travel,
    { mode: cinematicCamera ? "cinematic" : "play", bank: state.bank, vx: state.vx, vy: state.vy, reducedMotion: reducedMotion.matches },
  );
  const riderBank = cinematicCamera && framing ? framing.riderBank : state.bank;
  const riderPitch = cinematicCamera && framing ? framing.riderPitch : state.pitch;
  rider.group.position.set(state.x, state.y + Math.sin(t * 2) * 0.08, z);
  rider.group.rotation.z = riderBank;
  rider.group.rotation.x = riderPitch;
  rider.group.rotation.y = cinematicCamera && framing ? framing.riderYaw : -state.vx * 0.018;
  rider.update(t, {
    bank: riderBank,
    pitch: riderPitch,
    speed: state.speed,
    lift: state.vy,
    acceleration: (state.speed - previousSpeed) / Math.max(dt, 0.016),
    ambientFill: RIDER_AMBIENT_FILL[chapters[state.chapter].id] ?? 0,
  });
  previousSpeed = state.speed;
  const cameraProfile = CAMERA_PROFILES[state.chapter];
  if (state.mode === "welcome") {
    desiredCamera.set(
      -7.2 + Math.sin(t * 0.12) * 0.4,
      state.y + 4.5 + Math.sin(t * 0.2) * 0.12,
      z + 14,
    );
    lookTarget.set(1, state.y + 1.1, z - 20);
  } else if (framing) {
    desiredCamera.set(state.x + framing.offset[0], state.y + framing.offset[1], z + framing.offset[2] + (innerWidth < 700 ? 3.2 : 0));
    lookTarget.set(state.x + framing.lookOffset[0], state.y + framing.lookOffset[1], z + framing.lookOffset[2]);
  } else {
    const orbit =
      state.mode === "cinematic" ? Math.sin(state.travel * 0.015) * 3.5 : 0;
    desiredCamera.set(
      state.x * 0.9 + orbit,
      state.y + cameraProfile.height,
      z + cameraProfile.distance + (innerWidth < 700 ? 3.2 : 0),
    );
    lookTarget.set(
      state.x + state.vx * 0.24,
      state.y + cameraProfile.lookHeight,
      z - cameraProfile.lookAhead,
    );
  }
  if (framing && cinematicCamera && !snapCamera) {
    // Dampen the framing relative to the moving rider. World-space damping
    // alone adds speed-dependent follow distance and changes rider screen size.
    cameraTranslation.set(state.x, state.y, z).sub(cameraAnchor);
    camera.position.add(cameraTranslation);
    currentLook.add(cameraTranslation);
  }
  cameraAnchor.set(state.x, state.y, z);
  if (snapCamera) {
    camera.position.copy(desiredCamera);
    currentLook.copy(lookTarget);
  } else {
    camera.position.lerp(desiredCamera, 1 - Math.exp(-dt * 3));
    currentLook.lerp(lookTarget, 1 - Math.exp(-dt * 4));
  }
  camera.lookAt(currentLook);
  // Roll around the actual view axis. Assigning Euler z after lookAt also
  // changes a banked/tilted camera's heading during the cliff dive.
  camera.rotateZ(framing?.roll ?? state.bank * 0.13);
  const targetFov = (framing?.fov ?? cameraProfile.fov) + (state.speed > 15 ? 8 : 0);
  camera.fov = snapCamera
    ? targetFov
    : THREE.MathUtils.damp(camera.fov, targetFov, 2, dt);
  camera.updateProjectionMatrix();
  atmosphere.update(t, camera, rider.group.position);
  environment.update(t, dt, rider.group.position);
  ringData.forEach((r) => {
    r.gem.rotation.y = t;
    r.group.rotation.z = Math.sin(t + r.id) * 0.03;
  });
  for (let i = 0; i < particleCount; i++) {
    particleLife[i] -= dt;
    if (particleLife[i] > 0) {
      particlePos[i * 3 + 1] += dt * 0.6;
      particlePos[i * 3 + 2] += dt * 2;
    } else particlePos[i * 3 + 1] = -1000;
  }
  particlesGeo.attributes.position.needsUpdate = true;
  if (soundEnabled && windGain) {
    windGain.gain.setTargetAtTime(
      state.paused ? 0.035 : 0.1 + state.speed * 0.006,
      audioContext.currentTime,
      0.5,
    );
    windFilter.frequency.setTargetAtTime(
      350 + state.speed * 20,
      audioContext.currentTime,
      0.5,
    );
  }
  if (frames % 6 === 0) {
    $("altitude").textContent = String(Math.round(state.y)).padStart(2, "0");
    $("speed").textContent = String(Math.round(state.speed * 3.6)).padStart(
      2,
      "0",
    );
    $("progress").style.width =
      `${journeyProgress(state.chapter, state.travel) * 100}%`;
    updateObjective();
  }
}
if (reviewMode) {
  const number = (name, fallback, minimum, maximum) => {
    const value = parameters.has(name)
      ? Number(parameters.get(name))
      : fallback;
    return Number.isFinite(value)
      ? THREE.MathUtils.clamp(value, minimum, maximum)
      : fallback;
  };
  setMode("play");
  const requestedChapter = chapters.findIndex(chapter => chapter.id === parameters.get("chapter"));
  setChapter(requestedChapter >= 0 ? requestedChapter : Math.floor(number("chapter", 0, 0, chapters.length - 1)));
  state.travel = number("travel", 0, 0, chapters[state.chapter].length);
  state.time = number("time", 1.5, 0, 1000);
  const reviewPose = cinematicPose(state.chapter, state.travel);
  const reviewWidth = chapters[state.chapter].width || 48;
  state.x = number("x", reviewPose.x, -reviewWidth, reviewWidth);
  state.y = number("altitude", reviewPose.y, 1.7, 80);
  state.speed = number("speed", 9.5, 0, 24);
  previousSpeed = state.speed;
  state.paused = true;
  document.body.classList.add("hud-hidden", "visual-review");
  rings.visible = particles.visible = false;
} else {
  setChapter(0);
  setMode("welcome");
}
window.__flight = {
  // Deterministic still captures and pose comparisons without changing gameplay.
  freezeFrame() {
    captureFrozen = true;
  },
  resumeFrames() {
    captureFrozen = false;
    clock.getDelta();
  },
  getState: () => ({
    mode: state.mode,
    chapter: state.chapter,
    chapterId: chapters[state.chapter].id,
    chapterLength: chapters[state.chapter].length,
    chapterCount: chapters.length,
    completed: [...state.completed],
    elapsed: state.elapsed,
    bumps: state.bumps,
    cachedWorlds: worlds.size,
    travel: state.travel,
    time: state.time,
    x: state.x,
    y: state.y,
    speed: state.speed,
    paused: state.paused,
    collected: state.collected.size,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    quality,
    review: reviewMode,
    softwareRenderer: Boolean(softwareRenderer),
    compatibilityRendering: Boolean(compatibilityRendering),
    assetsReady: environmentReady && riderReady && texturesReady && skyReady && assetErrors.length === 0,
    assetErrors: [...assetErrors],
    renderingFeatures: rendering.features,
    character: rider.group.userData.character ? {
      ...rider.group.userData.character,
      clips: [...rider.group.userData.character.clips],
      weights: { ...rider.group.userData.character.weights },
    } : null,
    charmsVisible: rings.visible,
    pixelRatio: renderer.getPixelRatio(),
    camera: {
      mode: state.mode === "cinematic" || reviewCamera ? "cinematic" : "play",
      position: camera.position.toArray(),
      target: currentLook.toArray(),
      fov: camera.fov,
      quaternion: camera.quaternion.toArray(),
    },
  }),
  chapters: chapters.map((c) => c.name),
};
function animate() {
  requestAnimationFrame(animate);
  if (captureFrozen) return;
  // Finish decoding before submitting the dense world. Rendering incomplete
  // scenery in a tight loop can starve asset initialization on software WebGL.
  if (!texturesReady || !skyReady || !environmentReady || !riderReady) return;
  const dt = reviewMode ? 0 : Math.min(clock.getDelta(), 0.1);
  if (!state.paused) state.time += dt;
  update(state.paused ? 0 : dt, reviewMode);
  if (frames % 4 === 0 && !state.paused) renderer.shadowMap.needsUpdate = true;
  renderer.info.reset();
  rendering.render(state.time);
  frames++;
  if (
    frames >= (reviewMode ? 1 : 3) &&
    texturesReady &&
    skyReady &&
    environmentReady &&
    riderReady &&
    document.documentElement.dataset.ready !== "true"
  ) {
    $("loading").classList.add("done");
    document.documentElement.dataset.ready = "true";
  }
  if (reviewMode) captureFrozen = true;
}
animate();

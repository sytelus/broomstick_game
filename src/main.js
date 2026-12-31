import "./style.css";
import * as THREE from "three";
import { createRider } from "./rider.js";
import { createMeadow } from "./meadow.js";
import { createChapter } from "./chapters.js";
import { createAtmosphere } from "./atmosphere.js";
import { createRendering, QUALITY_PRESETS } from "./rendering.js";
import { cinematicPose, CAMERA_PROFILES } from "./flight-path.js";
const $ = (id) => document.getElementById(id);
const parameters = new URLSearchParams(location.search);
// Review mode freezes a reproducible real render after all local assets load.
// It never replaces the WebGL draw calls used by ordinary visual comparisons.
const reviewMode = parameters.get("review") === "1";
const chapters = [
  {
    name: "The meadow",
    subtitle: "Every adventure starts close to home.",
    tag: "Wildflowers & warm breezes",
    symbol: "❀",
    alt: 2.7,
  },
  {
    name: "The old railway",
    subtitle: "Race the steam. Follow the valley.",
    tag: "A little race with the train",
    symbol: "⌁",
    alt: 23,
  },
  {
    name: "The whispering woods",
    subtitle: "There is magic between the trees.",
    tag: "A forest full of secrets",
    symbol: "♧",
    alt: 7,
  },
  {
    name: "Beyond the coast",
    subtitle: "Salt in the air. Nothing but possibility.",
    tag: "The sea is calling",
    symbol: "≈",
    alt: 24,
  },
  {
    name: "An ocean of clouds",
    subtitle: "Somewhere between a daydream and the sky.",
    tag: "Above it all",
    symbol: "☁",
    alt: 30,
  },
  {
    name: "Midnight delivery",
    subtitle: "A thousand lights to guide you home.",
    tag: "The city after dark",
    symbol: "☾",
    alt: 44,
  },
];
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
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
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
THREE.DefaultLoadingManager.onStart = () => {
  texturesReady = false;
};
THREE.DefaultLoadingManager.onLoad = () => {
  texturesReady = true;
};
const atmosphere = createAtmosphere(scene, renderer, {
    softwareRenderer: compatibilityRendering,
  }),
  rider = createRider();
scene.add(rider.group);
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
  paused: false,
  transition: false,
  bank: 0,
  pitch: 0,
  time: 0,
};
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
  const alt = chapters[state.chapter].alt;
  for (let i = 0; i < 4; i++) {
    const group = new THREE.Group();
    const x = [0, -4, 5, 0][i],
      y = alt + [1.1, 3, 5, 1.1][i],
      z = 35 - i * 58;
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
    const id = state.chapter * 4 + i;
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
  state.chapter = index;
  state.travel = 0;
  state.x = 0;
  state.y = chapters[index].alt;
  state.vx = state.vy = 0;
  state.bank = state.pitch = 0;
  state.speed = 0;
  renderer.shadowMap.needsUpdate = true;
  if (environment) scene.remove(environment.group);
  if (!worlds.has(index))
    worlds.set(
      index,
      index === 0
        ? createMeadow()
        : createChapter(index, { softwareRenderer: compatibilityRendering }),
    );
  environment = worlds.get(index);
  environment.setQuality?.(quality);
  scene.add(environment.group);
  atmosphere.set(index);
  setupRings();
  $("chapter-name").textContent = chapters[index].name;
  $("cinema-name").textContent = chapters[index].name;
  $("chapter-subtitle").textContent = chapters[index].subtitle;
  $("chapter-kicker").textContent =
    `CHAPTER ${String(index + 1).padStart(2, "0")} / 06`;
  rider.group.position.set(0, state.y, 85);
  camera.position.set(state.mode === "welcome" ? -7.2 : 0, state.y + 4.8, 99);
  camera.lookAt(state.mode === "welcome" ? 1 : 0, state.y + 1, 62);
  renderer.toneMappingExposure = index === 5 ? 1.1 : 1.08;
}
function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2700);
}
function setMode(mode) {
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
}
function openDialog(id) {
  if (activeDialog) activeDialog.close();
  activeDialog = $(id);
  activeDialog.showModal();
  state.paused = true;
  keys.clear();
}
function begin(mode = "play", index = 0, fresh = true) {
  closeDialog();
  if (fresh) state.collected.clear();
  setMode(mode);
  setChapter(index);
  $("collected").textContent = state.collected.size;
  if (mode === "play") toast("Follow the wind · Fly through the golden charms");
}
function home() {
  closeDialog();
  setMode("welcome");
  setChapter(0);
  document.body.classList.remove("hud-hidden");
}
function cinematic() {
  if (state.mode === "welcome") begin("cinematic");
  else {
    setMode(state.mode === "cinematic" ? "play" : "cinematic");
    if (state.mode === "play") toast("The broom is yours");
  }
}
async function nextChapter() {
  if (state.transition) return;
  state.transition = true;
  $("transition").classList.add("active");
  await new Promise((r) => setTimeout(r, 650));
  if (state.chapter === 5) {
    setMode("complete");
    $("finish-score").textContent = state.collected.size;
    openDialog("finish-dialog");
  } else {
    setChapter(state.chapter + 1);
    toast(chapters[state.chapter].name);
  }
  await new Promise((r) => setTimeout(r, 120));
  $("transition").classList.remove("active");
  state.transition = false;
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
$("explore").onclick = () => openDialog("map-dialog");
$("chapter-menu").onclick = () => openDialog("map-dialog");
$("pause").onclick = () => openDialog("pause-dialog");
$("resume").onclick = closeDialog;
$("restart").onclick = () => {
  closeDialog();
  setChapter(state.chapter);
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
  b.innerHTML = `<span class="chapter-number">0${i + 1}</span><span class="chapter-symbol">${c.symbol}</span><strong>${c.name}</strong><small>${c.tag}</small>`;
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
    setChapter(state.chapter);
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
  currentLook = new THREE.Vector3(0, 3.7, 62);
let frames = 0;
let previousSpeed = 0;
let captureFrozen = false;
function update(dt, snapCamera = false) {
  const moving =
    (state.mode === "play" || state.mode === "cinematic") &&
    !state.paused &&
    !state.transition;
  const t = state.time;
  if (moving) {
    const boost =
      (keys.has("ShiftLeft") || keys.has("ShiftRight") || touchBoost) &&
      state.mode === "play";
    state.speed = THREE.MathUtils.damp(state.speed, boost ? 24 : 9.5, 2.3, dt);
    state.travel += state.speed * dt;
    if (state.mode === "play") {
      const dx =
        (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
        (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) +
        touchX;
      const dy =
        (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
        (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) +
        touchY;
      state.vx = THREE.MathUtils.damp(state.vx, dx * 9, 4, dt);
      state.vy = THREE.MathUtils.damp(state.vy, dy * 7, 4, dt);
      state.x = THREE.MathUtils.clamp(state.x + state.vx * dt, -48, 48);
      state.y = THREE.MathUtils.clamp(state.y + state.vy * dt, 1.7, 80);
      if (environment.groundHeight)
        state.y = Math.max(
          state.y,
          environment.groundHeight(state.x, 85 - state.travel) + 1.7,
        );
    } else {
      const target = cinematicPose(state.chapter, state.travel);
      state.vx = (target.x - state.x) * 2;
      state.vy = (target.y - state.y) * 1.5;
      state.x = THREE.MathUtils.damp(state.x, target.x, 2, dt);
      state.y = THREE.MathUtils.damp(state.y, target.y, 1.5, dt);
    }
    state.bank = THREE.MathUtils.damp(state.bank, -state.vx * 0.045, 4, dt);
    state.pitch = THREE.MathUtils.damp(
      state.pitch,
      -state.vy * 0.025 - (boost ? 0.12 : 0),
      4,
      dt,
    );
    const z = 85 - state.travel;
    if (collisionCooldown <= 0 && state.mode === "play") {
      for (const c of environment.colliders || []) {
        if (
          Math.hypot(state.x - c.x, state.y + 1 - c.y, z - c.z) <
          c.radius + 0.5
        ) {
          state.speed *= 0.35;
          state.x += state.x > c.x ? 1.5 : -1.5;
          collisionCooldown = 2;
          toast("A little turbulence — steer around the trees");
          sparkle(state.x, state.y, z, 30);
          break;
        }
      }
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
          toast(`Wind charm found · ${state.collected.size} / 24`);
        }
      }
    if (boost && frames % 3 === 0) sparkle(state.x, state.y + 0.1, z + 3, 2);
    if (state.travel >= 270) nextChapter();
  }
  collisionCooldown = Math.max(0, collisionCooldown - dt);
  const z = 85 - state.travel;
  rider.group.position.set(state.x, state.y + Math.sin(t * 2) * 0.08, z);
  rider.group.rotation.z = state.bank;
  rider.group.rotation.x = state.pitch;
  rider.group.rotation.y = -state.vx * 0.018;
  rider.update(t, {
    bank: state.bank,
    pitch: state.pitch,
    speed: state.speed,
    lift: state.vy,
    acceleration: (state.speed - previousSpeed) / Math.max(dt, 0.016),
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
  if (snapCamera) {
    camera.position.copy(desiredCamera);
    currentLook.copy(lookTarget);
  } else {
    camera.position.lerp(desiredCamera, 1 - Math.exp(-dt * 3));
    currentLook.lerp(lookTarget, 1 - Math.exp(-dt * 4));
  }
  camera.lookAt(currentLook);
  camera.rotation.z = state.bank * 0.13;
  const targetFov = cameraProfile.fov + (state.speed > 15 ? 8 : 0);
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
      `${((state.chapter + state.travel / 270) / 6) * 100}%`;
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
  setChapter(Math.floor(number("chapter", 0, 0, chapters.length - 1)));
  state.travel = number("travel", 0, 0, 269);
  state.time = number("time", 1.5, 0, 1000);
  state.x = number("x", 0, -48, 48);
  state.y = number("altitude", chapters[state.chapter].alt, 1.7, 80);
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
    charmsVisible: rings.visible,
    pixelRatio: renderer.getPixelRatio(),
    camera: {
      position: camera.position.toArray(),
      target: currentLook.toArray(),
      fov: camera.fov,
    },
  }),
  chapters: chapters.map((c) => c.name),
};
function animate() {
  requestAnimationFrame(animate);
  if (captureFrozen) return;
  if (reviewMode && (!texturesReady || !skyReady)) return;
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
    document.documentElement.dataset.ready !== "true"
  ) {
    $("loading").classList.add("done");
    document.documentElement.dataset.ready = "true";
  }
  if (reviewMode) captureFrozen = true;
}
animate();

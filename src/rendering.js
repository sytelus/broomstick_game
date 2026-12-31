import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { N8AOPass } from "./vendor/n8ao/N8AOPass.js";

export const QUALITY_PRESETS = {
  high: { pixelRatio: 1.5, shadows: true, bloom: true, aoSamples: 32 },
  balanced: { pixelRatio: 1, shadows: true, bloom: true, aoSamples: 16 },
  low: { pixelRatio: 0.75, shadows: false, bloom: false, aoSamples: 0 },
};

// Volumetric clouds already integrate density and shadowed sunlight. Screen-space
// surface AO has no useful depth there, and recapturing the raymarch for its
// transparency buffers would cost more than the rest of the post stack.
const VOLUME_CHAPTERS = new Set(["clouds", "storm"]);
const AO_APPEARANCE = {
  meadow: { radius: 1.1, intensity: 1.1 },
  railway: { radius: 1.7, intensity: 1.45 },
  forest: { radius: 1.45, intensity: 1.55 },
  highlands: { radius: 1.1, intensity: 1.15 },
  coast: { radius: 1.5, intensity: 1.4 },
  city: { radius: 1.8, intensity: 1.3 },
  race: { radius: 1.25, intensity: 1.4 },
  homecoming: { radius: 1.25, intensity: 1.45 },
};

// Keep this finish restrained: exposure and the sole linear-to-display transform
// are applied by OutputPass, after AO, bloom, and linear-space SMAA.
const finishShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec3 color = texture2D(tDiffuse, vUv).rgb;
      float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luminance), color, 1.035);
      vec2 p = vUv - 0.5;
      color *= 1.0 - dot(p, p) * 0.1;
      gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
    }
  `,
};

// Upstream 2.1.2 does not implement Pass.dispose(). Collect only resources owned
// by this pass, never textures/materials on the application's scene or camera.
function disposeAO(pass) {
  const resources = new Set();
  for (const resource of Object.values(pass)) {
    if (resource?.isWebGLRenderTarget || resource?.isTexture || resource?.isMaterial)
      resources.add(resource);
    if (resource?._mesh?.isMesh) {
      resources.add(resource._mesh.geometry);
      resources.add(resource._mesh.material);
    }
  }
  pass.depthMipAtlas.dispose();
  for (const resource of resources) resource.dispose();
}

export function createRendering(renderer, scene, camera, softwareRenderer = false) {
  // N8AO reads the exact beauty depth, so alpha-tested leaves, deformed grass,
  // skinning, and the wet-road surface use their real shaders. No normal-material
  // override is needed. SMAA resolves silhouette and AO edges afterwards.
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 0,
  });
  const composer = new EffectComposer(renderer, target);
  const beauty = new RenderPass(scene, camera);
  const ao = new N8AOPass(scene, camera, 1, 1);
  Object.assign(ao.configuration, {
    halfRes: true,
    gammaCorrection: false,
    accumulate: false,
    transparencyAware: true,
    color: new THREE.Color("#172020"),
    distanceFalloff: 1,
    denoiseRadius: 5,
    denoiseIterations: 2,
  });
  // Animated foliage and a moving rider invalidate stationary-camera temporal
  // accumulation. Spatial, depth-aware denoising avoids history trails.
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.11, 0.4, 1.5);
  const finish = new ShaderPass(finishShader);
  const smaa = new SMAAPass();
  const output = new OutputPass();
  composer.addPass(beauty);
  composer.addPass(ao);
  composer.addPass(bloom);
  composer.addPass(finish);
  composer.addPass(smaa);
  composer.addPass(output);

  let currentQuality = "high";
  let currentChapter = "meadow";
  let width = window.innerWidth;
  let height = window.innerHeight;
  let previousTime = NaN;
  const previousPosition = new THREE.Vector3(Infinity, Infinity, Infinity);
  const previousRotation = new THREE.Quaternion();
  const previousProjection = new THREE.Matrix4();

  // Automatic compatibility is a Balanced/Low fallback, never an override of
  // the user's explicit High selection. This also applies after dropdown changes.
  const compatibility = () => softwareRenderer && currentQuality !== "high";

  function updatePasses() {
    const preset = QUALITY_PRESETS[currentQuality];
    const fullRendering = !compatibility() && currentQuality !== "low";
    ao.enabled = fullRendering && !VOLUME_CHAPTERS.has(currentChapter);
    beauty.enabled = !ao.enabled;
    bloom.enabled = fullRendering && preset.bloom;
    const night = ["city", "race", "homecoming"].includes(currentChapter);
    bloom.strength = night ? 0.19 : 0.11;
    bloom.radius = night ? 0.55 : 0.4;
    bloom.threshold = night ? 1.15 : 1.5;
    smaa.enabled = fullRendering;
    const appearance = AO_APPEARANCE[currentChapter] ?? AO_APPEARANCE.meadow;
    ao.configuration.aoSamples = preset.aoSamples || 16;
    ao.configuration.denoiseSamples = currentQuality === "high" ? 8 : 4;
    ao.configuration.aoRadius = appearance.radius;
    ao.configuration.intensity = appearance.intensity;
    ao.firstFrame();
  }

  function resize(nextWidth, nextHeight) {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    const preset = QUALITY_PRESETS[currentQuality];
    const cap = compatibility() ? Math.min(preset.pixelRatio, 0.85) : preset.pixelRatio;
    // High supersamples even a 1x display: fine grass, balcony rails and hair
    // need subpixel coverage before SMAA. Balanced retains native resolution.
    const requested = Math.max(window.devicePixelRatio,
      currentQuality === "high" ? 1.25 : 1);
    renderer.setPixelRatio(Math.min(requested, cap));
    renderer.setSize(width, height);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
  }

  function setQuality(quality) {
    currentQuality = Object.hasOwn(QUALITY_PRESETS, quality) ? quality : "balanced";
    renderer.shadowMap.enabled = QUALITY_PRESETS[currentQuality].shadows;
    // A single main-camera shadow capture per changed frame. Reflector and AO's
    // two transparent-object captures reuse it instead of replacing the cascades
    // with a reflection camera's frustum or an incomplete set of shadow casters.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    updatePasses();
    resize(width, height);
  }

  updatePasses();
  return {
    setQuality,
    resize,
    setChapter(key) {
      currentChapter = key;
      renderer.shadowMap.needsUpdate = true;
      updatePasses();
    },
    render(time) {
      const changed = time !== previousTime ||
        !camera.position.equals(previousPosition) ||
        !camera.quaternion.equals(previousRotation) ||
        !camera.projectionMatrix.equals(previousProjection);
      if (changed && renderer.shadowMap.enabled)
        renderer.shadowMap.needsUpdate = true;
      previousTime = time;
      previousPosition.copy(camera.position);
      previousRotation.copy(camera.quaternion);
      previousProjection.copy(camera.projectionMatrix);
      if (currentQuality === "low" || compatibility())
        renderer.render(scene, camera);
      else composer.render();
    },
    dispose() {
      disposeAO(ao);
      for (const pass of [beauty, bloom, finish, smaa, output]) pass.dispose();
      composer.dispose();
    },
    get quality() {
      return currentQuality;
    },
    get features() {
      const sun = scene.children.find((object) => object.isSunLight);
      const shadows = Boolean(renderer.shadowMap.enabled && sun?.castShadow);
      return {
        backend: "WebGL2",
        pixelRatio: renderer.getPixelRatio(),
        threeRevision: THREE.REVISION,
        cascadedShadows: shadows,
        shadowCascades: shadows ? 2 : 0,
        shadowResolution: shadows ? sun.shadow.mapSize.x : 0,
        shadowDistance: shadows ? sun.shadow.camera.far : 0,
        ambientOcclusion: ao.enabled ? "N8AO 2.1.2" : "off",
        aoSamples: ao.enabled ? ao.configuration.aoSamples : 0,
        aoResolution: ao.enabled ? "half" : "off",
        temporalAccumulation: false,
        antialiasing: smaa.enabled ? "SMAA" :
          renderer.getContext().getContextAttributes()?.antialias ? "MSAA" : "off",
        bloom: bloom.enabled,
      };
    },
  };
}

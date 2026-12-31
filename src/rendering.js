import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export const QUALITY_PRESETS = {
  high: { pixelRatio: 1.5, shadows: true, bloom: true },
  balanced: {
    pixelRatio: 1,
    shadows: true,
    bloom: true,
  },
  low: {
    pixelRatio: 0.75,
    shadows: false,
    bloom: false,
  },
};

// A restrained finish: preserve foliage texture and bright cloud highlights.
// Color conversion and ACES exposure are handled once, by OutputPass.
const finishShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float time;
    varying vec2 vUv;
    void main() {
      vec3 color = texture2D(tDiffuse, vUv).rgb;
      float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luminance), color, 1.075);
      vec2 p = vUv - 0.5;
      color *= 1.0 - dot(p, p) * 0.12;
      gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
    }
  `,
};

export function createRendering(renderer, scene, camera, softwareRenderer) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: softwareRenderer ? 0 : 4,
  });
  const composer = new EffectComposer(renderer, target);
  const beauty = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.13, 0.45, 1.4);
  const finish = new ShaderPass(finishShader);
  composer.addPass(beauty);
  composer.addPass(bloom);
  composer.addPass(finish);
  composer.addPass(new OutputPass());

  let currentQuality = "high";
  function resize(width, height) {
    const preset = QUALITY_PRESETS[currentQuality];
    // Software rendering is a test/compatibility path, not a different art style.
    const cap = softwareRenderer
      ? Math.min(preset.pixelRatio, 0.85)
      : preset.pixelRatio;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, cap));
    renderer.setSize(width, height);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
  }
  function setQuality(quality) {
    currentQuality = QUALITY_PRESETS[quality] ? quality : "balanced";
    const preset = QUALITY_PRESETS[currentQuality];
    renderer.shadowMap.enabled = preset.shadows;
    renderer.shadowMap.needsUpdate = true;
    bloom.enabled = preset.bloom && !softwareRenderer;
    resize(window.innerWidth, window.innerHeight);
  }
  return {
    setQuality,
    resize,
    render(time) {
      finish.uniforms.time.value = time;
      if (currentQuality === "low" || softwareRenderer)
        renderer.render(scene, camera);
      else composer.render();
    },
    get quality() {
      return currentQuality;
    },
  };
}

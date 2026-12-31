import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

// A single planar capture gives the road real window, car and floodlight
// reflections. The shader mixes a softened capture with granular dark asphalt;
// it deliberately does not behave like a bright, perfectly polished mirror.
const roadShader = {
  name: "RoughWetAsphalt",
  uniforms: {
    color: { value: new THREE.Color("#242c35") },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    texelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vReflection;
    varying vec3 vWorld;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vReflection = textureMatrix * vec4(position, 1.);
      vWorld = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec3 color;
    uniform vec2 texelSize;
    varying vec4 vReflection;
    varying vec3 vWorld;
    #include <logdepthbuf_pars_fragment>
    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * .1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }
    float noise(vec2 p) {
      vec2 cell = floor(p), f = fract(p);
      vec2 u = f * f * (3. - 2. * f);
      return mix(mix(hash(cell), hash(cell + vec2(1.,0.)), u.x),
        mix(hash(cell + vec2(0.,1.)), hash(cell + vec2(1.,1.)), u.x), u.y);
    }
    void main() {
      #include <logdepthbuf_fragment>
      vec2 projected = vReflection.xy / vReflection.w;
      float wetPatch = noise(vWorld.xz * vec2(.17,.08));
      float grain = noise(vWorld.xz * 9.);
      float distanceFade = 1. - smoothstep(22.,95.,distance(cameraPosition,vWorld));
      projected += (vec2(noise(vWorld.xz*.65), noise(vWorld.zx*.72)) - .5)
        * texelSize * .8;
      vec2 blur = texelSize * vec2(1.3,3.2) * (1.25 - wetPatch * .35);
      vec3 reflection = texture2D(tDiffuse, projected).rgb * .24;
      reflection += texture2D(tDiffuse, projected + vec2(blur.x,0.)).rgb * .14;
      reflection += texture2D(tDiffuse, projected - vec2(blur.x,0.)).rgb * .14;
      reflection += texture2D(tDiffuse, projected + vec2(0.,blur.y)).rgb * .16;
      reflection += texture2D(tDiffuse, projected - vec2(0.,blur.y)).rgb * .16;
      reflection += texture2D(tDiffuse, projected + vec2(0.,blur.y*2.)).rgb * .08;
      reflection += texture2D(tDiffuse, projected - vec2(0.,blur.y*2.)).rgb * .08;
      // Keep luminous windows warm without letting their HDR values bleach the
      // asphalt. The real sky is excluded from this capture, below.
      reflection /= 1. + reflection * .22;
      vec3 eye = normalize(cameraPosition - vWorld);
      float fresnel = pow(1. - clamp(eye.y,0.,1.), 3.);
      float wetness = (.19 + fresnel * .34) * (.68 + wetPatch * .32);
      vec3 asphalt = color * (.76 + wetPatch * .2 + (grain-.5) * .2 * distanceFade);
      vec3 result = mix(asphalt, reflection, wetness);
      gl_FragColor = vec4(result,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

/** Low uses the road underneath; Balanced/High add one bounded reflection pass. */
export function createWetRoad({
  softwareRenderer = false,
  quality = "balanced",
} = {}) {
  const geometry = new THREE.PlaneGeometry(17.1, 510);
  const reflector = new Reflector(geometry, {
    shader: roadShader,
    color: "#242c35",
    textureWidth: 512,
    textureHeight: 512,
    clipBias: 0.002,
    multisample: 0,
  });
  reflector.name = "Rough wet racing asphalt";
  reflector.rotation.x = -Math.PI / 2;
  // The center markings stay above this surface; kerbs and barriers are outside.
  reflector.position.set(0, -0.115, -70);
  reflector.material.depthWrite = true;

  const renderReflection = reflector.onBeforeRender;
  const reflectionBackground = new THREE.Color("#05080f");
  let reflecting = false;
  reflector.onBeforeRender = function (renderer, scene, camera) {
    if (reflecting || camera === reflector.camera) return;
    reflecting = true;
    const hidden = [];
    const background = scene.background;
    const shadowUpdate = renderer.shadowMap.needsUpdate;
    // Reflect the lit architecture and vehicles. Removing celestial backgrounds
    // also prevents bright sky or moon reflections from washing out the track.
    scene.traverse((object) => {
      if (!object.visible || object === reflector) return;
      const celestial =
        object.renderOrder < 0 ||
        object.name === "Distant stars" ||
        object.name === "Moon" ||
        (object.isSprite && object.material?.fog === false);
      if (
        object.isReflector ||
        celestial ||
        object.userData.excludeFromReflection
      ) {
        hidden.push(object);
        object.visible = false;
      }
    });
    try {
      scene.background = reflectionBackground;
      renderer.shadowMap.needsUpdate = false;
      renderReflection.call(reflector, renderer, scene, camera);
    } finally {
      scene.background = background;
      renderer.shadowMap.needsUpdate = shadowUpdate;
      for (const object of hidden) object.visible = true;
      reflecting = false;
    }
  };

  let currentResolution = 512;
  function setQuality(nextQuality) {
    reflector.visible = nextQuality !== "low";
    const resolution = nextQuality === "high" && !softwareRenderer ? 768 : 512;
    if (resolution !== currentResolution) {
      reflector.getRenderTarget().setSize(resolution, resolution);
      reflector.material.uniforms.texelSize.value.set(
        1 / resolution,
        1 / resolution,
      );
      currentResolution = resolution;
    }
  }
  setQuality(quality);
  return {
    mesh: reflector,
    setQuality,
    dispose() {
      reflector.dispose();
      geometry.dispose();
    },
  };
}

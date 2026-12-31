import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { getOceanNormals } from "./chapter-utils.js";

// One bounded capture for the harbor. Displaced sampling and anisotropic blur
// turn actual buildings, night clouds and pier lamps into reflection ribbons.
// Keep the sky dome in this capture: removing it left a flat, almost black sea.
const shader = {
  uniforms: {
    color: { value: new THREE.Color("#0c1832") },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    normalField: { value: null },
    time: { value: 0 },
    texel: { value: new THREE.Vector2(1 / 512, 1 / 512) },
  },
  vertexShader: `
    uniform mat4 textureMatrix; varying vec4 projected;
    varying vec3 world; varying vec3 viewPosition;
    void main() {
      projected = textureMatrix * vec4(position, 1.);
      world = (modelMatrix * vec4(position, 1.)).xyz;
      viewPosition = (modelViewMatrix * vec4(position,1.)).xyz;
      gl_Position = projectionMatrix * vec4(viewPosition,1.);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse, normalField; uniform vec2 texel;
    uniform vec3 color; uniform float time;
    varying vec4 projected; varying vec3 world, viewPosition;
    void main() {
      vec2 p = world.xz;
      vec4 broad = texture2D(normalField,p*.012+vec2(time*.0013,-time*.0018));
      vec4 fine = texture2D(normalField,p*.085+vec2(-time*.003,time*.0015));
      vec2 slope = (broad.rg-.5)*.16 + (fine.rg-.5)*.11;
      vec3 normal = normalize(vec3(slope.x,1.,slope.y));
      vec3 eye = normalize(cameraPosition-world);
      vec2 uv = projected.xy / projected.w;
      float far = smoothstep(55.,400.,length(viewPosition));
      uv += slope * (.025 - far*.012);
      vec2 blur = texel * vec2(1.2,2.4);
      vec3 reflection = texture2D(tDiffuse,uv).rgb*.4;
      reflection += texture2D(tDiffuse,uv+blur).rgb*.15;
      reflection += texture2D(tDiffuse,uv-blur).rgb*.15;
      reflection += texture2D(tDiffuse,uv+vec2(0.,blur.y*2.)).rgb*.15;
      reflection += texture2D(tDiffuse,uv-vec2(0.,blur.y*2.)).rgb*.15;
      reflection /= 1. + reflection * .28;
      float fresnel = .28 + .58*pow(1.-max(dot(normal,eye),0.),3.);
      vec3 result = mix(color*(.85+broad.b*.35),reflection,fresnel);
      vec3 moon = normalize(vec3(.40,.33,-.85));
      float glitter = pow(max(0.,dot(reflect(-moon,normal),eye)),130.);
      float glints = smoothstep(.25,.72,fine.b)*smoothstep(.2,.65,broad.b);
      result += vec3(.55,.64,.85)*glitter*.85*glints;
      float piers = pow(max(0.,cos((p.y-10.)*.15708)),22.);
      float shoreline = exp(-abs(p.x-11.)*.075);
      result += vec3(.26,.12,.025)*(piers*.35+shoreline)*glints*.22;
      result = mix(result, vec3(.065,.075,.13),far*.22);
      gl_FragColor = vec4(result,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function createHarborWater({
  quality = "balanced",
  softwareRenderer = false,
} = {}) {
  const geometry = new THREE.PlaneGeometry(1450, 1900);
  const mesh = new Reflector(geometry, {
    shader,
    color: "#08152c",
    textureWidth: 512,
    textureHeight: 512,
    multisample: 0,
    clipBias: 0.004,
  });
  mesh.name = "Moonlit marina water and broken skyline reflections";
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(300, -0.48, -230);
  mesh.material.uniforms.normalField.value = getOceanNormals();
  const render = mesh.onBeforeRender;
  let reflecting = false;
  mesh.onBeforeRender = function (renderer, scene, camera) {
    if (reflecting || camera === mesh.camera) return;
    reflecting = true;
    const hidden = [],
      oldBackground = scene.background;
    const oldShadowUpdate = renderer.shadowMap.needsUpdate;
    scene.traverse((object) => {
      if (
        object.visible &&
        object !== mesh &&
        (object.isReflector ||
          object.name === "Distant stars" ||
          object.name === "Moon" ||
          object.userData.excludeFromReflection)
      ) {
        object.visible = false;
        hidden.push(object);
      }
    });
    try {
      scene.background = new THREE.Color("#131d35");
      renderer.shadowMap.needsUpdate = false;
      render.call(mesh, renderer, scene, camera);
    } finally {
      hidden.forEach((o) => {
        o.visible = true;
      });
      scene.background = oldBackground;
      renderer.shadowMap.needsUpdate = oldShadowUpdate;
      reflecting = false;
    }
  };
  let resolution = 512;
  function setQuality(next) {
    const size =
      next === "high" ? 768 : next === "low" ? 256 : 512;
    if (size !== resolution) {
      mesh.getRenderTarget().setSize(size, size);
      mesh.material.uniforms.texel.value.set(1 / size, 1 / size);
      resolution = size;
    }
  }
  setQuality(quality);
  return {
    mesh,
    setQuality,
    update(time) {
      mesh.material.uniforms.time.value = time;
    },
    dispose() {
      mesh.dispose();
      geometry.dispose();
    },
  };
}

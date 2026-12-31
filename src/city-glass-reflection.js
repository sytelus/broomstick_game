import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

/** One nearby mirror capture, restricted to the long close-flyby facade. The
 * other facades use PBR/environment reflections; this is not a per-window pass. */
export function createCityGlassReflection({ x, z, width, height }, options = {}) {
  const geometry = new THREE.PlaneGeometry(width, height);
  const mesh = new Reflector(geometry, {
    textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: .006,
    shader: {
      uniforms: {
        tDiffuse: { value: null }, textureMatrix: { value: null },
        color: { value: new THREE.Color("#bcc7cc") },
        zOrigin: { value: z + width * .5 },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 projected; varying vec3 world;
        void main() {
          projected = textureMatrix * vec4(position,1.);
          world = (modelMatrix * vec4(position,1.)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float zOrigin;
        varying vec4 projected; varying vec3 world;
        void main() {
          vec2 cell = fract(vec2((zOrigin-world.z)/2.4,world.y/3.1));
          float pane = smoothstep(.17,.19,cell.x)*(1.-smoothstep(.81,.83,cell.x));
          pane *= smoothstep(.215,.23,cell.y)*(1.-smoothstep(.875,.89,cell.y));
          pane *= smoothstep(.014,.028,abs(cell.x-.5));
          if (pane < .01) discard;
          vec3 reflected = texture2D(tDiffuse,projected.xy/projected.w).rgb;
          reflected = mix(reflected,vec3(.075,.12,.16),.12);
          float facing = abs(normalize(cameraPosition-world).x);
          float fresnel = .19 + .44*pow(1.-facing,2.);
          gl_FragColor = vec4(reflected,pane*fresnel);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  mesh.name = "Close flyby glazing reflection";
  mesh.rotation.y = Math.PI / 2;
  mesh.position.set(x, height * .5, z);
  mesh.material.transparent = true;
  mesh.material.depthWrite = false;
  mesh.renderOrder = 1;
  // No recursive water/mirror captures. Restore every changed field even if a
  // renderer or shader throws, so world revisits cannot inherit hidden objects.
  const render = mesh.onBeforeRender;
  let reflecting = false;
  mesh.onBeforeRender = function (renderer, scene, camera) {
    if (reflecting || camera === mesh.camera) return;
    reflecting = true;
    const hidden = [];
    const shadowUpdate = renderer.shadowMap.needsUpdate;
    scene.traverse((object) => {
      if (object !== mesh && object.visible && (object.isReflector || object.userData.excludeFromReflection)) {
        object.visible = false;
        hidden.push(object);
      }
    });
    try {
      renderer.shadowMap.needsUpdate = false;
      render.call(mesh, renderer, scene, camera);
    } finally {
      hidden.forEach((object) => { object.visible = true; });
      renderer.shadowMap.needsUpdate = shadowUpdate;
      reflecting = false;
    }
  };
  let resolution;
  function setQuality(quality) {
    const size = quality === "high" ? 512 : 256;
    if (size !== resolution) mesh.getRenderTarget().setSize(size, size);
    resolution = size;
  }
  setQuality(options.quality);
  return {
    mesh, setQuality,
    update(player) { mesh.visible = Boolean(player && Math.abs(player.z - z) < 58 && player.x > x); },
    dispose() { mesh.dispose(); geometry.dispose(); },
  };
}

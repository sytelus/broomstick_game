import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createCloudSea } from "./clouds.js";

const QUALITY = {
  low: { rain: 1800, grid: [96, 128] },
  balanced: { rain: 4200, grid: [160, 192] },
  high: { rain: 6000, grid: [240, 288] },
};
const SWELLS = [
  { x: 0.86, z: 0.51, frequency: 0.052, amplitude: 1.45, speed: 1.1 },
  { x: -0.35, z: 0.94, frequency: 0.095, amplitude: 0.85, speed: 1.55 },
  { x: 0.98, z: -0.17, frequency: 0.17, amplitude: 0.42, speed: 2.1 },
  { x: 0.5, z: 0.87, frequency: 0.31, amplitude: 0.15, speed: 2.6 },
];

/** Dark open sea and rain between the coast and the cloud ascent. */
export function createStorm(options = {}) {
  const group = new THREE.Group();
  group.name = "Rain over the storm ocean";
  const texture = createWaterTexture();
  const uniforms = {
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uSurface: { value: texture },
    uDeep: { value: new THREE.Color("#102b39") },
    uReflection: { value: new THREE.Color("#405f70") },
    uFog: { value: new THREE.Color("#405865") },
  };
  const waterMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
    side: THREE.DoubleSide,
  });
  const water = new THREE.Mesh(
    waterGeometry(QUALITY.balanced.grid),
    waterMaterial,
  );
  water.name = "Rolling storm swells and wind-torn whitecaps";
  water.frustumCulled = false;
  group.add(water);

  // The same seamless density field forms the underside of a low storm ceiling.
  // Its central base is around 40m and its top around 65m, so the final climb exits it.
  const ceiling = createCloudSea({ ...options, aircraft: false });
  ceiling.group.name = "Low rain-cloud ceiling";
  ceiling.group.position.y = 52;
  ceiling.group.scale.y = 0.65;
  const cloudSun = new THREE.Color("#899eab").multiplyScalar(0.56);
  const cloudShadow = new THREE.Color("#192f40");
  const cloudHorizon = new THREE.Color("#405865");
  ceiling.setLighting({
    sunDirection: new THREE.Vector3(-0.42, 0.86, 0.28).normalize(),
    sunColor: cloudSun,
    shadowColor: cloudShadow,
    horizonColor: cloudHorizon,
  });
  group.add(ceiling.group);

  const rain = createRain();
  group.add(rain.mesh);
  const bolt = createLightning();
  group.add(bolt);
  const flashLight = new THREE.DirectionalLight("#bddeff", 0);
  flashLight.castShadow = false;
  group.add(flashLight, flashLight.target);

  let currentQuality;
  let lastTime = 0;
  const currentPlayer = new THREE.Vector3(0, 10, 85);
  const flashColor = new THREE.Color();
  const flashShadow = new THREE.Color();
  const lightningEnabled = options.lightning !== false;

  function setQuality(level = "balanced") {
    let next = QUALITY[level] ? level : "balanced";
    if (options.softwareRenderer && next === "high") next = "balanced";
    if (next === currentQuality) return;
    currentQuality = next;
    const preset = QUALITY[next];
    water.geometry.dispose();
    water.geometry = waterGeometry(preset.grid);
    rain.mesh.geometry.instanceCount = preset.rain;
    ceiling.setQuality(next);
  }
  setQuality(options.quality ?? "balanced");

  function update(time, _dt, player = currentPlayer) {
    lastTime = Number.isFinite(time) ? time : lastTime;
    currentPlayer.copy(player);
    uniforms.uTime.value = lastTime;
    rain.uniforms.uTime.value = lastTime;
    rain.uniforms.uPlayer.value.copy(currentPlayer);
    const gust = wind(lastTime, currentPlayer);
    rain.uniforms.uWind.value.set(gust.x + 2.2, gust.y);
    ceiling.update(lastTime);

    // Two brief distant pulses, separated by long quiet intervals. This is fully
    // deterministic for replay/capture, and may be disabled with lightning:false.
    const cycle = ((lastTime % 11.6) + 11.6) % 11.6;
    const flash = lightningEnabled
      ? Math.exp(-Math.pow((cycle - 8.2) / 0.055, 2)) * 0.85 +
        Math.exp(-Math.pow((cycle - 8.43) / 0.075, 2)) * 0.38
      : 0;
    const side = Math.floor(lastTime / 11.6) % 2 ? 1 : -1;
    bolt.position.set(side * 128, 0, currentPlayer.z - 195);
    bolt.visible = flash > 0.015;
    bolt.material.opacity = Math.min(0.95, flash * 1.15);
    flashLight.position.set(side * 100, 85, currentPlayer.z - 150);
    flashLight.target.position.copy(currentPlayer);
    flashLight.intensity = flash * 1.7;
    uniforms.uFlash.value = flash;
    rain.uniforms.uFlash.value = flash;
    flashColor.copy(cloudSun).multiplyScalar(1 + flash * 2.8);
    flashShadow.copy(cloudShadow).lerp(cloudHorizon, flash * 0.55);
    ceiling.setLighting({ sunColor: flashColor, shadowColor: flashShadow });
  }

  function groundHeight(x, z) {
    let height = 0;
    for (const wave of SWELLS) {
      const phase =
        (x * wave.x + z * wave.z) * wave.frequency + lastTime * wave.speed;
      height += wave.amplitude * (Math.sin(phase) + Math.sin(phase * 2) * 0.12);
    }
    return height;
  }

  function wind(time, player = currentPlayer) {
    return {
      x:
        Math.sin(time * 0.63 + player.z * 0.018) * 1.15 +
        Math.sin(time * 1.37) * 0.36,
      y: Math.sin(time * 0.8 + player.x * 0.04) * 0.28,
    };
  }

  function dispose() {
    ceiling.dispose();
    water.geometry.dispose();
    waterMaterial.dispose();
    texture.dispose();
    rain.mesh.geometry.dispose();
    rain.mesh.material.dispose();
    bolt.geometry.dispose();
    bolt.material.dispose();
  }

  update(0);
  return {
    group,
    colliders: [],
    update,
    groundHeight,
    wind,
    setQuality,
    dispose,
  };
}

function waterGeometry([columns, rows]) {
  const geometry = new THREE.PlaneGeometry(1200, 1400, columns, rows);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -85);
  return geometry;
}

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function createWaterTexture() {
  const size = 128;
  const values = new Float32Array(size * size);
  const data = new Uint8Array(size * size * 4);
  const random = randomSequence(5917);
  const harmonics = Array.from({ length: 12 }, (_, i) => ({
    x: 2 + Math.floor(random() * (6 + i * 1.4)),
    y: 2 + Math.floor(random() * (5 + i * 1.3)),
    phase: random() * Math.PI * 2,
    weight: 1 / (2 + i * 0.4),
  }));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let value = 0;
      for (const harmonic of harmonics) {
        value +=
          Math.sin(
            ((x * harmonic.x + y * harmonic.y) / size) * Math.PI * 2 +
              harmonic.phase,
          ) * harmonic.weight;
      }
      values[x + y * size] = value;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = x + y * size;
      const dx =
        values[((x + 1) % size) + y * size] -
        values[((x + size - 1) % size) + y * size];
      const dy =
        values[x + ((y + 1) % size) * size] -
        values[x + ((y + size - 1) % size) * size];
      data[index * 4] = THREE.MathUtils.clamp(128 + dx * 72, 0, 255);
      data[index * 4 + 1] = THREE.MathUtils.clamp(128 + dy * 72, 0, 255);
      data[index * 4 + 2] = THREE.MathUtils.clamp(
        128 + values[index] * 55,
        0,
        255,
      );
      data[index * 4 + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function createRain() {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.copy(new THREE.PlaneGeometry(1, 1));
  const seeds = new Float32Array(6000 * 4);
  const random = randomSequence(9351);
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
  const uniforms = {
    uTime: { value: 0 },
    uPlayer: { value: new THREE.Vector3(0, 10, 85) },
    uWind: { value: new THREE.Vector2(2.2, 0) },
    uFlash: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: rainVertex,
    fragmentShader: rainFragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "Wind-driven rain streaks";
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, uniforms };
}

function createLightning() {
  const random = randomSequence(637);
  const pieces = [];
  const points = [];
  let x = 0,
    z = 0;
  for (let i = 0; i <= 24; i++) {
    x += (random() - 0.5) * 7;
    z += (random() - 0.5) * 3;
    points.push(new THREE.Vector3(x, 88 - i * 3.3, z));
  }
  const addBranch = (path, radius) => {
    const curve = new THREE.CurvePath();
    for (let i = 1; i < path.length; i++)
      curve.add(new THREE.LineCurve3(path[i - 1], path[i]));
    pieces.push(
      new THREE.TubeGeometry(curve, path.length * 2, radius, 4, false),
    );
  };
  addBranch(points, 0.13);
  for (const start of [5, 10, 15]) {
    const branch = [points[start].clone()];
    for (let i = 1; i < 7; i++) {
      branch.push(
        branch
          .at(-1)
          .clone()
          .add(
            new THREE.Vector3((random() - 0.2) * 6, -2.1, (random() - 0.5) * 3),
          ),
      );
    }
    addBranch(branch, 0.065);
  }
  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 3.1, 4),
    toneMapped: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "Distant branching lightning";
  return mesh;
}

const waterVertex = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  varying vec2 vSlope;
  varying float vHeight;
  void swell(vec2 p, vec2 direction, float frequency, float amplitude, float speed,
    inout float height, inout vec2 slope) {
    float phase = dot(p,direction) * frequency + uTime * speed;
    height += amplitude * (sin(phase) + sin(phase * 2.0) * 0.12);
    slope += direction * amplitude * frequency * (cos(phase) + cos(phase * 2.0) * 0.24);
  }
  void main() {
    vec3 p = position;
    float height = 0.0;
    vec2 slope = vec2(0.0);
    swell(p.xz,vec2(0.86,0.51),0.052,1.45,1.1,height,slope);
    swell(p.xz,vec2(-0.35,0.94),0.095,0.85,1.55,height,slope);
    swell(p.xz,vec2(0.98,-0.17),0.17,0.42,2.1,height,slope);
    swell(p.xz,vec2(0.5,0.87),0.31,0.15,2.6,height,slope);
    p.y += height;
    vWorld = (modelMatrix * vec4(p,1.0)).xyz;
    vSlope = slope;
    vHeight = height;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld,1.0);
  }
`;

const waterFragment = /* glsl */ `
  uniform float uTime;
  uniform float uFlash;
  uniform sampler2D uSurface;
  uniform vec3 uDeep;
  uniform vec3 uReflection;
  uniform vec3 uFog;
  varying vec3 vWorld;
  varying vec2 vSlope;
  varying float vHeight;
  void main() {
    vec2 wind = vec2(uTime * 0.008,uTime * -0.012);
    vec4 broad = texture2D(uSurface,vWorld.xz * 0.018 + wind * 0.45);
    vec2 warped = vWorld.xz + (broad.rg - 0.5) * 2.4;
    vec4 medium = texture2D(uSurface,warped * 0.052 + wind);
    vec4 fine = texture2D(uSurface,mat2(0.8,-0.6,0.6,0.8) * warped * 0.14 - wind * 1.4);
    float distanceToEye = distance(cameraPosition,vWorld);
    float detail = 1.0 - smoothstep(70.0,280.0,distanceToEye) * 0.8;
    vec2 slope = vSlope + (medium.rg * 2.0 - 1.0) * 0.18 + (fine.rg * 2.0 - 1.0) * 0.10 * detail;
    vec3 normal = normalize(vec3(-slope.x,1.0,-slope.y));
    vec3 eye = normalize(cameraPosition - vWorld);
    float fresnel = 0.055 + pow(1.0 - max(0.0,dot(normal,eye)),4.0) * 0.83;
    vec3 color = mix(uDeep * (0.78 + broad.b * 0.35),uReflection * (0.75 + medium.b * 0.3),fresnel);
    float crest = smoothstep(0.8,1.8,vHeight + broad.b * 0.8);
    float foam = crest * smoothstep(0.54,0.79,medium.b) * smoothstep(0.36,0.64,fine.b);
    color = mix(color,vec3(0.31,0.42,0.46),foam * 0.72 * detail);
    float glint = pow(max(0.0,dot(reflect(normalize(vec3(0.45,-0.8,0.2)),normal),eye)),36.0);
    color += vec3(0.11,0.16,0.20) * glint;
    color += vec3(0.32,0.48,0.67) * uFlash * (0.16 + fresnel * 0.8 + glint);
    color = mix(color,uFog,1.0-exp(-distanceToEye*distanceToEye*0.000023));
    gl_FragColor = vec4(color,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const rainVertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform vec3 uPlayer;
  uniform vec2 uWind;
  varying vec2 vUv;
  varying float vFade;
  void main() {
    vUv = uv;
    float fall = fract(aSeed.y - uTime * (0.22 + aSeed.w * 0.14));
    vec3 center = uPlayer + vec3((aSeed.x - 0.5) * 140.0, fall * 110.0 - 40.0, (aSeed.z - 0.5) * 180.0);
    center.x += sin(uTime * 0.3 + aSeed.z * 6.28) * 1.3;
    float streakLength = 0.5 + aSeed.w * 1.2;
    vec3 point = center + vec3(-uWind.x * 0.075,streakLength,0.08) * position.y;
    vec4 view = modelViewMatrix * vec4(point,1.0);
    view.x += position.x * (0.025 + aSeed.w * 0.020);
    float distanceToEye = length(cameraPosition-center);
    vFade = smoothstep(1.4,4.0,distanceToEye) * (1.0-smoothstep(65.0,105.0,distanceToEye)) * smoothstep(-0.3,1.0,center.y);
    gl_Position = projectionMatrix * view;
  }
`;

const rainFragment = /* glsl */ `
  uniform float uFlash;
  varying vec2 vUv;
  varying float vFade;
  void main() {
    float streak = pow(max(0.0,1.0-abs(vUv.x*2.0-1.0)),1.4) * sin(vUv.y*3.14159265);
    gl_FragColor = vec4(vec3(0.47,0.60,0.68)+uFlash*0.35,streak*vFade*0.47);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

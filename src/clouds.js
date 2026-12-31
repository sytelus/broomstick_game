import * as THREE from "three";
import { createAirliner } from "./airliner.js";

// A single bounded density field avoids intersections and hard silhouettes between
// separate cloud meshes. The safe flight route is above the low central blanket.
const BOUNDS_MIN = new THREE.Vector3(-320, -22, -500);
const BOUNDS_MAX = new THREE.Vector3(320, 104, 240);
const FIELD_SIZE = new THREE.Vector3().subVectors(BOUNDS_MAX, BOUNDS_MIN);
const FIELD_RESOLUTION = [192, 64, 224];
const QUALITY = {
  low: { steps: 28, lightSamples: 1 },
  balanced: { steps: 42, lightSamples: 2 },
  high: { steps: 60, lightSamples: 2 },
};

/**
 * Soft cloud ocean, generated entirely from local procedural data.
 * update(time) is sufficient; the optional settings allow the host's quality menu
 * and sun direction to control the volume without rebuilding geometry or textures.
 */
export function createCloudSea({
  quality = "balanced",
  softwareRenderer = false,
  aircraft = true,
} = {}) {
  const group = new THREE.Group();
  group.name = "Raymarched cloud sea";
  const airliner = aircraft ? createAirliner() : null;
  const emptyObstacles = [];
  if (airliner) group.add(airliner.group);
  const densityTexture = createDensityField();
  const detailTexture = createDetailNoise();
  const uniforms = {
    uDensity: { value: densityTexture },
    uDetail: { value: detailTexture },
    uMinimum: { value: BOUNDS_MIN.clone() },
    uMaximum: { value: BOUNDS_MAX.clone() },
    uFieldSize: { value: FIELD_SIZE.clone() },
    uCamera: { value: new THREE.Vector3() },
    uSunDirection: {
      value: new THREE.Vector3(-0.58, 0.72, 0.38).normalize(),
    },
    uSunColor: { value: new THREE.Color("#fff1dc").multiplyScalar(1.55) },
    uShadowColor: { value: new THREE.Color("#425886") },
    uHorizonColor: { value: new THREE.Color("#c8c6e0") },
    uTime: { value: 0 },
    uSteps: { value: 42 },
    uLightSamples: { value: 2 },
  };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    premultipliedAlpha: true,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
  });
  const geometry = new THREE.BoxGeometry(
    FIELD_SIZE.x,
    FIELD_SIZE.y,
    FIELD_SIZE.z,
  );
  geometry.translate(
    (BOUNDS_MIN.x + BOUNDS_MAX.x) / 2,
    (BOUNDS_MIN.y + BOUNDS_MAX.y) / 2,
    (BOUNDS_MIN.z + BOUNDS_MAX.z) / 2,
  );
  const volume = new THREE.Mesh(geometry, material);
  volume.name = "Cloud density volume";
  volume.frustumCulled = false;
  volume.renderOrder = 1;
  group.add(volume);

  // Local camera coordinates keep the ray-box intersection correct if a chapter
  // group is repositioned. No renderer internals or screen-sized textures needed.
  const inverseWorld = new THREE.Matrix4();
  volume.onBeforeRender = (_renderer, _scene, camera) => {
    inverseWorld.copy(volume.matrixWorld).invert();
    camera.getWorldPosition(uniforms.uCamera.value).applyMatrix4(inverseWorld);
  };

  let currentQuality;
  function setQuality(nextQuality = "balanced") {
    currentQuality = QUALITY[nextQuality] ? nextQuality : "balanced";
    if (softwareRenderer && currentQuality === "high")
      currentQuality = "balanced";
    const preset = QUALITY[currentQuality];
    uniforms.uSteps.value = preset.steps;
    uniforms.uLightSamples.value = preset.lightSamples;
  }
  setQuality(quality);

  function update(time, dt, player, motion) {
    uniforms.uTime.value = Number.isFinite(time) ? time : 0;
    airliner?.update(uniforms.uTime.value, dt, player, motion);
  }

  function setLighting({
    sunDirection,
    sunColor,
    shadowColor,
    horizonColor,
  } = {}) {
    if (sunDirection)
      uniforms.uSunDirection.value.copy(sunDirection).normalize();
    if (sunColor) uniforms.uSunColor.value.copy(sunColor);
    if (shadowColor) uniforms.uShadowColor.value.copy(shadowColor);
    if (horizonColor) uniforms.uHorizonColor.value.copy(horizonColor);
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
    densityTexture.dispose();
    detailTexture.dispose();
    airliner?.dispose();
  }

  return {
    group,
    update,
    setQuality,
    setLighting,
    dispose,
    getObstacles: airliner?.getObstacles ?? (() => emptyObstacles),
    motionState: airliner?.motionState,
  };
}

/** Precompute broad weather, three-dimensional billows and sparse tall towers. */
function createDensityField() {
  const [width, height, depth] = FIELD_RESOLUTION;
  const data = new Uint8Array(width * height * depth);
  for (let z = 0; z < depth; z++) {
    const worldZ = BOUNDS_MIN.z + ((z + 0.5) / depth) * FIELD_SIZE.z;
    for (let x = 0; x < width; x++) {
      const worldX = BOUNDS_MIN.x + ((x + 0.5) / width) * FIELD_SIZE.x;
      const weather =
        valueNoise(worldX * 0.007, 1.17, worldZ * 0.007) * 0.73 +
        valueNoise(worldX * 0.016 + 12, 4.31, worldZ * 0.016) * 0.27;
      const seaTop = 5 + weather * 30;
      const towerHeight =
        Math.max(
          smoothstep(
            0.08,
            0.72,
            gaussianTower(worldX, worldZ, -94, -100, 34, 42),
          ) * 54,
          smoothstep(
            0.08,
            0.72,
            gaussianTower(worldX, worldZ, 130, -250, 49, 54),
          ) * 78,
          smoothstep(
            0.08,
            0.72,
            gaussianTower(worldX, worldZ, -190, -340, 58, 49),
          ) * 60,
          smoothstep(
            0.08,
            0.72,
            gaussianTower(worldX, worldZ, 182, 72, 37, 48),
          ) * 43,
        ) * smoothstep(30, 58, Math.abs(worldX));
      const top =
        seaTop +
        towerHeight *
          (0.72 + valueNoise(worldX * 0.065, 12.5, worldZ * 0.065) * 0.52);
      const gap = Math.max(
        gaussianTower(worldX, worldZ, 22, 5, 25, 43),
        gaussianTower(worldX, worldZ, 74, -180, 36, 59),
        gaussianTower(worldX, worldZ, -70, -310, 30, 54),
      );
      const coverage = Math.max(
        smoothstep(0.42, 0.57, weather) * (1 - smoothstep(0.2, 0.76, gap)),
        smoothstep(6, 24, towerHeight),
      );
      const boundary =
        smoothstep(
          0,
          62,
          Math.min(worldX - BOUNDS_MIN.x, BOUNDS_MAX.x - worldX),
        ) *
        smoothstep(
          0,
          70,
          Math.min(worldZ - BOUNDS_MIN.z, BOUNDS_MAX.z - worldZ),
        );
      for (let y = 0; y < height; y++) {
        const worldY = BOUNDS_MIN.y + ((y + 0.5) / height) * FIELD_SIZE.y;
        if (worldY > top + 8 || coverage < 0.005) continue;
        const envelope =
          smoothstep(-19, -10, worldY) *
          (1 - smoothstep(top - 13, top + 8, worldY));
        const billows =
          valueNoise(worldX * 0.032, worldY * 0.05, worldZ * 0.032) * 0.48 +
          cellularNoise(worldX * 0.065, worldY * 0.09, worldZ * 0.065) * 0.32 +
          valueNoise(worldX * 0.14 + 15, worldY * 0.16 + 7, worldZ * 0.14) *
            0.2;
        const density = Math.max(0, billows * 1.3 + envelope * 0.65 - 1.05);
        data[x + y * width + z * width * height] = Math.round(
          Math.min(1, density * 3.0 * coverage * boundary) * 255,
        );
      }
    }
  }
  return volumeTexture(data, width, height, depth, false);
}

function gaussianTower(x, z, centerX, centerZ, radiusX, radiusZ) {
  const dx = (x - centerX) / radiusX;
  const dz = (z - centerZ) / radiusZ;
  return Math.exp(-(dx * dx + dz * dz) * 1.25);
}

function createDetailNoise() {
  const size = 32;
  const data = new Uint8Array(size * size * size);
  let state = 2731;
  for (let i = 0; i < data.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[i] = state >>> 24;
  }
  return volumeTexture(data, size, size, size, true);
}

function volumeTexture(data, width, height, depth, repeat) {
  const texture = new THREE.Data3DTexture(data, width, height, depth);
  texture.format = THREE.RedFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS =
    texture.wrapT =
    texture.wrapR =
      repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

function smoothstep(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

function hash3(x, y, z) {
  let hash =
    Math.imul(x, 374761393) +
    Math.imul(y, 668265263) +
    Math.imul(z, 2147483647);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
}

/** Rounded cellular billows break up the smoother large-scale weather field. */
function cellularNoise(x, y, z) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  let nearest = 3;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cellX = ix + dx,
          cellY = iy + dy,
          cellZ = iz + dz;
        const bits = (hash3(cellX, cellY, cellZ) * 4294967295) >>> 0;
        const px = cellX + 0.1 + (bits & 1023) * (0.8 / 1023) - x;
        const py = cellY + 0.1 + ((bits >>> 10) & 1023) * (0.8 / 1023) - y;
        const pz = cellZ + 0.1 + ((bits >>> 20) & 1023) * (0.8 / 1023) - z;
        nearest = Math.min(nearest, px * px + py * py + pz * pz);
      }
    }
  }
  return Math.max(0, 1 - Math.sqrt(nearest) * 0.85);
}

function valueNoise(x, y, z) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  const sx = smoothstep(0, 1, x - ix);
  const sy = smoothstep(0, 1, y - iy);
  const sz = smoothstep(0, 1, z - iz);
  const mix = (a, b, t) => a + (b - a) * t;
  return mix(
    mix(
      mix(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), sx),
      mix(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), sx),
      sy,
    ),
    mix(
      mix(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), sx),
      mix(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), sx),
      sy,
    ),
    sz,
  );
}

const vertexShader = /* glsl */ `
  out vec3 vLocalPosition;
  void main() {
    vLocalPosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D uDensity;
  uniform sampler3D uDetail;
  uniform vec3 uMinimum;
  uniform vec3 uMaximum;
  uniform vec3 uFieldSize;
  uniform vec3 uCamera;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uShadowColor;
  uniform vec3 uHorizonColor;
  uniform float uTime;
  uniform int uSteps;
  uniform int uLightSamples;
  in vec3 vLocalPosition;
  out vec4 cloudColor;
  #define gl_FragColor cloudColor

  vec2 intersectVolume(vec3 origin, vec3 direction) {
    vec3 safeDirection = mix(vec3(0.00001), direction, greaterThan(abs(direction), vec3(0.00001)));
    vec3 a = (uMinimum - origin) / safeDirection;
    vec3 b = (uMaximum - origin) / safeDirection;
    vec3 nearPoint = min(a, b);
    vec3 farPoint = max(a, b);
    return vec2(max(max(nearPoint.x, nearPoint.y), nearPoint.z),
      min(min(farPoint.x, farPoint.y), farPoint.z));
  }

  vec3 drift() {
    return vec3(sin(uTime * 0.025) * 1.8, 0.0, sin(uTime * 0.017) * 2.5);
  }

  float broadDensity(vec3 position) {
    vec3 coordinate = (position + drift() - uMinimum) / uFieldSize;
    if (any(lessThan(coordinate, vec3(0.0))) || any(greaterThan(coordinate, vec3(1.0)))) return 0.0;
    return texture(uDensity, coordinate).r;
  }

  float densityAt(vec3 position) {
    float density = broadDensity(position);
    if (density < 0.004) return 0.0;
    float detail = texture(uDetail, position * 0.021 + vec3(uTime * 0.0004, 0.0, 0.0)).r;
    return max(0.0, density - (1.0 - detail) * 0.09);
  }

  void main() {
    vec3 direction = normalize(vLocalPosition - uCamera);
    vec2 interval = intersectVolume(uCamera, direction);
    float entry = max(0.0, interval.x);
    float exitDistance = min(interval.y, 740.0);
    if (exitDistance <= entry) discard;

    // Empty space uses longer steps, while cloud interiors receive close samples.
    // This preserves rounded contours without a full-screen history/blur buffer.
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float distanceAlongRay = entry + 1.0 + jitter * 0.04;
    vec3 accumulated = vec3(0.0);
    float transmittance = 1.0;
    float forwardScatter = pow(max(dot(direction, uSunDirection), 0.0), 6.0);
    for (int stepIndex = 0; stepIndex < 60; stepIndex++) {
      if (stepIndex >= uSteps || distanceAlongRay > exitDistance || transmittance < 0.015) break;
      vec3 position = uCamera + direction * distanceAlongRay;
      float density = densityAt(position);
      float emptyStride = 9.0 + distanceAlongRay * 0.028;
      float detailedStride = 2.2 + distanceAlongRay * 0.006;
      float stride = mix(emptyStride, detailedStride, smoothstep(0.0, 0.035, density));
      stride = min(stride, exitDistance - distanceAlongRay);
      if (density > 0.004) {
        float nearSunDensity = broadDensity(position + uSunDirection * 4.0);
        float opticalDepth = nearSunDensity * 1.8;
        if (uLightSamples > 1) opticalDepth += broadDensity(position + uSunDirection * 12.0) * 2.8;
        float facing = clamp((density - nearSunDensity) * 3.2 + 0.32, 0.0, 1.0);
        float sunlight = exp(-opticalDepth) * (0.28 + facing * 0.72);
        float heightLight = smoothstep(-12.0, 20.0, position.y);
        vec3 lighting = mix(uShadowColor, uSunColor, sunlight * 0.88 + heightLight * 0.025);
        float silverEdge = pow(1.0 - density, 2.0) * sunlight;
        lighting += uSunColor * silverEdge * (0.10 + forwardScatter * 0.42);
        float horizonFade = smoothstep(220.0, 650.0, distanceAlongRay);
        lighting = mix(lighting, uHorizonColor, horizonFade * 0.72);
        float opacity = 1.0 - exp(-density * stride * 0.16);
        opacity *= 1.0 - horizonFade * 0.22;
        accumulated += transmittance * opacity * lighting;
        transmittance *= 1.0 - opacity;
      }
      distanceAlongRay += stride;
    }
    float alpha = 1.0 - transmittance;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(accumulated / max(alpha, 0.0001), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb *= alpha;
  }
`;

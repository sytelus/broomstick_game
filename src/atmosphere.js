import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { SunLight } from "three/addons/lights/SunLight.js";

const DAYLIGHT_URL = "/assets/daylight.hdr";
const TAU = Math.PI * 2;
const DEFAULT_SUN_DIRECTION = new THREE.Vector3(-0.58, 0.72, 0.38).normalize();

// The sun supplies shape and contrast. The HDR and hemisphere only lift shadows.
const CHAPTER_LIGHTING = [
  {
    skyTop: "#258dda",
    skyHorizon: "#d5e8ed",
    skyTint: "#ffffff",
    fog: "#bbd1dc",
    fogDensity: 0.0018,
    sun: "#fff1cd",
    sunIntensity: 2.9,
    hemisphereIntensity: 0.78,
    environmentIntensity: 0.45,
    backgroundIntensity: 1.15,
  },
  {
    skyTop: "#2c94d5",
    skyHorizon: "#d2e5ec",
    skyTint: "#f5fbff",
    fog: "#557d86",
    fogDensity: 0.0018,
    sun: "#fff1d2",
    sunIntensity: 3.1,
    hemisphereIntensity: 0.64,
    environmentIntensity: 0.4,
    backgroundIntensity: 0.9,
  },
  {
    skyTop: "#185e79",
    skyHorizon: "#78afbd",
    skyTint: "#8eb9c4",
    fog: "#477c8c",
    fogDensity: 0.008,
    sun: "#bdebf7",
    sunIntensity: 2.3,
    hemisphereIntensity: 0.48,
    environmentIntensity: 0.2,
    backgroundIntensity: 0.45,
  },
  {
    skyTop: "#258cce",
    skyHorizon: "#d2e7ec",
    skyTint: "#ffffff",
    fog: "#bad8e3",
    fogDensity: 0.0015,
    sun: "#fff1d4",
    sunIntensity: 3.5,
    hemisphereIntensity: 0.61,
    environmentIntensity: 0.55,
    backgroundIntensity: 0.95,
  },
  {
    skyTop: "#777ab4",
    skyHorizon: "#efcbdc",
    skyTint: "#e1caf4",
    fog: "#d6c6df",
    fogDensity: 0.0019,
    sun: "#ffe0c6",
    sunIntensity: 3.0,
    hemisphereIntensity: 0.95,
    environmentIntensity: 0.28,
    backgroundIntensity: 0.8,
  },
  {
    skyTop: "#07112d",
    skyHorizon: "#4c4669",
    skyTint: "#ffffff",
    fog: "#313d59",
    fogDensity: 0.0027,
    sun: "#a7c5f2",
    sunIntensity: 1.05,
    hemisphereIntensity: 0.7,
    environmentIntensity: 0.035,
    backgroundIntensity: 0.6,
  },
];

// Legacy numeric chapters remain supported for existing saves and review URLs.
const LEGACY_KEYS = ["meadow", "railway", "forest", "coast", "clouds", "city"];
const ATMOSPHERE_PRESETS = {
  meadow: CHAPTER_LIGHTING[0],
  railway: CHAPTER_LIGHTING[1],
  forest: CHAPTER_LIGHTING[2],
  highlands: {
    ...CHAPTER_LIGHTING[0],
    skyTop: "#378fc8",
    skyHorizon: "#c7dce0",
    fog: "#a8c6ce",
    fogDensity: 0.0021,
    sunIntensity: 3.1,
    hemisphereIntensity: 0.75,
    environmentIntensity: 0.4,
  },
  coast: {
    ...CHAPTER_LIGHTING[3],
    // The seaward cliff face points +X; expose its warm fractured planes while
    // retaining cool gaps. Other chapters keep the photographic sun direction.
    sunDirection: [.58, .72, .38], sunIntensity: 2.7,
    hemisphereIntensity: .7, environmentIntensity: .42,
  },
  storm: {
    skyTop: "#152733",
    skyHorizon: "#526a76",
    skyTint: "#607b8e",
    fog: "#405865",
    fogDensity: 0.006,
    sun: "#9db9d0",
    sunIntensity: 0.32,
    hemisphereIntensity: 0.78,
    hemisphereColor: "#8ba5b9",
    groundColor: "#1a303b",
    environmentIntensity: 0,
    backgroundIntensity: 0.7,
    overcast: true,
    bounceColor: "#7391a4",
    bounceIntensity: 0.25,
  },
  clouds: CHAPTER_LIGHTING[4],
  city: {
    ...CHAPTER_LIGHTING[5], night: true,
    skyTop: "#151d42", skyHorizon: "#393b61",
    fog: "#3c4668", fogDensity: 0.0018,
    hemisphereIntensity: 0.82, environmentIntensity: 0.07,
    nightClouds: .62,
  },
  race: {
    ...CHAPTER_LIGHTING[5],
    night: true,
    skyHorizon: "#41425f",
    fog: "#303d58",
    fogDensity: 0.0022,
    sunIntensity: 1.15,
    bounceIntensity: 0.8,
  },
  homecoming: {
    ...CHAPTER_LIGHTING[5],
    night: true,
    skyTop: "#091a31",
    skyHorizon: "#456570",
    fog: "#35515c",
    fogDensity: 0.0024,
    sun: "#bbd3e2",
    sunIntensity: 0.95,
    hemisphereColor: "#9cbcc9",
    hemisphereIntensity: 0.82,
    groundColor: "#243b30",
    bounceColor: "#7faea2",
    bounceIntensity: 0.24,
    environmentIntensity: 0.045,
  },
};

function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createRadialTexture(size = 128) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = ((x + 0.5) / size) * 2 - 1;
      const dy = ((y + 0.5) / size) * 2 - 1;
      const radius = Math.sqrt(dx * dx + dy * dy);
      const alpha = Math.pow(Math.max(0, 1 - radius), 2.8);
      const offset = (y * size + x) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = 255;
      data[offset + 3] = Math.round(alpha * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.needsUpdate = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

function createMoonTexture() {
  const size = 256;
  const random = seededRandom(3719);
  const craters = Array.from({ length: 54 }, () => ({
    x: random(),
    y: random(),
    radius: 0.015 + random() * 0.09,
    strength: 0.035 + random() * 0.12,
  }));
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let shade = 0.92 + (random() - 0.5) * 0.04;
      for (const crater of craters) {
        const distance = Math.hypot(u - crater.x, v - crater.y) / crater.radius;
        if (distance < 1) shade -= crater.strength * (1 - distance * distance);
        if (distance > 0.8 && distance < 1.05) shade += crater.strength * 0.3;
      }
      const offset = (y * size + x) * 4;
      data[offset] = Math.round(shade * 255);
      data[offset + 1] = Math.round(shade * 248);
      data[offset + 2] = Math.round(shade * 222);
      data[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      environment: { value: null },
      hasEnvironment: { value: false },
      topColor: { value: new THREE.Color("#258dda") },
      horizonColor: { value: new THREE.Color("#d5e8ed") },
      tint: { value: new THREE.Color("#ffffff") },
      intensity: { value: 0.9 },
      night: { value: false },
      nightClouds: { value: 0 },
      overcast: { value: false },
      time: { value: 0 },
      sunDirection: { value: DEFAULT_SUN_DIRECTION.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDirection;
      uniform sampler2D environment;
      uniform bool hasEnvironment;
      uniform bool night;
      uniform float nightClouds;
      uniform bool overcast;
      uniform float time;
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 tint;
      uniform float intensity;
      uniform vec3 sunDirection;
      const float PI = 3.14159265359;
      float cloudNoise(vec2 p) {
        vec2 cell = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        vec4 h = fract(sin(vec4(dot(cell,vec2(127.1,311.7)), dot(cell+vec2(1,0),vec2(127.1,311.7)),
          dot(cell+vec2(0,1),vec2(127.1,311.7)), dot(cell+vec2(1,1),vec2(127.1,311.7)))) * 43758.5453);
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
      void main() {
        vec3 direction = normalize(vDirection);
        float height = max(direction.y, 0.0);
        float skyBlend = night ? pow(height, 0.42) : smoothstep(0.0, 0.28, height);
        vec3 gradient = mix(horizonColor, topColor, skyBlend);
        vec3 color = gradient;
        vec2 uv = vec2(
          atan(direction.z, direction.x) / (2.0 * PI) + 0.5,
          asin(clamp(direction.y, -1.0, 1.0)) / PI + 0.5
        );
        if (overcast) {
          vec2 weather = direction.xz / max(0.2, direction.y + 0.3) * 3.4 + vec2(time * 0.007, time * -0.004);
          float cloud = cloudNoise(weather) * 0.65 + cloudNoise(weather * 2.7 + 7.3) * 0.35;
          color = gradient * (0.67 + cloud * 0.44);
        } else if (hasEnvironment && !night) {
          color = texture2D(environment, uv).rgb * tint * intensity;
          float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
          color = max(vec3(0.0), mix(vec3(luminance), color, 1.18));
          // Grade only clear blue sky; retain the HDR's dimensional white clouds.
          float clearSky = smoothstep(0.06, 0.32, (color.b - color.r) / max(color.b, 0.001));
          color = mix(color, gradient * intensity, clearSky * 0.8);
          // Hide the photographed ground at the horizon; local terrain and sea
          // must determine the landscape in every chapter.
          color = mix(horizonColor * intensity, color, smoothstep(-0.015, 0.065, direction.y));
        } else if (hasEnvironment && night) {
          vec3 photograph = texture2D(environment, uv).rgb;
          float cloud = smoothstep(0.35, 2.4, min(photograph.r, min(photograph.g, photograph.b)));
          color += vec3(0.075, 0.065, 0.13) * cloud * smoothstep(0.02, 0.15, height);
          // Broad moonlit cloud envelopes broken into narrow cirrus streaks.
          // The strength is chapter-local; the race retains its existing sky.
          vec2 weather = direction.xz / max(.24, direction.y + .3);
          weather = mat2(.86, -.5, .5, .86) * weather;
          weather += vec2(time * .001, 0.0);
          float envelope = cloudNoise(weather * vec2(1.5, 2.4));
          float wisps = cloudNoise(weather * vec2(5.0, 18.0)) * .58
                      + cloudNoise(weather * vec2(11.0, 36.0) + 4.2) * .28
                      + cloudNoise(weather * vec2(23.0, 72.0)) * .14;
          float cirrus = smoothstep(.41, .77, envelope * .6 + wisps * .4);
          color += mix(vec3(.14, .105, .19), vec3(.29, .31, .42), height)
            * (cirrus + cloud * .65) * nightClouds * smoothstep(.015, .18, height);
        } else if (!night) {
          float sun = pow(max(dot(direction, sunDirection), 0.0), 350.0);
          color += vec3(1.0, 0.82, 0.53) * sun * 3.5;
        }
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), material);
  sky.name = "Photographic daylight sky";
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

function createStars() {
  const random = seededRandom(913);
  const positions = [];
  const colors = [];
  const color = new THREE.Color();
  for (let i = 0; i < 1000; i++) {
    const azimuth = random() * TAU;
    const elevation = 0.035 + random() * 1.5;
    const radius = 820;
    positions.push(
      Math.cos(azimuth) * Math.cos(elevation) * radius,
      Math.sin(elevation) * radius,
      Math.sin(azimuth) * Math.cos(elevation) * radius,
    );
    color.setHSL(
      0.57 + random() * 0.08,
      0.1 + random() * 0.15,
      0.55 + random() * 0.4,
    );
    colors.push(color.r, color.g, color.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    vertexColors: true,
    size: 1.6,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(geometry, material);
  stars.frustumCulled = false;
  stars.name = "Distant stars";
  return stars;
}

function createLightShafts() {
  const group = new THREE.Group();
  group.name = "Forest light shafts";
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      color: { value: new THREE.Color("#b2dcea") },
      opacity: { value: 0.075 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 color;
      uniform float opacity;
      void main() {
        float across = pow(max(0.0, sin(vUv.x * 3.14159265)), 2.8);
        float length = smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        gl_FragColor = vec4(color, across * length * opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  for (let i = 0; i < 6; i++) {
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(4 + (i % 3) * 1.7, 75),
      material,
    );
    beam.position.set(-28 + i * 11.5, 32, -30 - i * 19);
    beam.rotation.z = -0.34;
    beam.renderOrder = 3;
    group.add(beam);
  }
  return group;
}

function createHaze(texture) {
  const group = new THREE.Group();
  group.name = "Valley haze";
  const material = new THREE.SpriteMaterial({
    map: texture,
    color: "#d9e8e7",
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    fog: false,
  });
  const positions = [
    [-95, 8, -140, 130, 24],
    [60, 7, -200, 150, 28],
    [-55, 10, -270, 190, 36],
    [110, 15, -310, 180, 42],
  ];
  for (const [x, y, z, width, height] of positions) {
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x, y, z);
    sprite.scale.set(width, height, 1);
    group.add(sprite);
  }
  return group;
}

// Match the photographic sun to the direct light by finding its brightest pixel.
function findSunDirection(texture) {
  const { data, width, height } = texture.image;
  const decode =
    texture.type === THREE.HalfFloatType
      ? THREE.DataUtils.fromHalfFloat
      : (value) => value;
  let peak = 0;
  let peakX = width * 0.2;
  let peakY = height * 0.2;
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x += 3) {
      const offset = (y * width + x) * 4;
      const luminance =
        decode(data[offset]) * 0.2126 +
        decode(data[offset + 1]) * 0.7152 +
        decode(data[offset + 2]) * 0.0722;
      if (luminance > peak) {
        peak = luminance;
        peakX = x;
        peakY = y;
      }
    }
  }
  const u = peakX / width;
  const v = texture.flipY ? 1 - peakY / height : peakY / height;
  const azimuth = (u - 0.5) * TAU;
  const elevation = (v - 0.5) * Math.PI;
  const direction = new THREE.Vector3(
    Math.cos(elevation) * Math.cos(azimuth),
    Math.sin(elevation),
    Math.cos(elevation) * Math.sin(azimuth),
  );
  return direction.y > 0.1
    ? direction.normalize()
    : DEFAULT_SUN_DIRECTION.clone();
}

// The photograph's solar disk is ~60,000 in linear luminance while almost all
// sky pixels are below 3. Feeding that disk into diffuse IBL adds an unshadowed
// second sun. Keep the original HDR for the visible sky; give PMREM a temporary
// copy with only extreme highlights bounded, since SunLight supplies the direct
// illumination and specular highlight with proper cast shadows.
function createSkyIllumination(texture) {
  const { data, width, height } = texture.image;
  const pixels = data.slice();
  const halfFloat = texture.type === THREE.HalfFloatType;
  const decode = halfFloat ? THREE.DataUtils.fromHalfFloat : (value) => value;
  const encode = halfFloat ? THREE.DataUtils.toHalfFloat : (value) => value;
  const maxLuminance = 8;
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const r = decode(pixels[offset]);
    const g = decode(pixels[offset + 1]);
    const b = decode(pixels[offset + 2]);
    const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722;
    if (luminance <= maxLuminance) continue;
    const scale = maxLuminance / luminance;
    pixels[offset] = encode(r * scale);
    pixels[offset + 1] = encode(g * scale);
    pixels[offset + 2] = encode(b * scale);
  }
  // Texture.clone() shares its Source; use a new DataTexture so this cannot
  // replace the background photograph's pixel buffer as a side effect.
  const illumination = new THREE.DataTexture(
    pixels, width, height, texture.format, texture.type,
  );
  illumination.mapping = texture.mapping;
  illumination.colorSpace = texture.colorSpace;
  illumination.flipY = texture.flipY;
  illumination.minFilter = illumination.magFilter = THREE.LinearFilter;
  illumination.needsUpdate = true;
  return illumination;
}

/**
 * Shared lighting, photographic sky, and atmospheric layers.
 * Pass a renderer to enable prefiltered HDR illumination. The gradient sky and
 * direct lights remain usable while the local HDR asset is loading.
 */
export function createAtmosphere(scene, renderer = null, options = {}) {
  const sky = createSky();
  const stars = createStars();
  const radialTexture = createRadialTexture();
  const haze = createHaze(radialTexture);
  const shafts = createLightShafts();
  scene.add(sky, stars, haze, shafts);

  const hemisphere = new THREE.HemisphereLight("#c9e3ff", "#36492b", 0.65);
  // r188's native two-cascade light follows the camera frustum. Unlike the old
  // fixed 58 m shadow box, it shades near grass and distant architecture together
  // without modifying any foliage or skinning shaders via onBeforeCompile.
  const sun = new SunLight("#fff1cd", 3.35);
  const bounce = new THREE.DirectionalLight("#abc8ec", 0.18);
  sun.name = "Two-cascade sunlight";
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 0.2;
  sun.shadow.camera.far = 160;
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.000025;
  sun.shadow.radius = 1.5;
  sun.position.copy(DEFAULT_SUN_DIRECTION);
  scene.add(hemisphere, sun, bounce, bounce.target);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(21.5, 48, 32),
    new THREE.MeshBasicMaterial({
      map: createMoonTexture(),
      color: "#fff9e8",
      toneMapped: false,
      fog: false,
    }),
  );
  moon.name = "Moon";
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture,
      color: "#b9c7f4",
      opacity: 0.28,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  moonHalo.scale.set(92, 92, 1);
  scene.add(moon, moonHalo);

  const sunDirection = DEFAULT_SUN_DIRECTION.clone();
  const bounceOffset = new THREE.Vector3(45, 22, -35);
  let currentKey = "meadow";
  let quality = "high";
  let environmentTarget = null;
  let hdrTexture = null;
  let disposed = false;

  function applyPreset() {
    const preset = ATMOSPHERE_PRESETS[currentKey];
    const isNight = Boolean(preset.night);
    const uniforms = sky.material.uniforms;
    uniforms.topColor.value.set(preset.skyTop);
    uniforms.horizonColor.value.set(preset.skyHorizon);
    uniforms.tint.value.set(preset.skyTint);
    uniforms.intensity.value = preset.backgroundIntensity;
    uniforms.night.value = isNight;
    uniforms.nightClouds.value = preset.nightClouds ?? 0;
    uniforms.overcast.value = Boolean(preset.overcast);

    scene.fog = new THREE.FogExp2(preset.fog, preset.fogDensity);
    scene.environmentIntensity = preset.environmentIntensity;
    scene.environment = preset.overcast
      ? null
      : (environmentTarget?.texture ?? null);
    sun.castShadow = !preset.overcast;
    sun.color.set(preset.sun);
    sun.intensity = preset.sunIntensity;
    hemisphere.color.set(
      preset.hemisphereColor ??
        (isNight ? "#9eacd7" : currentKey === "forest" ? "#9dcfd9" : "#c9e3ff"),
    );
    hemisphere.groundColor.set(
      preset.groundColor ?? (isNight ? "#524431" : "#36492b"),
    );
    hemisphere.intensity = preset.hemisphereIntensity;
    bounce.color.set(preset.bounceColor ?? (isNight ? "#f4c488" : "#abc8ec"));
    bounce.intensity =
      preset.bounceIntensity ??
      (isNight ? 0.85 : currentKey === "forest" ? 0.09 : 0.12);

    stars.visible = isNight;
    stars.material.opacity = currentKey === "city" ? .23 : .85;
    moon.visible = moonHalo.visible = isNight;
    shafts.visible = currentKey === "forest" && quality !== "low";
    haze.visible =
      ["meadow", "railway", "highlands", "coast", "homecoming"].includes(
        currentKey,
      ) && quality !== "low";
    haze.children[0].material.color.set(
      currentKey === "homecoming" ? "#64867b" : "#d9e8e7",
    );
    haze.children[0].material.opacity =
      currentKey === "homecoming" ? 0.08 : 0.14;
    moonHalo.material.opacity = currentKey === "homecoming" ? 0.22 : 0.28;
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }

  const ready = new HDRLoader()
    .loadAsync(DAYLIGHT_URL)
    .then((texture) => {
      if (disposed) {
        texture.dispose();
        return false;
      }
      hdrTexture = texture;
      texture.mapping = THREE.EquirectangularReflectionMapping;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearFilter;
      sky.material.uniforms.environment.value = texture;
      sky.material.uniforms.hasEnvironment.value = true;

      const photographicSun = findSunDirection(texture);
      // Rotate the photograph so its sun is off-camera to the upper left, matching
      // the route's warm sidelight and cool foliage shadows in the reference.
      const currentAzimuth = Math.atan2(photographicSun.z, photographicSun.x);
      const wantedAzimuth = Math.atan2(
        DEFAULT_SUN_DIRECTION.z,
        DEFAULT_SUN_DIRECTION.x,
      );
      sky.rotation.y = currentAzimuth - wantedAzimuth;
      sunDirection
        .copy(photographicSun)
        .applyAxisAngle(THREE.Object3D.DEFAULT_UP, sky.rotation.y);
      sky.material.uniforms.sunDirection.value.copy(photographicSun);

      if (renderer) {
        const generator = new THREE.PMREMGenerator(renderer);
        generator.compileEquirectangularShader();
        const illumination = createSkyIllumination(texture);
        environmentTarget = generator.fromEquirectangular(illumination);
        illumination.dispose();
        scene.environment = environmentTarget.texture;
        scene.environmentRotation.y = sky.rotation.y;
        generator.dispose();
      }
      applyPreset();
      return true;
    })
    .catch((error) => {
      // An optional sky failure must not prevent flight. Callers can inspect the
      // ready promise's boolean result before dismissing their loading screen.
      console.warn(
        "Daylight HDR could not be loaded; using the fallback sky.",
        error.message,
      );
      return false;
    });

  function setQuality(level) {
    quality = ["high", "balanced", "low"].includes(level) ? level : "balanced";
    const requestedResolution =
      quality === "high" ? 2048 : 1024;
    const resolution = options.softwareRenderer
      ? Math.min(requestedResolution, 768)
      : requestedResolution;
    // mapSize is per cascade (the atlas is twice as wide). Shorter balanced
    // coverage retains crisp leaf shadows without allocating another large map.
    sun.shadow.camera.far = options.softwareRenderer
      ? 100
      : quality === "high" ? 160 : 110;
    if (sun.shadow.mapSize.x !== resolution) {
      sun.shadow.mapSize.set(resolution, resolution);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    applyPreset();
  }

  function update(time, camera, player) {
    const isNight = Boolean(ATMOSPHERE_PRESETS[currentKey].night);
    sky.material.uniforms.time.value = time;
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    haze.position.z = player.z * 0.35;
    shafts.position.z = player.z;
    if (shafts.visible) {
      shafts.children[0].material.uniforms.opacity.value =
        0.065 + Math.sin(time * 0.2) * 0.009;
    }

    // SunLight.position is a direction, not a world-space location. Its native
    // cascades fit and texel-snap themselves; adding the player's location here
    // would rotate the sun as the rider flies.
    sun.position.copy(sunDirection);
    if (ATMOSPHERE_PRESETS[currentKey].sunDirection)
      sun.position.fromArray(ATMOSPHERE_PRESETS[currentKey].sunDirection).normalize();
    if (isNight) sun.position.set(50, 80, -55).normalize();
    bounceOffset.set(isNight ? -28 : 45, isNight ? 25 : 22, isNight ? 55 : -35);
    bounce.position.copy(player).add(bounceOffset);
    bounce.target.position.copy(player);

    moon.position.set(
      camera.position.x + (currentKey === "city" ? 145 : 120),
      camera.position.y + (currentKey === "city" ? 63 : 12),
      camera.position.z - 290,
    );
    moonHalo.position.copy(moon.position);
  }

  function dispose() {
    disposed = true;
    scene.remove(
      sky,
      stars,
      haze,
      shafts,
      hemisphere,
      sun,
      bounce,
      bounce.target,
      moon,
      moonHalo,
    );
    if (scene.environment === environmentTarget?.texture)
      scene.environment = null;
    const geometries = new Set();
    const materials = new Set();
    for (const object of [sky, stars, haze, shafts, moon, moonHalo]) {
      object.traverse((child) => {
        if (child.geometry) geometries.add(child.geometry);
        if (child.material) materials.add(child.material);
      });
    }
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    moon.material.map.dispose();
    sun.dispose();
    environmentTarget?.dispose();
    hdrTexture?.dispose();
    radialTexture.dispose();
  }

  applyPreset();
  return {
    ready,
    set(key) {
      if (typeof key === "number" && Number.isFinite(key)) {
        currentKey =
          LEGACY_KEYS[
            Math.round(THREE.MathUtils.clamp(key, 0, LEGACY_KEYS.length - 1))
          ];
      } else {
        currentKey = Object.hasOwn(ATMOSPHERE_PRESETS, key) ? key : "meadow";
      }
      applyPreset();
    },
    setQuality,
    update,
    dispose,
  };
}

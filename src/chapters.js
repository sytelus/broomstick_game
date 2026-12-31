import * as THREE from "three";
import { createForest } from "./forest.js";
import { createCloudSea } from "./clouds.js";
import { createWetRoad } from "./wet-road.js";
import { createCityFireworks } from "./city-fireworks.js";
import {
  assetTexture,
  instanceField,
  addVegetationWind,
} from "./vegetation.js";

// All scenery is generated here. Repeated architecture, foliage and details share
// instanced draw calls, so each chapter can afford a dense, continuous horizon.
const V = new THREE.Vector3();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const M = new THREE.Matrix4();
const S = new THREE.Vector3();
const geos = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(1, 10, 7),
  ico: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 1, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  taper: new THREE.CylinderGeometry(0.65, 1, 1, 9),
  wheel: new THREE.CylinderGeometry(1, 1, 1, 16),
};
function rand(seed) {
  let n = seed;
  return () => {
    n = (n * 1664525 + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
function obstacleBox(id, x, y, z, width, height, depth, kind = "architecture") {
  return {
    id,
    kind,
    min: { x: x - width / 2, y: y - height / 2, z: z - depth / 2 },
    max: { x: x + width / 2, y: y + height / 2, z: z + depth / 2 },
  };
}
function orientedObstacle(id, x, y, z, width, height, depth, yaw, kind) {
  const cosine = Math.abs(Math.cos(yaw)),
    sine = Math.abs(Math.sin(yaw));
  return obstacleBox(
    id,
    x,
    y,
    z,
    width * cosine + depth * sine,
    height,
    depth * cosine + width * sine,
    kind,
  );
}
function moveObstacle(bounds, x, y, z, halfWidth, halfHeight, halfDepth) {
  bounds.min.x = x - halfWidth;
  bounds.max.x = x + halfWidth;
  bounds.min.y = y - halfHeight;
  bounds.max.y = y + halfHeight;
  bounds.min.z = z - halfDepth;
  bounds.max.z = z + halfDepth;
}

function mat(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
}
function batcher(group) {
  const batches = new Map();
  function add(
    geo,
    material,
    x,
    y,
    z,
    sx = 1,
    sy = 1,
    sz = 1,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const geometry = typeof geo === "string" ? geos[geo] : geo;
    const key = `${geometry.uuid}/${material.uuid}`;
    if (!batches.has(key))
      batches.set(key, { geometry, material, transforms: [] });
    M.compose(
      V.set(x, y, z),
      Q.setFromEuler(E.set(rx, ry, rz)),
      S.set(sx, sy, sz),
    );
    batches.get(key).transforms.push(M.clone());
  }
  return {
    add,
    finish() {
      for (const { geometry, material, transforms } of batches.values()) {
        const mesh = new THREE.InstancedMesh(
          geometry,
          material,
          transforms.length,
        );
        transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
      batches.clear();
    },
  };
}
function terrain(group, base, color, seed, amplitude = 7, clearLane = false) {
  const r = rand(seed);
  const geo = new THREE.PlaneGeometry(420, 550, 70, 90);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const c = new THREE.Color(color);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i) - 60;
    const lane = clearLane ? Math.min(1, Math.abs(x) / 25) : 1;
    const h =
      base +
      lane *
        amplitude *
        (0.5 * Math.sin(x * 0.035 + Math.cos(z * 0.025)) +
          0.3 * Math.cos(z * 0.052) +
          0.2 * Math.sin(x * 0.12 + z * 0.03));
    pos.setXYZ(i, x, h, z);
    const shade = 0.78 + r() * 0.26;
    colors.push(c.r * shade, c.g * shade, c.b * shade);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat(0xffffff, { vertexColors: true }));
  mesh.receiveShadow = true;
  group.add(mesh);
}
// Structural members use their actual endpoints, so bracing reads correctly at
// grazing angles instead of relying on overlapping primitive silhouettes.
function beam(batch, material, from, to, width, depth = width) {
  const a = new THREE.Vector3(...from);
  const direction = new THREE.Vector3(...to).sub(a);
  const center = a.addScaledVector(direction, 0.5);
  const rotation = new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.clone().normalize(),
    ),
  );
  batch.add(
    "box",
    material,
    center.x,
    center.y,
    center.z,
    width,
    direction.length(),
    depth,
    rotation.x,
    rotation.y,
    rotation.z,
  );
}

function surfaceMaterial(color, kind, repeat = [1, 1], options = {}) {
  return mat(color, {
    map: assetTexture(`/assets/${kind}-color.jpg`, repeat),
    normalMap: assetTexture(`/assets/${kind}-normal.jpg`, repeat, false),
    normalScale: new THREE.Vector2(0.55, 0.55),
    ...options,
  });
}

// A closed, pointed hull with tumblehome and a rounded keel. Shared by the
// yachts and the larger ships; the deck is deliberately wider than the keel.
function hullGeometry(width, length, depth) {
  const positions = [],
    indices = [],
    uvs = [];
  const sections = 24,
    sides = 14;
  for (let section = 0; section <= sections; section++) {
    const t = section / sections;
    const z = (t - 0.5) * length;
    const envelope = Math.pow(Math.sin(Math.PI * t), 0.38);
    for (let side = 0; side <= sides; side++) {
      const angle = (side / sides) * Math.PI;
      positions.push(
        Math.cos(angle) * width * 0.5 * envelope,
        -Math.sin(angle) * depth + 0.15 * Math.pow(Math.abs(t - 0.5) * 2, 4),
        z,
      );
      uvs.push(t * 4, side / sides);
      if (section < sections && side < sides) {
        const i = section * (sides + 1) + side;
        indices.push(
          i,
          i + sides + 1,
          i + 1,
          i + 1,
          i + sides + 1,
          i + sides + 2,
        );
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Soft noise-edged sprites are used only for steam and haze, never as opaque
// geometry. View-space expansion keeps them round as the rider banks.
function puffField(count, color = "#f5f0e8", opacity = 0.5) {
  const size = 96,
    pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / (size - 1) - 0.5) * 2;
      const v = (y / (size - 1) - 0.5) * 2;
      const distortion =
        0.07 * Math.sin(u * 16 + Math.sin(v * 7)) * Math.cos(v * 13) +
        0.05 * Math.sin(u * 29 - v * 19);
      const alpha = Math.pow(
        Math.max(0, 1 - Math.hypot(u, v) + distortion),
        1.6,
      );
      const offset = (y * size + x) * 4;
      pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = 255;
      pixels[offset + 3] = Math.min(255, alpha * 370);
    }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.needsUpdate = true;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: texture },
      tint: { value: new THREE.Color(color) },
      opacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; varying float vOpacity;
      void main() {
        vUv = uv;
        vOpacity = length(instanceMatrix[2].xyz);
        vec4 center = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
        vec2 scale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        center.xy += position.xy * scale;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform float opacity; varying vec2 vUv; varying float vOpacity;
      void main() {
        float alpha = texture2D(map, vUv).a * opacity * vOpacity;
        if (alpha < .006) discard;
        gl_FragColor = vec4(tint * (.85 + vUv.y * .15), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    material,
    count,
  );
  mesh.frustumCulled = false;
  return mesh;
}

let oceanNormalTexture;
function getOceanNormals() {
  if (oceanNormalTexture) return oceanNormalTexture;
  const size = 256,
    random = rand(9187),
    waves = [];
  // A seeded directional wave spectrum is baked once and mipmapped. Unlike a
  // few harmonic screen-space sines, its distant normals cannot form a grid.
  for (let wave = 0; wave < 42; wave++) {
    const frequency = 2 + Math.floor(random() * 30);
    const kx = Math.round((random() - 0.5) * frequency * 0.85);
    const kz = frequency;
    const amplitude = 1 / Math.pow(frequency, 1.25);
    waves.push({ kx, kz, amplitude, phase: random() * Math.PI * 2 });
  }
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      let dx = 0,
        dz = 0,
        height = 0;
      for (const wave of waves) {
        const phase = (wave.kx * u + wave.kz * v) * Math.PI * 2 + wave.phase;
        const slope = Math.cos(phase) * wave.amplitude;
        dx += slope * wave.kx;
        dz += slope * wave.kz;
        height += Math.sin(phase) * wave.amplitude;
      }
      const normal = new THREE.Vector3(-dx * 0.16, 1, -dz * 0.16).normalize();
      const offset = (y * size + x) * 4;
      pixels[offset] = Math.round((normal.x * 0.5 + 0.5) * 255);
      pixels[offset + 1] = Math.round((normal.z * 0.5 + 0.5) * 255);
      pixels[offset + 2] = Math.round(
        THREE.MathUtils.clamp(0.5 + height * 0.22, 0, 1) * 255,
      );
      pixels[offset + 3] = 255;
    }
  oceanNormalTexture = new THREE.DataTexture(pixels, size, size);
  oceanNormalTexture.wrapS = oceanNormalTexture.wrapT = THREE.RepeatWrapping;
  oceanNormalTexture.magFilter = THREE.LinearFilter;
  oceanNormalTexture.minFilter = THREE.LinearMipmapLinearFilter;
  oceanNormalTexture.generateMipmaps = true;
  oceanNormalTexture.anisotropy = 8;
  oceanNormalTexture.needsUpdate = true;
  return oceanNormalTexture;
}

function sea(group, y, dark = false, width = 1600, length = 1800) {
  const geometry = new THREE.PlaneGeometry(width, length, 150, 180);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: dark ? 1 : 0 },
      normalField: { value: getOceanNormals() },
      deep: { value: new THREE.Color(dark ? "#08152b" : "#125776") },
      shallow: { value: new THREE.Color(dark ? "#37445e" : "#4c91ac") },
      sky: { value: new THREE.Color(dark ? "#7787ae" : "#c8dde5") },
    },
    vertexShader: `varying vec3 world; uniform float uTime;
      void main() {
        vec3 p = position;
        p.y += sin(p.x * .032 + p.z * .019 + uTime * .6) * .16
          + sin(p.z * .048 - p.x * .027 + uTime * .8) * .11;
        world = (modelMatrix * vec4(p,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `varying vec3 world;
      uniform sampler2D normalField;
      uniform float uTime; uniform float uNight;
      uniform vec3 deep; uniform vec3 shallow; uniform vec3 sky;
      void main() {
        vec2 wind = vec2(uTime * .0024, uTime * -.004);
        vec2 p = world.xz;
        vec4 broad = texture2D(normalField, p * .006 + wind * .55);
        vec2 warped = p + (broad.rg - .5) * 3.5;
        vec4 medium = texture2D(normalField, warped * .019 + wind);
        mat2 rotation = mat2(.91,-.415,.415,.91);
        vec4 fine = texture2D(normalField, rotation * warped * .061 - wind * 1.4);
        float distanceToEye = distance(cameraPosition,world);
        float detail = 1. - smoothstep(70.,270.,distanceToEye) * .75;
        vec2 slope = (broad.rg * 2. - 1.) * .22 + (medium.rg * 2. - 1.) * .24
          + (fine.rg * 2. - 1.) * .12 * detail;
        vec3 n = normalize(vec3(slope.x,1.,slope.y));
        vec3 eye = normalize(cameraPosition-world);
        float grazing = 1. - max(0.,dot(eye,n));
        float fresnel = .035 + .64 * pow(grazing,4.5);
        vec3 reflected = reflect(-eye,n);
        float cloud = texture2D(normalField, reflected.xz * .22 + vec2(.37,.61)).b;
        vec3 reflection = mix(shallow,sky,clamp(.36 + grazing * .38 + cloud * .18,0.,1.));
        vec3 color = mix(deep * (.94 + broad.b * .13), reflection, fresnel);
        vec3 sun = normalize(vec3(-.45,.7,-.35));
        float glitter = pow(max(0.,dot(reflect(-sun,n),eye)),190.);
        color += vec3(1.,.9,.74) * glitter * mix(1.8,.18,uNight);
        float moon = pow(max(0.,dot(reflect(normalize(vec3(.5,-.65,-.5)),n),eye)),95.);
        color += vec3(.61,.72,1.) * moon * uNight * .75;
        float whitecap = smoothstep(.69,.81,medium.b) * smoothstep(.54,.7,fine.b) * detail;
        color = mix(color, vec3(.61,.73,.77), whitecap * .07 * (1.-uNight));
        float shoreX = -67. + sin(world.z * .028) * 9. + cos(world.z * .075) * 2.;
        float shore = exp(-pow((world.x-shoreX-1.) * .6,2.));
        float foam = shore * smoothstep(.35,.65,medium.b+fine.b*.22) * (1.-uNight);
        color = mix(color, vec3(.7,.78,.78),foam*.48);
        float harbor = exp(-abs(world.x-51.)*.045) * uNight;
        float lamps = smoothstep(.52,.68,medium.b) * smoothstep(.44,.63,fine.b);
        color += vec3(.8,.48,.17) * harbor * lamps * .07;
        color = mix(color, shallow, smoothstep(430.,1100.,distanceToEye)*.43);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, y, -65);
  mesh.name = dark
    ? "Moon and harbor reflections"
    : "Wind-driven ocean surface";
  group.add(mesh);
  return (time) => {
    material.uniforms.uTime.value = time;
  };
}

function railway() {
  const group = new THREE.Group();
  group.name = "Steel trestle across the forest valley";
  const obstacles = [
    obstacleBox("railway-deck", 7, 18.1, -80, 14.6, 4.1, 460, "bridge"),
  ];
  const trainBounds = obstacleBox(
    "steam-train",
    8,
    23.5,
    120,
    4.4,
    6.2,
    69,
    "train",
  );
  trainBounds.dynamic = true;
  obstacles.push(trainBounds);
  const b = batcher(group),
    random = rand(101);
  const iron = mat("#293333", { metalness: 0.72, roughness: 0.62 });
  const edge = mat("#55605a", { metalness: 0.65, roughness: 0.48 });
  const rust = mat("#625044", { metalness: 0.45, roughness: 0.85 });
  const timber = surfaceMaterial("#7c7360", "bark", [1, 3]);
  const rail = mat("#a4a69b", { metalness: 0.85, roughness: 0.3 });
  terrain(group, -64, "#ffffff", 14, 23);
  const valley = group.children.at(-1);
  valley.material = surfaceMaterial("#637250", "ground", [42, 55], {
    vertexColors: true,
  });

  // Several continuous ridgelines close the valley. Their palette includes
  // distance haze explicitly, so exponential scene fog cannot erase the horizon.
  const basin = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000),
    mat("#78958c", { roughness: 1, fog: false }),
  );
  basin.rotation.x = -Math.PI / 2;
  basin.position.set(0, -88, -90);
  group.add(basin);
  const ridgeColors = ["#496959", "#617f75", "#82999c"];
  for (let layer = 0; layer < 3; layer++) {
    const vertices = [],
      indices = [],
      colors = [],
      uvs = [];
    const angularSteps = 384,
      radialSteps = 60;
    const innerRadius = 180 + layer * 210,
      width = 320;
    const tint = new THREE.Color(ridgeColors[layer]);
    for (let row = 0; row <= radialSteps; row++) {
      const t = row / radialSteps,
        radius = innerRadius + t * width;
      const crossSection = Math.pow(Math.sin(t * Math.PI), 1.25);
      for (let column = 0; column <= angularSteps; column++) {
        const angle = (column / angularSteps) * Math.PI * 2;
        const ridge =
          75 +
          layer * 42 +
          Math.sin(angle * 3 + layer) * 27 +
          Math.cos(angle * 7 - layer * 0.7) * 19 +
          Math.sin(angle * 13 + 0.8) * 9;
        const rugged =
          Math.sin(angle * 31 + t * 8) * 3 +
          Math.cos(angle * 57 - t * 13) * 1.7;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius - 90;
        const outcrops =
          Math.sin(x * 0.091 + Math.cos(z * 0.056) * 2) *
            Math.cos(z * 0.076 - x * 0.035) *
            4 +
          Math.sin(x * 0.23 + z * 0.15) * Math.cos(z * 0.19) * 1.25;
        const y = -78 + crossSection * (ridge + rugged + outcrops);
        vertices.push(x, y, z);
        uvs.push((column / angularSteps) * 38, t * 9);
        const fleck =
          Math.sin(x * 0.31 + Math.sin(z * 0.21)) *
          Math.cos(z * 0.27 - x * 0.14);
        const shade =
          0.73 +
          crossSection * 0.16 +
          Math.sin(angle * 5 + t * 9) * 0.05 +
          fleck * 0.11;
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
        if (row < radialSteps && column < angularSteps) {
          const index = row * (angularSteps + 1) + column;
          indices.push(
            index,
            index + 1,
            index + angularSteps + 1,
            index + 1,
            index + angularSteps + 2,
            index + angularSteps + 1,
          );
        }
      }
    }
    const ridgeGeometry = new THREE.BufferGeometry();
    ridgeGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3),
    );
    ridgeGeometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(colors, 3),
    );
    ridgeGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    ridgeGeometry.setIndex(indices);
    ridgeGeometry.computeVertexNormals();
    const ridgeMaterial = mat("#ffffff", {
      map: assetTexture("/assets/ground-color.jpg"),
      normalMap: assetTexture("/assets/ground-normal.jpg", [1, 1], false),
      normalScale: new THREE.Vector2(0.8, 0.8),
      vertexColors: true,
      roughness: 1,
      fog: false,
      side: THREE.DoubleSide,
      envMapIntensity: 0.12,
      emissive: new THREE.Color(["#233c32", "#38544d", "#597079"][layer]),
      emissiveIntensity: 0.22 + layer * 0.08,
    });
    const ridgeMesh = new THREE.Mesh(ridgeGeometry, ridgeMaterial);
    ridgeMesh.name = `Forested valley ridge ${layer + 1}`;
    group.add(ridgeMesh);
  }

  // Tall tapered trestle towers, transverse X bracing, and riveted plate girders.
  // The rider runs beside the steelwork, with a deep forest floor visible below.
  for (let bay = 0; bay < 19; bay++) {
    const z = 145 - bay * 24;
    for (const side of [-1, 1]) {
      const x = 8 + side * 5.8;
      b.add("box", iron, x, 17.8, z - 12, 0.46, 3.4, 24);
      for (const y of [16.1, 19.5])
        b.add("box", edge, x, y, z - 12, 0.85, 0.2, 24);
      for (let rib = 0; rib < 6; rib++) {
        const zz = z - rib * 4;
        b.add("box", edge, x + side * 0.24, 17.8, zz, 0.15, 3.4, 0.24);
        for (const yy of [16.5, 17.4, 18.4, 19.1])
          b.add("ball", rail, x + side * 0.35, yy, zz, 0.07, 0.07, 0.07);
      }
      beam(b, iron, [x, 16, z], [8 + side * 10, -65, z + 2], 0.9, 1.05);
      for (let level = 0; level < 5; level++) {
        const top = 15 - level * 16;
        const xTop = x + side * level * 0.8;
        const xBottom = xTop + side * 0.8;
        beam(b, edge, [xTop, top, z], [xTop, top, z - 24], 0.35);
        beam(b, iron, [xTop, top, z], [xBottom, top - 16, z - 24], 0.3, 0.42);
        beam(b, iron, [xTop, top, z - 24], [xBottom, top - 16, z], 0.3, 0.42);
      }
    }
    for (let level = 0; level < 5; level++) {
      const y = 15 - level * 16,
        spread = 5.8 + level * 0.8;
      beam(b, iron, [8 - spread, y, z], [8 + spread, y, z], 0.5);
      beam(b, edge, [8 - spread, y, z], [8 + spread + 0.8, y - 16, z], 0.3);
      beam(b, edge, [8 + spread, y, z], [8 - spread - 0.8, y - 16, z], 0.3);
    }
    b.add("box", timber, 1.1, 19.7, z - 12, 2.5, 0.22, 24);
    for (const x of [-0.12, 14.1]) {
      b.add("box", iron, x, 21.0, z - 12, 0.09, 0.09, 24);
      for (let post = 0; post < 6; post++)
        b.add("box", iron, x, 20.4, z - post * 4, 0.08, 1.35, 0.08);
    }
  }
  for (let z = -310; z < 150; z += 0.95) {
    b.add("box", timber, 8, 19.65, z, 8.8, 0.25, 0.28);
    for (const x of [6.6, 9.4])
      b.add("box", rust, x, 19.84, z, 0.4, 0.06, 0.38);
  }
  for (const x of [6.6, 9.4]) {
    b.add("box", iron, x, 19.95, -80, 0.15, 0.22, 460);
    b.add("box", rail, x, 20.08, -80, 0.24, 0.07, 460);
  }
  b.finish();

  // Branch cards preserve a fine, irregular forest silhouette from above.
  const needles = mat("#b0c7a1", {
    map: assetTexture("/assets/leafy-branch.png"),
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 1,
    envMapIntensity: 0.3,
  });
  const foliage = [],
    trunks = [];
  const wind = { value: 0 };
  addVegetationWind(needles, wind, 0.04);
  for (let tree = 0; tree < 1700; tree++) {
    const x = (random() - 0.5) * 390,
      z = random() * 580 - 350;
    const y =
      -64 +
      23 *
        (0.5 * Math.sin(x * 0.035 + Math.cos(z * 0.025)) +
          0.3 * Math.cos(z * 0.052) +
          0.2 * Math.sin(x * 0.12 + z * 0.03));
    const height = 10 + random() * 22;
    trunks.push({
      x,
      y: y + height * 0.43,
      z,
      sx: height * 0.022,
      sy: height * 0.86,
      sz: height * 0.022,
    });
    for (let tier = 0; tier < 11; tier++) {
      const fraction = tier / 11,
        radius = height * (0.23 - fraction * 0.19);
      for (let branch = 0; branch < 6; branch++) {
        const angle = (branch * Math.PI) / 3 + tier * 1.7 + tree;
        foliage.push({
          x: x + Math.cos(angle) * radius * 0.32,
          y: y + height * (0.2 + fraction * 0.78),
          z: z + Math.sin(angle) * radius * 0.32,
          sx: radius * 1.8,
          sy: height * 0.13,
          sz: 1,
          rx: -0.35 + random() * 0.6,
          ry: angle,
          rz: (random() - 0.5) * 0.35,
          color: new THREE.Color().setHSL(
            0.25 + random() * 0.05,
            0.12,
            0.44 + fraction * 0.34 + random() * 0.15,
          ),
        });
      }
    }
  }
  instanceField(
    group,
    new THREE.CylinderGeometry(0.4, 1, 1, 7),
    timber,
    trunks,
    { cellLength: 140, name: "Valley trunks" },
  );
  instanceField(group, new THREE.PlaneGeometry(1, 1), needles, foliage, {
    cellLength: 110,
    name: "Dense valley branches",
  });

  const train = new THREE.Group();
  train.name = "Working steam locomotive and carriages";
  group.add(train);
  const t = batcher(train);
  const black = mat("#171e20", { metalness: 0.65, roughness: 0.38 });
  const darkGreen = mat("#30443b", { metalness: 0.45, roughness: 0.45 });
  const red = mat("#752c24", { metalness: 0.35 });
  const brass = mat("#c3a361", { metalness: 0.82, roughness: 0.3 });
  const glass = mat("#5c8586", { metalness: 0.35, roughness: 0.16 });
  const cream = mat("#c5c1a7");
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 28);
  const wheelGeometry = new THREE.TorusGeometry(0.86, 0.13, 8, 24);
  t.add("box", red, 0, 0.65, -0.3, 3.7, 0.5, 13.4);
  t.add(cylinder, black, 0, 2.15, -2.4, 1.5, 7.8, 1.5, Math.PI / 2);
  t.add(cylinder, iron, 0, 2.15, -6.35, 1.56, 0.18, 1.56, Math.PI / 2);
  t.add(cylinder, brass, 0, 2.5, -6.5, 0.32, 0.16, 0.32, Math.PI / 2);
  for (let ring = 0; ring < 5; ring++)
    t.add(
      new THREE.TorusGeometry(1.52, 0.045, 6, 28),
      brass,
      0,
      2.15,
      -5.6 + ring * 1.5,
    );
  t.add(cylinder, black, 0, 4.4, -4.7, 0.44, 2.15, 0.44);
  t.add(cylinder, iron, 0, 5.48, -4.7, 0.65, 0.25, 0.65);
  for (const z of [-1.8, 0])
    t.add(
      new THREE.SphereGeometry(1, 16, 10),
      brass,
      0,
      3.5,
      z,
      0.48,
      0.64,
      0.48,
    );
  t.add("box", darkGreen, 0, 2.75, 3.6, 3.9, 3.65, 4.2);
  const cabRoof = new THREE.CylinderGeometry(
    2.25,
    2.25,
    4.65,
    20,
    1,
    true,
    0,
    Math.PI,
  );
  t.add(cabRoof, black, 0, 4.4, 3.6, 1, 1, 0.27, Math.PI / 2, 0, Math.PI / 2);
  for (const x of [-1.98, 1.98]) {
    for (const z of [2.7, 4.3]) {
      t.add("box", brass, x, 3.3, z, 0.08, 1.45, 1.35);
      t.add("box", glass, x * 1.015, 3.3, z, 0.09, 1.2, 1.12);
    }
    t.add("box", brass, x, 1.65, -1, 0.055, 0.055, 9.9);
    t.add("box", iron, x, 0.8, 4.3, 0.8, 0.12, 1.4);
    for (const y of [0.3, 0.65, 1])
      t.add("box", iron, x * 1.08, y, 4.3, 0.55, 0.1, 0.7);
  }
  for (const z of [-4.5, -2, 0.5, 3.5])
    for (const x of [-1.8, 1.8]) {
      t.add(wheelGeometry, black, x, 0.65, z, 1, 1, 1, 0, Math.PI / 2);
      t.add(cylinder, red, x, 0.65, z, 0.19, 0.45, 0.19, 0, 0, Math.PI / 2);
      for (let spoke = 0; spoke < 10; spoke++) {
        const a = (spoke * Math.PI) / 5;
        beam(
          t,
          iron,
          [x, 0.65, z],
          [x, 0.65 + Math.sin(a) * 0.75, z + Math.cos(a) * 0.75],
          0.085,
        );
      }
    }
  for (let car = 0; car < 5; car++) {
    const z = 11 + car * 10.8;
    t.add("box", black, 0, 0.6, z, 3.7, 0.45, 10);
    t.add("box", darkGreen, 0, 2.4, z, 3.6, 3.5, 9.8);
    t.add("box", cream, 0, 3.15, z, 3.64, 1.7, 9.8);
    t.add("box", black, 0, 4.22, z, 4, 0.36, 10.2);
    for (let window = -3.7; window <= 3.7; window += 1.48)
      for (const x of [-1.84, 1.84]) {
        t.add("box", iron, x, 3.2, z + window, 0.06, 1.42, 1.25);
        t.add("box", glass, x * 1.01, 3.2, z + window, 0.06, 1.18, 1.02);
        t.add("box", cream, x * 1.02, 3.17, z + window, 0.06, 0.055, 1.03);
      }
    for (const offset of [-3.3, 3.3]) {
      t.add("box", iron, 0, 0.35, z + offset, 3.3, 0.5, 2.2);
      for (const x of [-1.7, 1.7])
        for (const axle of [-0.6, 0.6])
          t.add(
            cylinder,
            black,
            x,
            0.35,
            z + offset + axle,
            0.58,
            0.3,
            0.58,
            0,
            0,
            Math.PI / 2,
          );
    }
  }
  t.finish();
  train.position.set(8, 20.65, 93);
  const rods = new THREE.Group();
  const rodBatch = batcher(rods);
  for (const x of [-2.03, 2.03])
    rodBatch.add("box", rail, x, 0.65, -2, 0.12, 0.16, 6.9);
  rodBatch.finish();
  train.add(rods);
  const smoke = puffField(24, "#dddeda", 0.23);
  group.add(smoke);
  const valleyMist = puffField(26, "#b9d3d4", 0.22);
  for (let i = 0; i < 26; i++) {
    M.compose(
      V.set((random() - 0.5) * 260, -37 + random() * 10, 130 - random() * 490),
      Q.identity(),
      S.set(35 + random() * 35, 12 + random() * 15, 1),
    );
    valleyMist.setMatrixAt(i, M);
  }
  group.add(valleyMist);
  let chapterEpoch = null;
  let trainOriginZ = 93;
  let previousPlayerZ = null;
  return {
    group,
    colliders: [],
    getObstacles: () => obstacles,
    groundHeight(x, z) {
      if (x > -0.25 && x < 14.3 && z > -310 && z < 150) return 20.1;
      return (
        -64 +
        23 *
          (0.5 * Math.sin(x * 0.035 + Math.cos(z * 0.025)) +
            0.3 * Math.cos(z * 0.052) +
            0.2 * Math.sin(x * 0.12 + z * 0.03))
      );
    },
    update(time, dt, player) {
      wind.value = time;
      const playerZ = Number.isFinite(player?.z) ? player.z : 85;
      const restarted =
        previousPlayerZ !== null && playerZ - previousPlayerZ > 30;
      if (chapterEpoch === null || time < chapterEpoch || restarted) {
        chapterEpoch = time;
        trainOriginZ = playerZ + 8;
      }
      previousPlayerZ = playerZ;
      const chapterTime = Math.max(0, time - chapterEpoch);
      train.position.z = trainOriginZ - chapterTime * 9.2;
      moveObstacle(
        trainBounds,
        8,
        23.5,
        train.position.z + 27.5,
        2.2,
        3.1,
        34.5,
      );
      rods.position.y = Math.sin(time * 3.6) * 0.23;
      rods.position.z = Math.cos(time * 3.6) * 0.23;
      for (let i = 0; i < 24; i++) {
        const age = (chapterTime * 0.85 + (i / 24) * 6) % 6;
        const size = 1.05 + age * 0.72;
        M.compose(
          V.set(
            8 + Math.sin(age * 0.7) * age * 0.22,
            26 + age * 1.3,
            train.position.z - 4.7 + age * 3.2,
          ),
          Q.identity(),
          S.set(size, size * 0.85, 1 - age / 7),
        );
        smoke.setMatrixAt(i, M);
      }
      smoke.instanceMatrix.needsUpdate = true;
    },
  };
}

function makeSailboat(b, x, z, size, yaw, materials, y = 0.55) {
  const boat = new THREE.Group(),
    local = batcher(boat);
  const { hull, white, wood, sail } = materials;
  local.add(hullGeometry(1.12, 3.8, 0.6), hull, 0, 0.35, 0);
  local.add("box", wood, 0, 0.35, 0.1, 0.77, 0.08, 2.55);
  local.add("box", white, 0, 0.55, 0.45, 0.65, 0.36, 1.05);
  const mast = new THREE.CylinderGeometry(0.028, 0.035, 4.65, 12);
  local.add(mast, wood, 0, 2.58, 0);
  beam(local, wood, [0, 0.7, 0], [0, 0.7, 1.65], 0.045);
  function sailPanel(height, length, offset) {
    const positions = [],
      uvs = [],
      indices = [],
      rows = 14,
      columns = 10;
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      for (let col = 0; col <= columns; col++) {
        const u = col / columns;
        positions.push(
          Math.sin(u * Math.PI) * Math.sin(t * Math.PI) * 0.24,
          0.75 + t * height,
          offset + u * length * (1 - t),
        );
        uvs.push(u, t);
        if (row < rows && col < columns) {
          const i = row * (columns + 1) + col;
          indices.push(
            i,
            i + 1,
            i + columns + 1,
            i + 1,
            i + columns + 2,
            i + columns + 1,
          );
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    local.add(geometry, sail, 0.025, 0, 0);
    for (let seam = 1; seam < 6; seam++) {
      const t = seam / 6;
      beam(
        local,
        white,
        [0.03, 0.75 + t * height, offset],
        [0.03, 0.75 + t * height, offset + length * (1 - t)],
        0.008,
      );
    }
  }
  sailPanel(3.8, 1.7, 0);
  sailPanel(3.45, -1.7, -0.08);
  for (const side of [-1, 1]) {
    beam(local, wood, [0, 4.7, 0], [side * 0.45, 0.45, 0.65], 0.012);
    for (let post = 0; post < 5; post++)
      local.add(
        "cyl",
        white,
        side * 0.44,
        0.59,
        -0.9 + post * 0.45,
        0.013,
        0.4,
        0.013,
      );
    beam(
      local,
      white,
      [side * 0.44, 0.8, -0.9],
      [side * 0.44, 0.8, 0.9],
      0.014,
    );
  }
  beam(local, wood, [0, 4.7, 0], [0, 0.4, -1.7], 0.012);
  local.finish();
  boat.scale.setScalar(size);
  boat.position.set(x, y, z);
  boat.rotation.y = yaw;
  return boat;
}

function ocean() {
  const group = new THREE.Group();
  group.name = "Stratified coast and ocean liners";
  const obstacles = [];
  const b = batcher(group),
    random = rand(313),
    updateWater = sea(group, 0);
  const chalk = surfaceMaterial("#b7b3a3", "ground", [14, 9], {
    vertexColors: true,
    roughness: 0.95,
  });
  const green = surfaceMaterial("#78905a", "ground", [12, 30]);
  const white = mat("#f2eee2", { roughness: 0.48 });
  const navy = mat("#253e4b", { metalness: 0.5, roughness: 0.4 });
  const red = mat("#9e4636", { metalness: 0.3 });
  const glass = mat("#304e5d", { metalness: 0.45, roughness: 0.18 });
  const wood = surfaceMaterial("#b49d79", "bark", [1, 4]);

  function cliffHeight(z) {
    return 37 + Math.sin(z * 0.019) * 15 + Math.sin(z * 0.058) * 7;
  }
  function cliffEdge(z, y) {
    return (
      -67 +
      Math.sin(z * 0.028) * 9 +
      Math.cos(z * 0.075) * 2 +
      Math.sin(y * 1.4) * 0.65 +
      Math.sin(y * 0.38 + z * 0.02) * 1.1 +
      Math.sin(z * 0.32 + y) * 0.5
    );
  }
  // A shared rim joins the plateau to the stratified rock face exactly.
  const cliff = new THREE.PlaneGeometry(1, 1, 180, 42),
    cliffColors = [];
  for (let vertex = 0; vertex < cliff.attributes.position.count; vertex++) {
    const u = cliff.attributes.uv.getX(vertex),
      v = cliff.attributes.uv.getY(vertex);
    const z = 155 - u * 510,
      y = -4 + v * (cliffHeight(z) + 4);
    cliff.attributes.position.setXYZ(vertex, cliffEdge(z, y), y, z);
    const shade = 0.76 + Math.sin(y * 0.95) * 0.08 + v * 0.13 + random() * 0.05;
    cliffColors.push(shade, shade * 0.99, shade * 0.96);
  }
  cliff.setAttribute("color", new THREE.Float32BufferAttribute(cliffColors, 3));
  cliff.computeVertexNormals();
  chalk.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      float rockDetail=dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722));
      diffuseColor.rgb=vec3(.42,.43,.40)*(.68+rockDetail*1.45);
    `,
    );
  };
  chalk.customProgramCacheKey = () => "coast-chalk-relief";
  const cliffMesh = new THREE.Mesh(cliff, chalk);
  cliffMesh.receiveShadow = true;
  cliffMesh.material.side = THREE.DoubleSide;
  group.add(cliffMesh);
  const plateau = new THREE.PlaneGeometry(170, 510, 30, 180);
  plateau.rotateX(-Math.PI / 2);
  for (let vertex = 0; vertex < plateau.attributes.position.count; vertex++) {
    const inland = 85 - plateau.attributes.position.getX(vertex);
    const z = plateau.attributes.position.getZ(vertex) - 100;
    const rim = cliffHeight(z);
    const x = cliffEdge(z, rim) - inland;
    const y =
      rim +
      Math.sin(inland * 0.027) * 5 +
      Math.sin(z * 0.08 + inland * 0.04) * Math.min(1, inland * 0.03) * 1.3;
    plateau.attributes.position.setXYZ(vertex, x, y, z);
  }
  plateau.computeVertexNormals();
  green.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      float turfDetail=dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722));
      diffuseColor.rgb=vec3(.105,.18,.048)*(.65+turfDetail*2.);
    `,
    );
  };
  green.customProgramCacheKey = () => "coast-turf-relief";
  group.add(new THREE.Mesh(plateau, green));
  function plateauHeight(x, z) {
    const rim = cliffHeight(z),
      inland = Math.max(0, cliffEdge(z, rim) - x);
    return (
      rim +
      Math.sin(inland * 0.027) * 5 +
      Math.sin(z * 0.08 + inland * 0.04) * Math.min(1, inland * 0.03) * 1.3
    );
  }
  const smoothCylinder = new THREE.CylinderGeometry(1, 1, 1, 28);
  const lighthouseBase = plateauHeight(-74, -153);
  b.add(smoothCylinder, white, -74, lighthouseBase + 12.5, -153, 3.2, 25, 3.2);
  b.add(smoothCylinder, red, -74, lighthouseBase + 12.5, -153, 3.25, 4.2, 3.25);
  b.add(smoothCylinder, navy, -74, lighthouseBase + 25.5, -153, 4.3, 0.45, 4.3);
  b.add(smoothCylinder, glass, -74, lighthouseBase + 27.5, -153, 2.8, 3.6, 2.8);
  b.add(
    new THREE.ConeGeometry(1, 1, 28),
    navy,
    -74,
    lighthouseBase + 30.5,
    -153,
    3.9,
    2.5,
    3.9,
  );
  for (let post = 0; post < 16; post++) {
    const angle = (post * Math.PI) / 8;
    b.add(
      "cyl",
      navy,
      -74 + Math.cos(angle) * 3.8,
      lighthouseBase + 26.5,
      -153 + Math.sin(angle) * 3.8,
      0.045,
      1.7,
      0.045,
    );
  }
  const villageWall = surfaceMaterial("#d7c4a6", "cottage", [2, 2]);
  villageWall.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      float plasterDetail=dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722));
      diffuseColor.rgb=vec3(.48,.42,.32)*(.68+plasterDetail*1.2);
    `,
    );
  };
  villageWall.customProgramCacheKey = () => "coastal-village-plaster";
  const roof = surfaceMaterial("#bc8d73", "roof", [2, 2]);
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.5, 0);
  roofShape.lineTo(0, 1);
  roofShape.lineTo(0.5, 0);
  roofShape.closePath();
  const roofGeometry = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1,
    bevelEnabled: false,
  });
  roofGeometry.translate(0, 0, -0.5);
  for (let i = 0; i < 45; i++) {
    const z = -150 - random() * 190;
    const x = cliffEdge(z, cliffHeight(z)) - 9 - random() * 30;
    const base = plateauHeight(x, z) - 0.5;
    const height = 5 + random() * 13,
      width = 6 + random() * 5,
      depth = 7 + random() * 5;
    b.add("box", villageWall, x, base + height / 2, z, width, height, depth);
    b.add(roofGeometry, roof, x, base + height, z, width + 0.6, 2, depth + 0.6);
    b.add(
      "box",
      villageWall,
      x - width * 0.2,
      base + height + 1.8,
      z,
      0.7,
      2.5,
      0.8,
    );
    for (let level = 0; level < (height - 1) / 3; level++)
      for (const offset of [-1.6, 1.6]) {
        const y = base + 2 + level * 3;
        b.add(
          "box",
          glass,
          x + width * 0.5 + 0.04,
          y,
          z + offset,
          0.08,
          1.35,
          1.05,
        );
        b.add(
          "box",
          white,
          x + width * 0.5 + 0.09,
          y,
          z + offset,
          0.08,
          1.4,
          0.055,
        );
        b.add(
          "box",
          glass,
          x + offset,
          y,
          z + depth * 0.5 + 0.04,
          1.05,
          1.35,
          0.08,
        );
        b.add(
          "box",
          white,
          x + offset,
          y,
          z + depth * 0.5 + 0.09,
          0.055,
          1.4,
          0.08,
        );
      }
  }

  for (let z = 145; z > -345; z -= 20) {
    const height = Math.max(cliffHeight(z - 10), cliffHeight(z + 10)) + 5;
    const edge =
      Math.max(cliffEdge(z - 10, 0), cliffEdge(z, 0), cliffEdge(z + 10, 0)) + 2;
    obstacles.push(
      obstacleBox(
        `coastal-cliff-${z}`,
        (edge - 230) / 2,
        height / 2,
        z,
        edge + 230,
        height,
        20,
        "cliff",
      ),
    );
  }
  const boats = [],
    boatMaterials = {
      hull: navy,
      white,
      wood,
      sail: mat("#f7eedb", { side: THREE.DoubleSide, roughness: 0.9 }),
    };
  for (const [x, z, size, yaw] of [
    [-25, 65, 2, 0.5],
    [24, 25, 2.8, -0.55],
    [-31, -65, 3, 0.7],
    [17, -143, 2, -0.2],
    [80, -205, 2.8, 0.9],
  ]) {
    const boat = makeSailboat(b, x, z, size, yaw, boatMaterials);
    group.add(boat);
    boats.push(boat);
    obstacles.push(
      orientedObstacle(
        `sailboat-${boats.length}`,
        x,
        size * 2.5,
        z,
        size * 1.2,
        size * 5,
        size * 3.9,
        yaw,
        "boat",
      ),
    );
  }

  // Cruise ship: shaped hull, stacked balcony decks, lifeboats and bridge wings.
  const shipPaint = mat("#c2c7c7", { roughness: 0.6, metalness: 0.12 });
  const cabinShade = mat("#82919a", { roughness: 0.72 });
  const shipGlass = mat("#172c3b", { roughness: 0.3, metalness: 0.12 });
  const shipRail = mat("#687d88", { metalness: 0.6, roughness: 0.45 });
  const deckTimber = surfaceMaterial("#c7b495", "bark", [5, 18]);
  const liner = new THREE.Group(),
    l = batcher(liner);
  l.add(hullGeometry(18, 96, 6), shipPaint, 0, 5, 0);
  l.add("box", navy, 0, 0.5, 2, 15.8, 0.65, 78);
  l.add("box", shipPaint, 0, 5.1, 1, 17.3, 0.4, 79);
  for (let deck = 0; deck < 8; deck++) {
    const y = 6.4 + deck * 2.55,
      width = 16.6 - Math.max(0, deck - 5) * 1.6;
    const length = 78 - Math.max(0, deck - 4) * 7;
    const center = 3 + Math.max(0, deck - 4) * 2;
    l.add("box", cabinShade, 0, y, center, width, 2.2, length);
    l.add(
      "box",
      deckTimber,
      0,
      y + 1.16,
      center,
      width + 0.5,
      0.08,
      length + 0.4,
    );
    l.add(
      "box",
      shipPaint,
      0,
      y + 1.25,
      center,
      width + 0.8,
      0.18,
      length + 0.6,
    );
    for (const side of [-1, 1]) {
      l.add(
        "box",
        shipRail,
        side * (width / 2 + 0.08),
        y + 0.94,
        center,
        0.08,
        0.15,
        length - 0.2,
      );
      l.add(
        "box",
        shipGlass,
        side * (width / 2 + 0.04),
        y + 0.1,
        center,
        0.06,
        1.3,
        length - 2,
      );
      for (
        let z = center - length / 2 + 1.3;
        z < center + length / 2 - 1;
        z += 1.8
      ) {
        l.add(
          "box",
          shipPaint,
          side * (width / 2 + 0.18),
          y + 0.1,
          z,
          0.42,
          2,
          0.1,
        );
        if (deck > 1) {
          l.add(
            "box",
            shipPaint,
            side * (width / 2 + 0.4),
            y - 0.1,
            z,
            0.07,
            0.06,
            1.75,
          );
          l.add(
            "box",
            shipPaint,
            side * (width / 2 + 0.4),
            y + 0.25,
            z,
            0.07,
            0.06,
            1.75,
          );
        }
      }
    }
    for (const end of [-1, 1]) {
      const endZ = center + end * (length / 2 + 0.05);
      l.add("box", shipGlass, 0, y + 0.12, endZ, width - 0.6, 1.45, 0.08);
      l.add(
        "box",
        shipRail,
        0,
        y - 0.25,
        endZ + end * 0.32,
        width + 0.3,
        0.065,
        0.07,
      );
      l.add(
        "box",
        shipRail,
        0,
        y + 0.3,
        endZ + end * 0.32,
        width + 0.3,
        0.065,
        0.07,
      );
      for (let x = -width / 2 + 0.25; x < width / 2; x += 1.6) {
        l.add("box", shipPaint, x, y + 0.1, endZ + end * 0.08, 0.14, 2.15, 0.3);
        l.add(
          "box",
          shipRail,
          x,
          y + 0.02,
          endZ + end * 0.34,
          0.045,
          0.75,
          0.07,
        );
      }
    }
    for (let x = -width / 2 + 1; x < width / 2; x += 1.6)
      l.add(
        "box",
        shipGlass,
        x,
        y + 0.15,
        center - length / 2 - 0.03,
        1.1,
        1.15,
        0.06,
      );
  }
  l.add("box", shipPaint, 0, 23.5, -26, 22, 2.1, 7);
  l.add("box", shipGlass, 0, 23.7, -29.56, 19.5, 1.15, 0.08);
  l.add("box", navy, 0, 27, 15, 5.4, 7, 8);
  l.add("box", shipPaint, 0, 28.5, 15, 5.5, 1.6, 8.1);
  l.add("box", navy, 0, 30.8, 15, 5.7, 0.4, 8.4);
  l.add("cyl", shipPaint, 0, 28, -12, 0.12, 11, 0.12);
  for (const y of [29, 31, 33])
    l.add("box", shipPaint, 0, y, -12, 5 - (y - 29), 0.12, 0.12);
  for (const x of [-9.2, 9.2])
    for (let z = -23; z < 34; z += 8) {
      l.add(hullGeometry(1.6, 5.8, 0.8), red, x, 7, z);
      l.add("box", shipPaint, x, 7.2, z, 1.4, 0.4, 4.4);
      beam(l, shipPaint, [x * 0.89, 9.5, z - 1.5], [x, 8, z - 1.5], 0.12);
      beam(l, shipPaint, [x * 0.89, 9.5, z + 1.5], [x, 8, z + 1.5], 0.12);
    }
  for (const x of [-7.8, 7.8])
    for (let z = -40; z < 40; z += 2) {
      l.add("cyl", shipPaint, x, 5.8, z, 0.025, 1, 0.025);
      l.add("box", shipPaint, x, 6.3, z, 0.04, 0.04, 2);
    }
  l.finish();
  liner.position.set(46, 0, -88);
  liner.rotation.y = -0.12;
  group.add(liner);
  obstacles.push(
    orientedObstacle(
      "cruise-liner",
      46,
      16.5,
      -88,
      22.5,
      33,
      97,
      -0.12,
      "ship",
    ),
  );

  const cargo = new THREE.Group(),
    c = batcher(cargo);
  c.add(hullGeometry(19, 112, 7), navy, 0, 5, 0);
  c.add("box", red, 0, 0.7, 1, 15, 1.4, 90);
  const containerColors = [
    "#a55043",
    "#405f69",
    "#b3a37a",
    "#638071",
    "#c1bcaa",
  ].map((color) => mat(color, { metalness: 0.35, roughness: 0.75 }));
  for (let row = 0; row < 7; row++)
    for (let column = 0; column < 4; column++)
      for (let level = 0; level < 3 + (row % 2); level++) {
        const x = (column - 1.5) * 4.05,
          y = 6.5 + level * 3.1,
          z = -40 + row * 11.5;
        const paint =
          containerColors[(row + column + level) % containerColors.length];
        c.add("box", paint, x, y, z, 3.8, 2.9, 10.8);
        for (let rib = 0; rib < 12; rib++)
          for (const side of [-1, 1])
            c.add(
              "box",
              paint,
              x + side * 1.94,
              y,
              z - 4.9 + rib * 0.9,
              0.09,
              2.8,
              0.1,
            );
      }
  c.add("box", white, 0, 12, 43, 16, 17, 12);
  for (let deck = 0; deck < 5; deck++)
    for (let x = -6; x <= 6; x += 2)
      c.add("box", glass, x, 7 + deck * 3, 36.94, 1.25, 1.2, 0.08);
  for (let deck = 0; deck < 5; deck++) {
    c.add("box", shipGlass, 0, 7 + deck * 3, 49.05, 14, 1.3, 0.08);
    for (const side of [-1, 1])
      c.add("box", shipGlass, side * 8.05, 7 + deck * 3, 43, 0.08, 1.3, 10.5);
    for (let x = -6; x <= 6; x += 2)
      c.add("box", shipPaint, x, 7 + deck * 3, 49.13, 0.15, 1.45, 0.12);
  }
  c.add("box", red, 0, 23, 46, 4, 8, 5);
  c.finish();
  cargo.position.set(116, 0, -205);
  cargo.rotation.y = 0.25;
  group.add(cargo);
  obstacles.push(
    orientedObstacle(
      "container-ship",
      116,
      13.5,
      -205,
      20,
      27,
      113,
      0.25,
      "ship",
    ),
  );
  b.finish();
  return {
    group,
    colliders: [],
    getObstacles: () => obstacles,
    groundHeight(x, z) {
      return x < cliffEdge(z, cliffHeight(z)) ? plateauHeight(x, z) : 0;
    },
    update(time) {
      updateWater(time);
      boats.forEach((boat, index) => {
        boat.position.y = 0.6 + Math.sin(time * 0.8 + index) * 0.16;
        boat.rotation.z = Math.sin(time * 0.65 + index) * 0.025;
      });
      liner.position.y = Math.sin(time * 0.25) * 0.08;
      cargo.position.y = Math.sin(time * 0.2 + 2) * 0.07;
    },
  };
}

function createRacePortal() {
  const r = rand(735);
  // A layered spiral tunnel, with thousands of fine sparks, closes the route.
  // Its center stays transparent so the rider can fly through without a wall.
  const portal = new THREE.Group();
  portal.name = "Golden spiral passage";
  portal.position.set(0, 14, -235);
  const portalUniforms = { uTime: { value: 0 }, uReveal: { value: 0 } };
  portal.visible = false;
  const portalMaterial = new THREE.ShaderMaterial({
    uniforms: portalUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: `varying vec2 vUv; void main() { vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime; uniform float uReveal;
      void main() {
        vec2 p=(vUv-.5)*2.; float radius=length(p); float angle=atan(p.y,p.x);
        float ring=exp(-pow((radius-.68)*5.,2.));
        float spiral=pow(max(0.,sin(angle*5.+radius*19.-uTime*2.)),5.);
        float fine=pow(max(0.,sin(angle*37.-radius*46.+uTime*3.)),22.);
        float alpha=ring*(spiral*.45+fine*.55)*smoothstep(.18,.34,radius)*(1.-smoothstep(.91,1.,radius));
        gl_FragColor=vec4(vec3(.95, .32+spiral*.08, .018+fine*.025),alpha*.82*uReveal);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  for (let layer = 0; layer < 6; layer++) {
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 32),
      portalMaterial,
    );
    disc.position.z = -layer * 3;
    disc.rotation.z = layer * 0.65;
    disc.scale.setScalar(1 - layer * 0.085);
    portal.add(disc);
  }
  const sparkPositions = [],
    sparkColors = [];
  for (let spark = 0; spark < 2600; spark++) {
    const angle = r() * Math.PI * 2,
      radius = 8 + Math.pow(r(), 2) * 9;
    sparkPositions.push(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      -r() * 12,
    );
    sparkColors.push(1, 0.3 + r() * 0.2, 0.02 + r() * 0.07);
  }
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(sparkPositions, 3),
  );
  sparkGeometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(sparkColors, 3),
  );
  const sparks = new THREE.Points(
    sparkGeometry,
    new THREE.PointsMaterial({
      color: "#ffd281",
      size: 0.07,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
  );
  portal.add(sparks);

  return {
    group: portal,
    update(time, player) {
      portalUniforms.uTime.value = time;
      const reveal = THREE.MathUtils.clamp(
        (-145 - (player?.z ?? 100)) / 40,
        0,
        1,
      );
      portalUniforms.uReveal.value = reveal;
      portal.visible = reveal > 0.001;
      sparks.material.opacity = reveal * 0.72;
      sparks.rotation.z = time * 0.16;
    },
    dispose() {
      portal.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
      });
      portalMaterial.dispose();
      sparks.material.dispose();
    },
  };
}

function nightCity(options = {}) {
  const variant = options.variant === "race" ? "race" : "city";
  const isRace = variant === "race";
  const group = new THREE.Group();
  group.name = isRace ? "Moonlit street race" : "Harbor skyline and fireworks";
  const obstacles = [];
  const b = batcher(group),
    r = rand(509),
    updateWater = sea(group, -1, true);
  const ground = surfaceMaterial("#71757b", "path", [28, 65]),
    road = mat("#292e3b", { roughness: 0.34, metalness: 0.2 }),
    stone = mat("#63667c");
  const facade = [
    surfaceMaterial("#bdc0c7", "cottage", [3, 5]),
    surfaceMaterial("#a9b5c5", "cottage", [3, 5]),
    surfaceMaterial("#d5cbc0", "cottage", [3, 5]),
    surfaceMaterial("#a3b5b9", "cottage", [3, 5]),
    surfaceMaterial("#bfb0ad", "cottage", [3, 5]),
  ];
  const roof = surfaceMaterial("#697084", "roof", [4, 4]),
    slate = surfaceMaterial("#5d7583", "roof", [4, 4]),
    brick = mat("#5d667f");
  const window = mat("#ffe5a0", {
    emissive: "#f7c264",
    emissiveIntensity: 2.2,
  });
  const windowDark = mat("#293a55"),
    trim = mat("#a4a5ac"),
    white = mat("#dcd9cc");
  const red = mat("#be5c61"),
    gold = mat("#dab86c", { emissive: "#b58135", emissiveIntensity: 0.3 });
  const black = mat("#232c40");
  b.add("box", ground, -43, -0.8, -70, 192, 1, 510);
  b.add("box", road, 0, -0.2, -70, 19, 0.15, 510);
  const wetRoad = createWetRoad(options);
  group.add(wetRoad.mesh);
  for (const x of [-10.5, 10.5])
    b.add("box", stone, x, -0.05, -70, 2.2, 0.35, 510);
  const roofSection = new THREE.Shape();
  roofSection.moveTo(-0.5, 0);
  roofSection.lineTo(-0.28, 0.8);
  roofSection.lineTo(0, 1);
  roofSection.lineTo(0.28, 0.8);
  roofSection.lineTo(0.5, 0);
  roofSection.closePath();
  const roofGeometry = new THREE.ExtrudeGeometry(roofSection, {
    depth: 1,
    bevelEnabled: false,
  });
  roofGeometry.translate(0, 0, -0.5);
  const roofRidge = mat("#9da0a5", { metalness: 0.55, roughness: 0.6 });
  // Densely lit European buildings, kept away from the flight corridor.
  for (let i = 0; i < 120; i++) {
    const side = i % 2 ? 1 : -1,
      row = Math.floor(i / 40),
      slot = Math.floor(i / 2) % 20;
    const x = side * (19 + row * 25 + r() * 5),
      z = 120 - slot * 22 + (row % 2) * 10;
    if (x > 45) continue;
    const width = 11 + r() * 6,
      depth = 13 + r() * 6,
      height = 12 + r() * 21 + row * 3;
    b.add(
      "box",
      facade[i % facade.length],
      x,
      height / 2,
      z,
      width,
      height,
      depth,
    );
    b.add("box", trim, x, height, z, width + 0.7, 0.55, depth + 0.7);
    obstacles.push(
      obstacleBox(
        `waterfront-building-${i}`,
        x,
        (height + 5) / 2,
        z,
        width + 1.1,
        height + 5,
        depth + 1.1,
      ),
    );
    b.add(
      roofGeometry,
      i % 2 ? roof : slate,
      x,
      height + 0.15,
      z,
      width + 1.1,
      4.7,
      depth + 1.1,
    );
    b.add("box", roofRidge, x, height + 4.9, z, 0.16, 0.12, depth + 1.2);
    for (const edge of [-1, 1]) {
      b.add(
        "box",
        trim,
        x + edge * width * 0.47,
        height * 0.5,
        z + depth * 0.505,
        0.4,
        height,
        0.24,
      );
      b.add(
        "cyl",
        roofRidge,
        x + edge * width * 0.51,
        height * 0.5,
        z - depth * 0.4,
        0.055,
        height,
        0.055,
      );
    }
    for (const dormer of [-1, 1]) {
      b.add(
        "box",
        facade[i % facade.length],
        x + dormer * width * 0.25,
        height + 1.5,
        z + depth * 0.4,
        2.4,
        2.5,
        2,
      );
      b.add(
        roofGeometry,
        roof,
        x + dormer * width * 0.25,
        height + 2.75,
        z + depth * 0.4,
        2.8,
        1,
        2.6,
      );
      b.add(
        "box",
        window,
        x + dormer * width * 0.25,
        height + 1.7,
        z + depth * 0.4 + 1.02,
        1.25,
        1.5,
        0.04,
      );
    }
    b.add(
      "box",
      brick,
      x + width * 0.22,
      height + 4,
      z + depth * 0.2,
      1.2,
      4,
      1.1,
    );
    for (let floor = 0; floor < Math.floor(height / 3.4); floor++) {
      for (let w = 0; w < 3; w++) {
        const yy = 2.2 + floor * 3.4,
          ox = (w - 1) * width * 0.27,
          oz = (w - 1) * depth * 0.27;
        b.add(
          "box",
          r() > 0.28 ? window : windowDark,
          x + ox,
          yy,
          z + depth / 2 + 0.04,
          width * 0.14,
          1.8,
          0.05,
        );
        b.add(
          "box",
          r() > 0.28 ? window : windowDark,
          x - side * (width / 2 + 0.04),
          yy,
          z + oz,
          0.05,
          1.8,
          depth * 0.14,
        );
        // Recesses, center mullions, shutters and balconies give the lit
        // windows scale at street level instead of a flat checkerboard facade.
        b.add("box", trim, x + ox, yy, z + depth / 2 + 0.09, 0.065, 1.86, 0.1);
        b.add(
          "box",
          trim,
          x + ox,
          yy + 0.14,
          z + depth / 2 + 0.09,
          width * 0.15,
          0.065,
          0.1,
        );
        b.add(
          "box",
          trim,
          x - side * (width / 2 + 0.09),
          yy,
          z + oz,
          0.1,
          1.86,
          0.065,
        );
        b.add(
          "box",
          trim,
          x - side * (width / 2 + 0.09),
          yy + 0.14,
          z + oz,
          0.1,
          0.065,
          depth * 0.15,
        );
        for (const shutter of [-1, 1]) {
          b.add(
            "box",
            slate,
            x + ox + shutter * width * 0.095,
            yy,
            z + depth / 2 + 0.1,
            width * 0.035,
            1.9,
            0.12,
          );
          b.add(
            "box",
            slate,
            x - side * (width / 2 + 0.1),
            yy,
            z + oz + shutter * depth * 0.095,
            0.12,
            1.9,
            depth * 0.035,
          );
        }
        if (floor > 0 && floor % 3 === 1) {
          b.add(
            "box",
            trim,
            x - side * (width / 2 + 0.48),
            yy - 1,
            z + oz,
            1.05,
            0.15,
            depth * 0.22,
          );
          b.add(
            "box",
            black,
            x - side * (width / 2 + 0.96),
            yy - 0.15,
            z + oz,
            0.07,
            0.07,
            depth * 0.22,
          );
          for (let rail = -2; rail <= 2; rail++)
            b.add(
              "box",
              black,
              x - side * (width / 2 + 0.96),
              yy - 0.55,
              z + oz + rail * depth * 0.048,
              0.035,
              0.8,
              0.035,
            );
        }
        b.add(
          "box",
          trim,
          x + ox,
          yy - 1,
          z + depth / 2 + 0.1,
          width * 0.18,
          0.12,
          0.2,
        );
      }
      if (floor % 2 === 0)
        b.add(
          "box",
          trim,
          x,
          3.2 + floor * 3.4,
          z,
          width + 0.2,
          0.16,
          depth + 0.2,
        );
    }
    b.add(
      "box",
      i % 3 ? red : gold,
      x - side * width * 0.51,
      3,
      z,
      0.7,
      0.3,
      depth * 0.55,
      0,
      0,
      side * -0.25,
    );
  }
  // A dense hillside skyline rises behind the historic waterfront, with
  // individually lit offices and setbacks rather than a single flat wall.
  const hillsideGeometry = new THREE.PlaneGeometry(260, 580, 35, 70);
  hillsideGeometry.rotateX(-Math.PI / 2);
  for (
    let vertex = 0;
    vertex < hillsideGeometry.attributes.position.count;
    vertex++
  ) {
    const x = hillsideGeometry.attributes.position.getX(vertex) - 170;
    const z = hillsideGeometry.attributes.position.getZ(vertex) - 70;
    hillsideGeometry.attributes.position.setXYZ(
      vertex,
      x,
      Math.max(0, (-x - 80) * 0.23) - 0.2,
      z,
    );
  }
  hillsideGeometry.computeVertexNormals();
  group.add(new THREE.Mesh(hillsideGeometry, ground));
  const towerFacade = [
    mat("#425060", { metalness: 0.35 }),
    mat("#53616a", { metalness: 0.3 }),
    mat("#716f76"),
  ];
  const officeLight = mat("#cadbe4", {
    emissive: "#a3c2de",
    emissiveIntensity: 1.25,
  });
  for (let tower = 0; tower < 100; tower++) {
    const x = -80 - r() * 150,
      z = 145 - r() * 540;
    const width = 11 + r() * 15,
      depth = 12 + r() * 16;
    const base = Math.max(0, (-x - 80) * 0.23),
      height = 22 + r() * 76;
    const material = towerFacade[tower % towerFacade.length];
    b.add("box", material, x, base + height * 0.5, z, width, height, depth);
    obstacles.push(
      obstacleBox(
        `skyline-tower-${tower}`,
        x,
        base + (height + 4) / 2,
        z,
        width,
        height + 4,
        depth,
      ),
    );
    b.add(
      "box",
      material,
      x,
      base + height + 2,
      z,
      width * 0.8,
      4,
      depth * 0.8,
    );
    for (let floor = 0; floor < height / 3.2; floor++) {
      for (let column = 0; column < Math.floor(width / 2.4); column++) {
        if (r() < 0.38) continue;
        const xx = x - width * 0.42 + column * 2.4;
        b.add(
          "box",
          r() > 0.55 ? officeLight : window,
          xx,
          base + 1.6 + floor * 3.2,
          z + depth * 0.501,
          1.3,
          1.45,
          0.05,
        );
      }
      for (let column = 0; column < Math.floor(depth / 2.5); column++) {
        if (r() < 0.43) continue;
        b.add(
          "box",
          r() > 0.55 ? officeLight : window,
          x + width * 0.501,
          base + 1.6 + floor * 3.2,
          z - depth * 0.4 + column * 2.5,
          0.05,
          1.45,
          1.3,
        );
      }
    }
    if (tower % 4 === 0)
      b.add("cyl", trim, x, base + height + 8, z, 0.1, 12, 0.1);
  }
  // Harbor promenade, mooring posts and golden lamps.
  b.add("box", stone, 48, -1, -65, 8, 3, 470);
  for (let z = 120; z > -290; z -= 13) {
    for (const x of [-10, 10, 49]) {
      b.add("cyl", black, x, 2.8, z, 0.09, 5.6, 0.09);
      b.add("box", black, x, 5.5, z, 0.7, 1, 0.7);
      b.add("box", window, x, 5.5, z, 0.5, 0.7, 0.5);
      b.add("cone", black, x, 6.2, z, 0.58, 0.5, 0.58, 0, Math.PI / 4);
      b.add("ball", matLightPool, x, 0.03, z, 2.6, 0.015, 3.5);
    }
    b.add("cyl", black, 51, 0.5, z, 0.14, 2.3, 0.14);
    b.add("box", black, 51, 1.4, z - 6.5, 0.1, 0.1, 13);
  }
  // Floodlights and layered crash barriers frame the racing line.
  const flood = mat("#f0f8ff", { emissive: "#d4eaff", emissiveIntensity: 4 });
  const safety = mat("#376c78", { metalness: 0.4, roughness: 0.45 });
  const lightPositions = [];
  for (let z = 130; z > -290; z -= 21) {
    for (const side of [-1, 1]) {
      for (const y of [0.7, 1.1, 1.5])
        b.add("box", trim, side * 9.6, y, z - 10.5, 0.18, 0.23, 21);
      b.add("box", safety, side * 10.15, 2.15, z - 10.5, 0.18, 1.1, 21);
      b.add("cyl", slate, side * 10.5, 7, z, 0.12, 14, 0.12);
      beam(b, slate, [side * 10.5, 14, z], [side * 7.5, 14.6, z], 0.14);
      b.add("box", flood, side * 7.5, 14.5, z, 1.6, 0.35, 1.1);
      lightPositions.push([side * 7.5, 14.4, z]);
      for (const dz of [0, -7, -14])
        b.add("cyl", trim, side * 9.7, 1.2, z + dz, 0.09, 2.4, 0.09);
    }
  }
  // A broad racing route: red/white kerbs and luminous gantries.
  for (let z = 145; z > -300; z -= 3)
    for (const x of [-8.7, 8.7]) {
      b.add(
        "box",
        Math.round(z / 3) % 2 ? red : white,
        x,
        0.05,
        z,
        0.8,
        0.15,
        3,
      );
    }
  for (let z = 120; z > -300; z -= 10)
    b.add("box", white, 0, -0.1, z, 0.12, 0.02, 3);
  for (const z of [54, -86, -220]) {
    const height = z === -220 ? 26 : 12;
    for (const x of [-9, 9]) {
      b.add("cyl", slate, x, height / 2, z, 0.17, height, 0.17);
      obstacles.push(
        obstacleBox(
          `gantry-post-${x}-${z}`,
          x,
          height / 2,
          z,
          0.45,
          height,
          0.45,
          "gantry",
        ),
      );
    }
    b.add("box", slate, 0, height, z, 18, 0.4, 0.5);
    b.add("box", gold, 0, height, z + 0.3, 7, 0.2, 0.05);
    obstacles.push(
      obstacleBox(`gantry-crossbar-${z}`, 0, height, z, 18, 0.6, 0.8, "gantry"),
    );
  }
  for (const side of [-1, 1]) {
    obstacles.push(
      obstacleBox(
        `race-barrier-${side}`,
        side * 9.7,
        1.4,
        -80,
        0.45,
        2.8,
        440,
        "barrier",
      ),
    );
  }
  if (isRace) {
    // Start boxes, rubbered-in braking lanes and a visible finish stripe make
    // the close-to-ground chapter read as a race rather than another flyover.
    for (let row = 0; row < 7; row++)
      for (const lane of [-1, 0, 1]) {
        const x = lane * 3.4,
          z = 115 - row * 8 - (lane + 1) * 2;
        b.add("box", white, x, -0.075, z, 2.5, 0.025, 0.11);
        for (const edge of [-1, 1])
          b.add(
            "box",
            white,
            x + edge * 1.25,
            -0.075,
            z + 0.8,
            0.1,
            0.025,
            1.7,
          );
      }
    for (let row = 0; row < 3; row++)
      for (let square = 0; square < 20; square++) {
        b.add(
          "box",
          (row + square) % 2 ? white : black,
          -8 + square * 0.8,
          -0.075,
          -228 + row * 0.8,
          0.8,
          0.025,
          0.8,
        );
      }
  }
  // Dense marina berths share hull geometry and instanced deck fittings.
  const yachtHull = hullGeometry(4.2, 15, 1.7);
  for (let pier = 0; pier < 12; pier++) {
    const z = 128 - pier * 36;
    b.add("box", stone, 103, -1, z, 105, 0.7, 3.4);
    for (let berth = 0; berth < 9; berth++)
      for (const side of [-1, 1]) {
        const x = 61 + berth * 10.5,
          zz = z + side * 10.5;
        const size = 0.65 + r() * 0.4;
        b.add(yachtHull, white, x, 0.55, zz, size, size, size);
        b.add("box", trim, x, 0.8, zz, 3.3 * size, 0.22, 10 * size);
        b.add("box", white, x, 1.65, zz + 0.8, 2.8 * size, 1.55, 5.5 * size);
        b.add("box", windowDark, x, 1.8, zz - 2.1, 2.4 * size, 0.75, 0.05);
        b.add("box", white, x, 2.7, zz + 1.1, 2.7 * size, 0.2, 5 * size);
        b.add("cyl", trim, x, 4.1, zz + 1.7, 0.025, 3.3, 0.025);
        for (const edge of [-1, 1])
          b.add(
            "box",
            window,
            x + edge * 1.42 * size,
            1.7,
            zz + 0.6,
            0.04,
            0.55,
            2.8 * size,
          );
        b.add("box", brick, x - 4.6, -0.7, zz, 0.8, 0.3, 18);
      }
    for (const x of [62, 93, 124, 154]) {
      b.add("cyl", trim, x, 2.8, z, 0.06, 6.6, 0.06);
      b.add("box", window, x, 6.1, z, 0.35, 0.6, 0.35);
      lightPositions.push([x, 6.1, z]);
    }
  }
  obstacles.push(obstacleBox("harbor-clock-tower", 37, 29, -168, 13, 58, 13));
  // A clock tower on the waterfront anchors the skyline.
  b.add("box", facade[2], 37, 21, -168, 10, 42, 10);
  b.add("box", trim, 37, 37, -168, 12, 0.6, 12);
  b.add(roofGeometry, roof, 37, 42, -168, 13, 12, 13);
  b.add("cyl", gold, 37, 55.8, -168, 0.15, 4, 0.15);
  b.add("cyl", window, 37, 36, -162.9, 2.5, 0.08, 2.5, Math.PI / 2);
  b.add("box", black, 37, 36.8, -162.8, 0.13, 1.8, 0.05);
  b.add("box", black, 37.65, 36, -162.8, 1.5, 0.13, 0.05);
  b.finish();

  const glows = puffField(lightPositions.length, "#e9eeff", 0.3);
  lightPositions.forEach((point, index) => {
    M.compose(V.set(...point), Q.identity(), S.set(3.2, 3.2, 1));
    glows.setMatrixAt(index, M);
  });
  group.add(glows);
  const cars = [],
    carBounds = [],
    tire = new THREE.CylinderGeometry(1, 1, 1, 24);
  const paints = [
    "#db303c",
    "#2fbfc0",
    "#e5c322",
    "#7c5dcc",
    "#dce3e8",
    "#ce6b25",
  ];
  const tailLight = mat("#ff3022", {
    emissive: "#ff1308",
    emissiveIntensity: 5,
  });
  for (let i = 0; i < (isRace ? 18 : 6); i++) {
    const car = new THREE.Group(),
      c = batcher(car);
    const paint = mat(paints[i % paints.length], {
      metalness: 0.55,
      roughness: 0.3,
    });
    c.add(
      hullGeometry(1.1, 4.1, 0.6),
      paint,
      0,
      0.82,
      -0.3,
      1,
      1,
      1,
      Math.PI,
      0,
      0,
    );
    c.add("box", paint, 0, 0.56, 0, 1.2, 0.4, 3.7);
    c.add("box", black, 0, 0.28, -0.2, 1.45, 0.13, 3.8);
    for (const side of [-1, 1]) {
      c.add("box", paint, side * 0.77, 0.66, 0.6, 0.6, 0.55, 1.7);
      c.add("box", black, side * 0.77, 0.83, -0.15, 0.5, 0.23, 0.1);
      c.add("box", paint, side * 1.25, 0.55, -2.1, 0.09, 0.44, 0.7);
      c.add("box", paint, side * 1.25, 1.17, 1.8, 0.1, 0.43, 0.8);
      beam(
        c,
        black,
        [side * 0.3, 0.45, -0.6],
        [side * 1.1, 0.44, -1.35],
        0.065,
      );
      beam(c, black, [side * 0.3, 0.45, 0.65], [side * 1.1, 0.44, 1.3], 0.065);
    }
    for (const z of [-2.3, -2.02])
      c.add("box", paint, 0, 0.48, z, 2.6, 0.09, 0.25);
    for (const y of [1.1, 1.28])
      c.add("box", paint, 0, y, 1.8, 2.5, 0.08, 0.65);
    c.add(
      new THREE.SphereGeometry(1, 16, 10),
      black,
      0,
      0.9,
      0.25,
      0.44,
      0.3,
      0.72,
    );
    c.add(
      new THREE.SphereGeometry(1, 16, 12),
      gold,
      0,
      1.08,
      0.28,
      0.24,
      0.25,
      0.24,
    );
    const halo = new THREE.TorusGeometry(0.38, 0.045, 6, 16, Math.PI);
    c.add(halo, black, 0, 1.05, -0.02, 1, 1, 1.35, Math.PI / 2);
    for (const x of [-1.1, 1.1])
      for (const z of [-1.35, 1.3]) {
        c.add(tire, black, x, 0.43, z, 0.47, 0.48, 0.47, 0, 0, Math.PI / 2);
        c.add(
          tire,
          slate,
          x * 1.23,
          0.43,
          z,
          0.23,
          0.025,
          0.23,
          0,
          0,
          Math.PI / 2,
        );
      }
    c.add("box", tailLight, 0, 0.7, 2.04, 0.2, 0.2, 0.06);
    c.finish();
    car.position.set(((i % 3) - 1) * 3.4, 0.15, 90 - i * 25);
    group.add(car);
    cars.push(car);
    const bounds = obstacleBox(
      `race-car-${i}`,
      car.position.x,
      0.9,
      car.position.z,
      3,
      1.6,
      5.3,
      "car",
    );
    bounds.dynamic = true;
    carBounds.push(bounds);
  }
  const balloons = [];
  for (let i = 0; i < 8; i++) {
    const balloon = new THREE.Group(),
      bb = batcher(balloon);
    const envelope = new THREE.SphereGeometry(1, 40, 28);
    const balloonColors = [];
    const primary = new THREE.Color(
      ["#c9757f", "#dbba83", "#82a2a8", "#a58ab0"][i % 4],
    );
    const pale = new THREE.Color(i % 2 ? "#e1d7bd" : "#d8bc85");
    for (
      let vertex = 0;
      vertex < envelope.attributes.position.count;
      vertex++
    ) {
      const x = envelope.attributes.position.getX(vertex),
        y = envelope.attributes.position.getY(vertex),
        z = envelope.attributes.position.getZ(vertex);
      const angle = Math.atan2(z, x),
        lower = y < -0.35 ? 1 - Math.pow((-y - 0.35) / 0.65, 1.25) * 0.66 : 1;
      const seam = 1 + Math.cos(angle * 12) * 0.025;
      envelope.attributes.position.setXYZ(
        vertex,
        x * 5.7 * lower * seam,
        y * 7.3,
        z * 5.7 * lower * seam,
      );
      const color =
        Math.floor((angle + Math.PI) / (Math.PI / 6)) % 2 ? primary : pale;
      balloonColors.push(color.r, color.g, color.b);
    }
    envelope.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(balloonColors, 3),
    );
    envelope.computeVertexNormals();
    bb.add(
      envelope,
      mat("#ffffff", { vertexColors: true, roughness: 1 }),
      0,
      0,
      0,
    );
    bb.add("box", brick, 0, -10, 0, 2.1, 1.6, 2.1);
    for (const x of [-0.8, 0.8])
      for (const z of [-0.8, 0.8])
        bb.add("cyl", gold, x, -8.6, z, 0.035, 2.5, 0.035);
    bb.add("ball", window, 0, -7.8, 0, 0.35, 0.6, 0.35);
    bb.finish();
    balloon.position.set(
      (i % 2 ? 1 : -1) * (35 + r() * 80),
      50 + r() * 40,
      80 - i * 47,
    );
    group.add(balloon);
    balloons.push({ group: balloon, y: balloon.position.y, p: r() * 6 });
  }
  const fireworks = createCityFireworks({ ...options, variant });
  group.add(fireworks.group);
  const portal = isRace ? createRacePortal() : null;
  if (portal) group.add(portal.group);
  const allObstacles = [...obstacles, ...carBounds];
  let chapterEpoch = null;
  let previousPlayerZ = null;
  return {
    group,
    colliders: [],
    getObstacles: () => allObstacles,
    groundHeight: () => 0,
    setQuality(quality) {
      wetRoad.setQuality(quality);
      fireworks.setQuality(quality);
    },
    dispose() {
      wetRoad.dispose();
      fireworks.dispose();
      portal?.dispose();
    },
    update(time, dt, player) {
      const playerZ = Number.isFinite(player?.z) ? player.z : 85;
      if (
        chapterEpoch === null ||
        time < chapterEpoch ||
        (previousPlayerZ !== null && playerZ - previousPlayerZ > 30)
      )
        chapterEpoch = time;
      previousPlayerZ = playerZ;
      const localTime = Math.max(0, time - chapterEpoch);
      updateWater(time);
      fireworks.update(localTime);
      portal?.update(localTime, player);
      cars.forEach((car, i) => {
        const speed = isRace ? 9.4 + (i % 6) * 1.05 : 7 + (i % 3) * 1.4;
        const phase = (localTime * 0.065 + i * 0.171) % 1;
        const change =
          THREE.MathUtils.smoothstep(phase, 0.12, 0.3) -
          THREE.MathUtils.smoothstep(phase, 0.64, 0.82);
        const lane = (i % 3) - 1,
          nextLane = ((i + 1) % 3) - 1;
        car.position.x = (lane + (nextLane - lane) * change) * 3.4;
        car.position.z =
          128 - ((localTime * speed + i * (isRace ? 23.4 : 67)) % 468);
        car.rotation.y =
          Math.sin(phase * Math.PI * 2) * (nextLane - lane) * 0.025;
        moveObstacle(
          carBounds[i],
          car.position.x,
          0.9,
          car.position.z,
          1.5,
          0.8,
          2.65,
        );
      });
      balloons.forEach((balloon) => {
        balloon.group.position.y =
          balloon.y + Math.sin(time * 0.28 + balloon.p) * 1.2;
        balloon.group.rotation.z = Math.sin(time * 0.15 + balloon.p) * 0.025;
      });
    },
  };
}

const matLightPool = new THREE.MeshBasicMaterial({
  color: "#d4b579",
  transparent: true,
  opacity: 0.12,
  depthWrite: false,
});

export function createChapter(key, options = {}) {
  const legacyKeys = {
    1: "railway",
    2: "forest",
    3: "coast",
    4: "clouds",
    5: "city",
  };
  const chapter = typeof key === "number" ? legacyKeys[key] : key;
  if (chapter === "railway") return railway();
  if (chapter === "forest") return createForest();
  if (chapter === "coast") return ocean();
  if (chapter === "clouds") return createCloudSea(options);
  if (chapter === "city") return nightCity({ ...options, variant: "city" });
  if (chapter === "race") return nightCity({ ...options, variant: "race" });
  return {
    group: new THREE.Group(),
    colliders: [],
    groundHeight: () => 0,
    getObstacles: () => [],
    update() {},
  };
}

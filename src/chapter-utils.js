import * as THREE from "three";
import { assetTexture } from "./vegetation.js";

// Shared geometry construction and water utilities; each chapter owns its scene.
const V = new THREE.Vector3();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const M = new THREE.Matrix4();
const S = new THREE.Vector3();
export const geos = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(1, 10, 7),
  ico: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 1, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  taper: new THREE.CylinderGeometry(0.65, 1, 1, 9),
  wheel: new THREE.CylinderGeometry(1, 1, 1, 16),
};
export function rand(seed) {
  let n = seed;
  return () => {
    n = (n * 1664525 + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
export function obstacleBox(
  id,
  x,
  y,
  z,
  width,
  height,
  depth,
  kind = "architecture",
) {
  return {
    id,
    kind,
    min: { x: x - width / 2, y: y - height / 2, z: z - depth / 2 },
    max: { x: x + width / 2, y: y + height / 2, z: z + depth / 2 },
  };
}
export function orientedObstacle(id, x, y, z, width, height, depth, yaw, kind) {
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
export function moveObstacle(
  bounds,
  x,
  y,
  z,
  halfWidth,
  halfHeight,
  halfDepth,
) {
  bounds.min.x = x - halfWidth;
  bounds.max.x = x + halfWidth;
  bounds.min.y = y - halfHeight;
  bounds.max.y = y + halfHeight;
  bounds.min.z = z - halfDepth;
  bounds.max.z = z + halfDepth;
}

export function mat(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
}
export function batcher(group) {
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
export function terrain(
  group,
  base,
  color,
  seed,
  amplitude = 7,
  clearLane = false,
) {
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
export function beam(batch, material, from, to, width, depth = width) {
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

export function surfaceMaterial(color, kind, repeat = [1, 1], options = {}) {
  return mat(color, {
    map: assetTexture(`/assets/${kind}-color.jpg`, repeat),
    normalMap: assetTexture(`/assets/${kind}-normal.jpg`, repeat, false),
    normalScale: new THREE.Vector2(0.55, 0.55),
    ...options,
  });
}

// A closed, pointed hull with tumblehome and a rounded keel. Shared by the
// yachts and the larger ships; the deck is deliberately wider than the keel.
export function hullGeometry(width, length, depth) {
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
export function puffField(count, color = "#f5f0e8", opacity = 0.5) {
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
export function getOceanNormals() {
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

export function sea(group, y, dark = false, width = 1600, length = 1800) {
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

export function makeSailboat(b, x, z, size, yaw, materials, y = 0.55) {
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

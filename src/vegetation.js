import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const UP = new THREE.Vector3(0, 1, 0);
const transform = new THREE.Object3D();
const tint = new THREE.Color();
const textureLoader = new THREE.TextureLoader();

export function seededRandom(seed = 425716) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function canvasTexture(size, draw, repeat = [1, 1]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 8;
  return texture;
}

export function assetTexture(url, repeat = [1, 1], color = true) {
  const texture = textureLoader.load(url);
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 8;
  return texture;
}

/** Partition long fields so vegetation outside the camera frustum can be culled. */
export function instanceField(group, geometry, material, items, options = {}) {
  const { cellLength = 65, castShadow = false, name = "Vegetation" } = options;
  const cells = new Map();
  for (const item of items) {
    const cell = cellLength ? Math.floor(item.z / cellLength) : 0;
    if (!cells.has(cell)) cells.set(cell, []);
    cells.get(cell).push(item);
  }
  const meshes = [];
  for (const [cell, instances] of cells) {
    const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
    mesh.name = `${name} ${cell}`;
    const hasInstanceColors = instances.some((item) => item.color);
    for (let index = 0; index < instances.length; index++) {
      const item = instances[index];
      transform.position.set(item.x, item.y, item.z);
      transform.rotation.set(item.rx || 0, item.ry || 0, item.rz || 0);
      if (item.quaternion) transform.quaternion.copy(item.quaternion);
      transform.scale.set(
        item.sx ?? item.s ?? 1,
        item.sy ?? item.s ?? 1,
        item.sz ?? item.s ?? 1,
      );
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
      if (hasInstanceColors)
        mesh.setColorAt(index, tint.set(item.color ?? "#ffffff"));
    }
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    group.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

export function addVegetationWind(
  material,
  windTime,
  amplitude,
  rooted = false,
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uVegetationTime = windTime;
    shader.vertexShader = `uniform float uVegetationTime;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
      #include <begin_vertex>
      float phase = instanceMatrix[3].x * .34 + instanceMatrix[3].z * .17;
      float gust = sin(uVegetationTime * 1.25 + phase) + .32 * sin(uVegetationTime * 2.7 + phase * 1.9);
      float flexibility = ${rooted ? "pow(clamp(position.y, 0., 1.), 1.7)" : ".45 + uv.y * .55"};
      transformed.x += gust * flexibility * ${amplitude.toFixed(3)};
      transformed.z += cos(uVegetationTime * 1.1 + phase) * flexibility * ${(amplitude * 0.45).toFixed(3)};
    `,
    );
  };
  material.customProgramCacheKey = () => `vegetation-${amplitude}-${rooted}`;
}

/** Nine individually bent blades, including broader leaves among fine grass. */
export function grassTuftGeometry() {
  const random = seededRandom(9147);
  const positions = [],
    colors = [],
    indices = [];
  const rootColor = new THREE.Color("#496c40");
  const tipColor = new THREE.Color("#a8b870");
  const color = new THREE.Color();
  for (let blade = 0; blade < 9; blade++) {
    const angle = random() * Math.PI * 2;
    const rootAngle = random() * Math.PI * 2;
    const rootRadius = Math.sqrt(random()) * 0.23;
    const rootX = Math.cos(rootAngle) * rootRadius;
    const rootZ = Math.sin(rootAngle) * rootRadius;
    const height = 0.47 + random() * 0.53;
    const width = blade % 3 === 0 ? .045 + random() * .025 : .014 + random() * .02;
    const bend = 0.12 + random() * 0.3;
    const first = positions.length / 3;
    for (let segment = 0; segment < 4; segment++) {
      const progress = segment / 4;
      const lean = progress * progress * bend;
      const halfWidth = width * (1 - progress * 0.83) * 0.5;
      const x = rootX + Math.cos(angle) * lean;
      const z = rootZ + Math.sin(angle) * lean;
      color.copy(rootColor).lerp(tipColor, progress * 0.9 + blade * 0.01);
      for (const side of [-1, 1]) {
        positions.push(
          x + Math.sin(angle) * halfWidth * side,
          height * progress,
          z - Math.cos(angle) * halfWidth * side,
        );
        colors.push(color.r, color.g, color.b);
      }
      if (segment > 0) {
        const row = first + segment * 2;
        indices.push(row - 2, row - 1, row, row - 1, row + 1, row);
      }
    }
    positions.push(
      rootX + Math.cos(angle) * bend,
      height,
      rootZ + Math.sin(angle) * bend,
    );
    colors.push(tipColor.r, tipColor.g, tipColor.b);
    indices.push(first + 6, first + 7, first + 8);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // A little upward normal bias approximates the light scattered through a blade.
  const normals = geometry.attributes.normal;
  const normal = new THREE.Vector3();
  for (let index = 0; index < normals.count; index++) {
    normal.fromBufferAttribute(normals, index);
    normal.y = Math.abs(normal.y) + 0.35;
    normal.normalize();
    normals.setXYZ(index, normal.x, normal.y, normal.z);
  }
  return geometry;
}

function fernTexture() {
  return canvasTexture(256, (context, size) => {
    context.clearRect(0, 0, size, size);
    context.strokeStyle = "#98b258";
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(size * 0.5, size);
    context.quadraticCurveTo(size * 0.46, size * 0.5, size * 0.5, 10);
    context.stroke();
    for (let pair = 0; pair < 17; pair++) {
      const progress = pair / 17;
      const y = 24 + progress * size * 0.85;
      const length = Math.sin(progress * Math.PI) * size * 0.43;
      for (const side of [-1, 1]) {
        context.fillStyle = pair % 2 ? "#60823d" : "#839e4f";
        context.beginPath();
        context.moveTo(size * 0.5, y);
        context.quadraticCurveTo(
          size * 0.5 + side * length * 0.65,
          y - 17,
          size * 0.5 + side * length,
          y - 5,
        );
        context.quadraticCurveTo(
          size * 0.5 + side * length * 0.45,
          y + 8,
          size * 0.5,
          y + 4,
        );
        context.fill();
      }
    }
  });
}

function branchInstance(start, end, radius) {
  const a = new THREE.Vector3(...start),
    b = new THREE.Vector3(...end);
  const delta = b.clone().sub(a);
  const center = a.add(b).multiplyScalar(0.5);
  return {
    x: center.x,
    y: center.y,
    z: center.z,
    sx: radius,
    sy: delta.length(),
    sz: radius,
    quaternion: new THREE.Quaternion().setFromUnitVectors(
      UP,
      delta.normalize(),
    ),
  };
}

/** Dense oak-like canopies made from branched wood and foliage, never solid balls. */
export function createVegetation(group, terrainHeight, random, options = {}) {
  const range = (a, b) => a + random() * (b - a);
  const includeTrees = options.trees !== false;
  const windTime = { value: 0 };
  const leafMaterial = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: assetTexture("/assets/leafy-branch.png"),
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.9,
    envMapIntensity: 0.3,
    emissive: "#30451e",
    emissiveIntensity: 0.035,
  });
  leafMaterial.alphaToCoverage = true;
  addVegetationWind(leafMaterial, windTime, 0.045);

  const grassMaterial = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 1,
    envMapIntensity: 0.6,
    emissive: "#47582c",
    emissiveIntensity: 0.055,
  });
  addVegetationWind(grassMaterial, windTime, 0.09, true);
  const grassWindShader = grassMaterial.onBeforeCompile;
  grassMaterial.onBeforeCompile = (shader) => {
    grassWindShader(shader);
    // Both sides scatter light through the blade instead of turning black when
    // the renderer reverses a back-facing normal.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      `
      #include <normal_fragment_begin>
      #ifdef DOUBLE_SIDED
        normal *= faceDirection;
      #endif
    `,
    );
  };
  grassMaterial.customProgramCacheKey = () => "curved-grass-translucency";

  const barkMaterial = includeTrees ? new THREE.MeshStandardMaterial({
    color: "#d3d0b4",
    map: assetTexture("/assets/bark-color.jpg", [1, 2]),
    normalMap: assetTexture("/assets/bark-normal.jpg", [1, 2], false),
    roughnessMap: assetTexture("/assets/bark-roughness.jpg", [1, 2], false),
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 1,
  }) : null;
  const branchGeometry = includeTrees ? new THREE.CylinderGeometry(0.6, 1, 1, 9, 1) : null;
  const cardGeometry = new THREE.PlaneGeometry(1, 1);
  const branches = [],
    leaves = [],
    shrubs = [],
    trees = [];
  const foreground = [
    [-13, 98, 23],
    [-25, 83, 27],
    [-17, 49, 27],
    [-33, 58, 30],
    [19, 64, 25],
    [28, 87, 24],
    [31, 37, 28],
    [30, 1, 23],
    [-19, 14, 24],
    [-25, -28, 23],
    [24, -43, 26],
    [-18, -82, 24],
    [23, -119, 22],
    [-26, -156, 25],
    [22, -187, 25],
  ];
  for (const [x, z, height] of foreground)
    trees.push({ x, z, height, detail: 1 });
  for (let index = 0; index < 75; index++) {
    const side = index % 2 ? 1 : -1;
    trees.push({
      x: side * range(30, 115),
      z: range(-260, 140),
      height: range(15, 28),
      detail: 0.5,
    });
  }
  for (let index = 0; index < 100; index++) {
    trees.push({
      x: range(-230, 230),
      z: range(-360, -225),
      height: range(18, 32),
      detail: 0.2,
    });
  }

  for (const tree of includeTrees ? trees : []) {
    const { x, z, height, detail } = tree;
    const y = terrainHeight(x, z);
    const leanX = range(-1.5, 1.5),
      leanZ = range(-1.5, 1.5);
    const trunkRadius = height * range(0.019, 0.026);
    const crownRadius = height * range(0.3, 0.37);
    const crownCenter = new THREE.Vector3(
      x + leanX,
      y + height * 0.72,
      z + leanZ,
    );
    let previous = [x, y, z];
    for (let part = 1; part <= 5; part++) {
      const fraction = part / 5;
      const next = [
        x + leanX * fraction + Math.sin(fraction * 4) * 0.22,
        y + height * 0.8 * fraction,
        z + leanZ * fraction,
      ];
      branches.push(
        branchInstance(previous, next, trunkRadius * (1.1 - fraction * 0.75)),
      );
      previous = next;
    }
    for (let buttress = 0; buttress < 5; buttress++) {
      const angle = (buttress / 5) * Math.PI * 2;
      branches.push(
        branchInstance(
          [
            x + Math.cos(angle) * trunkRadius * 2.2,
            y,
            z + Math.sin(angle) * trunkRadius * 2.2,
          ],
          [x, y + 2.4, z],
          trunkRadius * 0.42,
        ),
      );
    }
    for (let limb = 0; limb < 7; limb++) {
      const angle = limb * 2.399 + range(-0.4, 0.4);
      const start = new THREE.Vector3(x, y + height * range(0.43, 0.6), z);
      const end = new THREE.Vector3(
        x + Math.cos(angle) * crownRadius * 0.82,
        y + height * range(0.65, 0.87),
        z + Math.sin(angle) * crownRadius * 0.82,
      );
      const bend = start.clone().lerp(end, 0.6);
      bend.y -= 0.5;
      branches.push(
        branchInstance(start.toArray(), bend.toArray(), trunkRadius * 0.48),
      );
      branches.push(
        branchInstance(bend.toArray(), end.toArray(), trunkRadius * 0.25),
      );
      if (detail > 0.2)
        for (let fork = 0; fork < 3; fork++) {
          const tip = end
            .clone()
            .add(
              new THREE.Vector3(
                range(-2.2, 2.2),
                range(0.2, 2),
                range(-2.2, 2.2),
              ),
            );
          branches.push(
            branchInstance(
              bend.clone().lerp(end, 0.7).toArray(),
              tip.toArray(),
              trunkRadius * 0.1,
            ),
          );
        }
    }
    // Nested lobes follow the branch tips, leaving small light-filled gaps.
    // Smaller edge sprays keep the silhouette leafy rather than balloon-shaped.
    const lobes = Array.from({ length: 9 }, (_, index) => {
      const angle = index * 2.399;
      const spread = index === 8 ? 0 : crownRadius * range(0.36, 0.68);
      return new THREE.Vector3(
        Math.cos(angle) * spread,
        range(-0.22, 0.3) * crownRadius,
        Math.sin(angle) * spread,
      );
    });
    const cardCount = Math.round(130 + detail * 610);
    for (let index = 0; index < cardCount; index++) {
      const lobe = lobes[index % lobes.length];
      const angle = random() * Math.PI * 2;
      const vertical = range(-1, 1);
      const ring = Math.sqrt(1 - vertical * vertical);
      const radius = Math.pow(random(), 0.34) * crownRadius * 0.58;
      const dx = lobe.x + Math.cos(angle) * ring * radius;
      const dz = lobe.z + Math.sin(angle) * ring * radius;
      const dy = lobe.y + vertical * radius * 0.9;
      const size = detail > 0.5 ? range(1.35, 2.3) : range(2.0, 3.2);
      const brightness =
        0.71 + Math.max(0, dy / crownRadius) * 0.23 + random() * 0.08;
      leaves.push({
        x: crownCenter.x + dx,
        y: crownCenter.y + dy,
        z: crownCenter.z + dz,
        sx: size,
        sy: size * range(0.8, 1.15),
        sz: 1,
        rx: range(-1.3, 1.3),
        ry: random() * Math.PI * 2,
        rz: random() * Math.PI * 2,
        color: new THREE.Color().setHSL(
          range(0.2, 0.28),
          range(0.03, 0.1),
          brightness,
        ),
      });
    }
    if (detail > 0.2)
      options.colliders?.push({
        x,
        y: y + height * 0.25,
        z,
        radius: trunkRadius * 1.1,
      });
  }

  // Overlapping shrubs hide bare trunk bottoms and anchor the cottage in greenery.
  const bushCenters = [
    [-12, 72, 3.0],
    [-19, 55, 3.0],
    [-23, 82, 2.8],
    [-3, 53, 1.1],
    [-13, 52, 1.6],
    [-11, 46, 1.7],
    [-4, 46, 0.9],
    [13, 65, 1.6],
    [19, 58, 2.2],
  ];
  for (let index = 0; index < 245; index++) {
    const z = range(-230, 135),
      side = index % 2 ? 1 : -1;
    const x = side * (range(8, 32) + Math.sin(z * 0.035) * 1.5);
    if (Math.abs(x + 7.5) < 5 && Math.abs(z - 52) < 4.5) continue;
    bushCenters.push([x, z, range(0.45, 1.45)]);
  }
  for (const [x, z, radius] of bushCenters) {
    for (let index = 0; index < Math.round(22 + radius * 12); index++) {
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random()) * radius;
      shrubs.push({
        x: x + Math.cos(angle) * distance,
        y: terrainHeight(x, z) + radius * range(0.35, 0.9),
        z: z + Math.sin(angle) * distance,
        sx: radius * range(0.45, 0.85),
        sy: radius * range(0.45, 0.8),
        sz: 1,
        rx: range(-0.8, 0.8),
        ry: random() * Math.PI * 2,
        rz: range(-0.7, 0.7),
        color: new THREE.Color().setHSL(
          range(0.22, 0.29),
          range(0.08, 0.19),
          range(0.7, 0.9),
        ),
      });
    }
  }
  if (includeTrees) {
    instanceField(group, branchGeometry, barkMaterial, branches, {
      cellLength: 130,
      castShadow: true,
      name: "Oak branches",
    });
    instanceField(group, cardGeometry, leafMaterial, leaves, {
      cellLength: 100,
      castShadow: true,
      name: "Oak foliage",
    });
  }
  instanceField(group, cardGeometry, leafMaterial, shrubs, {
    cellLength: 100,
    name: "Hedgerow",
  });

  const grasses = [];
  // Highest density belongs to the lane shoulders; the open fields are irregular.
  // Every tuft is real curved geometry, so close views have no opaque card edges.
  for (let index = 0; index < 30000; index++) {
    const close = index < 20500;
    const z = close ? range(15, 125) : range(-245, 140);
    const side = random() < 0.5 ? -1 : 1;
    const distance = close
      ? 1.8 + Math.pow(random(), 1.7) * 18
      : 1.9 + Math.pow(random(), 1.6) * 64;
    const x = side * distance + Math.sin(z * 0.025) * 0.34;
    if (Math.abs(x + 7.5) < 4.8 && Math.abs(z - 52) < 4.4) continue;
    const vergeHeight = distance < 3.4 ? 1.05 : 1.18;
    const patchHeight = 0.9 + Math.sin(x * 0.34 + z * 0.19) * 0.18;
    grasses.push({
      x,
      y: terrainHeight(x, z) - 0.015,
      z,
      sx: range(0.9, 1.55),
      sy: range(0.65, 1.28) * vergeHeight * patchHeight,
      sz: range(0.9, 1.55),
      ry: random() * Math.PI * 2,
      color: new THREE.Color().setHSL(
        range(0.18, 0.25),
        range(0.025, 0.1),
        range(0.65, 0.92),
      ),
    });
  }
  for (let index = 0; index < 2100; index++) {
    const z = range(-230, 135);
    // Broken rather than continuous grassy center, with a few plants on the edges.
    if (Math.sin(z * 0.36) + Math.cos(z * 0.19) < -0.5) continue;
    const x = Math.sin(z * 0.024) * 0.35 + range(-0.28, 0.28);
    grasses.push({
      x,
      y: terrainHeight(x, z) + 0.015,
      z,
      sx: range(0.6, 1.0),
      sy: range(0.18, 0.5),
      sz: range(0.6, 1.0),
      ry: random() * Math.PI * 2,
    });
  }
  instanceField(group, grassTuftGeometry(), grassMaterial, grasses, {
    cellLength: 65,
    castShadow: false,
    name: "Curved meadow grass",
  });

  const fernMaterial = new THREE.MeshStandardMaterial({
    map: fernTexture(),
    color: "#dae1a8",
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 1,
  });
  addVegetationWind(fernMaterial, windTime, 0.045, true);
  const fernPieces = [];
  for (let frond = 0; frond < 7; frond++) {
    const geometry = new THREE.PlaneGeometry(0.9, 1.35, 1, 3);
    geometry.translate(0, 0.675, 0);
    geometry.rotateX(0.5);
    geometry.rotateY((frond / 7) * Math.PI * 2);
    fernPieces.push(geometry);
  }
  const ferns = [];
  for (let index = 0; index < 95; index++) {
    const x = (index % 2 ? 1 : -1) * range(7, 24),
      z = range(-230, 135);
    ferns.push({
      x,
      y: terrainHeight(x, z),
      z,
      s: range(0.3, 0.65),
      ry: random() * Math.PI * 2,
    });
  }
  instanceField(group, mergeGeometries(fernPieces), fernMaterial, ferns, {
    cellLength: 130,
    name: "Ferns",
  });

  return {
    update(time) {
      windTime.value = time;
    },
    treePositions: foreground,
  };
}

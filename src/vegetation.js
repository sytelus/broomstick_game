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

function crossedGrassGeometry() {
  const pieces = [];
  for (let index = 0; index < 3; index++) {
    // The asset is a broad clump. Three shallowly bent cards give parallax.
    const geometry = new THREE.PlaneGeometry(1.6, 0.9, 1, 2);
    geometry.translate(0, 0.45, 0);
    geometry.rotateY((index * Math.PI) / 3);
    const positions = geometry.attributes.position;
    const colors = [],
      normals = [];
    for (let vertex = 0; vertex < positions.count; vertex++) {
      const light = 0.63 + positions.getY(vertex) * 0.41;
      colors.push(light, light, light);
      normals.push(0, 1, 0);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(normals, 3),
    );
    pieces.push(geometry);
  }
  return mergeGeometries(pieces);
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
    map: assetTexture("/assets/meadow-grass.png"),
    alphaTest: 0.68,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 1,
    envMapIntensity: 0.3,
  });
  grassMaterial.alphaToCoverage = true;
  addVegetationWind(grassMaterial, windTime, 0.12, true);

  const barkMaterial = new THREE.MeshStandardMaterial({
    color: "#d3d0b4",
    map: assetTexture("/assets/bark-color.jpg", [1, 2]),
    normalMap: assetTexture("/assets/bark-normal.jpg", [1, 2], false),
    roughnessMap: assetTexture("/assets/bark-roughness.jpg", [1, 2], false),
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 1,
  });
  const branchGeometry = new THREE.CylinderGeometry(0.6, 1, 1, 9, 1);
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
    [18, 8, 23],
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

  for (const tree of trees) {
    const { x, z, height, detail } = tree;
    const y = terrainHeight(x, z);
    const leanX = range(-1.5, 1.5),
      leanZ = range(-1.5, 1.5);
    const trunkRadius = height * range(0.019, 0.026);
    const crownRadius = height * range(0.29, 0.36);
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
      const start = new THREE.Vector3(x, y + height * range(0.28, 0.48), z);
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
    // Irregular volume sampling breaks up the outline. The shaded inner crown
    // remains open geometry, while upper leaves receive a lighter vertex tint.
    const cardCount = Math.round(120 + detail * 420);
    for (let index = 0; index < cardCount; index++) {
      const angle = random() * Math.PI * 2;
      const vertical = range(-1, 1);
      const ringRadius = Math.sqrt(1 - vertical * vertical);
      const radius = Math.pow(random(), 0.3) * crownRadius;
      const lobe = 1 + Math.sin(angle * 3 + vertical * 2) * 0.13;
      const dx = Math.cos(angle) * ringRadius * radius * lobe;
      const dz = Math.sin(angle) * ringRadius * radius * lobe;
      const dy = vertical * radius * 0.75;
      const size = detail > 0.5 ? range(1.8, 3.0) : range(2.3, 3.7);
      const brightness = 0.66 + Math.max(0, vertical) * 0.24 + random() * 0.1;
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
          range(0.04, 0.17),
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
    [-8, 64, 1.5],
    [-14, 61, 2],
    [-12, 54, 2.2],
    [-6, 54, 1.2],
    [13, 65, 1.6],
    [19, 58, 2.2],
  ];
  for (let index = 0; index < 410; index++) {
    const z = range(-230, 135),
      side = index % 2 ? 1 : -1;
    const x = side * (range(8, 32) + Math.sin(z * 0.035) * 1.5);
    if (Math.abs(x + 10.3) < 5 && Math.abs(z - 61) < 5) continue;
    bushCenters.push([x, z, range(0.5, 2.1)]);
  }
  for (const [x, z, radius] of bushCenters) {
    for (let index = 0; index < 18; index++) {
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random()) * radius;
      shrubs.push({
        x: x + Math.cos(angle) * distance,
        y: terrainHeight(x, z) + radius * range(0.35, 0.9),
        z: z + Math.sin(angle) * distance,
        sx: radius * range(0.8, 1.25),
        sy: radius * range(0.7, 1.2),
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
  instanceField(group, cardGeometry, leafMaterial, shrubs, {
    cellLength: 100,
    name: "Hedgerow",
  });

  const grasses = [];
  for (let index = 0; index < 28000; index++) {
    const z = range(-245, 140);
    const side = random() < 0.5 ? -1 : 1;
    const x =
      side * (2.15 + Math.pow(random(), 2.35) * 68) +
      Math.sin(z * 0.025) * 0.34;
    if (Math.abs(x + 10.3) < 4.7 && Math.abs(z - 61) < 4.4) continue;
    const density = 0.7 + Math.sin(x * 0.4 + z * 0.17) * 0.15;
    grasses.push({
      x,
      y: terrainHeight(x, z),
      z,
      sx: range(0.8, 1.4),
      sy: range(0.55, 1.12) * density,
      sz: range(0.8, 1.4),
      ry: random() * Math.PI * 2,
      color: new THREE.Color().setHSL(
        range(0.19, 0.25),
        range(0.03, 0.12),
        range(0.8, 0.99),
      ),
    });
  }
  for (let index = 0; index < 1400; index++) {
    const z = range(-230, 135),
      x = Math.sin(z * 0.024) * 0.35 + range(-0.24, 0.24);
    grasses.push({
      x,
      y: terrainHeight(x, z) + 0.015,
      z,
      sx: range(0.15, 0.4),
      sy: range(0.08, 0.27),
      sz: range(0.15, 0.4),
      ry: random() * Math.PI * 2,
    });
  }
  instanceField(group, crossedGrassGeometry(), grassMaterial, grasses, {
    cellLength: 65,
    name: "Meadow grasses",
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
  for (let index = 0; index < 260; index++) {
    const x = (index % 2 ? 1 : -1) * range(4.4, 24),
      z = range(-230, 135);
    ferns.push({
      x,
      y: terrainHeight(x, z),
      z,
      s: range(0.5, 1.3),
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

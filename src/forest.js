import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  seededRandom,
  assetTexture,
  instanceField,
  addVegetationWind,
  grassTuftGeometry,
} from "./vegetation.js";

const TAU = Math.PI * 2;

/** Continuous taper and fluting avoid the seams of stacked cylinder trunks. */
function flowingWood(
  points,
  radius,
  { segments = 36, sides = 12, root = false, phase = 0 } = {},
) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((point) => new THREE.Vector3(...point)),
  );
  const geometry = new THREE.TubeGeometry(curve, segments, 1, sides, false);
  const positions = geometry.attributes.position;
  const uvs = geometry.attributes.uv;
  const colors = [];
  const vertex = new THREE.Vector3();
  const color = new THREE.Color();
  const bark = new THREE.Color("#a4afa7");
  const moss = new THREE.Color("#6e926c");
  const length = curve.getLength();
  for (let ring = 0; ring <= segments; ring++) {
    const progress = ring / segments;
    const center = curve.getPointAt(progress);
    const taper = root
      ? Math.pow(1 - progress, 0.8) * 0.94 + 0.035
      : (1 - progress * 0.82) * (1 + 0.55 * Math.exp(-progress * 22));
    for (let side = 0; side <= sides; side++) {
      const index = ring * (sides + 1) + side;
      const angle = (side / sides) * TAU;
      const fluting =
        1 +
        Math.cos(angle * 5 + phase + progress * 1.8) * 0.08 +
        Math.cos(angle * 9 - progress * 3) * 0.025;
      vertex
        .fromBufferAttribute(positions, index)
        .sub(center)
        .multiplyScalar(radius * taper * fluting)
        .add(center);
      positions.setXYZ(index, vertex.x, vertex.y, vertex.z);
      uvs.setXY(
        index,
        (side / sides) * Math.max(1, radius * 1.35),
        (progress * length) / 4,
      );
      const mossAmount = root
        ? 0.6 + Math.sin(angle) * 0.18
        : Math.exp(-progress * 12) * (0.45 + Math.sin(angle + phase) * 0.2);
      color.copy(bark).lerp(moss, mossAmount);
      colors.push(color.r, color.g, color.b);
    }
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Real pinnate leaves make a fern silhouette at close range, without a rectangle. */
function fernGeometry() {
  const positions = [],
    colors = [],
    indices = [];
  const color = new THREE.Color();
  const dark = new THREE.Color("#345c4c");
  const light = new THREE.Color("#70956b");
  function quad(a, b, c, d, shade) {
    const index = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    color.copy(dark).lerp(light, shade);
    for (let point = 0; point < 4; point++)
      colors.push(color.r, color.g, color.b);
    indices.push(index, index + 1, index + 2, index, index + 2, index + 3);
  }
  for (let frond = 0; frond < 6; frond++) {
    const angle = (frond / 6) * TAU + Math.sin(frond * 4) * 0.12;
    const length = 0.77 + Math.sin(frond * 2.7) * 0.13;
    const point = (progress, sideways = 0, forward = 0) => {
      const radius = progress * length + forward;
      return [
        Math.cos(angle) * radius + Math.sin(angle) * sideways,
        Math.sin(progress * Math.PI * 0.8) * (0.63 + frond * 0.025),
        Math.sin(angle) * radius - Math.cos(angle) * sideways,
      ];
    };
    for (let segment = 0; segment < 10; segment++) {
      const progress = segment / 10;
      quad(
        point(progress, -0.005),
        point(progress, 0.005),
        point(progress + 0.1, 0.003),
        point(progress + 0.1, -0.003),
        progress * 0.8,
      );
    }
    for (let pair = 1; pair < 10; pair++) {
      const progress = pair / 10;
      const length = Math.sin(progress * Math.PI) * 0.25;
      for (const side of [-1, 1]) {
        const base = point(progress);
        const front = point(progress + 0.016, side * length * 0.55, 0.026);
        const tip = point(progress + 0.045, side * length, 0.052);
        const back = point(progress - 0.016, side * length * 0.55, -0.008);
        front[1] += 0.025;
        tip[1] += 0.045;
        quad(base, front, tip, back, 0.24 + progress * 0.63);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function fairyWingGeometry() {
  const positions = [],
    indices = [],
    colors = [];
  const base = new THREE.Color("#e7f4f5");
  const edge = new THREE.Color("#b95bd3");
  const color = new THREE.Color();
  for (let row = 0; row <= 10; row++) {
    const t = row / 10;
    const width = Math.sin(Math.PI * t) * (0.11 + t * 0.06);
    color.copy(base).lerp(edge, t * 0.9);
    for (const side of [-1, 1]) {
      positions.push(t * 0.72, Math.sin(t * Math.PI) * 0.06, side * width);
      colors.push(color.r, color.g, color.b);
    }
    if (row < 10) {
      const index = row * 2;
      indices.push(
        index,
        index + 1,
        index + 2,
        index + 1,
        index + 3,
        index + 2,
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A shaded, root-filled forest with an open central volume for the flight route. */
export function createForest() {
  const group = new THREE.Group();
  group.name = "Ancient flowing-root forest";
  const random = seededRandom(207);
  const range = (minimum, maximum) => minimum + random() * (maximum - minimum);
  const windTime = { value: 0 };
  const colliders = [];

  function groundHeight(x, z) {
    const bank = THREE.MathUtils.smoothstep(Math.abs(x), 5, 22);
    const floor =
      -0.65 +
      Math.sin(z * 0.041 + x * 0.08) * 0.55 +
      Math.cos(z * 0.075 - x * 0.13) * 0.3;
    return (
      floor +
      bank *
        (1.5 +
          Math.sin(x * 0.055 + z * 0.027) * 2.8 +
          Math.cos(z * 0.057 - x * 0.043) * 1.7)
    );
  }

  const bark = new THREE.MeshStandardMaterial({
    color: "#c0d0cb",
    vertexColors: true,
    map: assetTexture("/assets/bark-color.jpg"),
    normalMap: assetTexture("/assets/bark-normal.jpg", [1, 1], false),
    roughnessMap: assetTexture("/assets/bark-roughness.jpg", [1, 1], false),
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 1,
    envMapIntensity: 0.4,
  });
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: "#7eaaa0",
    map: assetTexture("/assets/path-color.jpg", [48, 76]),
    normalMap: assetTexture("/assets/path-normal.jpg", [48, 76], false),
    roughnessMap: assetTexture("/assets/path-roughness.jpg", [48, 76], false),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 1,
    envMapIntensity: 0.35,
  });
  const terrain = new THREE.PlaneGeometry(360, 510, 130, 180);
  terrain.rotateX(-Math.PI / 2);
  const terrainPositions = terrain.attributes.position;
  for (let index = 0; index < terrainPositions.count; index++) {
    const x = terrainPositions.getX(index),
      z = terrainPositions.getZ(index) - 95;
    terrainPositions.setXYZ(index, x, groundHeight(x, z), z);
  }
  terrain.computeVertexNormals();
  const floor = new THREE.Mesh(terrain, groundMaterial);
  floor.receiveShadow = true;
  group.add(floor);

  const leafMaterial = new THREE.MeshStandardMaterial({
    color: "#b4ccc0",
    map: assetTexture("/assets/leafy-branch.png"),
    alphaTest: 0.48,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 1,
    envMapIntensity: 0.25,
  });
  addVegetationWind(leafMaterial, windTime, 0.045);
  const leaves = [],
    woodCells = new Map();
  const heroTrees = [
    [-18, 102, 72, 5.7],
    [20, 91, 79, 6.0],
    [-13, 53, 74, 4.4],
    [19, 31, 81, 5.0],
    [-24, 4, 84, 5.6],
    [15, -25, 70, 4.5],
    [-17, -57, 78, 5.3],
    [22, -91, 82, 5.8],
    [-14, -121, 71, 4.6],
    [17, -154, 76, 5.0],
    [-21, -188, 82, 5.4],
    [25, -224, 86, 5.4],
  ];
  const trees = heroTrees.map(([x, z, height, radius]) => ({
    x,
    z,
    height,
    radius,
    hero: true,
  }));
  for (let index = 0; index < 116; index++) {
    const side = index % 2 ? 1 : -1;
    trees.push({
      x: side * range(31, 155),
      z: range(-325, 150),
      height: range(44, 85),
      radius: range(1.7, 3.7),
      hero: false,
    });
  }
  function addWood(points, radius, options = {}) {
    const cell = Math.floor(points[0][2] / 110);
    if (!woodCells.has(cell)) woodCells.set(cell, []);
    woodCells.get(cell).push(flowingWood(points, radius, options));
  }
  function leafLobe(center, radius, count, size) {
    for (let leaf = 0; leaf < count; leaf++) {
      const angle = random() * TAU,
        vertical = range(-1, 1);
      const distance = Math.pow(random(), 0.34) * radius;
      const ring = Math.sqrt(1 - vertical * vertical);
      leaves.push({
        x: center[0] + Math.cos(angle) * ring * distance,
        y: center[1] + vertical * distance * 0.64,
        z: center[2] + Math.sin(angle) * ring * distance,
        sx: size * range(0.8, 1.3),
        sy: size * range(0.75, 1.2),
        sz: 1,
        rx: range(-1.4, 1.4),
        ry: random() * TAU,
        rz: random() * TAU,
        color: new THREE.Color().setHSL(
          0.3,
          range(0.01, 0.07),
          range(0.65, 0.92),
        ),
      });
    }
  }
  for (const [index, tree] of trees.entries()) {
    const { x, z, height, radius, hero } = tree;
    const y = groundHeight(x, z);
    const leanX = range(-5, 5),
      leanZ = range(-4, 4);
    const crownRadius = hero ? range(15, 22) : range(11, 18);
    const points = [
      [x, y - 0.35, z],
      [x + radius * 0.15, y + height * 0.12, z + 0.7],
      [x - radius * 0.16, y + height * 0.32, z - 0.5],
      [x + leanX * 0.5, y + height * 0.56, z + leanZ * 0.4],
      [x + leanX, y + height * 0.81, z + leanZ],
      [x + leanX + 1.3, y + height, z + leanZ + 1],
    ];
    addWood(points, radius, {
      segments: hero ? 56 : 30,
      sides: hero ? 18 : 11,
      phase: index,
    });
    colliders.push({ x, y: y + 6, z, radius: radius * 0.9 });
    const rootCount = hero ? 7 : 3;
    for (let root = 0; root < rootCount; root++) {
      const angle = (root * TAU) / rootCount + index * 0.72;
      const length = radius * range(2.5, 4.2);
      const tipX = x + Math.cos(angle) * length;
      const tipZ = z + Math.sin(angle) * length;
      addWood(
        [
          [
            x + Math.cos(angle) * radius * 0.4,
            y + radius * 0.7,
            z + Math.sin(angle) * radius * 0.4,
          ],
          [
            x + Math.cos(angle) * radius * 1.2,
            y + radius * 0.32,
            z + Math.sin(angle) * radius * 1.2,
          ],
          [
            x + Math.cos(angle + 0.16) * length * 0.65,
            groundHeight(tipX, tipZ) + 0.45,
            z + Math.sin(angle + 0.16) * length * 0.65,
          ],
          [tipX, groundHeight(tipX, tipZ) - 0.2, tipZ],
        ],
        radius * 0.45,
        {
          root: true,
          segments: hero ? 32 : 16,
          sides: hero ? 12 : 7,
          phase: angle,
        },
      );
    }
    const branchCount = hero ? 7 : 3;
    for (let branch = 0; branch < branchCount; branch++) {
      const angle = branch * 2.399 + index;
      const startY = y + height * range(0.45, 0.65);
      const tip = [
        x + Math.cos(angle) * crownRadius,
        y + height * range(0.83, 1.06),
        z + Math.sin(angle) * crownRadius,
      ];
      addWood(
        [
          [x + leanX * 0.35, startY, z + leanZ * 0.35],
          [
            x + Math.cos(angle) * crownRadius * 0.28,
            startY + height * 0.12,
            z + Math.sin(angle) * crownRadius * 0.26,
          ],
          [
            x + Math.cos(angle) * crownRadius * 0.7,
            tip[1] - height * 0.06,
            z + Math.sin(angle) * crownRadius * 0.7,
          ],
          tip,
        ],
        radius * 0.42,
        {
          root: true,
          segments: hero ? 30 : 16,
          sides: hero ? 11 : 7,
          phase: angle,
        },
      );
      leafLobe(tip, crownRadius * 0.46, hero ? 120 : 65, hero ? 2.5 : 3.2);
    }
    leafLobe(
      [x + leanX, y + height * 0.88, z + leanZ],
      crownRadius * 0.6,
      hero ? 190 : 85,
      hero ? 2.7 : 3.3,
    );
  }

  // A few immense flowing limbs frame the view; they never form repeated gates.
  for (const [side, z, lift] of [
    [-1, 80, 25],
    [1, -6, 29],
    [-1, -112, 26],
  ]) {
    addWood(
      [
        [side * 23, 5, z + 7],
        [side * 17, 16, z],
        [side * 7, lift, z - 13],
        [-side * 7, lift + 8, z - 28],
        [-side * 19, lift + 17, z - 47],
      ],
      4.4,
      { root: true, segments: 66, sides: 18, phase: z },
    );
    leafLobe([-side * 14, lift + 14, z - 34], 9, 165, 2.3);
  }
  // Low roots meander across the forest floor, beneath the 7m cinematic flight.
  for (const [side, z] of [
    [1, 61],
    [-1, -13],
    [1, -78],
    [-1, -147],
  ]) {
    addWood(
      [
        // Both ends disappear into the soil; no full-width cut floats beside the lane.
        [side * 26, groundHeight(side * 26, z + 8) - 2.4, z + 8],
        [side * 22, groundHeight(side * 22, z + 4) - 0.45, z + 4],
        [side * 17, 2.7, z],
        [side * 10, 1.7, z - 2],
        [side * 3, 0.8, z - 6],
        [-side * 5, 0.3, z - 11],
        [-side * 11, groundHeight(-side * 11, z - 17) - 0.35, z - 17],
      ],
      1.8,
      { root: true, segments: 42, sides: 12, phase: z },
    );
  }
  for (const [cell, pieces] of woodCells) {
    const geometry = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    const mesh = new THREE.Mesh(geometry, bark);
    mesh.name = `Continuous trunks and roots ${cell}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  instanceField(group, new THREE.PlaneGeometry(1, 1), leafMaterial, leaves, {
    cellLength: 110,
    castShadow: true,
    name: "Layered forest canopy",
  });

  const grassMaterial = new THREE.MeshStandardMaterial({
    color: "#9cbdb4",
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 1,
    envMapIntensity: 0.45,
    emissive: "#18342e",
    emissiveIntensity: 0.05,
  });
  addVegetationWind(grassMaterial, windTime, 0.055, true);
  const grassWind = grassMaterial.onBeforeCompile;
  grassMaterial.onBeforeCompile = (shader) => {
    grassWind(shader);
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
  grassMaterial.customProgramCacheKey = () => "shaded-forest-grass";
  const grasses = [];
  for (let index = 0; index < 14500; index++) {
    const close = index < 6500;
    const z = close ? range(25, 125) : range(-275, 145);
    const x =
      (random() < 0.5 ? -1 : 1) * Math.pow(random(), 1.1) * (close ? 31 : 75);
    // Dense moss banks alternate with quieter leaf litter, without a visible lane.
    const patch = 0.72 + Math.sin(x * 0.38 + z * 0.11) * 0.2;
    grasses.push({
      x,
      y: groundHeight(x, z) - 0.015,
      z,
      sx: range(0.6, 1.3),
      sy: range(0.28, 0.88) * patch,
      sz: range(0.6, 1.3),
      ry: random() * TAU,
      color: new THREE.Color().setHSL(0.36, 0.05, range(0.65, 0.9)),
    });
  }
  instanceField(group, grassTuftGeometry(), grassMaterial, grasses, {
    cellLength: 90,
    castShadow: false,
    name: "Real forest grass",
  });

  const fernMaterial = new THREE.MeshStandardMaterial({
    color: "#d2e0d9",
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 1,
    envMapIntensity: 0.45,
    emissive: "#13302c",
    emissiveIntensity: 0.04,
  });
  addVegetationWind(fernMaterial, windTime, 0.035, true);
  const ferns = [];
  for (let index = 0; index < 1950; index++) {
    const close = index < 850;
    const z = close ? range(24, 130) : range(-275, 145);
    const x = (random() < 0.5 ? -1 : 1) * range(2, close ? 30 : 65);
    ferns.push({
      x,
      y: groundHeight(x, z),
      z,
      sx: range(0.75, 1.65),
      sy: range(0.65, 1.5),
      sz: range(0.75, 1.65),
      ry: random() * TAU,
      color: new THREE.Color().setHSL(0.34, 0.05, range(0.72, 1)),
    });
  }
  instanceField(group, fernGeometry(), fernMaterial, ferns, {
    cellLength: 90,
    castShadow: false,
    name: "Pinnate woodland ferns",
  });

  // Rounded, textured moss mounds sink into the uneven floor around the roots.
  const mossGeometry = new THREE.IcosahedronGeometry(1, 2);
  const mossPositions = mossGeometry.attributes.position;
  for (let index = 0; index < mossPositions.count; index++) {
    const x = mossPositions.getX(index),
      y = mossPositions.getY(index),
      z = mossPositions.getZ(index);
    const noise = 1 + Math.sin(x * 5 + z * 3) * Math.cos(y * 7) * 0.12;
    mossPositions.setXYZ(index, x * noise, y * noise, z * noise);
  }
  mossGeometry.computeVertexNormals();
  const mossMaterial = new THREE.MeshStandardMaterial({
    color: "#729382",
    map: assetTexture("/assets/ground-color.jpg", [2, 2]),
    normalMap: assetTexture("/assets/ground-normal.jpg", [2, 2], false),
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 1,
    envMapIntensity: 0.35,
  });
  const mossMounds = [];
  for (let index = 0; index < 360; index++) {
    const x = (index % 2 ? -1 : 1) * range(5.8, 58),
      z = range(-270, 145);
    const size = range(0.5, 2.4);
    mossMounds.push({
      x,
      y: groundHeight(x, z) + size * 0.15,
      z,
      sx: size * range(1, 2.3),
      sy: size * 0.42,
      sz: size * range(0.8, 1.6),
      ry: random() * TAU,
    });
  }
  instanceField(group, mossGeometry, mossMaterial, mossMounds, {
    cellLength: 110,
    castShadow: true,
    name: "Moss-covered stones",
  });

  // Fallen leaves supply close floor detail, not a large repeating ground card.
  const litterGeometry = new THREE.BufferGeometry();
  litterGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [0, 0, -0.13, -0.065, 0.025, 0, 0, 0.018, 0.14, 0.065, 0.005, 0],
      3,
    ),
  );
  litterGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  litterGeometry.computeVertexNormals();
  const litter = [];
  for (let index = 0; index < 4200; index++) {
    const x = range(-22, 22),
      z = range(-260, 140);
    litter.push({
      x,
      y: groundHeight(x, z) + 0.035,
      z,
      s: range(0.7, 1.7),
      ry: random() * TAU,
      color: new THREE.Color().setHSL(
        range(0.12, 0.25),
        range(0.12, 0.3),
        range(0.14, 0.3),
      ),
    });
  }
  instanceField(
    group,
    litterGeometry,
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      side: THREE.DoubleSide,
      roughness: 1,
    }),
    litter,
    { cellLength: 110, name: "Woodland leaf litter" },
  );

  // A few delicate four-winged lights give scale without filling the view with icons.
  const wingGeometry = fairyWingGeometry();
  const wingMaterial = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    side: THREE.DoubleSide,
    emissive: "#b85cbd",
    emissiveIntensity: 0.85,
    transparent: true,
    opacity: 0.85,
    roughness: 0.45,
    depthWrite: false,
  });
  const bodyGeometry = new THREE.SphereGeometry(0.065, 8, 5);
  const bodyMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.3, 2.1, 1.9),
    toneMapped: false,
  });
  const fairies = Array.from({ length: 16 }, (_, index) => ({
    x: range(-11, 11),
    y: range(3.5, 13),
    z: index < 7 ? range(38, 100) : range(-205, 80),
    phase: random() * TAU,
  }));
  const fairyBodies = new THREE.InstancedMesh(
    bodyGeometry,
    bodyMaterial,
    fairies.length,
  );
  const fairyWings = new THREE.InstancedMesh(
    wingGeometry,
    wingMaterial,
    fairies.length * 4,
  );
  fairyBodies.name = "Luminous insect bodies";
  fairyWings.name = "Fluttering insect wings";
  // Their small animated population has a fixed broad flight envelope.
  fairyBodies.frustumCulled = fairyWings.frustumCulled = false;
  fairyBodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fairyWings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(fairyBodies, fairyWings);
  const pose = new THREE.Object3D(),
    wingPose = new THREE.Object3D();
  const instanceMatrix = new THREE.Matrix4();
  const bodyScale = new THREE.Matrix4().makeScale(0.65, 0.7, 2.8);

  return {
    group,
    colliders,
    groundHeight,
    update(time) {
      windTime.value = time;
      for (const [index, fairy] of fairies.entries()) {
        pose.position.set(
          fairy.x + Math.sin(time * 0.42 + fairy.phase) * 1.7,
          fairy.y + Math.sin(time * 0.75 + fairy.phase) * 0.55,
          fairy.z + Math.cos(time * 0.37 + fairy.phase) * 1.1,
        );
        pose.rotation.y = Math.sin(time * 0.2 + fairy.phase) * 0.6;
        pose.updateMatrix();
        fairyBodies.setMatrixAt(
          index,
          instanceMatrix.copy(pose.matrix).multiply(bodyScale),
        );
        let wingIndex = index * 4;
        for (const side of [-1, 1]) {
          for (const rear of [false, true]) {
            const flap =
              side *
              (0.15 +
                Math.sin(time * 12 + fairy.phase + (rear ? 0.7 : 0)) * 0.7);
            wingPose.rotation.set(
              0,
              (side < 0 ? Math.PI : 0) + side * (rear ? -0.5 : 0.35),
              flap,
              "ZYX",
            );
            wingPose.scale.set(rear ? 0.74 : 1, 1, rear ? 0.78 : 1);
            wingPose.updateMatrix();
            fairyWings.setMatrixAt(
              wingIndex++,
              instanceMatrix.copy(pose.matrix).multiply(wingPose.matrix),
            );
          }
        }
      }
      fairyBodies.instanceMatrix.needsUpdate =
        fairyWings.instanceMatrix.needsUpdate = true;
    },
  };
}

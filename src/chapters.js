import * as THREE from "three";
import { trainPosition } from "./actor-motion.js";
import { createForest } from "./forest.js";
import { createCloudSea } from "./clouds.js";
import { createCoast } from "./coast.js";
import { createCity } from "./city.js";
import {
  assetTexture,
  instanceField,
  addVegetationWind,
} from "./vegetation.js";

// Chapter dispatch and the railway. Large environments own their modules;
// repeated architecture and details use the shared instancing helpers.
import {
  rand,
  obstacleBox,
  moveObstacle,
  mat,
  batcher,
  terrain,
  beam,
  surfaceMaterial,
  puffField,
} from "./chapter-utils.js";
const V = new THREE.Vector3(),
  Q = new THREE.Quaternion();
const M = new THREE.Matrix4(),
  S = new THREE.Vector3();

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
  let manualTrainAnchor = null;
  let lastPlayerZ = null;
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
    motionState: () => ({ trainZ: train.position.z }),
    update(time, dt, player, motion) {
      wind.value = time;
      const chapterTime = Math.max(0, time);
      if (motion) {
        train.position.z = trainPosition(chapterTime, motion);
        manualTrainAnchor = null;
      } else {
        // Manual resume/recovery starts an encounter beside the current player.
        // Cinematic samples never depend on this manual-only anchor.
        const playerZ = player?.z ?? 85;
        if (!manualTrainAnchor || chapterTime < manualTrainAnchor.time || playerZ > (lastPlayerZ ?? playerZ) + 30)
          manualTrainAnchor = { time: chapterTime, z: playerZ + 8 };
        train.position.z = manualTrainAnchor.z - (chapterTime - manualTrainAnchor.time) * 9.2;
        lastPlayerZ = playerZ;
      }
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
  if (chapter === "coast") return createCoast(options);
  if (chapter === "clouds") return createCloudSea(options);
  if (chapter === "city") return createCity({ ...options, variant: "city" });
  if (chapter === "race") return createCity({ ...options, variant: "race" });
  return {
    group: new THREE.Group(),
    colliders: [],
    groundHeight: () => 0,
    getObstacles: () => [],
    update() {},
  };
}

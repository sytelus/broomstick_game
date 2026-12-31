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

/** Small cupped field flowers shared by the two countryside chapters. */
export function fieldFlowerGeometry(petalColor = "#d28cb2", height = 0.72) {
  const pieces = [];
  function piece(geometry, hex) {
    const color = new THREE.Color(hex);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let index = 0; index < colors.length; index += 3)
      colors.set([color.r, color.g, color.b], index);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    pieces.push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  const stem = new THREE.CylinderGeometry(0.004, 0.007, height, 4);
  stem.translate(0, height * 0.5, 0);
  piece(stem, "#597143");
  for (const side of [-1, 1]) {
    const leaf = new THREE.PlaneGeometry(0.035, 0.18, 1, 2);
    const p = leaf.attributes.position;
    for (let index = 0; index < p.count; index++) {
      const progress = p.getY(index) / 0.18 + 0.5;
      p.setXYZ(
        index,
        side * progress * 0.14,
        height * 0.4 + progress * 0.08,
        p.getX(index) * Math.sin(progress * Math.PI),
      );
    }
    leaf.computeVertexNormals();
    piece(leaf, "#68834a");
  }
  for (let petal = 0; petal < 6; petal++) {
    const geometry = new THREE.PlaneGeometry(0.078, 0.094, 2, 2);
    const p = geometry.attributes.position;
    for (let index = 0; index < p.count; index++) {
      const progress = p.getY(index) / 0.094 + 0.5;
      p.setXYZ(
        index,
        p.getX(index) * Math.sin((progress * 0.85 + 0.08) * Math.PI),
        height + progress * progress * 0.025,
        0.018 + progress * 0.094,
      );
    }
    geometry.rotateY((petal / 6) * TAU);
    geometry.computeVertexNormals();
    piece(geometry, petalColor);
  }
  const center = new THREE.SphereGeometry(0.019, 6, 3);
  center.scale(1, 0.4, 1);
  center.translate(0, height + 0.008, 0);
  piece(center, "#d8b968");
  return mergeGeometries(pieces);
}

/** Curved opaque blades, with wind and soft lighting on both leaf surfaces. */
export function countrysideGrass(
  group,
  groundHeight,
  random,
  windTime,
  {
    count = 19000,
    startZ = 145,
    endZ = -280,
    width = 72,
    nearWidth = 23,
    tint = "#f1f1d5",
    exclusion = () => false,
  } = {},
) {
  const range = (a, b) => a + random() * (b - a);
  const material = new THREE.MeshStandardMaterial({
    color: tint,
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 1,
    envMapIntensity: 0.5,
    emissive: "#3a4c29",
    emissiveIntensity: 0.035,
  });
  addVegetationWind(material, windTime, 0.1, true);
  const compileWind = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    compileWind(shader);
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
  material.customProgramCacheKey = () => "countryside-grass";
  const blades = [];
  for (let index = 0; index < count; index++) {
    const z = range(endZ, startZ);
    const widthAtPoint = index < count * 0.72 ? nearWidth : width;
    const x = range(-widthAtPoint, widthAtPoint);
    if (exclusion(x, z)) continue;
    blades.push({
      x,
      y: groundHeight(x, z) - 0.01,
      z,
      sx: range(0.8, 1.4),
      sy: range(0.42, 1.0),
      sz: range(0.8, 1.4),
      ry: random() * TAU,
      color: new THREE.Color().setHSL(0.22, 0.045, range(0.76, 1)),
    });
  }
  return instanceField(group, grassTuftGeometry(), material, blades, {
    cellLength: 80,
    name: "Windswept field grass",
  });
}

/** Continuous trunks and layered sprays; positions choose the chapter's tree line. */
export function ruralTreeField(
  group,
  groundHeight,
  random,
  windTime,
  positions,
) {
  const range = (a, b) => a + random() * (b - a);
  const bark = new THREE.MeshStandardMaterial({
    color: "#b5beb0",
    map: assetTexture("/assets/bark-color.jpg", [2, 4]),
    normalMap: assetTexture("/assets/bark-normal.jpg", [2, 4], false),
    roughness: 1,
    normalScale: new THREE.Vector2(0.7, 0.7),
  });
  const foliage = new THREE.MeshStandardMaterial({
    color: "#e0e8d3",
    map: assetTexture("/assets/leafy-branch.png"),
    alphaTest: 0.48,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 1,
    envMapIntensity: 0.35,
  });
  addVegetationWind(foliage, windTime, 0.045);
  const woodCells = new Map(),
    leaves = [];
  function wood(points, radius, cell, tipRadius = 0.15) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
    );
    const geometry = new THREE.TubeGeometry(curve, 22, 1, 9, false);
    const p = geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let ring = 0; ring <= 22; ring++) {
      const t = ring / 22,
        center = curve.getPointAt(t);
      const scale =
        radius * (1 - t * (1 - tipRadius)) * (1 + Math.exp(-t * 24) * 0.35);
      for (let side = 0; side <= 9; side++) {
        const index = ring * 10 + side;
        v.fromBufferAttribute(p, index)
          .sub(center)
          .multiplyScalar(scale)
          .add(center);
        p.setXYZ(index, v.x, v.y, v.z);
      }
    }
    geometry.computeVertexNormals();
    if (!woodCells.has(cell)) woodCells.set(cell, []);
    woodCells.get(cell).push(geometry);
  }
  for (const [index, position] of positions.entries()) {
    const [x, z, height = 18] = position;
    const y = groundHeight(x, z),
      radius = height * 0.026,
      crown = height * 0.33;
    const lean = range(-1.5, 1.5),
      cell = Math.floor(z / 120);
    wood(
      [
        [x, y, z],
        [x + 0.2, y + height * 0.3, z + 0.3],
        [x + lean, y + height * 0.7, z - 0.2],
        [x + lean * 1.2, y + height, z + 1],
      ],
      radius,
      cell,
    );
    for (let branch = 0; branch < 5; branch++) {
      const angle = branch * 2.399 + index;
      wood(
        [
          [x, y + height * 0.48, z],
          [
            x + Math.cos(angle) * crown * 0.55,
            y + height * 0.72,
            z + Math.sin(angle) * crown * 0.55,
          ],
          [
            x + Math.cos(angle) * crown,
            y + height * 0.87,
            z + Math.sin(angle) * crown,
          ],
        ],
        radius * 0.4,
        cell,
        0.08,
      );
    }
    for (let leaf = 0; leaf < 280; leaf++) {
      const lobe = leaf % 5,
        angle = lobe * 2.399 + index;
      const azimuth = random() * TAU,
        vertical = range(-1, 1);
      const distance = Math.pow(random(), 0.34) * crown * 0.66;
      const ring = Math.sqrt(1 - vertical * vertical),
        size = range(1.4, 2.7);
      leaves.push({
        x:
          x +
          Math.cos(angle) * crown * 0.45 +
          Math.cos(azimuth) * ring * distance,
        y: y + height * 0.77 + vertical * distance * 0.8,
        z:
          z +
          Math.sin(angle) * crown * 0.45 +
          Math.sin(azimuth) * ring * distance,
        sx: size,
        sy: size * range(0.8, 1.2),
        sz: 1,
        rx: range(-1.3, 1.3),
        ry: random() * TAU,
        rz: random() * TAU,
        color: new THREE.Color().setHSL(0.25, 0.04, range(0.68, 1)),
      });
    }
  }
  for (const [cell, pieces] of woodCells) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), bark);
    mesh.name = `Rural tree branches ${cell}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    pieces.forEach((piece) => piece.dispose());
  }
  instanceField(group, new THREE.PlaneGeometry(1, 1), foliage, leaves, {
    cellLength: 120,
    castShadow: true,
    name: "Country tree canopies",
  });
}

export function highlandTrackX(z) {
  return Math.sin((85 - z) * 0.017) * 4.3 + Math.sin(z * 0.038) * 1.2;
}

/** Three fine stems share one instance, so dense flowers need no extra draw calls. */
function highlandFlowerClusterGeometry(petalColor, height) {
  const pieces = [];
  function add(geometry, hex, x, z, rotation = 0) {
    geometry.rotateY(rotation);
    geometry.translate(x, 0, z);
    const color = new THREE.Color(hex);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let index = 0; index < colors.length; index += 3)
      colors.set([color.r, color.g, color.b], index);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    pieces.push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  for (let stem = 0; stem < 3; stem++) {
    const angle = stem * 2.399;
    const x = Math.cos(angle) * 0.26;
    const z = Math.sin(angle) * 0.26;
    const top = height * [0.83, 1, 0.69][stem];
    const stalk = new THREE.CylinderGeometry(0.0035, 0.006, top, 3);
    stalk.translate(0, top * 0.5, 0);
    add(stalk, "#587146", x, z);
    for (const side of [-1, 1]) {
      const leaf = new THREE.PlaneGeometry(0.045, 0.16);
      leaf.rotateX(-0.7);
      leaf.rotateZ(side * 0.55);
      leaf.translate(side * 0.055, top * 0.43, 0);
      add(leaf, "#6c854a", x, z, angle);
    }
    for (let petal = 0; petal < 5; petal++) {
      const geometry = new THREE.PlaneGeometry(0.105, 0.115, 1, 2);
      const positions = geometry.attributes.position;
      for (let vertex = 0; vertex < positions.count; vertex++) {
        const t = positions.getY(vertex) / 0.115 + 0.5;
        positions.setXYZ(vertex,
          positions.getX(vertex) * Math.sin((t * 0.85 + 0.08) * Math.PI),
          top + t * t * 0.035,
          0.014 + t * 0.115);
      }
      geometry.computeVertexNormals();
      add(geometry, petalColor, x, z, petal * TAU / 5 + angle);
    }
    const center = new THREE.CircleGeometry(0.021, 6);
    center.rotateX(-Math.PI / 2);
    center.translate(0, top + 0.008, 0);
    add(center, "#d6ba76", x, z);
  }
  const geometry = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  return geometry;
}

/** The sunny flower uplands continue all the way to the coastal descent. */
export function createHighlands(options = {}) {
  const group = new THREE.Group();
  group.name = "Windswept pink highlands";
  const random = seededRandom(443),
    range = (a, b) => a + random() * (b - a);
  const windTime = { value: 0 },
    colliders = [],
    obstacles = [];
  function groundHeight(x, z) {
    const distance = Math.abs(x - highlandTrackX(z));
    const valley =
      1.8 + Math.sin((85 - z) * 0.022) * 1.5 + Math.sin(z * 0.043) * 0.65;
    const banks = THREE.MathUtils.smoothstep(distance, 3, 37);
    return (
      valley +
      banks *
        (5 +
          Math.sin(x * 0.033 + z * 0.016) * 5.5 +
          Math.cos(z * 0.027 - x * 0.019) * 2.3 +
          Math.max(0, Math.abs(x) - 65) * 0.055)
    );
  }
  const turf = new THREE.MeshStandardMaterial({
    color: "#b8c7a4",
    map: assetTexture("/assets/ground-color.jpg", [64, 78]),
    normalMap: assetTexture("/assets/ground-normal.jpg", [64, 78], false),
    roughnessMap: assetTexture("/assets/ground-roughness.jpg", [64, 78], false),
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 1,
    vertexColors: true,
  });
  turf.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      float turf = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
      diffuseColor.rgb = vec3(.026,.052,.016) + turf * vec3(.61,.76,.36);
    `,
    );
  };
  turf.customProgramCacheKey = () => "highland-turf";
  const terrain = new THREE.PlaneGeometry(510, 620, 150, 190);
  terrain.rotateX(-Math.PI / 2);
  const terrainColors = [];
  for (let i = 0; i < terrain.attributes.position.count; i++) {
    const x = terrain.attributes.position.getX(i),
      z = terrain.attributes.position.getZ(i) - 110;
    terrain.attributes.position.setXYZ(i, x, groundHeight(x, z) - 0.055, z);
    const pasture = 0.83 + Math.sin(x * 0.031 + z * 0.044) * 0.08 +
      Math.cos(x * 0.071 - z * 0.018) * 0.055;
    terrainColors.push(pasture, pasture * 1.025, pasture * 0.96);
  }
  terrain.setAttribute("color", new THREE.Float32BufferAttribute(terrainColors, 3));
  terrain.computeVertexNormals();
  const ground = new THREE.Mesh(terrain, turf);
  ground.receiveShadow = true;
  group.add(ground);

  const dirt = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: assetTexture("/assets/dirt-color.jpg", [1, 105]),
    normalMap: assetTexture("/assets/dirt-normal.jpg", [1, 105], false),
    roughness: 1,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  dirt.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      float mineral = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
      diffuseColor.rgb = vec3(.14,.12,.08) + mineral * vec3(1.35,1.23,.9);
    `,
    );
  };
  dirt.customProgramCacheKey = () => "highland-pale-track";
  const lane = new THREE.PlaneGeometry(2.8, 450, 12, 260);
  lane.rotateX(-Math.PI / 2);
  for (let i = 0; i < lane.attributes.position.count; i++) {
    const z = lane.attributes.position.getZ(i) - 75;
    const localX = lane.attributes.position.getX(i);
    const x = localX * (1 + Math.sin(z * 0.14) * 0.09) + highlandTrackX(z);
    const rut = Math.exp(-Math.pow((Math.abs(localX) - 0.76) / 0.24, 2)) * 0.04;
    lane.attributes.position.setXYZ(i, x, groundHeight(x, z) + 0.025 - rut, z);
  }
  lane.computeVertexNormals();
  const path = new THREE.Mesh(lane, dirt);
  path.receiveShadow = true;
  group.add(path);

  countrysideGrass(group, groundHeight, random, windTime, {
    count: 23000,
    endZ: -285,
    width: 85,
    nearWidth: 15,
    exclusion: (x, z) => Math.abs(x - highlandTrackX(z)) < 1.35,
  });
  const flowerMaterial = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.9,
    envMapIntensity: 0.45,
  });
  addVegetationWind(flowerMaterial, windTime, 0.065, true);
  for (const [kind, color, count] of [
    [0, "#d196bb", 4600],
    [1, "#b9659d", 3200],
    [2, "#ecdce6", 1300],
  ]) {
    const flowers = [];
    for (let i = 0; i < count; i++) {
      const z = range(-265, 135);
      const nearTrack = i < count * 0.84;
      const distance = nearTrack ? range(1.85, 12) : range(12, 54);
      const x = highlandTrackX(z) + (random() < 0.5 ? -1 : 1) * distance;
      const patch =
        Math.sin(x * 0.15 + z * 0.045 + kind * 0.9) +
        Math.cos(z * 0.09 - x * 0.08);
      if (!nearTrack && patch < -0.4 && random() < 0.5) continue;
      flowers.push({
        x,
        y: groundHeight(x, z),
        z,
        sx: range(0.82, 1.35),
        sy: range(0.65, 1.25),
        sz: range(0.82, 1.35),
        ry: random() * TAU,
      });
    }
    instanceField(
      group,
      highlandFlowerClusterGeometry(color, kind === 1 ? 0.91 : 0.72),
      flowerMaterial,
      flowers,
      { cellLength: 80, name: "Pink highland flowers" },
    );
  }
  const rockGeometry = new THREE.IcosahedronGeometry(1, 2);
  for (let i = 0; i < rockGeometry.attributes.position.count; i++) {
    const p = rockGeometry.attributes.position,
      x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const noise = 1 + Math.sin(x * 5 + z * 3) * Math.cos(y * 7) * 0.12;
    p.setXYZ(i, x * noise, y * noise, z * noise);
  }
  rockGeometry.computeVertexNormals();
  const rockMaterial = new THREE.MeshStandardMaterial({
    color: "#b1b5a7",
    map: assetTexture("/assets/dirt-color.jpg", [2, 2]),
    normalMap: assetTexture("/assets/dirt-normal.jpg", [2, 2], false),
    roughness: 1,
  });
  const rocks = [];
  const outcrops = [
    [-15, 85],
    [17, 37],
    [-19, -18],
    [21, -82],
    [-17, -145],
    [18, -216],
  ];
  for (const [centerX, centerZ] of outcrops) {
    for (let i = 0; i < 18; i++) {
      const x = centerX + range(-5, 5),
        z = centerZ + range(-7, 7),
        radius = range(0.6, 2.6);
      const y = groundHeight(x, z);
      const rock = {
        x,
        y: y + radius * 0.25,
        z,
        sx: radius * range(1.1, 2),
        sy: radius * 0.7,
        sz: radius * range(0.9, 1.8),
        ry: random() * TAU,
      };
      rocks.push(rock);
      if (radius > 1.7) {
        const cosine = Math.cos(rock.ry),
          sine = Math.sin(rock.ry);
        const extentX = Math.hypot(rock.sx * cosine, rock.sz * sine) * 1.1;
        const extentZ = Math.hypot(rock.sx * sine, rock.sz * cosine) * 1.1;
        obstacles.push({
          minX: x - extentX,
          maxX: x + extentX,
          minY: y,
          maxY: rock.y + rock.sy * 1.1,
          minZ: z - extentZ,
          maxZ: z + extentZ,
        });
      }
    }
  }
  instanceField(group, rockGeometry, rockMaterial, rocks, {
    cellLength: 100,
    castShadow: true,
    name: "Weathered highland outcrops",
  });

  const trees = [];
  for (let i = 0; i < 100; i++)
    trees.push([
      (i % 2 ? -1 : 1) * range(58, 175),
      range(-340, 160),
      range(10, 22),
    ]);
  ruralTreeField(group, groundHeight, random, windTime, trees);
  for (let ridge = 0; ridge < 3; ridge++) {
    const hill = new THREE.PlaneGeometry(850, 190, 90, 24);
    hill.rotateX(-Math.PI / 2);
    const hillColors = [];
    for (let i = 0; i < hill.attributes.position.count; i++) {
      const p = hill.attributes.position,
        x = p.getX(i),
        localZ = p.getZ(i);
      const profile = Math.sin(((localZ + 95) / 190) * Math.PI);
      p.setXYZ(
        i,
        x,
        profile *
          (32 +
            ridge * 19 +
            Math.sin(x * 0.012 + ridge) * 19 +
            Math.sin(x * 0.034) * 7 +
            Math.sin(x * 0.069 + localZ * 0.025) * 3.5),
        localZ - 355 - ridge * 130,
      );
      const mottling = 0.75 + Math.sin(x * 0.045 + localZ * 0.039) * 0.14 +
        Math.cos(x * 0.093 - localZ * 0.071) * 0.075;
      hillColors.push(mottling, mottling * 1.035, mottling * 0.96);
    }
    hill.setAttribute("color", new THREE.Float32BufferAttribute(hillColors, 3));
    hill.computeVertexNormals();
    group.add(
      new THREE.Mesh(
        hill,
        new THREE.MeshStandardMaterial({
          color: ["#738c74", "#7d9891", "#93a9aa"][ridge],
          map: assetTexture("/assets/ground-color.jpg", [100, 24]),
          normalMap: assetTexture("/assets/ground-normal.jpg", [100, 24], false),
          normalScale: new THREE.Vector2(0.45, 0.45),
          vertexColors: true,
          roughness: 1,
        }),
      ),
    );
  }
  return {
    group,
    colliders,
    obstacles,
    groundHeight,
    update(time) {
      windTime.value = time;
    },
  };
}

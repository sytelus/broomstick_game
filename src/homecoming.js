import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  seededRandom,
  assetTexture,
  instanceField,
  addVegetationWind,
} from "./vegetation.js";
import {
  countrysideGrass,
  ruralTreeField,
  fieldFlowerGeometry,
} from "./highlands.js";

const TAU = Math.PI * 2;
const LANDING = { x: 0, y: 3.5, z: -195, radius: 3.2 };

/** The last country lane resolves into a warm home and a clear delivery landing. */
export function createHomecoming(options = {}) {
  const group = new THREE.Group();
  group.name = "Moonlit homecoming";
  const random = seededRandom(1729),
    range = (a, b) => a + random() * (b - a);
  const windTime = { value: 0 },
    colliders = [],
    obstacles = [];
  const landing = { ...LANDING };
  const trackX = (z) =>
    Math.sin((85 - z) * 0.019) *
    2.1 *
    THREE.MathUtils.smoothstep(z, -185, -145);
  function groundHeight(x, z) {
    const verge = THREE.MathUtils.smoothstep(Math.abs(x - trackX(z)), 4, 35);
    const floor =
      0.3 + Math.sin((85 - z) * 0.025) * 1.1 + Math.cos(z * 0.03) * 0.4;
    const rolling =
      floor +
      verge *
        (3.7 +
          Math.sin(x * 0.038 + z * 0.017) * 4 +
          Math.cos(z * 0.036 - x * 0.021) * 1.8 +
          Math.max(0, Math.abs(x) - 55) * 0.045);
    const awayFromLanding = THREE.MathUtils.smoothstep(
      Math.hypot(x, z - landing.z),
      8,
      28,
    );
    const awayFromHome = THREE.MathUtils.smoothstep(
      Math.hypot(x + 9, z + 204),
      6,
      13,
    );
    return rolling * awayFromLanding * awayFromHome;
  }
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: "#b6c9bf",
    map: assetTexture("/assets/ground-color.jpg", [58, 73]),
    normalMap: assetTexture("/assets/ground-normal.jpg", [58, 73], false),
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 1,
  });
  groundMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      float grass = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
      diffuseColor.rgb = vec3(.018,.028,.022) + grass * vec3(.45,.62,.45);
    `,
    );
  };
  groundMaterial.customProgramCacheKey = () => "moonlit-homecoming-turf";
  const terrain = new THREE.PlaneGeometry(460, 580, 140, 180);
  terrain.rotateX(-Math.PI / 2);
  for (let i = 0; i < terrain.attributes.position.count; i++) {
    const p = terrain.attributes.position,
      x = p.getX(i),
      z = p.getZ(i) - 100;
    p.setXYZ(i, x, groundHeight(x, z), z);
  }
  terrain.computeVertexNormals();
  const floor = new THREE.Mesh(terrain, groundMaterial);
  floor.receiveShadow = true;
  group.add(floor);

  const laneGeometry = new THREE.PlaneGeometry(3.15, 430, 12, 240);
  laneGeometry.rotateX(-Math.PI / 2);
  for (let i = 0; i < laneGeometry.attributes.position.count; i++) {
    const p = laneGeometry.attributes.position,
      z = p.getZ(i) - 70;
    const localX = p.getX(i),
      x = localX * (1 + Math.sin(z * 0.15) * 0.07) + trackX(z);
    p.setXYZ(i, x, groundHeight(x, z) + 0.025, z);
  }
  laneGeometry.computeVertexNormals();
  const laneMaterial = new THREE.MeshStandardMaterial({
    color: "#d6d2c5",
    map: assetTexture("/assets/dirt-color.jpg", [1.3, 95]),
    normalMap: assetTexture("/assets/dirt-normal.jpg", [1.3, 95], false),
    roughness: 0.85,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const lane = new THREE.Mesh(laneGeometry, laneMaterial);
  lane.receiveShadow = true;
  group.add(lane);

  const housePositions = [
    [-9, -204, 1],
    [-65, 71, 0.72],
    [83, 21, 0.66],
    [-76, -57, 0.76],
    [94, -111, 0.58],
    [-74, -211, 0.65],
  ];
  function clearOfBuildings(x, z) {
    return housePositions.some(
      ([hx, hz, scale]) =>
        Math.abs(x - hx) < 4.8 * scale && Math.abs(z - hz) < 4.6 * scale,
    );
  }
  countrysideGrass(group, groundHeight, random, windTime, {
    count: 23500,
    startZ: 140,
    endZ: -255,
    width: 78,
    nearWidth: 26,
    tint: "#bfd3ce",
    exclusion: (x, z) =>
      Math.abs(x - trackX(z)) < 1.5 ||
      Math.hypot(x, z - landing.z) < 3.6 ||
      clearOfBuildings(x, z),
  });
  const flowerMaterial = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 1,
    envMapIntensity: 0.55,
  });
  addVegetationWind(flowerMaterial, windTime, 0.035, true);
  for (const [color, count] of [
    ["#e4e9e1", 2100],
    ["#d6a5bb", 1500],
    ["#a0a0c0", 700],
  ]) {
    const flowers = [];
    for (let i = 0; i < count; i++) {
      const close = i < count * 0.7;
      const z = close ? range(-240, -95) : range(-255, 140);
      const x =
        (random() < 0.5 ? -1 : 1) * range(1.9, close ? 15 : 27) + trackX(z);
      if (clearOfBuildings(x, z) || Math.hypot(x, z - landing.z) < 3.7)
        continue;
      flowers.push({
        x,
        y: groundHeight(x, z),
        z,
        sx: range(0.7, 1.1),
        sy: range(0.7, 1.25),
        sz: range(0.7, 1.1),
        ry: random() * TAU,
      });
    }
    instanceField(
      group,
      fieldFlowerGeometry(color, 0.63),
      flowerMaterial,
      flowers,
      { cellLength: 90, name: "Moonlit meadow flowers" },
    );
  }

  const treePositions = [
    [-16, 111, 23],
    [19, 79, 25],
    [-18, 52, 28],
    [24, 16, 26],
    [-20, -22, 27],
    [20, -53, 25],
    [-17, -89, 28],
    [23, -121, 29],
    [-24, -153, 26],
    [18, -177, 27],
    [-24, -215, 30],
    [20, -225, 29],
  ];
  for (let i = 0; i < 87; i++)
    treePositions.push([
      (i % 2 ? -1 : 1) * range(38, 160),
      range(-310, 160),
      range(14, 26),
    ]);
  const woodland = ruralTreeField(group, groundHeight, random, windTime, treePositions, options);
  for (const [x, z, height] of treePositions.slice(0, 12)) {
    const y = groundHeight(x, z),
      radius = height * 0.035;
    obstacles.push({
      minX: x - radius,
      maxX: x + radius,
      minY: y,
      maxY: y + height * 0.7,
      minZ: z - radius,
      maxZ: z + radius,
    });
  }

  const hedgeMaterial = new THREE.MeshStandardMaterial({
    color: "#adc3b1",
    map: assetTexture("/assets/leafy-branch.png"),
    alphaTest: 0.48,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 1,
  });
  addVegetationWind(hedgeMaterial, windTime, 0.025);
  const hedges = [];
  for (let row = 0; row < 12; row++) {
    const side = row % 2 ? 1 : -1,
      centerZ = 110 - row * 31;
    for (let plant = 0; plant < 12; plant++) {
      const x = side * (11 + Math.sin(row * 1.6) * 2.3 + plant * 0.8);
      const z = centerZ + Math.sin(plant * 0.42) * 2;
      if (clearOfBuildings(x, z)) continue;
      for (let leaf = 0; leaf < 18; leaf++) {
        hedges.push({
          x: x + range(-0.7, 0.7),
          y: groundHeight(x, z) + range(0.45, 1.35),
          z: z + range(-0.7, 0.7),
          sx: range(0.8, 1.35),
          sy: range(0.8, 1.4),
          sz: 1,
          rx: range(-0.8, 0.8),
          ry: random() * TAU,
          rz: range(-0.6, 0.6),
          color: new THREE.Color().setHSL(0.3, 0.04, range(0.65, 0.92)),
        });
      }
    }
  }
  instanceField(group, new THREE.PlaneGeometry(1, 1), hedgeMaterial, hedges, {
    cellLength: 90,
    name: "Country hedgerows",
  });

  const architecture = new THREE.Group();
  group.add(architecture);
  const wood = new THREE.MeshStandardMaterial({
    color: "#9c9e88",
    roughness: 1,
    map: assetTexture("/assets/bark-color.jpg", [1, 3]),
  });
  const plaster = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 1,
    map: assetTexture("/assets/cottage-color.jpg", [2, 1.5]),
    normalMap: assetTexture("/assets/cottage-normal.jpg", [2, 1.5], false),
    normalScale: new THREE.Vector2(0.45, 0.45),
  });
  plaster.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      float plaster = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
      diffuseColor.rgb = vec3(.33,.32,.24) + plaster * vec3(.8,.76,.6);
    `,
    );
  };
  plaster.customProgramCacheKey = () => "warm-homecoming-plaster";
  const green = new THREE.MeshStandardMaterial({
    color: "#557963",
    roughness: 1,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: "#222a29",
    roughness: 0.8,
  });
  const roof = new THREE.MeshStandardMaterial({
    color: "#bf8f71",
    roughness: 1,
    map: assetTexture("/assets/roof-color.jpg", [3, 2]),
    normalMap: assetTexture("/assets/roof-normal.jpg", [3, 2], false),
  });
  const warmWindow = new THREE.MeshStandardMaterial({
    color: "#eac285",
    emissive: "#ffd18a",
    emissiveIntensity: 2.2,
    roughness: 0.5,
  });
  const trim = new THREE.MeshStandardMaterial({
    color: "#b9b6a0",
    roughness: 0.9,
  });
  function mesh(geometry, material, x, y, z, parent = architecture) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    object.castShadow = object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function box(x, y, z, w, h, d, material, parent = architecture) {
    return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);
  }
  function cottage(x, z, scale, detail) {
    const house = new THREE.Group();
    house.position.set(x, groundHeight(x, z), z);
    house.scale.setScalar(scale);
    architecture.add(house);
    box(0, 2.25, 0, 8.3, 4.5, 7.4, plaster, house);
    box(0, 0.2, 0, 8.6, 0.4, 7.7, trim, house);
    const pitch = Math.atan2(2.6, 4.15);
    const gables = new THREE.BufferGeometry();
    gables.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [
          -4.6, 4.5, -4.15, -4.6, 4.5, 4.15, -4.6, 7.1, 0, 4.6, 4.5, -4.15, 4.6,
          7.1, 0, 4.6, 4.5, 4.15,
        ],
        3,
      ),
    );
    gables.computeVertexNormals();
    mesh(gables, plaster, 0, 0, 0, house);
    for (const side of [-1, 1]) {
      const panel = box(0, 5.8, side * 2.075, 9.2, 0.14, 4.9, roof, house);
      panel.rotation.x = side * pitch;
      box(0, 4.47, side * 4.15, 9.3, 0.15, 0.18, wood, house);
    }
    if (detail) {
      const tile = new THREE.CylinderGeometry(
        0.14,
        0.14,
        0.52,
        7,
        1,
        true,
        Math.PI / 2,
        Math.PI,
      );
      tile.rotateX(Math.PI / 2);
      const tiles = [];
      for (const side of [-1, 1])
        for (let row = 0; row < 11; row++)
          for (let col = 0; col < 32; col++) {
            const t = tile.clone(),
              zz = side * (0.14 + row * 0.39);
            t.rotateX(side * pitch);
            t.translate(
              -4.4 + col * 0.282,
              7.1 - (Math.abs(zz) * 2.6) / 4.15 + 0.08,
              zz,
            );
            tiles.push(t);
          }
      mesh(mergeGeometries(tiles), roof, 0, 0, 0, house);
      tile.dispose();
      tiles.forEach((t) => t.dispose());
    }
    box(0, 1.45, 3.76, 1.6, 2.9, 0.15, dark, house);
    box(0, 1.4, 3.88, 1.3, 2.7, 0.12, wood, house);
    for (let x = -0.45; x <= 0.46; x += 0.3)
      box(x, 1.4, 3.96, 0.025, 2.55, 0.035, trim, house);
    for (const x of [-2.55, 2.55]) {
      box(x, 2.65, 3.78, 1.45, 1.75, 0.12, dark, house);
      box(x, 2.65, 3.86, 1.23, 1.53, 0.06, warmWindow, house);
      box(x, 2.65, 3.91, 0.07, 1.6, 0.05, trim, house);
      box(x, 2.65, 3.91, 1.3, 0.07, 0.05, trim, house);
      box(x, 1.76, 3.92, 1.7, 0.16, 0.38, trim, house);
      box(x, 3.6, 3.86, 1.7, 0.23, 0.24, trim, house);
      for (const side of [-1, 1]) {
        box(x + side * 0.98, 2.65, 3.85, 0.52, 1.8, 0.1, green, house);
        if (detail)
          for (let slat = 0; slat < 7; slat++)
            box(
              x + side * 0.98,
              1.95 + slat * 0.23,
              3.92,
              0.47,
              0.035,
              0.025,
              wood,
              house,
            );
      }
    }
    box(-1.7, 7.0, -0.6, 0.75, 2.4, 0.8, plaster, house);
    box(-1.7, 8.25, -0.6, 0.95, 0.2, 1.0, trim, house);
    const y = groundHeight(x, z);
    obstacles.push({
      minX: x - 4.5 * scale,
      maxX: x + 4.5 * scale,
      minY: y,
      maxY: y + 8.5 * scale,
      minZ: z - 4.2 * scale,
      maxZ: z + 4.2 * scale,
    });
    return house;
  }
  for (const [index, [x, z, scale]] of housePositions.entries())
    cottage(x, z, scale, index === 0);
  // More lights on the distant slopes read as villages through the night haze.
  for (let village = 0; village < 13; village++) {
    const x = (village % 2 ? -1 : 1) * range(115, 205),
      z = range(-330, 110);
    cottage(x, z, range(0.25, 0.48), false);
  }

  // Familiar silhouettes make the return read as the opening cottage at night.
  const millX = 15, millZ = -213, millScale = 0.85;
  const millY = groundHeight(millX, millZ);
  const mill = new THREE.Group();
  mill.position.set(millX, millY, millZ);
  mill.scale.setScalar(millScale);
  architecture.add(mill);
  mesh(new THREE.CylinderGeometry(1.35, 2.2, 10.5, 24), plaster, 0, 5.25, 0, mill);
  mesh(new THREE.ConeGeometry(1.9, 2.4, 24), roof, 0, 11.7, 0, mill);
  box(0, 1.3, 2.05, 1.05, 2.6, 0.16, wood, mill);
  for (const y of [4.3, 7, 9]) {
    const depth = 2.2 - y / 10.5 * 0.85;
    for (const x of [-0.7, 0.7]) {
      box(x, y, depth, 0.49, 0.84, 0.1, dark, mill);
      box(x, y, depth + 0.06, 0.3, 0.61, 0.05, warmWindow, mill);
    }
  }
  const sails = new THREE.Group();
  sails.name = "Homecoming windmill sails";
  sails.position.set(millX, millY + 9.4 * millScale, millZ + 1.9 * millScale);
  sails.scale.setScalar(millScale);
  group.add(sails);
  const sailWood = [], sailCanvas = [];
  function sailPart(parts, x, y, z, width, height, depth, angle) {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    geometry.translate(x, y, z);
    geometry.rotateZ(angle);
    parts.push(geometry);
  }
  for (let blade = 0; blade < 4; blade++) {
    const angle = blade * Math.PI / 2 + 0.25;
    sailPart(sailWood, 0, 3.1, 0, 0.12, 6.2, 0.14, angle);
    sailPart(sailCanvas, 0.48, 3.8, 0, 0.95, 4.4, 0.045, angle);
    for (let y = 1.6; y < 6.1; y += 0.47)
      sailPart(sailWood, 0.48, y, 0.055, 1.05, 0.035, 0.06, angle);
    for (const x of [0.02, 0.94])
      sailPart(sailWood, x, 3.8, 0.055, 0.04, 4.5, 0.07, angle);
  }
  const hub = new THREE.CylinderGeometry(0.27, 0.27, 0.65, 12);
  hub.rotateX(Math.PI / 2);
  sailWood.push(hub);
  for (const [parts, material] of [[sailWood, wood], [sailCanvas, trim]]) {
    mesh(mergeGeometries(parts), material, 0, 0, 0, sails);
    parts.forEach((part) => part.dispose());
  }
  obstacles.push({
    minX: millX - 2.2, maxX: millX + 2.2,
    minY: millY, maxY: millY + 12.9 * millScale,
    minZ: millZ - 2.2, maxZ: millZ + 2.2,
  }, {
    minX: millX - 5.5, maxX: millX + 5.5,
    minY: millY + 2.8, maxY: millY + 13.6,
    minZ: millZ + 1.25, maxZ: millZ + 1.95,
  });

  const laundryZ = -186;
  const lineStart = new THREE.Vector3(8.5, groundHeight(8.5, laundryZ) + 3.8, laundryZ);
  const lineEnd = new THREE.Vector3(21, groundHeight(21, laundryZ) + 3.8, laundryZ);
  for (const endpoint of [lineStart, lineEnd]) {
    box(endpoint.x, endpoint.y - 1.9, laundryZ, 0.13, 3.8, 0.13, wood);
    obstacles.push({
      minX: endpoint.x - 0.14, maxX: endpoint.x + 0.14,
      minY: endpoint.y - 3.8, maxY: endpoint.y,
      minZ: laundryZ - 0.14, maxZ: laundryZ + 0.14,
    });
  }
  const ropePoints = [];
  for (let index = 0; index <= 20; index++) {
    const t = index / 20;
    const point = lineStart.clone().lerp(lineEnd, t);
    point.y -= Math.sin(t * Math.PI) * 0.22;
    ropePoints.push(point);
  }
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePoints), 24, 0.016, 5),
    wood, 0, 0, 0);
  const laundryColors = ["#e9e4d6", "#768fa3", "#9a4653", "#d7c196", "#e5e5dc"];
  for (let index = 0; index < laundryColors.length; index++) {
    const width = index === 4 ? 2.15 : 1.55;
    const height = index === 4 ? 2.4 : 1.85;
    const geometry = new THREE.PlaneGeometry(width, height, 8, 10);
    geometry.translate(0, -height / 2, 0);
    const positions = geometry.attributes.position;
    for (let vertex = 0; vertex < positions.count; vertex++)
      positions.setZ(vertex, Math.sin(positions.getX(vertex) * 9) * 0.035);
    geometry.computeVertexNormals();
    const cloth = new THREE.MeshStandardMaterial({
      color: laundryColors[index], side: THREE.DoubleSide, roughness: 0.95,
    });
    cloth.onBeforeCompile = (shader) => {
      shader.uniforms.uLaundryTime = windTime;
      shader.vertexShader = `uniform float uLaundryTime;\n${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        float hanging = clamp(-position.y / 2.2, 0., 1.);
        transformed.z += hanging * (.17 * sin(uLaundryTime * 1.1 + position.x * 2.4)
          + .045 * sin(uLaundryTime * 2.3 + position.y * 6.));
      `);
    };
    cloth.customProgramCacheKey = () => "homecoming-laundry-wind";
    const t = (index + 0.75) / 5.7;
    const position = lineStart.clone().lerp(lineEnd, t);
    position.y -= Math.sin(t * Math.PI) * 0.22;
    const hangingCloth = mesh(geometry, cloth, position.x, position.y, laundryZ, group);
    hangingCloth.name = "Laundry on the final approach";
    hangingCloth.castShadow = false;
    for (const side of [-1, 1])
      box(position.x + side * width * 0.38, position.y + 0.015, laundryZ,
        0.055, 0.15, 0.07, wood);
  }

  const fencePosts = [],
    fenceRails = [];
  for (const side of [-1, 1]) {
    for (let z = -107; z > -190; z -= 3.4) {
      const x = side * 4.25 + trackX(z),
        y = groundHeight(x, z);
      fencePosts.push({
        x,
        y: y + 0.73,
        z,
        sx: range(0.17, 0.23),
        sy: range(1.45, 1.65),
        sz: 0.2,
        rz: range(-0.06, 0.06),
        ry: range(-0.08, 0.08),
      });
      for (const height of [0.47, 1.02])
        fenceRails.push({
          x,
          y: y + height,
          z: z - 1.7,
          sx: 0.11,
          sy: 0.12,
          sz: 3.47,
          rx: range(-0.015, 0.015),
        });
    }
  }
  instanceField(group, new THREE.BoxGeometry(1, 1, 1), wood, fencePosts, {
    cellLength: 100,
    castShadow: true,
    name: "Final approach fence posts",
  });
  instanceField(group, new THREE.BoxGeometry(1, 1, 1), wood, fenceRails, {
    cellLength: 100,
    castShadow: true,
    name: "Final approach fence rails",
  });

  const lampGlow = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { color: { value: new THREE.Color("#eecb8b") } },
    vertexShader: `varying vec2 vUv; void main(){vUv=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv; uniform vec3 color;
      void main(){float edge=max(0.,1.-length(vUv-.5)*2.);
      gl_FragColor=vec4(color,edge*edge*.24);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const lanternPositions = [];
  for (let index = 0; index < 10; index++) {
    const z = -58 - index * 14.5,
      x = (index % 2 ? -1 : 1) * 4.45 + trackX(z);
    lanternPositions.push([x, z]);
  }
  lanternPositions.push([-4.4, -195], [4.4, -195]);
  for (const [x, z] of lanternPositions) {
    const y = groundHeight(x, z);
    box(x, y + 1.15, z, 0.1, 2.3, 0.1, wood);
    box(x, y + 2.35, z, 0.42, 0.64, 0.42, dark);
    box(x, y + 2.35, z, 0.31, 0.49, 0.44, warmWindow);
    box(x, y + 2.35, z, 0.44, 0.49, 0.31, warmWindow);
    for (const dx of [-0.18, 0.18])
      for (const dz of [-0.18, 0.18])
        box(x + dx, y + 2.35, z + dz, 0.045, 0.68, 0.045, dark);
    mesh(new THREE.ConeGeometry(0.35, 0.3, 8), dark, x, y + 2.83, z);
    const lightPool = mesh(
      new THREE.CircleGeometry(2.3, 32),
      lampGlow,
      x,
      y + 0.04,
      z,
      group,
    );
    lightPool.rotation.x = -Math.PI / 2;
    lightPool.castShadow = false;
  }
  // Local light is reserved for the home and landing; distant lamps use emissive glass.
  for (const [x, y, z, intensity] of [
    [-9, 3.8, -198, 16],
    [-4.5, 2.5, -195, 5],
    [4.4, 2.5, -195, 5],
  ]) {
    const light = new THREE.PointLight("#ffd296", intensity, 18, 2);
    light.position.set(x, groundHeight(x, z) + y, z);
    group.add(light);
  }
  // A small mailbox beside the gate makes the delivery destination legible.
  box(-4.5, 0.7, -194, 0.15, 1.4, 0.15, wood);
  box(-4.5, 1.55, -194, 0.72, 0.45, 0.48, green);
  box(-4.5, 1.53, -193.74, 0.55, 0.035, 0.035, dark);
  box(-4.08, 1.85, -194, 0.035, 0.55, 0.035, trim);
  box(-3.98, 2.08, -194, 0.2, 0.14, 0.04, warmWindow);

  const ringMaterial = new THREE.MeshStandardMaterial({
    color: "#c3dec4",
    emissive: "#88bfa2",
    emissiveIntensity: 1.4,
    roughness: 0.45,
  });
  const deliveryRing = new THREE.Mesh(
    new THREE.TorusGeometry(landing.radius, 0.045, 8, 96),
    ringMaterial,
  );
  deliveryRing.rotation.x = -Math.PI / 2;
  deliveryRing.position.set(landing.x, 0.08, landing.z);
  deliveryRing.name = "Delivery landing circle";
  group.add(deliveryRing);
  const landingDisc = new THREE.Mesh(
    new THREE.CircleGeometry(landing.radius - 0.15, 80),
    new THREE.MeshBasicMaterial({
      color: "#9ac6a8",
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
    }),
  );
  landingDisc.rotation.x = -Math.PI / 2;
  landingDisc.position.set(0, 0.045, landing.z);
  group.add(landingDisc);

  // Merge static architectural pieces by material to keep the cottage detail cheap.
  architecture.updateMatrixWorld(true);
  const batches = new Map(),
    originals = [];
  architecture.traverse((object) => {
    if (!object.isMesh) return;
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    if (!geometry.attributes.uv)
      geometry.setAttribute(
        "uv",
        new THREE.BufferAttribute(
          new Float32Array(geometry.attributes.position.count * 2),
          2,
        ),
      );
    const key = object.material.uuid;
    if (!batches.has(key))
      batches.set(key, { material: object.material, pieces: [] });
    batches
      .get(key)
      .pieces.push(geometry.index ? geometry.toNonIndexed() : geometry);
    originals.push(object);
  });
  originals.forEach((object) => object.removeFromParent());
  for (const { material, pieces } of batches.values()) {
    const object = new THREE.Mesh(mergeGeometries(pieces), material);
    object.castShadow = object.receiveShadow = true;
    group.add(object);
    pieces.forEach((piece) => piece.dispose());
  }

  const motePositions = [],
    phases = [];
  for (let i = 0; i < 280; i++) {
    const x = range(-24, 24),
      z = range(-240, 130);
    motePositions.push(x, groundHeight(x, z) + range(0.65, 4.5), z);
    phases.push(random() * TAU);
  }
  const motes = new THREE.BufferGeometry();
  motes.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(motePositions, 3),
  );
  motes.setAttribute("phase", new THREE.Float32BufferAttribute(phases, 1));
  const moteMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: windTime },
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float uTime; attribute float phase; varying float vLight;
      void main(){ vec3 p=position; p.x+=sin(uTime*.4+phase)*.28;
      p.y+=sin(uTime*.65+phase)*.15; vLight=.25+.75*pow(.5+.5*sin(uTime*1.1+phase),3.);
      vec4 view=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(55./max(1.,-view.z),1.,4.); }`,
    fragmentShader: `varying float vLight; void main(){float r=length(gl_PointCoord-.5)*2.;
      if(r>1.)discard; gl_FragColor=vec4(.8,1.,.72,(1.-r)*vLight);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  group.add(new THREE.Points(motes, moteMaterial));

  return {
    group,
    groundHeight,
    colliders,
    obstacles,
    landing,
    ready: woodland.ready,
    setQuality: woodland.setQuality,
    dispose: woodland.dispose,
    update(time, dt, player) {
      windTime.value = time;
      woodland.update(time, dt, player);
      sails.rotation.z = time * 0.11;
      ringMaterial.emissiveIntensity = 1.1 + Math.sin(time * 1.2) * 0.2;
      landingDisc.material.opacity = 0.045 + Math.sin(time * 1.2) * 0.01;
    },
  };
}

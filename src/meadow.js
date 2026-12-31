import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { createPasture } from "./pasture.js";
import { createTrailSurface } from "./trail-surface.js";
import { createModelTreeField } from "./model-assets.js";
import {
  seededRandom,
  canvasTexture,
  assetTexture,
  instanceField,
  createVegetation,
  addVegetationWind,
} from "./vegetation.js";

/** A continuous wildflower lane, with close scenery modeled in world units. */
export function createMeadow(options = {}) {
  const group = new THREE.Group();
  group.name = "Wildflower valley";
  const colliders = [];
  const random = seededRandom(425716);
  const range = (a, b) => a + random() * (b - a);
  const mats = {};
  const flowerWind = { value: 0 };

  function mat(color, extra = {}) {
    if (!Object.keys(extra).length) {
      return (mats[color] ??= new THREE.MeshStandardMaterial({
        color,
        roughness: 0.92,
      }));
    }
    return new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...extra });
  }
  const woodMap = assetTexture("/assets/bark-color.jpg", [1, 3]);
  const bark = mat("#b4a88d", { map: woodMap });
  const darkwood = mat("#c6c8b6", { map: woodMap });
  const wood = mat("#e0dcc0", { map: woodMap });
  for (const material of [darkwood, wood]) {
    material.normalMap = assetTexture("/assets/bark-normal.jpg", [1, 3], false);
    material.roughnessMap = assetTexture("/assets/bark-roughness.jpg", [1, 3], false);
    material.normalScale = new THREE.Vector2(.48, .48);
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        #include <map_fragment>
        float grain = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
        diffuseColor.rgb = vec3(.13, .135, .115) + grain * vec3(1.25, 1.2, 1.03);
      `,
      );
    };
    material.customProgramCacheKey = () => "weathered-grey-wood-v2";
  }
  const cream = mat("#e7dfbd"),
    green = mat("#557762"),
    dark = mat("#273c39");
  const roofmat = mat("#e0b091", {
      map: assetTexture("/assets/roof-color.jpg", [3, 2]),
      normalMap: assetTexture("/assets/roof-normal.jpg", [3, 2], false),
      normalScale: new THREE.Vector2(0.55, 0.55),
    }),
    straw = mat("#c0ac5d");

  function mesh(geometry, material, x = 0, y = 0, z = 0, parent = group) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function box(x, y, z, width, height, depth, material, parent = group) {
    return mesh(
      new THREE.BoxGeometry(width, height, depth),
      material,
      x,
      y,
      z,
      parent,
    );
  }
  function beam(start, end, radius, material, parent = group) {
    const a = new THREE.Vector3(...start),
      b = new THREE.Vector3(...end);
    const delta = b.clone().sub(a);
    const object = mesh(
      new THREE.CylinderGeometry(radius * 0.82, radius, delta.length(), 8),
      material,
      0,
      0,
      0,
      parent,
    );
    object.position.copy(a.add(b).multiplyScalar(0.5));
    object.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      delta.normalize(),
    );
    return object;
  }
  function terrainY(x, z) {
    const verge = THREE.MathUtils.smoothstep(Math.abs(x), 3, 26);
    const hills =
      Math.sin(x * 0.037 + z * 0.021) * 1.7 + Math.cos(z * 0.031) * 1.4;
    const shoulder = Math.max(0, Math.abs(x) - 42) * 0.12;
    return verge * (hills + shoulder) + Math.sin(z * 0.07) * 0.035;
  }
  function paintTexture(size, painter, repeatX = 1, repeatY = 1) {
    return canvasTexture(size, painter, [repeatX, repeatY]);
  }
  function instances(geometry, material, items, castShadow = false) {
    return instanceField(group, geometry, material, items, {
      cellLength: 0,
      castShadow,
    });
  }

  const groundMaterial = mat("#b6c59a", {
    map: assetTexture("/assets/ground-color.jpg", [58, 65]),
    normalMap: assetTexture("/assets/ground-normal.jpg", [58, 65], false),
    roughnessMap: assetTexture("/assets/ground-roughness.jpg", [58, 65], false),
    normalScale: new THREE.Vector2(0.6, 0.6),
  });
  groundMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      float turfDetail = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
      diffuseColor.rgb = vec3(.018, .038, .012) + turfDetail * vec3(.5, .65, .3);
    `,
    );
  };
  groundMaterial.customProgramCacheKey = () => "living-green-turf";
  const groundGeo = new THREE.PlaneGeometry(460, 520, 110, 130);
  groundGeo.rotateX(-Math.PI / 2);
  const groundVertices = groundGeo.attributes.position;
  for (let index = 0; index < groundVertices.count; index++) {
    const x = groundVertices.getX(index),
      z = groundVertices.getZ(index) - 80;
    groundVertices.setXYZ(index, x, terrainY(x, z) - 0.07, z);
  }
  groundGeo.computeVertexNormals();
  mesh(groundGeo, groundMaterial).castShadow = false;

  group.add(createTrailSurface(terrainY));

  const vegetation = createVegetation(group, terrainY, random, { trees: false });
  const treePositions = vegetation.treePositions.map(([x, z, height], index) => ({
    x, z, height,
    species: index % 3 === 0 ? "beech" : "maple",
  }));
  // Keep the view above the lane open; the closest crowns frame its sides.
  Object.assign(treePositions[0], { x: -24, z: 101, height: 24 });
  Object.assign(treePositions[4], { x: 25, z: 37, height: 22 });
  Object.assign(treePositions[5], { x: 43, z: 81, height: 24 });
  treePositions.push(
    { x: -24, z: 76, height: 23, species: "chestnut" },
    { x: -27, z: 33, height: 25, species: "chestnut" },
  );
  const treeRandom = seededRandom(51449);
  for (let index = 0; index < 72; index++) {
    const side = index % 2 ? -1 : 1;
    treePositions.push({
      x: side * (32 + treeRandom() * 72),
      z: 140 - treeRandom() * 410,
      height: 13 + treeRandom() * 16,
      species: index % 4 === 0 ? "beech" : "maple",
      rotation: treeRandom() * Math.PI * 2,
    });
  }
  const woodland = createModelTreeField({
    positions: treePositions,
    groundHeight: terrainY,
    colliders,
    quality: options.quality,
  });
  group.add(woodland.group);

  // Small, distinct blooms sit on bending stems instead of forming a flat carpet.
  function flowerGeo(type) {
    const pieces = [];
    const height = type === 0 ? 1.02 : type === 1 ? .78 : .59;
    const petalColor = ["#e93e24", "#fffbed", "#f0c12f"][type];
    for (let segment = 0; segment < 3; segment++) {
      const stem = new THREE.CylinderGeometry(
        0.004,
        0.006,
        height / 3 + 0.006,
        4,
      );
      stem.rotateZ(-0.055 * segment);
      stem.translate(segment * 0.009, ((segment + 0.5) * height) / 3, 0);
      pieces.push({ geometry: stem, color: "#607c40" });
    }
    for (let leaf = 0; leaf < 3; leaf++) {
      const side = leaf % 2 ? 1 : -1;
      const y = height * (0.25 + leaf * 0.17);
      const leafGeo = new THREE.BufferGeometry();
      leafGeo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(
          [
            0,
            y,
            0,
            side * 0.075,
            y + 0.045,
            0.018,
            side * 0.17,
            y + 0.11,
            0.008,
            side * 0.075,
            y + 0.045,
            -0.018,
          ],
          3,
        ),
      );
      leafGeo.setIndex([0, 1, 2, 0, 2, 3]);
      leafGeo.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute([0, 0, 0.5, 0, 1, 1, 0.5, 1], 2),
      );
      leafGeo.computeVertexNormals();
      pieces.push({ geometry: leafGeo, color: "#58723d" });
    }
    const petalCount = [4, 13, 5][type];
    const outerRadius = [.205, .112, .08][type];
    const innerRadius = [.025, .022, .014][type];
    const width = [.29, .032, .066][type];
    for (let petal = 0; petal < petalCount; petal++) {
      const angle = (petal / petalCount) * Math.PI * 2;
      const geometry = new THREE.PlaneGeometry(
        width,
        outerRadius - innerRadius,
        4,
        4,
      );
      const positions = geometry.attributes.position;
      for (let vertex = 0; vertex < positions.count; vertex++) {
        const progress =
          positions.getY(vertex) / (outerRadius - innerRadius) + 0.5;
        const edge = Math.pow(Math.sin((progress * .83 + .09) * Math.PI), type === 0 ? .45 : .7);
        const x = positions.getX(vertex) * edge;
        const y =
          height +
          (type === 0 ? .064 : .014) * progress * progress +
          Math.abs(x) * .18 + Math.sin(x * 43 + petal * 1.7) * .009 * progress;
        positions.setXYZ(
          vertex,
          x,
          y,
          innerRadius + progress * (outerRadius - innerRadius),
        );
      }
      geometry.rotateY(angle);
      geometry.translate(0.02, 0, 0);
      geometry.computeVertexNormals();
      pieces.push({ geometry, color: petalColor, petal: true });
    }
    const center = new THREE.SphereGeometry(type === 0 ? .031 : .022, 10, 5);
    center.scale(1, 0.45, 1);
    center.translate(0.02, height + 0.008, 0);
    pieces.push({
      geometry: center,
      color: type === 0 ? "#3b332b" : "#b99232",
    });
    for (const { geometry, color, petal } of pieces) {
      const c = new THREE.Color(color);
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      for (let index = 0; index < colors.length; index += 3) {
        const vertex = index / 3;
        const distance = Math.hypot(geometry.attributes.position.getX(vertex) - .02, geometry.attributes.position.getZ(vertex));
        const shade = petal ? .72 + .28 * Math.min(1, distance / outerRadius) : 1;
        colors.set([c.r * shade, c.g * shade, c.b * shade], index);
      }
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    return mergeGeometries(pieces.map(({ geometry }) => geometry));
  }
  const flowerMaterial = mat("#ffffff", {
    vertexColors: true,
    side: THREE.DoubleSide,
    envMapIntensity: .65,
    emissive: "#4f3c25", emissiveIntensity: .025,
  });
  addVegetationWind(flowerMaterial, flowerWind, 0.032, true);
  for (let type = 0; type < 3; type++) {
    const blooms = [];
    const count = [1250, 2200, 2600][type];
    let patchX = 0,
      patchZ = 0;
    for (let index = 0; index < count; index++) {
      const close = index < count * 0.65;
      const patchSize = type === 0 ? 1 : 5;
      if (index % patchSize === 0) {
        patchZ = close ? range(30, 120) : range(-230, 135);
        patchX =
          (random() < 0.5 ? -1 : 1) *
          (2.35 + Math.pow(random(), 1.7) * (close ? 12 : 31));
      }
      const z = patchZ + range(-0.7, 0.7);
      const x = patchX + range(-0.5, 0.5);
      if (
        Math.abs(x) < 2.08 ||
        (Math.abs(x + 7.5) < 4.8 && Math.abs(z - 52) < 4.4)
      )
        continue;
      // Broad patches leave quieter areas of green between the flower groups.
      if (Math.sin(x * 0.7 + z * 0.14 + type) < -0.65 && random() < 0.7)
        continue;
      blooms.push({
        x,
        y: terrainY(x, z),
        z,
        sx: range(.8, 1.3),
        sy: range(.8, 1.22),
        sz: range(.8, 1.3),
        rx: range(-0.09, 0.09),
        rz: range(-0.09, 0.09),
        ry: random() * Math.PI * 2,
      });
    }
    instanceField(group, flowerGeo(type), flowerMaterial, blooms, {
      cellLength: 130,
      name: ["Poppies", "Daisies", "Buttercups"][type],
    });
  }

  const stones = [];
  for (let index = 0; index < 2600; index++) {
    const x = range(-1.75, 1.75),
      z = range(-230, 140);
    stones.push({
      x: x + Math.sin(z * 0.024) * 0.35,
      y: terrainY(x, z) + 0.035,
      z,
      sx: range(.03, .12),
      sy: range(.015, .05),
      sz: range(.035, .14),
      ry: random() * Math.PI * 2,
      color: new THREE.Color().setHSL(0.1, range(0.05, 0.15), range(0.25, 0.47)),
    });
  }
  instances(new THREE.SphereGeometry(1, 6, 4), mat("#ffffff"), stones);

  const posts = [],
    rails = [],
    wires = [],
    nails = [];
  for (const side of [-1, 1])
    for (let z = -225; z < 135; z += 3.4) {
      const x = side * 5.1 + Math.sin(z * 0.024) * 0.35;
      const y = terrainY(x, z);
      posts.push({
        x,
        y: y + .83,
        z,
        sx: range(0.19, 0.25),
        sy: range(1.66, 1.91),
        sz: range(0.18, 0.24),
        rz: range(-0.085, 0.085),
        rx: range(-0.045, 0.045),
        ry: range(-0.08, 0.08),
      });
      for (const height of [0.47, 1.02])
        rails.push({
          x,
          y: y + height,
          z: z + 1.7,
          sx: 0.095,
          sy: 0.12,
          sz: range(3.38, 3.52),
          ry: range(-0.012, 0.012),
          rx: range(-0.015, 0.015),
        });
      for (const height of [.47, 1.02]) nails.push({
        x: x - side * .135, y: y + height, z,
        sx: .024, sy: .014, sz: .024, rz: Math.PI / 2,
      });
      for (let step = 0; step < 5; step++)
        wires.push({
          x,
          y: y + 0.62,
          z: z + step * 0.68,
          sx: 0.009,
          sy: 0.72,
          sz: 0.009,
        });
    }
  const postGeometry = new RoundedBoxGeometry(1, 1, 1, 2, .065);
  const pp = postGeometry.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
    const twist = Math.sin(y * 8 + z * 2) * .018;
    pp.setXYZ(i, x + twist, y > .45 ? y - .025 * Math.sin(x * 8 + z * 5) : y, z + Math.sin(y * 5 + x * 2) * .014);
  }
  postGeometry.computeVertexNormals();
  const railGeometry = new RoundedBoxGeometry(1, 1, 1, 2, .07);
  const rp = railGeometry.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const z = rp.getZ(i);
    rp.setY(i, rp.getY(i) - Math.cos(z * Math.PI) * .13 + Math.sin(z * 8) * .035);
  }
  railGeometry.computeVertexNormals();
  instances(postGeometry, darkwood, posts, true);
  instances(railGeometry, wood, rails, true);
  instances(new THREE.CylinderGeometry(1, 1, 1, 8), mat("#4e4738", { metalness: .55, roughness: .6 }), nails);
  instances(new THREE.BoxGeometry(1, 1, 1), mat("#697162"), wires);

  // A stone-and-plaster cottage with shutters, rafters and individually patterned roof tiles.
  const stoneMat = mat("#fbf7eb", {
    map: assetTexture("/assets/cottage-color.jpg", [2, 1.5]),
    normalMap: assetTexture("/assets/cottage-normal.jpg", [2, 1.5], false),
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughness: 0.92,
    envMapIntensity: 0.8,
  });
  stoneMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      float plaster = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
      diffuseColor.rgb = vec3(.39, .39, .30) + plaster * vec3(.82, .8, .68);
    `,
    );
  };
  stoneMat.customProgramCacheKey = () => "aged-limestone-plaster";
  const roofTileMaterial = mat("#ffffff", { vertexColors: true });
  const windowGlass = new THREE.MeshPhysicalMaterial({
    color: "#8ba99c", roughness: .22, metalness: .18,
    clearcoat: .8, clearcoatRoughness: .12, envMapIntensity: 1.05,
  });
  const windowFrame = mat("#b6bd9e", { map: woodMap });
  const limestoneTones = ["#c9c8af", "#d1ceb7", "#c5c7ae", "#d8d3ba"].map(color => mat(color, {
    normalMap: stoneMat.normalMap, roughness: .94,
    normalScale: new THREE.Vector2(.28, .28),
  }));
  function cottage(x, z, scale = 1) {
    const house = new THREE.Group();
    house.position.set(x, terrainY(x, z), z);
    house.scale.setScalar(scale);
    group.add(house);
    box(0, 2.5, 0, 8, 5, 7, stoneMat, house);
    box(0, 0.2, 0, 8.4, 0.4, 7.4, mat("#a1a28d"), house);
    // The opening cottage has actual irregular limestone joints, not a single
    // low-resolution checker pasted across the full facade.
    if (scale > 1) {
      const courses = limestoneTones.map(() => []);
      for (let course = 0; course < 10; course++) {
        const centerY = .27 + course * .46;
        let left = -3.99 - (course % 2) * .38;
        while (left < 3.95) {
          const width = .65 + random() * .43;
          const centerX = left + width * .5;
          left += width + .026;
          if (centerX < -3.85 || centerX > 3.85) continue;
          const doorway = Math.abs(centerX) < .95 && centerY < 3.2;
          const window = Math.abs(Math.abs(centerX) - 2.55) < .85 && centerY > 1.8 && centerY < 3.65;
          if (doorway || window) continue;
          const stone = new RoundedBoxGeometry(width - .045, .415, .085, 1, .025);
          const pos = stone.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            pos.setZ(i, pos.getZ(i) + Math.sin(pos.getX(i) * 17 + centerX * 3 + course) * .008);
          }
          stone.computeVertexNormals();
          stone.translate(centerX, centerY, 3.52);
          courses[(course + Math.floor(left * 2 + 10)) % 4].push(stone);
        }
      }
      for (let tone = 0; tone < courses.length; tone++) {
        mesh(mergeGeometries(courses[tone]), limestoneTones[tone], 0, 0, 0, house);
        courses[tone].forEach(geometry => geometry.dispose());
      }
    }
    // The ridge runs across the facade: the camera sees terracotta, not a blank gable.
    const roofGeo = new THREE.BufferGeometry();
    roofGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [
          -4.6, 5, -4.15, -4.6, 5, 4.15, -4.6, 7.6, 0, 4.6, 5, -4.15, 4.6, 7.6,
          0, 4.6, 5, 4.15,
        ],
        3,
      ),
    );
    roofGeo.computeVertexNormals();
    mesh(roofGeo, stoneMat, 0, 0, 0, house);
    const roofPitch = Math.atan2(2.6, 4.15);
    for (const side of [-1, 1]) {
      const panel = box(0, 6.3, side * 2.075, 9.2, 0.14, 4.9, roofmat, house);
      panel.rotation.x = side * roofPitch;
      box(0, 4.97, side * 4.16, 9.35, 0.16, 0.18, wood, house);
    }
    // Each overlapping tile has a curved silhouette and an independently varied clay tone.
    const tileGeo = new THREE.CylinderGeometry(
      0.14,
      0.14,
      0.52,
      7,
      1,
      true,
      Math.PI / 2,
      Math.PI,
    );
    tileGeo.rotateX(Math.PI / 2);
    const tiles = [];
    const tilePalette = ["#b97850", "#c78b5a", "#ce9767", "#af704b", "#d3a475"];
    for (const side of [-1, 1]) {
      for (let row = 0; row < 11; row++) {
        for (let column = 0; column < 32; column++) {
          const z = side * (0.14 + row * 0.39);
          const tile = tileGeo.clone();
          tile.rotateX(side * roofPitch);
          tile.translate(
            -4.4 + column * 0.282,
            7.6 - (Math.abs(z) * 2.6) / 4.15 + 0.07,
            z,
          );
          const color = new THREE.Color(
            tilePalette[Math.floor(random() * tilePalette.length)],
          );
          const colors = new Float32Array(tile.attributes.position.count * 3);
          for (let index = 0; index < colors.length; index += 3)
            colors.set([color.r, color.g, color.b], index);
          tile.setAttribute("color", new THREE.BufferAttribute(colors, 3));
          tiles.push(tile);
        }
      }
    }
    mesh(mergeGeometries(tiles), roofTileMaterial, 0, 0, 0, house);
    for (let index = 0; index < 23; index++) {
      const ridgeTile = new THREE.CylinderGeometry(
        0.18,
        0.18,
        0.43,
        8,
        1,
        true,
        0,
        Math.PI,
      );
      ridgeTile.rotateZ(Math.PI / 2);
      mesh(ridgeTile, mat("#bd875f"), -4.5 + index * 0.4, 7.67, 0, house);
    }
    // Uneven limestone quoins, broad window lintels, and a worn doorstep.
    const limestone = mat("#c6c5a8", {
      normalMap: stoneMat.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
    });
    for (const side of [-1, 1]) {
      for (let course = 0; course < 9; course++) {
        box(
          side * 3.78,
          0.4 + course * 0.51,
          3.54,
          course % 2 ? 0.42 : 0.66,
          0.46,
          0.12,
          limestone,
          house,
        );
      }
    }
    box(0, 0.11, 4.0, 1.85, 0.22, 0.8, limestone, house);
    for (const x of [-2.55, 2.55])
      box(x, 3.72, 3.65, 1.75, 0.25, 0.27, limestone, house);
    for (let xx of [-3.85, 3.85])
      box(xx, 2.7, 3.54, 0.16, 4.7, 0.15, bark, house);
    box(0, 4.8, 3.58, 8, 0.2, 0.18, bark, house);
    box(0, 1.55, 3.57, 1.65, 3.1, 0.16, dark, house);
    box(0, 1.5, 3.68, 1.35, 2.8, 0.1, mat("#7c694b"), house);
    for (let dx of [-0.45, 0, 0.45])
      box(dx, 1.5, 3.75, 0.025, 2.7, 0.04, wood, house);
    mesh(
      new THREE.SphereGeometry(0.07, 6, 5),
      mat("#c9af69"),
      0.44,
      1.3,
      3.8,
      house,
    );
    for (let xx of [-2.55, 2.55]) {
      box(xx, 2.8, 3.57, 1.44, 1.75, .17, dark, house);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const pane = box(xx + sx * .32, 2.8 + sy * .385, 3.675, .59, .71, .035, windowGlass, house);
        pane.rotation.y = sx * .012;
      }
      for (const side of [-1, 1]) {
        box(xx + side * .68, 2.8, 3.72, .095, 1.8, .18, windowFrame, house);
        box(xx, 2.8 + side * .84, 3.72, 1.46, .095, .18, windowFrame, house);
      }
      box(xx, 2.8, 3.75, .065, 1.6, .13, green, house);
      box(xx, 2.8, 3.75, 1.3, .065, .13, green, house);
      for (let side of [-1, 1]) {
        const shutter = new THREE.Group();
        shutter.position.set(xx + side * .98, 2.8, 3.66);
        shutter.rotation.y = -side * .14;
        house.add(shutter);
        box(0, 0, 0, .51, 1.76, .13, green, shutter);
        for (let l = 0; l < 8; l++) {
          const slat = box(0, -.72 + l * .205, .095, .45, .14, .05, mat(l % 3 ? "#5c7c61" : "#6d8667"), shutter);
          slat.rotation.x = -.16;
        }
        for (const y of [-.6, .6]) {
          box(0, y, .13, .51, .055, .035, dark, shutter);
          mesh(new THREE.SphereGeometry(.028, 6, 4), mat("#554b35"), -side * .17, y, .158, shutter);
        }
      }
      box(xx, 1.88, 3.78, 1.7, 0.14, 0.42, wood, house);
    }
    box(-1.6, 7.7, -0.7, 0.72, 2.3, 0.8, stoneMat, house);
    box(-1.6, 8.92, -0.7, 0.95, 0.2, 1.0, darkwood, house);
    colliders.push({ x, y: 3, z, radius: 5 * scale });
    return {
      house,
      chimney: new THREE.Vector3(
        x - 1.6 * scale,
        terrainY(x, z) + 9.05 * scale,
        z - 0.7 * scale,
      ),
    };
  }
  const mainHouse = cottage(-7.5, 52, 1.08);
  cottage(-22, -105, 0.8);
  cottage(23, -165, 0.68);
  // Puffs are translucent, gently drifting geometry rather than a fixed billboard.
  const smokeTex = paintTexture(128, (c, s) => {
    c.clearRect(0, 0, s, s);
    const g = c.createRadialGradient(
      s / 2,
      s / 2,
      s * 0.05,
      s / 2,
      s / 2,
      s * 0.5,
    );
    g.addColorStop(0, "rgba(255,255,255,.6)");
    g.addColorStop(0.5, "rgba(255,255,255,.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });
  const smokePuffs = [];
  const smokeMat = new THREE.SpriteMaterial({
    map: smokeTex,
    color: "#e9ebdf",
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  for (let i = 0; i < 18; i++) {
    let m = new THREE.Sprite(smokeMat.clone());
    group.add(m);
    m.castShadow = false;
    m.userData.dynamic = true;
    smokePuffs.push(m);
  }
  // Windmill has tapered stonework, little windows and four open wooden sails.
  const mill = new THREE.Group();
  mill.position.set(15, terrainY(15, 22), 22);
  mill.scale.setScalar(0.95);
  group.add(mill);
  mesh(
    new THREE.CylinderGeometry(1.35, 2.2, 10.5, 24),
    stoneMat,
    0,
    5.25,
    0,
    mill,
  );
  mesh(new THREE.ConeGeometry(1.9, 2.4, 20), roofmat, 0, 11.7, 0, mill);
  box(0, 1.3, 2.05, 1.05, 2.6, 0.16, dark, mill);
  for (const y of [4.3, 7.0, 9.0]) {
    const depth = 2.2 - (y / 10.5) * 0.85;
    for (const x of [-0.7, 0.7]) box(x, y, depth, 0.42, 0.78, 0.12, dark, mill);
  }
  const sails = new THREE.Group();
  sails.userData.dynamic = true;
  sails.position.set(0, 9.4, 1.9);
  mill.add(sails);
  mesh(
    new THREE.CylinderGeometry(0.27, 0.27, 0.65, 12),
    wood,
    0,
    0,
    0,
    sails,
  ).rotation.x = Math.PI / 2;
  for (let k = 0; k < 4; k++) {
    const blade = new THREE.Group();
    blade.rotation.z = (k * Math.PI) / 2 + 0.25;
    sails.add(blade);
    box(0, 3.1, 0, 0.12, 6.2, 0.14, darkwood, blade);
    box(0.48, 3.8, 0, 0.95, 4.4, 0.045, mat("#e1dab4"), blade);
    for (let y = 1.6; y < 6.1; y += 0.47)
      box(0.48, y, 0.055, 1.05, 0.035, 0.06, darkwood, blade);
    for (let x of [0.02, 0.94])
      box(x, 3.8, 0.055, 0.04, 4.5, 0.07, darkwood, blade);
  }
  colliders.push({ x: 15, y: 6, z: 22, radius: 2.6 });
  // Laundry drapes along a narrow rope to the right of the lane.
  for (let x of [8.7, 20]) {
    beam([x, 0, 71], [x, 3.9, 71], 0.075, darkwood);
  }
  beam([8.7, 3.85, 71], [20, 3.75, 71], 0.014, darkwood);
  const clothes = [];
  const clothColors = ["#e9e4c8", "#ae3933", "#4b7a9b", "#e2bb48", "#efead8"];
  for (let i = 0; i < 5; i++) {
    let geo = new THREE.PlaneGeometry(
      i === 4 ? 2.4 : 1.4,
      i === 4 ? 2.5 : 2.15,
      6,
      7,
    );
    geo.translate(0, -(i === 4 ? 2.5 : 2.15) / 2, 0);
    let m = mesh(
      geo,
      mat(clothColors[i], { side: THREE.DoubleSide }),
      9.7 + i * 2.1,
      3.73,
      71,
    );
    m.userData.dynamic = true;
    m.userData.base = Float32Array.from(geo.attributes.position.array);
    clothes.push(m);
    for (let dx of [-0.5, 0.5])
      box(m.position.x + dx, 3.8, 71, 0.055, 0.14, 0.08, bark);
  }
  // Golden hay rolls and the curved striping in their cut faces.
  const hayTex = paintTexture(
    128,
    (c, s) => {
      c.fillStyle = "#b6a15a";
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 1800; i++) {
        c.strokeStyle = ["#ddc57a", "#8e844e", "#c7b16b"][i % 3];
        c.beginPath();
        let x = random() * s,
          y = random() * s;
        c.moveTo(x, y);
        c.lineTo(x + range(-3, 3), y + range(5, 20));
        c.stroke();
      }
    },
    2,
    1,
  );
  const haymat = mat("#eee1a4", { map: hayTex });
  for (const [x, z] of [
    [12.5, 67],
    [17, 49],
    [-7.5, 68],
    [-10, 67],
    [34, -29],
    [-19, -65],
    [11, -130],
    [37, 96],
  ]) {
    const h = mesh(
      new THREE.CylinderGeometry(1.32, 1.35, 2.4, 36, 5),
      haymat,
      x,
      terrainY(x, z) + 1.35,
      z,
    );
    h.rotation.z = Math.PI / 2;
    for (let j = 0; j < 6; j++) {
      const tor = mesh(
        new THREE.TorusGeometry(0.22 + j * 0.19, 0.018, 3, 36),
        straw,
        x + 1.21,
        terrainY(x, z) + 1.35,
        z,
      );
      tor.rotation.y = Math.PI / 2;
    }
  }
  // Lavender has tiny separate florets; it should never read as a solid purple cone.
  const lavenderParts = [];
  function lavenderPart(geometry, color) {
    const c = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let index = 0; index < colors.length; index += 3)
      colors.set([c.r, c.g, c.b], index);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    lavenderParts.push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  const lavenderStem = new THREE.CylinderGeometry(0.004, 0.006, 0.82, 4);
  lavenderStem.translate(0, 0.41, 0);
  lavenderPart(lavenderStem, "#5f7148");
  for (let floret = 0; floret < 15; floret++) {
    const angle = floret * 2.399;
    const blossom = new THREE.OctahedronGeometry(0.025, 0);
    blossom.scale(1, 0.85, 1);
    blossom.translate(
      Math.cos(angle) * 0.025,
      0.55 + floret * 0.018,
      Math.sin(angle) * 0.025,
    );
    // Octahedra have no UVs, unlike the cylinder merged into the same material.
    if (!blossom.attributes.uv)
      blossom.setAttribute(
        "uv",
        new THREE.BufferAttribute(
          new Float32Array(blossom.attributes.position.count * 2),
          2,
        ),
      );
    lavenderPart(blossom, floret % 3 ? "#8e83a4" : "#b0a2bb");
  }
  const lavenders = [];
  for (let index = 0; index < 750; index++) {
    const close = index < 450;
    const x = (random() < .68 ? -1 : 1) * (close ? range(2.8, 6.4) : range(4.2, 17));
    const z = close ? range(35, 110) : range(-220, 130);
    lavenders.push({
      x,
      y: terrainY(x, z),
      z,
      s: range(0.65, 1.25),
      ry: random() * Math.PI * 2,
      rz: range(-0.12, 0.12),
    });
  }
  instanceField(
    group,
    mergeGeometries(lavenderParts),
    flowerMaterial,
    lavenders,
    { cellLength: 130, name: "Lavender florets" },
  );

  // Real ridged terrain supplies depth behind the tree line. Its color becomes
  // cooler with distance; small conifers follow the near ridge's contour.
  function ridgeHeight(x, z, ridge) {
    const centerZ = -285 - ridge * 145;
    const progress = THREE.MathUtils.clamp((z - centerZ + 95) / 190, 0, 1);
    const profile = Math.pow(Math.sin(progress * Math.PI), 0.82);
    const broadPeak =
      47 +
      ridge * 22 +
      Math.sin(x * 0.012 + ridge) * 22 +
      Math.sin(x * 0.031 + ridge * 1.3) * 9;
    return -3 + profile * broadPeak + Math.max(0, x) * 0.045;
  }
  for (let ridge = 2; ridge >= 0; ridge--) {
    const geometry = new THREE.PlaneGeometry(900, 190, 100, 24);
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.attributes.position;
    const colors = [];
    const baseColor = new THREE.Color(["#668783", "#789b9e", "#91aeb4"][ridge]);
    const color = new THREE.Color();
    for (let index = 0; index < positions.count; index++) {
      const x = positions.getX(index);
      const z = positions.getZ(index) - 285 - ridge * 145;
      const y = ridgeHeight(x, z, ridge);
      positions.setXYZ(index, x, y, z);
      const variation =
        0.91 +
        Math.sin(x * 0.035 + z * 0.024) * 0.06 +
        Math.cos(x * 0.071 - z * 0.039) * 0.035;
      color.copy(baseColor).multiplyScalar(variation);
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        color: "#ffffff", vertexColors: true, roughness: 1,
        map: assetTexture("/assets/ground-color.jpg", [95, 22]),
        normalMap: assetTexture("/assets/ground-normal.jpg", [95, 22], false),
        normalScale: new THREE.Vector2(.7, .7),
        envMapIntensity: .5,
      }),
    ).castShadow = false;
  }
  // Far conifers need a broken branch silhouette rather than four perfectly
  // stacked cones. One reusable silhouette still keeps the distant forest cheap.
  const pineCrown = new THREE.CylinderGeometry(.001, .35, .94, 13, 23);
  const crownVertices = pineCrown.attributes.position;
  for (let i = 0; i < crownVertices.count; i++) {
    const y = crownVertices.getY(i) + .47;
    const t = THREE.MathUtils.clamp(y / .94, 0, 1);
    const angle = Math.atan2(crownVertices.getZ(i), crownVertices.getX(i));
    const tier = .66 + .34 * Math.pow(.5 + .5 * Math.sin(t * 68), .7);
    const spray = .9 + .1 * Math.sin(angle * 5 + t * 17) + .06 * Math.cos(angle * 9 - t * 31);
    const radius = .35 * Math.pow(1 - t, .72) * tier * spray;
    crownVertices.setXYZ(i, Math.cos(angle) * radius, .12 + y,
      Math.sin(angle) * radius);
  }
  pineCrown.computeVertexNormals();
  const pineTrunk = new THREE.CylinderGeometry(.016, .027, .4, 7);
  pineTrunk.translate(0, .2, 0);
  const pineGeometry = mergeGeometries([pineCrown, pineTrunk]);

  const pines = [];
  for (let index = 0; index < 1050; index++) {
    const x = range(-240, 290);
    const z = range(-335, -198);
    const height = range(5.5, 12.5);
    pines.push({
      x,
      y: ridgeHeight(x, z, 0) - 0.6,
      z,
      sx: height * range(0.8, 1.15),
      sy: height,
      sz: height * range(0.8, 1.15),
      ry: random() * Math.PI * 2,
      color: new THREE.Color().setHSL(
        range(0.36, 0.42),
        range(0.12, 0.22),
        range(0.29, 0.4),
      ),
    });
  }
  instanceField(
    group,
    pineGeometry,
    new THREE.MeshStandardMaterial({ color: "#c9d8bd", roughness: 1, envMapIntensity: .7 }),
    pines,
    { cellLength: 150, name: "Distant pine forest" },
  );
  // A few butterflies skim the nearest blossoms.
  const butterflies = [];
  for (let i = 0; i < 12; i++) {
    const b = new THREE.Group();
    b.userData.dynamic = true;
    group.add(b);
    let wings = [];
    for (const side of [-1, 1]) {
      let w = mesh(
        new THREE.PlaneGeometry(0.22, 0.3),
        new THREE.MeshBasicMaterial({
          color: i % 2 ? "#f5d365" : "#dbe0ed",
          side: THREE.DoubleSide,
        }),
        side * 0.1,
        0,
        0,
        b,
      );
      w.rotation.x = -Math.PI / 2;
      wings.push(w);
    }
    butterflies.push({
      group: b,
      x: range(-14, 14),
      z: range(40, 105),
      phase: random() * 6.28,
      wings,
    });
  }
  const pasture = createPasture(terrainY);
  group.add(pasture.group);
  colliders.push(...pasture.colliders);
  function update(time, dt, player) {
    flowerWind.value = time;
    pasture.update(time);
    vegetation.update(time);
    woodland.update(time, dt, player);
    sails.rotation.z = time * 0.15;
    smokePuffs.forEach((m, i) => {
      let life = (time * 0.07 + i / smokePuffs.length) % 1;
      m.position.copy(mainHouse.chimney);
      m.position.x +=
        life * 0.85 + Math.sin(time * 0.35 + i * 1.9) * (0.08 + life * 0.2);
      m.position.y += life * 7.5;
      m.scale.setScalar(0.42 + life * 1.8 + Math.sin(i * 2.4) * 0.12);
      m.material.opacity =
        (.76 + Math.sin(i * 2.7) * .12) * Math.sin(Math.PI * life);
    });
    clothes.forEach((m, i) => {
      let p = m.geometry.attributes.position,
        b = m.userData.base;
      for (let j = 0; j < p.count; j++) {
        const y = b[j * 3 + 1],
          x = b[j * 3];
        p.setZ(
          j,
          Math.sin(time * 1.8 + x * 2 + i * 0.8) * -y * 0.09 +
            Math.sin(time * 2.6 + x * 4) * -y * 0.025,
        );
      }
      p.needsUpdate = true;
    });
    butterflies.forEach((b, i) => {
      b.group.position.set(
        b.x + Math.sin(time * 0.6 + b.phase) * 2,
        1.4 + Math.sin(time * 1.3 + b.phase) * 0.5,
        b.z + Math.cos(time * 0.7 + b.phase) * 1.5,
      );
      b.group.rotation.y = time * 0.4 + b.phase;
      b.wings[0].rotation.z = Math.sin(time * 15 + i) * 0.8;
      b.wings[1].rotation.z = -Math.sin(time * 15 + i) * 0.8;
    });
  }
  // Bake stationary details by material. Cottages and fences retain their detail
  // without making each tile or window frame a separate GPU draw.
  function bakeStatic(root) {
    root.updateMatrixWorld(true);
    const inverse = root.matrixWorld.clone().invert(),
      buckets = new Map(),
      originals = [];
    function visit(object) {
      if (object !== root && object.userData.dynamic) return;
      if (object.isMesh && !object.isInstancedMesh) {
        const key = object.material.uuid + "_" + object.castShadow;
        if (!buckets.has(key))
          buckets.set(key, {
            material: object.material,
            cast: object.castShadow,
            geos: [],
          });
        const geo = object.geometry.clone();
        geo.applyMatrix4(inverse.clone().multiply(object.matrixWorld));
        // These details do not use vertex colors. Keep a consistent attribute set.
        if (!object.material.vertexColors) geo.deleteAttribute("color");
        if (!geo.attributes.uv)
          geo.setAttribute(
            "uv",
            new THREE.BufferAttribute(
              new Float32Array(geo.attributes.position.count * 2),
              2,
            ),
          );
        buckets.get(key).geos.push(geo.index ? geo.toNonIndexed() : geo);
        originals.push(object);
      }
      for (const child of object.children) visit(child);
    }
    visit(root);
    for (const object of originals) object.removeFromParent();
    for (const entry of buckets.values()) {
      const material = entry.material;
      const geo = mergeGeometries(entry.geos);
      if (!geo) continue;
      const m = new THREE.Mesh(geo, material);
      m.castShadow = entry.cast;
      m.receiveShadow = true;
      root.add(m);
    }
  }
  bakeStatic(sails);
  bakeStatic(group);
  return {
    group, update, colliders, groundHeight: terrainY,
    ready: woodland.ready,
    setQuality: woodland.setQuality,
    dispose: woodland.dispose,
  };
}

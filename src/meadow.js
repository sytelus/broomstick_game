import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  seededRandom,
  canvasTexture,
  assetTexture,
  instanceField,
  createVegetation,
  addVegetationWind,
} from "./vegetation.js";

/** A continuous wildflower lane, with close scenery modeled in world units. */
export function createMeadow() {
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
  const darkwood = mat("#a8a99b", { map: woodMap });
  const wood = mat("#d7c9b3", { map: woodMap });
  const cream = mat("#e7dfbd"),
    green = mat("#557762"),
    dark = mat("#273c39");
  const roofmat = mat("#c87d52"),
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

  const groundMaterial = mat("#d9e1b5", {
    map: assetTexture("/assets/ground-color.jpg", [58, 65]),
    normalMap: assetTexture("/assets/ground-normal.jpg", [58, 65], false),
    roughnessMap: assetTexture("/assets/ground-roughness.jpg", [58, 65], false),
    normalScale: new THREE.Vector2(0.6, 0.6),
  });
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

  // The lane is narrow and uneven, with depressed wheel ruts and a grassy spine.
  const pathMaterial = mat("#e1c6a1", {
    map: assetTexture("/assets/dirt-color.jpg", [1.3, 118]),
    normalMap: assetTexture("/assets/dirt-normal.jpg", [1.3, 118], false),
    roughnessMap: assetTexture("/assets/dirt-roughness.jpg", [1.3, 118], false),
    normalScale: new THREE.Vector2(0.38, 0.38),
  });
  const pathGeo = new THREE.PlaneGeometry(3.8, 410, 12, 240);
  pathGeo.rotateX(-Math.PI / 2);
  const pathVertices = pathGeo.attributes.position;
  for (let index = 0; index < pathVertices.count; index++) {
    const z = pathVertices.getZ(index) - 50;
    const localX = pathVertices.getX(index);
    const widthVariation =
      1 + Math.sin(z * 0.11) * 0.07 + Math.cos(z * 0.23) * 0.035;
    const x = localX * widthVariation + Math.sin(z * 0.024) * 0.35;
    const rut =
      Math.exp(-Math.pow((Math.abs(localX) - 0.93) / 0.31, 2)) * 0.045;
    pathVertices.setXYZ(index, x, terrainY(x, z) + 0.025 - rut, z);
  }
  pathGeo.computeVertexNormals();
  mesh(pathGeo, pathMaterial).castShadow = false;

  const vegetation = createVegetation(group, terrainY, random, { colliders });

  // Cupped petals provide nearby detail without expensive tiny spheres.
  function flowerGeo(type) {
    const pieces = [];
    const stem = new THREE.CylinderGeometry(0.009, 0.014, 0.72, 4);
    stem.translate(0, 0.36, 0);
    pieces.push({ geometry: stem, color: "#4c7140" });
    const petalCount = type === 0 ? 5 : type === 1 ? 9 : 6;
    const radius = type === 0 ? 0.145 : 0.075;
    for (let petal = 0; petal < petalCount; petal++) {
      const angle = (petal / petalCount) * Math.PI * 2;
      const geometry = new THREE.PlaneGeometry(
        radius * 1.6,
        radius * 2.1,
        2,
        2,
      );
      const positions = geometry.attributes.position;
      for (let vertex = 0; vertex < positions.count; vertex++) {
        const x = positions.getX(vertex),
          y = positions.getY(vertex);
        const u = y / (radius * 2.1) + 0.5;
        positions.setXYZ(
          vertex,
          x * Math.sin((u * 0.8 + 0.1) * Math.PI),
          0.72 + 0.045 * u * u,
          radius * 0.35 + y + radius,
        );
      }
      geometry.rotateY(angle);
      geometry.computeVertexNormals();
      pieces.push({
        geometry,
        color: type === 0 ? "#df3427" : type === 1 ? "#fff8db" : "#efc349",
      });
    }
    const center = new THREE.SphereGeometry(type === 0 ? 0.055 : 0.045, 6, 3);
    center.scale(1, 0.4, 1);
    center.translate(0, 0.735, 0);
    pieces.push({
      geometry: center,
      color: type === 0 ? "#2c2b24" : "#c59b28",
    });
    for (const { geometry, color } of pieces) {
      const c = new THREE.Color(color);
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      for (let index = 0; index < colors.length; index += 3)
        colors.set([c.r, c.g, c.b], index);
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    return mergeGeometries(pieces.map((piece) => piece.geometry));
  }
  const flowerMaterial = mat("#ffffff", {
    vertexColors: true,
    side: THREE.DoubleSide,
    envMapIntensity: 0.3,
  });
  addVegetationWind(flowerMaterial, flowerWind, 0.045, true);
  for (let type = 0; type < 3; type++) {
    const blooms = [];
    for (let index = 0; index < 1600; index++) {
      const close = index < 650;
      const z = close ? range(36, 125) : range(-230, 135);
      const x =
        (random() < 0.5 ? -1 : 1) *
        (2.3 + Math.pow(random(), 1.8) * (close ? 12 : 35));
      if (Math.abs(x + 10.3) < 4.7 && Math.abs(z - 61) < 4.4) continue;
      blooms.push({
        x,
        y: terrainY(x, z),
        z,
        s: range(0.65, 1.5),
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
      sx: range(0.025, 0.12),
      sy: range(0.018, 0.065),
      sz: range(0.03, 0.16),
      ry: random() * Math.PI * 2,
      color: new THREE.Color().setHSL(0.1, range(0.05, 0.15), range(0.3, 0.62)),
    });
  }
  instances(new THREE.SphereGeometry(1, 6, 4), mat("#ffffff"), stones);

  const posts = [],
    rails = [],
    wires = [];
  for (const side of [-1, 1])
    for (let z = -225; z < 135; z += 3.4) {
      const x = side * 3.8 + Math.sin(z * 0.024) * 0.22;
      const y = terrainY(x, z);
      posts.push({
        x,
        y: y + 0.73,
        z,
        sx: 0.15,
        sy: 1.56,
        sz: 0.17,
        rz: range(-0.04, 0.04),
      });
      for (const height of [0.47, 1.02])
        rails.push({
          x,
          y: y + height,
          z: z + 1.7,
          sx: 0.1,
          sy: 0.1,
          sz: 3.45,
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
  instances(new THREE.BoxGeometry(1, 1, 1), darkwood, posts, true);
  instances(new THREE.BoxGeometry(1, 1, 1), wood, rails, true);
  instances(new THREE.BoxGeometry(1, 1, 1), mat("#697162"), wires);

  // Shallow wheel ruts hold small reflective pools.
  const puddleMaterial = mat("#59655b", {
    roughness: 0.15,
    metalness: 0.28,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  for (let index = 0; index < 20; index++) {
    const z = range(-205, 120),
      x = (index % 2 ? 0.86 : -0.86) + Math.sin(z * 0.024) * 0.35;
    const geometry = new THREE.CircleGeometry(1, 18);
    geometry.rotateX(-Math.PI / 2);
    const puddle = mesh(geometry, puddleMaterial, x, terrainY(x, z) + 0.018, z);
    puddle.scale.set(range(0.22, 0.48), 1, range(0.45, 1.6));
    puddle.castShadow = false;
  }
  // A stone-and-plaster cottage with shutters, rafters and individually patterned roof tiles.
  const stoneMat = mat("#fbf7eb", {
    map: assetTexture("/assets/cottage-color.jpg", [2, 1.5]),
    normalMap: assetTexture("/assets/cottage-normal.jpg", [2, 1.5], false),
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughness: 0.92,
  });
  function cottage(x, z, scale = 1) {
    const house = new THREE.Group();
    house.position.set(x, terrainY(x, z), z);
    house.scale.setScalar(scale);
    group.add(house);
    box(0, 2.5, 0, 8, 5, 7, stoneMat, house);
    box(0, 0.2, 0, 8.4, 0.4, 7.4, mat("#a1a28d"), house);
    const roofGeo = new THREE.BufferGeometry();
    roofGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [
          -4.7, 5, -4.3, 0, 8, -4.3, 4.7, 5, -4.3, -4.7, 5, 4.3, 4.7, 5, 4.3, 0,
          8, 4.3,
        ],
        3,
      ),
    );
    roofGeo.computeVertexNormals();
    mesh(roofGeo, cream, 0, 0, 0, house);
    for (const side of [-1, 1]) {
      let r = box(side * 2.35, 6.5, 0, 5.57, 0.18, 8.6, roofmat, house);
      r.rotation.z = -side * 0.567;
    }
    // Soft scalloped courses give the roof its familiar terracotta rhythm.
    const tileGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.48, 6, 1, true);
    tileGeo.rotateX(Math.PI / 2);
    const tiles = [];
    for (let side of [-1, 1])
      for (let row = 0; row < 15; row++)
        for (let col = 0; col < 19; col++) {
          let xx = side * (0.15 + row * 0.31),
            yy = 8 - Math.abs(xx) * 0.639;
          let t = tileGeo.clone();
          t.rotateZ(-side * 0.567);
          t.translate(xx, yy + 0.1, -4.08 + col * 0.44);
          tiles.push(t);
        }
    mesh(mergeGeometries(tiles), roofmat, 0, 0, 0, house);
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
      box(xx, 2.8, 3.58, 1.3, 1.6, 0.12, dark, house);
      box(xx, 2.8, 3.69, 0.05, 1.6, 0.1, cream, house);
      box(xx, 2.8, 3.69, 1.3, 0.05, 0.1, cream, house);
      for (let side of [-1, 1]) {
        let shutter = box(
          xx + side * 0.95,
          2.8,
          3.65,
          0.5,
          1.75,
          0.12,
          green,
          house,
        );
        for (let l = 0; l < 6; l++)
          box(
            xx + side * 0.95,
            2.15 + l * 0.25,
            3.72,
            0.47,
            0.035,
            0.03,
            mat("#2f5142"),
            house,
          );
      }
      box(xx, 1.88, 3.78, 1.7, 0.14, 0.42, wood, house);
    }
    box(-1.6, 7.9, -1.4, 0.9, 2.2, 0.9, stoneMat, house);
    box(-1.6, 9.05, -1.4, 1.1, 0.22, 1.1, darkwood, house);
    colliders.push({ x, y: 3, z, radius: 5 * scale });
    return {
      house,
      chimney: new THREE.Vector3(
        x - 1.6 * scale,
        terrainY(x, z) + 9.2 * scale,
        z - 1.4 * scale,
      ),
    };
  }
  const mainHouse = cottage(-10.3, 61);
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
  for (let i = 0; i < 12; i++) {
    let m = new THREE.Sprite(smokeMat);
    group.add(m);
    m.castShadow = false;
    m.userData.dynamic = true;
    smokePuffs.push(m);
  }
  // Windmill has tapered stonework, little windows and four open wooden sails.
  const mill = new THREE.Group();
  mill.position.set(17, terrainY(17, 26), 26);
  group.add(mill);
  mesh(
    new THREE.CylinderGeometry(2.25, 3.5, 13, 12),
    stoneMat,
    0,
    6.5,
    0,
    mill,
  );
  mesh(new THREE.ConeGeometry(3.3, 3.8, 12), roofmat, 0, 14.8, 0, mill);
  box(0, 1.6, 3.2, 1.5, 3.2, 0.2, dark, mill);
  for (let y of [5, 8.5, 11]) box(0, y, 2.65, 1, 1.5, 0.2, dark, mill);
  const sails = new THREE.Group();
  sails.userData.dynamic = true;
  sails.position.set(0, 11.1, 3);
  mill.add(sails);
  mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.8, 12),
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
    box(0, 4, 0, 0.14, 8, 0.15, darkwood, blade);
    box(0.75, 4.3, 0, 1.55, 5.7, 0.08, mat("#e1dab4"), blade);
    for (let y = 1.4; y < 7.3; y += 0.6)
      box(0.75, y, 0.07, 1.8, 0.055, 0.08, darkwood, blade);
    for (let x of [0.02, 1.5])
      box(x, 4.3, 0.07, 0.06, 5.8, 0.09, darkwood, blade);
  }
  colliders.push({ x: 17, y: 7, z: 26, radius: 4 });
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
    [10, 86],
    [17, 49],
    [-10, 77],
    [34, -29],
    [-19, -65],
    [11, -130],
    [37, 96],
  ]) {
    const h = mesh(
      new THREE.CylinderGeometry(1.35, 1.35, 2.4, 16),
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
  // Patches of lavender punctuate the yellow and scarlet wildflowers.
  const lav = [];
  for (let i = 0; i < 450; i++) {
    let x = (random() < 0.5 ? -1 : 1) * range(5.5, 18),
      z = range(-220, 130);
    lav.push({
      x,
      y: terrainY(x, z) + 0.5,
      z,
      sx: 0.085,
      sy: range(0.4, 0.85),
      sz: 0.085,
      ry: random() * 6.28,
      color: new THREE.Color().setHSL(
        range(0.68, 0.76),
        0.28,
        range(0.48, 0.67),
      ),
    });
  }
  instances(new THREE.IcosahedronGeometry(1, 1), mat("#ffffff"), lav);
  // Cool distant mountain ridges close the horizon without forming a wall.
  for (let ridge = 0; ridge < 3; ridge++) {
    const positions = [],
      cols = [];
    const depth = -260 - ridge * 50;
    for (let i = 0; i < 40; i++) {
      let xa = -420 + i * 22,
        xb = xa + 22;
      let ha =
          32 +
          ridge * 18 +
          Math.sin(i * 0.67 + ridge) * 20 +
          Math.sin(i * 0.23) * 28,
        hb =
          32 +
          ridge * 18 +
          Math.sin((i + 1) * 0.67 + ridge) * 20 +
          Math.sin((i + 1) * 0.23) * 28;
      positions.push(
        xa,
        -15,
        depth,
        xb,
        -15,
        depth,
        xa,
        ha,
        depth,
        xb,
        -15,
        depth,
        xb,
        hb,
        depth,
        xa,
        ha,
        depth,
      );
      for (let k = 0; k < 6; k++) {
        let c = new THREE.Color(["#678a83", "#759696", "#93b1b1"][ridge]);
        cols.push(c.r, c.g, c.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    mesh(
      g,
      mat("#ffffff", { vertexColors: true, side: THREE.DoubleSide }),
      0,
      0,
      0,
    ).castShadow = false;
  }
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
  function update(time, dt) {
    flowerWind.value = time;
    vegetation.update(time);
    sails.rotation.z = time * 0.15;
    smokePuffs.forEach((m, i) => {
      let life = (time * 0.085 + i / 12) % 1;
      m.position.copy(mainHouse.chimney);
      m.position.x += life * 3 + Math.sin(time * 0.3 + i) * 0.25;
      m.position.y += life * 11;
      m.scale.setScalar(2.2 + life * 7.4);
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
  return { group, update, colliders, groundHeight: terrainY };
}

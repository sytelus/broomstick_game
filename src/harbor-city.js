import * as THREE from "three";
import {
  rand,
  mat,
  batcher,
  beam,
  hullGeometry,
  obstacleBox,
  surfaceMaterial,
} from "./chapter-utils.js";
import { createCityFacades } from "./city-facades.js";
import { addCityArchitectureDetail } from "./city-architecture-detail.js";
import { createCityGlassReflection } from "./city-glass-reflection.js";
import { createHarborWater } from "./harbor-water.js";
import { createCityFireworks } from "./city-fireworks.js";

/** The city is a harbor flight, separate from the low street-race environment.
 * Its clear corridor is x=10..44 above y=24, with architecture to the west and
 * low marina infrastructure to the east. Dimensions are meters. */
export function createHarborCity(options = {}) {
  const group = new THREE.Group();
  group.name = "Night harbor, waterfront skyline and marina";
  const random = rand(68219),
    obstacles = [];
  const architecture = new THREE.Group(),
    fittings = new THREE.Group();
  architecture.name = "Instanced waterfront architecture";
  fittings.name = "Marina, promenade and street furniture";
  group.add(architecture, fittings);
  const b = batcher(architecture),
    f = batcher(fittings);
  const facades = createCityFacades();
  let closeGlass;
  const water = createHarborWater(options);
  group.add(water.mesh);
  const stone = surfaceMaterial("#867766", "ground", [3, 3], {
    roughness: 0.9,
  });
  const paving = mat("#7f7770"),
    asphalt = mat("#252933", { roughness: 0.53 });
  const roof = mat("#596572", { roughness: 0.72, metalness: 0.12 });
  const cornice = mat("#9e9d96"),
    darkMetal = mat("#242c32", { metalness: 0.65, roughness: 0.4 });
  const silver = mat("#9cabb6", { metalness: 0.75, roughness: 0.34 });
  const white = mat("#e1dfd4", { roughness: 0.5 });
  const boatWhite = mat("#e1e0d5", { roughness: 0.38, metalness: 0.12 });
  const hullPaints = [boatWhite, mat("#adbbc2", { roughness: .45, metalness: .18 }),
    mat("#354d60", { roughness: .38, metalness: .22 }), mat("#77877c", { roughness: .46, metalness: .12 })];
  const glass = mat("#142b3d", { roughness: 0.18, metalness: 0.68 });
  const teak = mat("#89735b", { roughness: 0.6 });
  const warm = mat("#ffe4ae", { emissive: "#ffcb76", emissiveIntensity: 2.2 });
  const cool = mat("#e8f2ff", { emissive: "#c6dcff", emissiveIntensity: 1.6 });
  const red = mat("#d8432f", { emissive: "#d52d1f", emissiveIntensity: 1.4 });
  const green = mat("#3b7562", {
    emissive: "#26876b",
    emissiveIntensity: 0.65,
  });
  const vegetation = mat("#315449", { roughness: .9, side: THREE.DoubleSide });
  const bark = mat("#58483c", { roughness: 1 });
  const oneHull = hullGeometry(1, 1, 0.23);
  // Flat outlined decks avoid drawing a second hidden underwater hull.
  const deckVertices = [],
    deckIndices = [];
  for (let section = 0; section <= 24; section++) {
    const t = section / 24,
      halfWidth = Math.pow(Math.sin(Math.PI * t), 0.38) * 0.5;
    deckVertices.push(-halfWidth, 0, t - 0.5, halfWidth, 0, t - 0.5);
    if (section < 24) {
      const i = section * 2;
      deckIndices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
    }
  }
  const oneDeck = new THREE.BufferGeometry();
  oneDeck.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(deckVertices, 3),
  );
  oneDeck.setIndex(deckIndices);
  oneDeck.computeVertexNormals();
  const roundTower = new THREE.CylinderGeometry(0.5, 0.5, 1, 40);
  const towerUvs = roundTower.attributes.uv;
  for (let i = 0; i < towerUvs.count; i++)
    towerUvs.setX(i, towerUvs.getX(i) * Math.PI);

  // Ground ends at the quay. The entire right-hand view remains open water.
  f.add("box", stone, -235, -3, -240, 490, 6, 1000);
  f.add("box", asphalt, -8, 0.02, -240, 17, 0.12, 1000);
  f.add("box", paving, 5.5, 0.24, -240, 8, 0.48, 1000);
  f.add("box", cornice, 10, 0.36, -240, 1.1, 0.72, 1000);
  f.add("box", paving, -18.5, 0.2, -240, 4, 0.4, 1000);
  for (let z = 245; z > -735; z -= 12) {
    f.add("box", white, -8, 0.1, z, 0.14, 0.025, 4.5);
    f.add("box", cornice, 10, 0.81, z, 0.8, 0.18, 11.95);
    for (let x = -16; x < 0; x += 3.6)
      f.add("box", white, x, 0.1, z - 5.4, 0.14, 0.02, 1.5);
  }
  // Secondary service street beneath the first canyon pass. Road surfaces and
  // thin sidewalks give the deep view a coherent scale instead of bare ground.
  f.add("box", asphalt, -40.5, .035, -115, 7.2, .14, 650);
  for (const side of [-1, 1])
    f.add("box", paving, -40.5 + side * 3.65, .18, -115, .62, .36, 650);
  for (let z = 202; z > -430; z -= 11)
    f.add("box", white, -40.5, .12, z, .08, .015, 2.6);
  // Cross streets split the shoreline into actual city blocks.
  for (let z = 150; z > -680; z -= 84) {
    f.add("box", asphalt, -125, 0.025, z, 216, 0.13, 13);
    for (let stripe = 0; stripe < 8; stripe++) {
      f.add("box", white, -8 + stripe * 1.4, 0.11, z - 9, 0.7, 0.025, 3.2);
      f.add("box", white, -8 + stripe * 1.4, 0.11, z + 9, 0.7, 0.025, 3.2);
    }
  }

  function building(x, z, w, d, h, family, index, near = false) {
    const material = facades.materials[family % facades.materials.length];
    const rounded = (!near && index % 7 === 3) || x > -20;
    const body = rounded ? roundTower : "box";
    // Selected skyline towers narrow in real tiers. The conservative collision
    // box remains unchanged; setbacks only remove volume from its interior.
    const stepped = !near && !rounded && index % 4 === 1;
    const extents = (level) => stepped && level > h * .84 ? [.79, .84]
      : stepped && level > h * .22 ? [.92, .95] : [1, 1];
    if (stepped) {
      b.add(body, material, x, h * .11, z, w, h * .22, d);
      b.add(body, material, x, h * .53, z, w * .92, h * .62, d * .95);
      b.add(body, material, x, h * .92, z, w * .79, h * .16, d * .84);
      for (const level of [.22, .84]) {
        const [sw, sd] = extents(h * level - .01);
        b.add(body, cornice, x, h * level, z, w * sw + .1, .23, d * sd + .1);
      }
    } else b.add(body, material, x, h * .5, z, w, h, d);
    const [roofWidth, roofDepth] = extents(h);
    b.add(body, roof, x, h + .16, z, w * roofWidth, .32, d * roofDepth);
    const horizontal = family % 3 === 0 ? 3.1 : family % 3 === 1 ? 9.3 : 15.5;
    for (let level = horizontal; level < h; level += horizontal) {
      const [sw, sd] = extents(level);
      b.add(
        body,
        family % 3 === 0 ? roof : cornice,
        x,
        level,
        z,
        w * sw + 0.16,
        0.12,
        d * sd + 0.16,
      );
    }
    // Corner columns, parapets and roof equipment read as physical relief at
    // street-flyby distances; the distant window field remains one draw batch.
    if (!rounded && !stepped && (near || index % 3 === 0)) {
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          b.add(
            "box",
            cornice,
            x + sx * (w * 0.5 - 0.12),
            h * 0.5,
            z + sz * (d * 0.5 - 0.12),
            0.27,
            h,
            0.27,
          );
      b.add(
        "box",
        roof,
        x - w * 0.17,
        h + 1.1,
        z + d * 0.12,
        w * 0.3,
        1.4,
        d * 0.26,
      );
      b.add(
        "box",
        silver,
        x + w * 0.17,
        h + 0.9,
        z - d * 0.15,
        w * 0.22,
        1,
        d * 0.21,
      );
    }
    if (h > 65) {
      const crownH = 3 + random() * 9;
      b.add(body, material, x, h + crownH * 0.5, z, w * 0.69, crownH, d * 0.68);
      b.add(body, roof, x, h + crownH + 0.25, z, w * 0.71, 0.5, d * 0.7);
      if (index % 9 === 0)
        b.add("ball", roof, x, h + crownH, z, w * 0.36, 4.6, d * 0.35);
      if (index % 4 === 0) {
        b.add("cyl", silver, x, h + crownH + 6, z, 0.15, 12, 0.15);
        b.add("ball", red, x, h + crownH + 12, z, 0.16, 0.16, 0.16);
      }
    }
    if (!stepped) addCityArchitectureDetail(b, { x, z, w, d, h, index, near, rounded },
      { roof, cornice, darkMetal, silver, glass, warm, vegetation });
    obstacles.push(
      obstacleBox(`harbor-building-${index}`, x, h * 0.5, z, w, h, d),
    );
  }
  let buildingId = 0;
  // Waterfront hotels have broad ground-floor glazing, stone balconies and
  // varying roof lines, with the tall modern skyline rising behind them.
  for (let row = 0; row < 27; row++) {
    const z = 205 - row * 29.8;
    if (Math.abs((z - 150) % 84) < 12) continue;
    const w = 13 + random() * 5,
      d = 22 + random() * 5,
      h = 18 + random() * 24;
    const x = -27 - w * 0.12;
    building(x, z, w, d, h, 2 + (row % 4), buildingId++, true);
    if (row === 12) {
      closeGlass = createCityGlassReflection({ x: x + w * .5 + .095, z, width: d, height: h }, options);
      group.add(closeGlass.mesh);
    }
    for (let floor = 5; floor < h - 2; floor += 6.2) {
      b.add("box", cornice, x + w * 0.5 + 0.7, floor, z, 1.7, 0.25, d * 0.93);
      b.add(
        "box",
        darkMetal,
        x + w * 0.5 + 1.46,
        floor + 0.6,
        z,
        0.045,
        0.05,
        d * 0.9,
      );
      for (let bar = 0; bar < 10; bar++)
        b.add(
          "box",
          darkMetal,
          x + w * 0.5 + 1.45,
          floor + 0.31,
          z - d * 0.44 + bar * d * 0.098,
          0.05,
          0.6,
          0.05,
        );
    }
    b.add("box", glass, x + w * 0.5 + 0.035, 2.25, z, 0.09, 3.5, d * 0.9);
    b.add("box", warm, x + w * 0.5 + 0.1, 3.7, z, 0.12, 0.11, d * 0.92);
    b.add("box", cornice, x + w * 0.5 + 0.65, 4.25, z, 1.3, 0.25, d + 0.3);
    for (let door = 0; door < 5; door++)
      b.add(
        "box",
        cornice,
        x + w * 0.5 + 0.15,
        2.1,
        z - d * 0.41 + door * d * 0.205,
        0.18,
        3.9,
        0.15,
      );
  }
  for (let row = 0; row < 29; row++)
    for (let col = 0; col < 7; col++) {
      const z = 205 - row * 31 + random() * 5;
      const x = -52 - col * 31 - random() * 9;
      if (Math.abs((z - 150) % 84) < 9 && col < 3) continue;
      const w = 16 + random() * 13,
        d = 18 + random() * 11;
      const distanceRise = col * 0.05;
      const h =
        (30 + random() * (75 + col * 6) + distanceRise * 20) *
        (col < 3 ? 0.74 : 0.9);
      building(x, z, w, d, h, (row + col * 3) % 6, buildingId++);
    }
  // Close glass landmark for the city flyby. Its east edge is x=-3.5, outside
  // the safe flight corridor, and stepped terraces break the rectangular mass.
  for (let step = 0; step < 3; step++)
    building(
      -15 - step * 2,
      35,
      23 - step * 4,
      25 - step * 3,
      46 + step * 10,
      0,
      buildingId++,
      true,
    );

  // Promenade lamps and railing, planted palms, kiosks and parked cars.
  const poolGeometry = new THREE.PlaneGeometry(1, 1);
  const poolCanvas = document.createElement("canvas");
  poolCanvas.width = poolCanvas.height = 64;
  const pc = poolCanvas.getContext("2d"),
    gradient = pc.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,195,103,.22)");
  gradient.addColorStop(1, "rgba(255,166,66,0)");
  pc.fillStyle = gradient;
  pc.fillRect(0, 0, 64, 64);
  const poolTexture = new THREE.CanvasTexture(poolCanvas);
  const pools = new THREE.MeshBasicMaterial({
    map: poolTexture,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  function lamp(x, z, height = 5.2, pier = false) {
    f.add("cyl", darkMetal, x, height * 0.5, z, 0.1, height, 0.1);
    f.add("cyl", darkMetal, x, 0.2, z, 0.24, 0.4, 0.24);
    f.add("ball", warm, x, height, z, 0.23, 0.34, 0.23);
    f.add("cone", darkMetal, x, height + 0.31, z, 0.35, 0.19, 0.35);
    if (!pier)
      f.add(poolGeometry, pools, -8, 0.135, z, 18, 23, 1, -Math.PI / 2);
  }
  for (let z = 200; z > -400; z -= 18) {
    lamp(-37.3, z, 5.6, true);
    f.add(poolGeometry, pools, -40.5, .14, z, 8, 17, 1, -Math.PI / 2);
    f.add("box", darkMetal, -37.3, .55, z + 3, .5, 1.1, .5);
    f.add("box", silver, -37.3, 1.15, z + 3, .56, .08, .56);
    f.add("box", darkMetal, -37.2, 2.5, z - 3, .055, 5, .055);
    f.add("box", cornice, -37.2, 4.25, z - 3, .12, .65, 1.1);
  }
  // Cambered, tapered leaflets are instanced into pinnate palm fronds. The
  // previous box segments read as rigid pipes against the harbor sky.
  const leafVertices = [], leafIndices = [];
  for (let section = 0; section <= 4; section++) {
    const t = section / 4, blade = Math.sin(Math.PI * t) * .5;
    leafVertices.push(-blade, -.08 * Math.sin(t * Math.PI), t - .5,
      0, .08 * Math.sin(t * Math.PI), t - .5,
      blade, -.08 * Math.sin(t * Math.PI), t - .5);
    if (section < 4) {
      const i = section * 3;
      leafIndices.push(i, i + 3, i + 1, i + 1, i + 3, i + 4,
        i + 1, i + 4, i + 2, i + 2, i + 4, i + 5);
    }
  }
  const palmLeaf = new THREE.BufferGeometry();
  palmLeaf.setAttribute("position", new THREE.Float32BufferAttribute(leafVertices, 3));
  palmLeaf.setIndex(leafIndices);
  palmLeaf.computeVertexNormals();
  const leafDirection = new THREE.Vector3(), leafRotation = new THREE.Euler(), leafQuaternion = new THREE.Quaternion();
  const leafAxis = new THREE.Vector3(0, 0, 1);
  function palm(x, z, height = 8) {
    const lean = 0.5 + random() * 0.8;
    beam(f, bark, [x, 0.3, z], [x + lean, height, z], 0.21, 0.23);
    for (let leaf = 0; leaf < 9; leaf++) {
      const a = (leaf * Math.PI * 2) / 9,
        dx = Math.cos(a),
        dz = Math.sin(a);
      for (let segment = 0; segment < 4; segment++) {
        const t = segment / 4,
          u = (segment + 1) / 4;
        const p = [
          x + lean + dx * t * 4,
          height + Math.sin(t * Math.PI) * 0.9 - t * t * 2,
          z + dz * t * 4,
        ];
        const q = [
          x + lean + dx * u * 4,
          height + Math.sin(u * Math.PI) * 0.9 - u * u * 2,
          z + dz * u * 4,
        ];
        beam(f, vegetation, p, q, .045 * (1 - t) + .015, .045);
      }
      for (let leaflet = 1; leaflet <= 10; leaflet++) {
        const t = leaflet / 11;
        const px = x + lean + dx * t * 4;
        const py = height + Math.sin(t * Math.PI) * .9 - t * t * 2;
        const pz = z + dz * t * 4;
        for (const side of [-1, 1]) {
          const length = .35 + (1 - t) * 1.08;
          const ex = px + (dz * side * .88 + dx * .35) * length;
          const ey = py - .18 - t * .32;
          const ez = pz + (-dx * side * .88 + dz * .35) * length;
          leafDirection.set(ex - px, ey - py, ez - pz);
          const distance = leafDirection.length();
          leafQuaternion.setFromUnitVectors(leafAxis, leafDirection.normalize());
          leafRotation.setFromQuaternion(leafQuaternion);
          f.add(palmLeaf, vegetation, (px + ex) * .5, (py + ey) * .5, (pz + ez) * .5,
            .16 + (1 - t) * .14, 1, distance, leafRotation.x, leafRotation.y, leafRotation.z);
        }
      }
    }
  }
  for (let z = 225; z > -720; z -= 15) {
    lamp(1.8, z);
    if (Math.round(z) % 30 === 0) lamp(-17.3, z, 6.4);
    for (let post = 0; post < 6; post++)
      f.add("cyl", darkMetal, 10.2, 1.17, z - post * 2.5, 0.045, 0.9, 0.045);
    f.add("box", darkMetal, 10.2, 1.58, z - 6.25, 0.065, 0.065, 15);
    f.add("box", darkMetal, 10.2, 1.02, z - 6.25, 0.04, 0.04, 15);
  }
  for (let z = 210; z > -690; z -= 30) {
    palm(6.5, z, 7 + random() * 2.1);
    f.add("box", cornice, 6.5, 0.6, z, 2.3, 0.5, 2.3);
    f.add("box", vegetation, 6.5, 0.9, z, 2, 0.2, 2);
    f.add("box", teak, 4, 0.65, z + 5, 1.3, 0.14, 2.3);
    f.add("box", darkMetal, 4, 0.35, z + 4.2, 0.12, 0.6, 0.18);
    f.add("box", darkMetal, 4, 0.35, z + 5.8, 0.12, 0.6, 0.18);
  }
  for (let i = 0; i < 92; i++) {
    const z = 205 - i * 10 + random() * 3,
      x = i % 2 ? -12.9 : -3.1;
    const paint = i % 3 === 0 ? roof : i % 3 === 1 ? white : glass;
    f.add("box", paint, x, 0.62, z, 1.85, 0.65, 4.2);
    f.add("box", glass, x, 1.13, z - 0.1, 1.58, 0.5, 2.2);
    f.add("box", paint, x, 1.42, z - 0.1, 1.6, 0.12, 2.2);
    for (const side of [-1, 1])
      for (const end of [-1, 1])
        f.add(
          "wheel",
          darkMetal,
          x + side * 0.87,
          0.4,
          z + end * 1.3,
          0.37,
          0.18,
          0.37,
          0,
          0,
          Math.PI / 2,
        );
    f.add("box", cool, x, 0.65, z - 2.12, 1.3, 0.12, 0.05);
    f.add(poolGeometry, pools, x, 0.14, z - 4.3, 2.8, 6.5, 1, -Math.PI / 2);
    f.add("box", red, x, 0.65, z + 2.12, 1.3, 0.12, 0.05);
  }

  function yacht(x, z, length, width, yaw, index) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    function add(geo, material, lx, y, lz, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
      f.add(
        geo,
        material,
        x + lx * c + lz * s,
        y,
        z - lx * s + lz * c,
        sx,
        sy,
        sz,
        rx,
        ry + yaw,
        rz,
      );
    }
    add(oneHull, hullPaints[index % 7 < 3 ? 0 : 1 + index % 3], 0, 0.75, 0, width, 2.4, length);
    add("box", teak, 0, 0.77, length * 0.02, width * 0.78, 0.1, length * 0.67);
    add(oneDeck, boatWhite, 0, 0.84, 0, width * 0.94, 1, length * 0.96);
    add(oneDeck, teak, 0, 0.85, 0, width * 0.77, 1, length * 0.82);
    add(
      "box",
      boatWhite,
      0,
      1.15,
      length * 0.06,
      width * 0.71,
      0.6,
      length * 0.43,
    );
    add(
      "box",
      glass,
      0,
      1.65,
      length * 0.04,
      width * 0.63,
      0.45,
      length * 0.35,
    );
    add(
      "box",
      index % 4 === 0 ? glass : boatWhite,
      0,
      1.91,
      length * 0.05,
      width * 0.67,
      0.13,
      length * 0.39,
    );
    add("box", teak, 0, 1.12, length * 0.34, width * 0.59, 0.12, length * 0.18);
    add("box", boatWhite, 0, 1.26, length * 0.41, width * 0.7, 0.45, 0.17);
    if (length > 13) {
      add(
        "box",
        boatWhite,
        0,
        2.18,
        length * 0.13,
        width * 0.53,
        0.5,
        length * 0.2,
      );
      add("box", glass, 0, 2.5, length * 0.1, width * 0.47, 0.2, length * 0.18);
      add(
        "box",
        boatWhite,
        0,
        2.66,
        length * 0.11,
        width * 0.56,
        0.12,
        length * 0.23,
      );
      add("cyl", silver, 0, 3.05, length * 0.15, 0.06, 0.8, 0.06);
      add("ball", white, 0, 3.48, length * 0.15, 0.2, 0.17, 0.2);
    }
    for (const side of [-1, 1]) {
      for (let rail = 0; rail < 7; rail++)
        add(
          "cyl",
          silver,
          side * width * 0.42,
          1.13,
          -length * 0.3 + rail * length * 0.1,
          0.025,
          0.55,
          0.025,
        );
      add(
        "box",
        silver,
        side * width * 0.42,
        1.4,
        0,
        0.035,
        0.035,
        length * 0.68,
      );
      for (let port = 0; port < 4; port++)
        add(
          "box",
          glass,
          side * width * 0.496,
          0.55,
          -length * 0.2 + port * length * 0.12,
          0.035,
          0.17,
          0.38,
        );
      add(
        "box",
        side < 0 ? red : green,
        side * width * 0.38,
        1.82,
        length * 0.16,
        0.08,
        0.08,
        0.12,
      );
      add(
        "ball",
        white,
        side * width * 0.5,
        0.58,
        length * 0.24,
        0.16,
        0.4,
        0.16,
      );
    }
    if (index % 3 === 0) {
      const mh = Math.min(17, length * 1.07);
      add("cyl", silver, 0, mh * 0.5 + 0.8, -length * 0.05, 0.055, mh, 0.055);
      add("box", white, 0, 2.25, length * 0.13, 0.09, 0.1, length * 0.4);
      const mastTop = new THREE.Vector3(
        x - length * 0.05 * s,
        mh + 0.8,
        z - length * 0.05 * c,
      );
      for (const side of [-1, 1])
        beam(
          f,
          silver,
          mastTop.toArray(),
          [
            x + side * width * 0.42 * c + length * 0.17 * s,
            1.2,
            z - side * width * 0.42 * s + length * 0.17 * c,
          ],
          0.013,
        );
    }
  }
  let boatIndex = 0;
  // Two marina basins contain short finger piers, different yacht sizes and
  // occasional empty berths. The varied heading matters from the high camera.
  for (let pier = 0; pier < 24; pier++) {
    const z = 195 - pier * 34 + (random() - 0.5) * 3,
      length = 108 + random() * 43;
    const mooring = rand(8191 + pier * 2311);
    const yaw = .035 * Math.sin(pier * .2) + (mooring() - .5) * .006;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const stagger = (pier % 3 - 1) * 2.1;
    const point = (lx, lz) => [12 + lx * c + lz * s, z - lx * s + lz * c];
    const pierPart = (material, lx, y, lz, w, h, d) => {
      const [px, pz] = point(lx, lz);
      f.add("box", material, px, y, pz, w, h, d, 0, yaw);
    };
    pierPart(teak, length * .5, .15, 0, length, .45, 2.4);
    for (const side of [-1, 1])
      pierPart(cornice, length * .5, .33, side * 1.25, length, .14, .13);
    for (let berth = 0; berth < 14; berth++) {
      const x = 20 + berth * 9.5;
      if (x > length + 8) continue;
      if (berth % 2 === 0) {
        const [px, pz] = point(x - 12, 0);
        lamp(px, pz, 2.1, true);
      }
      for (const side of [-1, 1]) {
        if (random() < 0.1) continue;
        const boatLength = 8.5 + random() * 5.8;
        const boatWidth = boatLength * 0.25 + random() * 0.5;
        // Keep the original scene random stream intact; independent berth
        // variation cannot move the citadel, lanterns or flight landmarks.
        const originalJitter = (random() - .5) * 1.8;
        const originalYaw = (random() - .5) * .08;
        const localX = x - 12 + originalJitter + stagger + (mooring() - .5) * 1.5;
        const localZ = side * (2 + boatLength * .5 + mooring() * .55);
        const [px, pz] = point(localX, localZ);
        yacht(px, pz, boatLength, boatWidth,
          (side < 0 ? 0 : Math.PI) + yaw + originalYaw + (mooring() - .5) * .19,
          boatIndex++);
        if (berth % 3 === 0)
          pierPart(teak, x - 12 + 4.4, .1, side * 5.1, .65, .3, 8);
      }
    }
  }
  // A few larger yachts lie at the outer breakwater, not in identical rows.
  for (let i = 0; i < 13; i++)
    yacht(
      155 + random() * 16,
      170 - i * 41,
      18 + random() * 10,
      5.5 + random(),
      -0.2 + random() * 0.3,
      boatIndex++,
    );
  f.add("box", stone, 184, -0.1, -110, 5, 2.4, 650);
  f.add("box", paving, 184, 1.2, -110, 5.3, 0.25, 650);
  for (let z = 200; z > -435; z -= 16) lamp(184, z, 3.4, true);
  for (const z of [214, -434]) {
    f.add("cyl", white, 184, 3, z, 1.3, 4, 1.3);
    f.add("cyl", green, 184, 5.2, z, 0.8, 0.4, 0.8);
    f.add("cone", roof, 184, 5.65, z, 1.1, 0.65, 1.1);
  }

  // Fixed island citadel and passenger liner anchor the open-water composition.
  const islandX = 110,
    islandZ = -345;
  const islandRock = surfaceMaterial("#7a7160", "ground", [2, 2], {
    roughness: 1,
  });
  for (let i = 0; i < 38; i++) {
    const angle = random() * Math.PI * 2,
      radius = Math.sqrt(random()) * 29;
    const x = islandX + Math.cos(angle) * radius,
      z = islandZ + Math.sin(angle) * radius * 0.75;
    const h = 3 + (1 - radius / 32) * 8 + random() * 3;
    f.add(
      "ico",
      islandRock,
      x,
      h * 0.25,
      z,
      6 + random() * 9,
      h,
      5 + random() * 8,
      random(),
      random(),
      random(),
    );
  }
  const castleStone = mat("#b4a17d", {
    emissive: "#ad762e",
    emissiveIntensity: 0.22,
    roughness: 0.85,
  });
  for (let shrub = 0; shrub < 48; shrub++) {
    const a = random() * Math.PI * 2,
      radius = 21 + random() * 9;
    f.add(
      "ico",
      vegetation,
      islandX + Math.cos(a) * radius,
      10 + random() * 4,
      islandZ + Math.sin(a) * radius * 0.74,
      1.6 + random() * 1.4,
      1.5 + random() * 2,
      1.7,
    );
  }
  for (let window = 0; window < 8; window++)
    for (let floor = 0; floor < 3; floor++) {
      f.add(
        "box",
        warm,
        islandX - 8.5 + window * 2.4,
        18 + floor * 3.6,
        islandZ + 8.05,
        0.55,
        1.4,
        0.05,
      );
    }
  for (let lamp = 0; lamp < 26; lamp++) {
    const a = (lamp * Math.PI) / 13;
    f.add(
      "ball",
      warm,
      islandX + Math.cos(a) * 27,
      9,
      islandZ + Math.sin(a) * 21,
      0.17,
      0.17,
      0.17,
    );
  }
  f.add("cyl", castleStone, islandX, 12, islandZ, 25, 6, 20);
  f.add("cyl", cornice, islandX, 15.2, islandZ, 25.2, 0.7, 20.2);
  f.add("box", facades.materials[4], islandX, 22, islandZ, 20, 14, 16);
  f.add("box", cornice, islandX, 29.3, islandZ, 21, 0.6, 17);
  f.add("box", roof, islandX, 30, islandZ, 20, 1, 16);
  for (const x of [-9, -5, 0, 5, 9]) {
    f.add("box", castleStone, islandX + x, 22, islandZ + 8.12, 0.32, 14, 0.35);
  }
  for (const level of [16, 20.1, 23.7, 27.3]) {
    f.add("box", cornice, islandX, level, islandZ, 20.5, 0.22, 16.5);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = islandX + sx * 12,
        z = islandZ + sz * 9;
      f.add("cyl", castleStone, x, 21, z, 3.2, 17, 3.2);
      f.add("cyl", cornice, x, 29.8, z, 3.6, 0.7, 3.6);
      f.add("cone", roof, x, 32, z, 3.8, 4, 3.8);
      for (let window = 0; window < 3; window++)
        f.add("box", warm, x + 3.1, 18 + window * 3.1, z, 0.07, 1.5, 0.65);
    }
  f.add("cyl", castleStone, islandX, 33, islandZ, 6, 8, 6);
  f.add("ball", cornice, islandX, 38, islandZ, 6.3, 3.4, 6.3);
  f.add("cyl", warm, islandX, 41, islandZ, 0.18, 2, 0.18);
  for (let edge = 0; edge < 30; edge++) {
    const angle = (edge * Math.PI * 2) / 30;
    f.add(
      "ball",
      warm,
      islandX + Math.cos(angle) * 25,
      15.7,
      islandZ + Math.sin(angle) * 20,
      0.18,
      0.2,
      0.18,
    );
  }
  obstacles.push(
    obstacleBox("harbor-island-citadel", islandX, 20, islandZ, 56, 42, 47),
  );
  const linerX = 255,
    linerZ = -344;
  f.add(oneHull, roof, linerX, 3, linerZ, 24, 15, 91, 0, Math.PI * 0.43);
  for (let deck = 0; deck < 5; deck++) {
    const length = 84 - deck * 7,
      width = 22 - deck * 1.5,
      y = 4.2 + deck * 1.9;
    f.add(
      "box",
      white,
      linerX,
      y,
      linerZ,
      width,
      1.5,
      length,
      0,
      Math.PI * 0.43,
    );
    f.add(
      "box",
      cornice,
      linerX,
      y + 0.83,
      linerZ,
      width + 0.5,
      0.15,
      length + 0.5,
      0,
      Math.PI * 0.43,
    );
    const angle = Math.PI * 0.43,
      c = Math.cos(angle),
      s = Math.sin(angle);
    for (let port = 0; port < 42 - deck * 3; port++)
      for (const side of [-1, 1]) {
        const lx = side * (width * 0.5 + 0.02),
          lz = -length * 0.46 + port * ((length * 0.92) / (41 - deck * 3));
        f.add(
          "box",
          port % 6 === 0 ? glass : warm,
          linerX + lx * c + lz * s,
          y + 0.1,
          linerZ - lx * s + lz * c,
          0.04,
          0.65,
          0.8,
          0,
          angle,
        );
      }
  }
  f.add("cyl", roof, linerX, 15, linerZ, 1.5, 4, 1.5);
  f.add("cyl", silver, linerX - 5, 19, linerZ - 2, 0.12, 10, 0.12);
  for (let light = 0; light < 22; light++) {
    const t = light / 21;
    f.add(
      "ball",
      warm,
      linerX - 38 + t * 76,
      13 + Math.sin(t * Math.PI) * 6,
      linerZ,
      0.13,
      0.13,
      0.13,
    );
  }

  // A continuous distant heightfield closes the skyline against a dark,
  // fogged headland. Smooth slopes replace isolated polygonal mountain cones.
  const hillGeometry = new THREE.PlaneGeometry(700, 700, 72, 72);
  hillGeometry.rotateX(-Math.PI / 2);
  const hillPositions = hillGeometry.attributes.position;
  for (let i = 0; i < hillPositions.count; i++) {
    const x = hillPositions.getX(i) - 210;
    const z = hillPositions.getZ(i) - 850;
    // Offset ridge axes and spatial frequencies break the smooth summit.
    const ridgeCenter = -875 + Math.sin(x * 0.013) * 58;
    const across = Math.exp(-Math.pow((x + 235) / 270, 4));
    const along = Math.exp(-Math.pow((z - ridgeCenter) / 180, 2));
    const ridgeHeight =
      142 +
      Math.sin(x * 0.022) * 24 +
      Math.sin(x * 0.057 + 0.8) * 15 +
      Math.sin(x * 0.112) * 5;
    const shoulder =
      Math.exp(-Math.pow((x + 425) / 115, 2) - Math.pow((z + 1015) / 150, 2)) *
      60;
    const crags =
      Math.sin(x * 0.071 + z * 0.027) * Math.sin(z * 0.052 - x * 0.019) * 9;
    hillPositions.setY(
      i,
      Math.max(-2, across * along * (ridgeHeight + crags) + shoulder),
    );
  }
  hillGeometry.computeVertexNormals();
  const headland = new THREE.Mesh(
    hillGeometry,
    mat("#354054", { roughness: 1 }),
  );
  headland.position.set(-210, 0, -850);
  headland.name = "Distant fogged harbor headland";
  group.add(headland);

  // Warm architectural lighting stays local to the quay and island.
  for (const z of [70, -50, -170, -290, -410]) {
    const light = new THREE.PointLight("#ffd295", 120, 63, 2);
    light.position.set(-8, 7, z);
    group.add(light);
  }
  const castleLight = new THREE.PointLight("#ffd391", 650, 85, 2);
  castleLight.position.set(islandX + 6, 26, islandZ + 25);
  group.add(castleLight);

  // Distant small lanterns, with fireworks well behind the skyline.
  const lanternGroup = new THREE.Group();
  lanternGroup.name = "Distant paper lanterns";
  const lb = batcher(lanternGroup);
  for (let i = 0; i < 70; i++) {
    const x = -130 + random() * 310,
      y = 67 + random() * 95,
      z = 110 - random() * 850;
    const scale = 0.19 + random() * 0.3;
    lb.add("cyl", warm, x, y, z, scale, scale * 1.4, scale);
    lb.add("cyl", roof, x, y - scale * 0.75, z, scale * 0.6, 0.04, scale * 0.6);
  }
  lb.finish();
  group.add(lanternGroup);
  const fireworks = createCityFireworks({ ...options, variant: "city" });
  fireworks.group.scale.setScalar(0.38);
  fireworks.group.position.set(-75, 68, -365);
  group.add(fireworks.group);

  // Articulated seabird supplies a moving scale cue above the marina.
  const gull = new THREE.Group();
  gull.name = "Harbor seabird";
  const gullWhite = new THREE.MeshStandardMaterial({
    color: "#f4f4ee",
    emissive: "#d9e6f1",
    emissiveIntensity: 0.12,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const gullBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 16, 12),
    gullWhite,
  );
  gullBody.scale.set(0.62, 0.64, 1.6);
  gull.add(gullBody);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), gullWhite);
  head.position.set(0, 0.2, -0.7);
  gull.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 10), cornice);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.17, -0.96);
  gull.add(beak);

  // Cambered surfaces remain readable from the almost level camera. The outer
  // trailing edges taper into primary feathers instead of a flat paper cutout.
  const wingPositions = [],
    wingIndices = [],
    wingColors = [];
  const spans = 48,
    chords = 6;
  for (let span = 0; span <= spans; span++) {
    const t = span / spans;
    const leading = -0.22 + Math.pow(t, 1.8) * 0.6;
    const chord = 0.7 + Math.sin(t * Math.PI) * 0.5 - t * 0.60;
    const primaries =
      t > 0.55 ? Math.pow(Math.sin((t - 0.55) * Math.PI * 12), 2) * 0.19 : 0;
    for (let section = 0; section <= chords; section++) {
      const v = section / chords;
      const arch = Math.sin(t * Math.PI) * 0.27 - t * t * 0.16;
      const camber = Math.sin(v * Math.PI) * 0.15 * (1 - t * 0.6);
      wingPositions.push(
        t * 2.6,
        arch + camber,
        leading + v * (chord + primaries),
      );
      const primary = Math.max(0, (t - .72) / .28);
      const featherRidge = Math.sin((t * 17 + v * .3) * Math.PI) ** 2 * .045;
      const edge = .92 - Math.pow(v, 5) * .14 - primary * .37 - featherRidge;
      wingColors.push(edge, edge, Math.min(1, edge + 0.025));
      if (span < spans && section < chords) {
        const i = span * (chords + 1) + section,
          next = i + chords + 1;
        wingIndices.push(i, i + 1, next, i + 1, next + 1, next);
      }
    }
  }
  const wingGeometry = new THREE.BufferGeometry();
  wingGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(wingPositions, 3),
  );
  wingGeometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(wingColors, 3),
  );
  wingGeometry.setIndex(wingIndices);
  wingGeometry.computeVertexNormals();
  const wingMaterial = gullWhite.clone();
  wingMaterial.vertexColors = true;
  const featherGeometry = new THREE.SphereGeometry(.5, 8, 5);
  const featherMaterial = gullWhite.clone();
  featherMaterial.color.set("#64717c");
  const featherTransform = new THREE.Object3D();
  const wings = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.x = side * 0.12;
    gull.add(wing);
    wings.push(wing);
    const mesh = new THREE.Mesh(wingGeometry, wingMaterial);
    mesh.scale.x = side;
    wing.add(mesh);
    const primaries = new THREE.InstancedMesh(featherGeometry, featherMaterial, 7);
    for (let feather = 0; feather < 7; feather++) {
      const t = .73 + feather * .038;
      featherTransform.position.set(side * t * 2.6, .27 * Math.sin(t * Math.PI) - t * t * .16,
        -.22 + t ** 1.8 * .6 + .35);
      featherTransform.rotation.set(.06, side * (.12 + feather * .065), 0);
      featherTransform.scale.set(.105, .035, .63 - feather * .045);
      featherTransform.updateMatrix();
      primaries.setMatrixAt(feather, featherTransform.matrix);
    }
    primaries.computeBoundingSphere();
    wing.add(primaries);
  }
  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.12, 0);
  tailShape.lineTo(-0.29, 0.55);
  tailShape.lineTo(-0.08, 0.49);
  tailShape.lineTo(0, 0.57);
  tailShape.lineTo(0.08, 0.49);
  tailShape.lineTo(0.29, 0.55);
  tailShape.lineTo(0.12, 0);
  tailShape.closePath();
  const tail = new THREE.Mesh(new THREE.ShapeGeometry(tailShape), gullWhite);
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, -0.04, 0.35);
  gull.add(tail);
  gull.rotation.set(.08, .3, -.28);
  gull.scale.setScalar(1.8);
  group.add(gull);
  b.finish();
  f.finish();
  architecture.traverse((object) => {
    if (object.isMesh) object.castShadow = true;
  });
  return {
    group,
    colliders: [],
    getObstacles: () => obstacles,
    groundHeight: () => 0,
    setQuality(quality) {
      water.setQuality(quality);
      closeGlass?.setQuality(quality);
      fireworks.setQuality(quality);
    },
    dispose() {
      water.dispose();
      closeGlass?.dispose();
      facades.dispose();
      fireworks.dispose();
      poolTexture.dispose();
    },
    update(time, dt, player) {
      water.update(time);
      closeGlass?.update(player);
      fireworks.update(time, dt, player);
      lanternGroup.position.y = Math.sin(time * 0.17) * 0.7;
      if (player) {
        gull.position.set(
          player.x + 10 + Math.sin(time * 0.27) * 2,
          player.y + 5.2 + Math.sin(time * 0.61) * 0.45,
          player.z - 31,
        );
        gull.rotation.y = .3 + Math.sin(time * .23) * .16;
        gull.rotation.z = -.28 + Math.sin(time * .34) * .12;
      }
      const flap = Math.sin(time * 2.3) * 0.16;
      wings[0].rotation.z = -flap;
      wings[1].rotation.z = flap;
      gull.rotation.x = .08 + Math.sin(time * .4) * .045;
    },
  };
}

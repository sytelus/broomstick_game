import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Articulated broom courier. The broom points down -Z; its bristles trail along +Z.
 * Local origin is the saddle, so the caller can bank/translate `group` as one unit.
 * Details are baked per rigid part, while the spine, head, bag and limbs stay separate.
 */
export function createRider() {
  const group = new THREE.Group();
  group.name = "Articulated broom courier";
  const body = new THREE.Group();
  const spine = new THREE.Group();
  const head = new THREE.Group();
  group.add(body);
  body.add(spine);
  spine.position.set(0, 0.78, 0.02);
  spine.add(head);
  head.position.set(0, 1.14, -0.3);

  const materials = createMaterials();
  const mesh = createMeshHelpers();
  const cloth = createClothUniforms();
  const tunic = createTunic(materials, cloth);
  spine.add(tunic);
  const skirt = createSkirt(materials, cloth);
  body.add(skirt);

  // Anatomical landmarks intentionally describe a seated forward lean, rather than
  // a vertical standing figure. Hands and feet remain independent of torso recoil.
  mesh.ellipsoid(spine, materials.navy, [0, 0.01, 0.03], [0.34, 0.23, 0.27]);
  mesh.ellipsoid(
    spine,
    materials.navyLight,
    [0, 0.72, -0.21],
    [0.25, 0.045, 0.21],
  );
  mesh.ellipsoid(spine, materials.skin, [0, 0.84, -0.27], [0.12, 0.2, 0.12]);
  const hairLocks = createFaceAndHair(head, mesh, materials);

  const bow = createBow(head, mesh, materials);
  const backpack = createBackpack(spine, mesh, materials);
  const arms = createArms(body, mesh, materials);
  const legs = createLegs(body, mesh, materials);
  const broom = createBroom(group, mesh, materials);
  const cat = createCat(group, mesh, materials);

  // Bake only direct rigid meshes. Keeping each articulated pivot as a group avoids
  // flattening the skeleton or paying a draw call for every stitch and hair lock.
  const rigidParts = [
    spine,
    head,
    backpack,
    bow.knot,
    bow.left,
    bow.right,
    ...arms.flatMap((arm) => [arm.upper, arm.lower, arm.hand]),
    ...legs.flatMap((leg) => [leg.thigh, leg.shin, leg.shoe]),
    broom.frame,
    broom.brush,
    cat.body,
    cat.tail,
  ];
  for (const part of rigidParts) bakeRigidPart(part);

  const pose = {
    lean: createSpring(),
    bank: createSpring(),
    head: createSpring(),
    bag: createSpring(),
    lift: createSpring(),
    trail: createSpring(),
  };
  const shoulder = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const hip = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const ankle = new THREE.Vector3();
  const upperDirection = new THREE.Vector3();
  let previousTime;
  let previousSpeed = 0;

  /**
   * Time is absolute seconds. Optional acceleration/lift can come from the flight
   * controller; otherwise speed changes are inferred. Springs are analytic and
   * stable under varying frame rates; a time rewind resets their history.
   */
  function update(
    time,
    { bank = 0, pitch = 0, speed = 0, acceleration, lift = 0 } = {},
  ) {
    const elapsed = previousTime === undefined ? 1 / 60 : time - previousTime;
    if (elapsed < 0 || elapsed > 1) {
      for (const spring of Object.values(pose)) spring.reset();
      previousSpeed = speed;
    }
    const dt = Math.min(Math.max(elapsed, 0), 0.08);
    const inferredAcceleration = dt > 0 ? (speed - previousSpeed) / dt : 0;
    const thrust = THREE.MathUtils.clamp(
      acceleration ?? inferredAcceleration,
      -18,
      18,
    );
    const wind = THREE.MathUtils.clamp(speed / 24, 0, 1.5);
    previousTime = time;
    previousSpeed = speed;

    const lean = pose.lean.step(
      -wind * 0.17 - thrust * 0.004 + pitch * 0.3,
      dt,
      6.4,
    );
    const bodyBank = pose.bank.step(bank * 0.22, dt, 5.5);
    const headBalance = pose.head.step(-lean * 0.72, dt, 4.2);
    const bagLag = pose.bag.step(-lean * 0.44 + thrust * 0.003, dt, 3.8);
    const liftLag = pose.lift.step(
      THREE.MathUtils.clamp(lift, -1, 1) * 0.05,
      dt,
      4.1,
    );
    const trail = pose.trail.step(wind, dt, 2.8);

    const breathing = Math.sin(time * 1.8) * 0.012;
    body.position.y = Math.sin(time * 2.3) * 0.018 + liftLag;
    body.rotation.z = Math.sin(time * 1.35) * (0.007 + wind * 0.009);
    body.rotation.y = Math.sin(time * 1.1 + 0.7) * wind * 0.012;
    spine.rotation.set(lean + breathing, 0, -bodyBank);
    head.rotation.set(
      headBalance + Math.sin(time * 1.6) * 0.012,
      Math.sin(time * 0.63) * 0.025 - bank * 0.13,
      bodyBank * 0.62,
    );
    backpack.rotation.set(
      0.08 + bagLag,
      Math.sin(time * 2.1) * 0.01,
      bodyBank * 0.6 + Math.sin(time * 2.9) * 0.012 * wind,
    );
    backpack.position.y = 0.3 + Math.sin(time * 2.3 - 0.5) * 0.012 * wind;

    hairLocks.forEach((lock, index) => {
      lock.rotation.x =
        wind * 0.055 + Math.sin(time * 5.2 + index) * wind * 0.04;
      lock.rotation.z =
        -bodyBank * 0.3 + Math.sin(time * 4.1 + index * 1.4) * wind * 0.025;
    });

    bow.knot.rotation.z =
      Math.sin(time * 4.3) * (0.018 + wind * 0.025) - bodyBank * 0.35;
    bow.left.rotation.y = -0.12 + Math.sin(time * 6.2) * (0.025 + wind * 0.07);
    bow.right.rotation.y =
      0.12 + Math.sin(time * 6.2 + 0.7) * (0.025 + wind * 0.07);
    bow.left.rotation.x = wind * 0.08 + Math.sin(time * 7.5) * wind * 0.035;
    bow.right.rotation.x =
      wind * 0.08 + Math.sin(time * 7.5 + 0.9) * wind * 0.035;

    // Keep the hands around the handle while shoulders follow the animated torso.
    // These short rigid segments meet in rounded joints; no per-frame mesh rebuild.
    spine.updateMatrix();
    for (const arm of arms) {
      const side = arm.side;
      shoulder.set(side * 0.285, 0.62, -0.19).applyMatrix4(spine.matrix);
      hand.set(side * 0.095, 0.49, -1.02 + side * 0.045);
      elbow.set(
        side * (0.405 + wind * 0.015),
        0.96 - wind * 0.035,
        -0.54 + Math.sin(time * 2.3 + side) * 0.012,
      );
      fitSegment(arm.upper, shoulder, elbow, upperDirection);
      fitSegment(arm.lower, elbow, hand, upperDirection);
      arm.hand.position.copy(hand);
      arm.hand.rotation.set(-0.22, side * 0.2, side * -0.11);
    }

    // A bent knee and trailing calf on each side establish a true broom saddle.
    // Small asymmetric foot swings make turning readable without a pedal motion.
    for (const leg of legs) {
      const side = leg.side;
      const swing = Math.sin(time * 2.7 + side * 0.8) * (0.012 + wind * 0.025);
      hip.set(side * 0.25, 0.74, 0.06);
      knee.set(side * 0.37, 0.23 + swing, -0.43);
      ankle.set(
        side * (0.38 + bank * side * 0.03),
        -0.31 + swing,
        0.22 + trail * 0.15 + bodyBank * side * 0.11,
      );
      fitSegment(leg.thigh, hip, knee, upperDirection);
      fitSegment(leg.shin, knee, ankle, upperDirection);
      leg.shoe.position.copy(ankle);
      leg.shoe.rotation.set(
        -0.22 - trail * 0.15 + swing,
        side * 0.13,
        -bodyBank * 0.4,
      );
    }

    broom.brush.rotation.set(
      Math.sin(time * 3.1) * 0.018 + trail * 0.035,
      Math.sin(time * 2.4) * 0.015 - bodyBank * 0.1,
      0,
    );
    cat.body.rotation.z = bodyBank * 0.15;
    cat.body.rotation.x = Math.sin(time * 2.2) * 0.015;
    cat.tail.rotation.z = Math.sin(time * 1.8) * 0.12 - bank * 0.12;

    skirt.rotation.z =
      Math.sin(time * 1.4 + 0.4) * (0.018 + wind * 0.025) - bodyBank * 0.12;
    skirt.rotation.y = Math.sin(time * 0.9) * 0.022;
    cloth.time.value = time;
    cloth.wind.value = 0.22 + wind * 0.85;
    cloth.bank.value = bank;
    cloth.trail.value = trail;
  }

  update(0);
  return { group, update };
}

function createMaterials() {
  const make = (color, extras = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.94,
      metalness: 0,
      envMapIntensity: 0.32,
      ...extras,
    });
  const clothNormal = createFabricNormal();
  const toonRamp = createToonRamp();
  const makeToon = (color, extras = {}) =>
    new THREE.MeshToonMaterial({
      color,
      gradientMap: toonRamp,
      ...extras,
    });
  const canvas = createCanvasTexture();
  const makeCanvas = (color) =>
    make(color, {
      map: canvas,
      normalMap: clothNormal,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughness: 1,
      envMapIntensity: 0.08,
    });
  const ink = (color) => {
    const material = new THREE.MeshBasicMaterial({
      color,
      side: THREE.BackSide,
    });
    material.userData.outline = true;
    return material;
  };
  return {
    navy: makeToon("#34558d", {
      emissive: "#263b66",
      emissiveIntensity: 0.22,
      normalMap: clothNormal,
      normalScale: new THREE.Vector2(0.045, 0.045),
    }),
    navyLight: makeToon("#3c5d98", {
      emissive: "#263b66",
      emissiveIntensity: 0.15,
    }),
    navyDark: makeToon("#283e6a", {
      emissive: "#202e50",
      emissiveIntensity: 0.15,
    }),
    skin: makeToon("#efd0ad"),
    hair: makeToon("#30251f", { emissive: "#30251f", emissiveIntensity: 0.18 }),
    hairLight: makeToon("#372b24"),
    bow: make("#c8272d", { roughness: 1 }),
    bowDark: make("#9e202a"),
    leather: makeCanvas("#c99960"),
    leatherLight: makeCanvas("#d6aa72"),
    leatherDark: makeCanvas("#805c38"),
    stitch: make("#e4c48b"),
    brass: make("#c6a867", { metalness: 0.55, roughness: 0.4 }),
    eye: make("#241d25"),
    eyeWhite: make("#fff4df"),
    blush: make("#cb8b77"),
    shoe: makeToon("#9b3540"),
    sole: make("#4f3536"),
    wood: make("#765133"),
    woodLight: make("#b58c55"),
    straw: make("#c9a064"),
    strawLight: make("#d8b57b"),
    strawDark: make("#ae844c"),
    hairInk: ink("#241f1c"),
    bagInk: ink("#63452d"),
    bowInk: ink("#70242a"),
    cat: make("#20242a", { roughness: 0.8 }),
    catEar: make("#a2767e"),
    catEye: make("#e9dc9d", { emissive: "#b8b367", emissiveIntensity: 0.12 }),
  };
}

/** Four broad light bands, feathered so cloth stays matte without hard banding. */
function createToonRamp() {
  const size = 128;
  const data = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const light = i / (size - 1);
    const step = (edge) =>
      THREE.MathUtils.smoothstep(light, edge - 0.045, edge + 0.045);
    const value = Math.round(
      255 * (0.28 + step(0.36) * 0.24 + step(0.57) * 0.25 + step(0.8) * 0.23),
    );
    data.set([value, value, value, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, 1);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Small, tileable weave; all canvas detail is generated locally at startup. */
function createCanvasTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const random = seededRandom(421);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const thread = x % 4 === 0 || y % 4 === 0 ? 10 : 0;
      const value = Math.round(236 + random() * 18 - thread);
      data.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Inverted hulls stay within rigid pivots and are batched with their parent. */
function addRigidOutlines(parent, material, width, select) {
  for (const child of [...parent.children]) {
    if (!child.isMesh || !select(child)) continue;
    const geometry = child.geometry.clone();
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(
        i,
        position.getX(i) + normal.getX(i) * width,
        position.getY(i) + normal.getY(i) * width,
        position.getZ(i) + normal.getZ(i) * width,
      );
    }
    const outline = new THREE.Mesh(geometry, material);
    outline.position.copy(child.position);
    outline.quaternion.copy(child.quaternion);
    outline.scale.copy(child.scale);
    parent.add(outline);
  }
}

function createFabricNormal() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      data[i] = 128 + Math.sin(x * Math.PI) * 13 + ((x + y) % 2 ? 8 : -8);
      data[i + 1] = 128 + Math.cos(y * Math.PI) * 12;
      data[i + 2] = 253;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  texture.needsUpdate = true;
  return texture;
}

function createMeshHelpers() {
  const sphere = new THREE.SphereGeometry(1, 28, 18);
  function add(parent, geometry, material, position = [0, 0, 0], scale) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(...position);
    if (scale) object.scale.set(...scale);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  return {
    add,
    ellipsoid(parent, material, position, scale) {
      return add(parent, sphere, material, position, scale);
    },
    box(parent, material, position, size, radius = 0.06) {
      return add(
        parent,
        new RoundedBoxGeometry(...size, 3, radius),
        material,
        position,
      );
    },
    tube(parent, material, points, radius, segments = 18, radialSegments = 7) {
      const curve = new THREE.CatmullRomCurve3(
        points.map((point) => new THREE.Vector3(...point)),
      );
      return add(
        parent,
        new THREE.TubeGeometry(curve, segments, radius, radialSegments),
        material,
      );
    },
  };
}

function createClothUniforms() {
  return {
    time: { value: 0 },
    wind: { value: 0 },
    bank: { value: 0 },
    trail: { value: 0 },
  };
}

function animatedClothMaterial(baseMaterial, uniforms, skirt) {
  const material = baseMaterial.clone();
  material.side = THREE.DoubleSide;
  material.customProgramCacheKey = () =>
    skirt ? "courier-skirt-v3" : "courier-tunic-v3";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uClothTime: uniforms.time,
      uClothWind: uniforms.wind,
      uClothBank: uniforms.bank,
      uClothTrail: uniforms.trail,
    });
    shader.vertexShader = `
      uniform float uClothTime;
      uniform float uClothWind;
      uniform float uClothBank;
      uniform float uClothTrail;
      ${shader.vertexShader}
    `.replace(
      "#include <begin_vertex>",
      `
      #include <begin_vertex>
      float hem = ${skirt ? "1.0 - smoothstep(-0.04, 0.72, position.y)" : "1.0 - smoothstep(0.0, 0.65, position.y)"};
      float phase = uv.x * 18.8496 + uClothTime * 4.2 + position.z * 1.6;
      float gust = sin(uClothTime * 1.7 + position.z * 2.0);
      transformed.x += hem * (sin(phase) * (0.012 + uClothWind * 0.035) + gust * uClothWind * 0.055 + uClothBank * 0.14);
      transformed.y += hem * sin(phase * 0.81 + 0.8) * (0.012 + uClothWind * 0.045);
      transformed.z += hem * (uClothTrail * ${skirt ? "0.12" : "0.02"} + sin(phase * 0.72) * 0.025);
    `,
    );
  };
  return material;
}

function createTunic(materials, uniforms) {
  const geometry = ringSurface(
    18,
    48,
    (v, angle) => {
      // Loose shoulders taper into an unbelted waist; folds run into the skirt.
      const radiusX = 0.275 + Math.sin(v * Math.PI) * 0.045;
      const radiusZ = 0.22 + Math.sin(v * Math.PI) * 0.018;
      const fold = Math.sin(angle * 7 + v * 1.8) * (0.008 + (1 - v) * 0.014);
      return [
        Math.cos(angle) * (radiusX + fold),
        v * 0.72,
        Math.sin(angle) * (radiusZ + fold) - v * 0.22,
      ];
    },
    true,
  );
  const object = new THREE.Mesh(
    geometry,
    animatedClothMaterial(materials.navy, uniforms, false),
  );
  object.castShadow = object.receiveShadow = true;
  object.userData.articulatedCloth = true;
  return object;
}

function createSkirt(materials, uniforms) {
  const geometry = ringSurface(26, 64, (v, angle) => {
    const front = Math.max(0, -Math.sin(angle));
    const back = Math.max(0, Math.sin(angle));
    const side = Math.cos(angle);
    const fullness = Math.sin(v * Math.PI * 0.69);
    const width = 0.3 + fullness * 0.28;
    const depth = 0.25 + fullness * 0.19;
    // Larger folds and unequal left/right hems make cloth, rather than a tube.
    // The raised center rear leaves the saddle and bent legs readable in silhouette.
    const fold =
      Math.sin(angle * 6 + v * 2.2) * (0.009 + v * 0.044) +
      Math.sin(angle * 3 - v * 1.4) * v * 0.015;
    const hem = Math.pow(v, 3);
    const lift =
      Math.pow(back, 8) * 0.38 +
      front * 0.14 +
      Math.sin(angle * 3 + 0.8) * 0.11 +
      side * 0.015;
    return [
      side * (width + fold) + hem * 0.035,
      0.83 - v * 1.5 + hem * lift,
      Math.sin(angle) * (depth + fold) + 0.05 + v * v * 0.26,
    ];
  });
  // Broad color variation suggests painted fabric without shiny microdetail.
  const colors = [];
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    const a = uv.getX(i) * Math.PI * 2;
    const v = uv.getY(i);
    const shade = 0.93 + Math.sin(a * 3 + v * 2) * 0.045;
    colors.push(shade, shade, shade);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const material = animatedClothMaterial(materials.navy, uniforms, true);
  material.vertexColors = true;
  const object = new THREE.Mesh(geometry, material);
  object.castShadow = object.receiveShadow = true;
  object.userData.articulatedCloth = true;
  return object;
}

function ringSurface(rows, sides, position, reverseWinding = false) {
  const positions = [],
    uvs = [],
    indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let side = 0; side <= sides; side++) {
      positions.push(...position(row / rows, (side / sides) * Math.PI * 2));
      uvs.push(side / sides, row / rows);
      if (row < rows && side < sides) {
        const n = row * (sides + 1) + side;
        if (reverseWinding) {
          indices.push(
            n,
            n + sides + 1,
            n + 1,
            n + 1,
            n + sides + 1,
            n + sides + 2,
          );
        } else {
          indices.push(
            n,
            n + 1,
            n + sides + 1,
            n + 1,
            n + sides + 2,
            n + sides + 1,
          );
        }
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

function createFaceAndHair(head, mesh, m) {
  mesh.ellipsoid(head, m.skin, [0, -0.045, -0.045], [0.345, 0.365, 0.305]);
  // One continuous bob has a domed crown, cheek-length sides, and uneven tips.
  // Its contour is more important at play distance than separate spherical locks.
  const hairGeometry = ringSurface(24, 64, (v, a) => {
    const front = Math.max(0, -Math.sin(a));
    const crown = Math.sin((Math.min(v / 0.57, 1) * Math.PI) / 2);
    const taper = Math.max(0, (v - 0.7) / 0.3);
    const edge = Math.pow(v, 7);
    const scallop = Math.sin(a * 9 + 0.5) * 0.015 + Math.sin(a * 5) * 0.01;
    const radius = Math.max(
      0.003,
      crown * (0.452 - taper * 0.145) + scallop * edge,
    );
    return [
      Math.cos(a) * radius + Math.sin(v * Math.PI) * 0.012,
      0.09 +
        0.35 * Math.cos(v * Math.PI * 0.7) -
        0.13 * Math.pow(v, 4) * (1 - Math.pow(front, 5)) +
        0.31 * Math.pow(v, 5) * Math.pow(front, 5) +
        edge * (Math.sin(a * 9 + 0.5) * 0.026 + Math.sin(a * 4) * 0.015),
      Math.sin(a) * radius * 0.88 + 0.045,
    ];
  });
  mesh.add(head, hairGeometry, m.hair);

  // Tapered overlapping fringe follows the forehead instead of forming bead bangs.
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.095;
    const tipY = 0.08 + Math.abs(x) * 0.2 + Math.sin(i * 1.9) * 0.025;
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(x * 0.5, 0.35, -0.14),
      new THREE.Vector3(x * 0.9, 0.3, -0.3),
      new THREE.Vector3(x + 0.014, 0.19, -0.356),
      new THREE.Vector3(x - 0.025, tipY, -0.328),
    );
    mesh.add(
      head,
      curvedRibbon(curve, 0.1, 16, 6),
      i % 3 ? m.hair : m.hairLight,
    );
  }
  for (const side of [-1, 1]) {
    mesh.ellipsoid(
      head,
      m.skin,
      [side * 0.332, -0.065, -0.015],
      [0.057, 0.085, 0.055],
    );
    mesh.ellipsoid(
      head,
      m.eyeWhite,
      [side * 0.125, 0.0, -0.322],
      [0.053, 0.066, 0.012],
    );
    mesh.ellipsoid(
      head,
      m.eye,
      [side * 0.125, -0.005, -0.333],
      [0.031, 0.047, 0.008],
    );
    mesh.ellipsoid(
      head,
      m.eyeWhite,
      [side * 0.117, 0.013, -0.34],
      [0.008, 0.012, 0.004],
    );
    mesh.tube(
      head,
      m.hair,
      [
        [side * 0.085, 0.087, -0.316],
        [side * 0.14, 0.098, -0.316],
        [side * 0.177, 0.085, -0.306],
      ],
      0.008,
      8,
      4,
    );
    mesh.ellipsoid(
      head,
      m.blush,
      [side * 0.2, -0.11, -0.27],
      [0.045, 0.019, 0.005],
    );
  }
  mesh.ellipsoid(head, m.skin, [0, -0.084, -0.337], [0.031, 0.043, 0.039]);
  mesh.tube(
    head,
    m.blush,
    [
      [-0.045, -0.17, -0.305],
      [0, -0.176, -0.315],
      [0.045, -0.17, -0.305],
    ],
    0.006,
    10,
    5,
  );

  addRigidOutlines(
    head,
    m.hairInk,
    0.006,
    (object) => object.geometry === hairGeometry,
  );
  return [-1, 1].map((side) => {
    const lock = new THREE.Group();
    lock.position.set(side * 0.355, -0.04, -0.045);
    head.add(lock);
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, 0.12, 0),
      new THREE.Vector3(side * 0.045, -0.01, 0.015),
      new THREE.Vector3(side * 0.04, -0.18, 0.055),
      new THREE.Vector3(-side * 0.015, -0.27, 0.08),
    );
    mesh.add(lock, curvedRibbon(curve, 0.09, 16, 6), m.hair);
    return lock;
  });
}

/** A convex, tapered strip for broad hair locks and woven straw bundles. */
function curvedRibbon(curve, halfWidth, rows = 16, sides = 6) {
  const positions = [],
    uvs = [],
    indices = [];
  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    const center = curve.getPoint(v);
    const width = halfWidth * Math.pow(Math.max(0.003, 1 - v), 0.55);
    for (let column = 0; column <= sides; column++) {
      const u = column / sides;
      const cross = u * 2 - 1;
      positions.push(
        center.x + cross * width,
        center.y,
        center.z - (1 - cross * cross) * halfWidth * 0.24,
      );
      uvs.push(u, v);
      if (row < rows && column < sides) {
        const n = row * (sides + 1) + column;
        indices.push(
          n,
          n + 1,
          n + sides + 1,
          n + 1,
          n + sides + 2,
          n + sides + 1,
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

function createBow(head, mesh, m) {
  const knot = new THREE.Group();
  knot.position.set(0, 0.4, 0.015);
  head.add(knot);
  const loops = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    knot.add(pivot);
    const height = side < 0 ? 0.44 : 0.36;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(
      side * 0.1,
      0.13,
      side * 0.22,
      height,
      side * 0.36,
      height,
    );
    shape.bezierCurveTo(
      side * 0.43,
      height * 0.95,
      side * 0.42,
      0.08,
      side * 0.28,
      -0.015,
    );
    shape.bezierCurveTo(side * 0.18, -0.045, side * 0.06, -0.02, 0, 0);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.014,
      bevelThickness: 0.012,
      curveSegments: 20,
    });
    const positions = geometry.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i);
      // Pinching and bending the loops gives the ribbon a woven fabric silhouette.
      positions.setZ(
        i,
        positions.getZ(i) +
          Math.sin(Math.abs(x) * 7.5) * Math.cos(y * 8) * 0.055 -
          y * 0.08,
      );
    }
    geometry.computeVertexNormals();
    mesh.add(pivot, geometry, m.bow, [0, 0, -0.02]);
    mesh.tube(
      pivot,
      m.bowDark,
      [
        [side * 0.045, 0.012, 0.035],
        [side * 0.17, 0.09, 0.065],
        [side * 0.27, 0.22, 0.027],
      ],
      0.006,
      12,
      4,
    );
    addRigidOutlines(
      pivot,
      m.bowInk,
      0.006,
      (object) => object.geometry === geometry,
    );
    return pivot;
  });
  mesh.ellipsoid(knot, m.bowDark, [0, 0.025, 0], [0.086, 0.075, 0.057]);
  mesh.ellipsoid(knot, m.bow, [0, 0.03, 0.04], [0.067, 0.061, 0.039]);
  return { knot, left: loops[0], right: loops[1] };
}

function createBackpack(spine, mesh, m) {
  const bag = new THREE.Group();
  bag.position.set(0, 0.3, 0.28);
  spine.add(bag);
  // Soft canvas volume: wide rounded bottom, narrower arched shoulders, real pockets.
  const shell = new RoundedBoxGeometry(0.92, 0.88, 0.36, 5, 0.16);
  const positions = shell.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    positions.setX(i, x * (1 - Math.max(0, y) * 0.22));
    positions.setY(i, y - 0.022 * Math.cos(x * 6));
    positions.setZ(i, z + Math.max(0, z) * 0.12 * Math.cos(x * 5));
  }
  shell.computeVertexNormals();
  mesh.add(bag, shell, m.leather, [0, 0.055, 0.05]);
  const flap = new THREE.Shape();
  flap.moveTo(-0.365, 0.23);
  flap.bezierCurveTo(-0.39, 0.4, -0.27, 0.49, 0, 0.49);
  flap.bezierCurveTo(0.27, 0.49, 0.39, 0.4, 0.365, 0.23);
  flap.bezierCurveTo(0.2, 0.18, -0.2, 0.18, -0.365, 0.23);
  const flapGeometry = new THREE.ExtrudeGeometry(flap, {
    depth: 0.075,
    bevelEnabled: true,
    bevelSize: 0.022,
    bevelThickness: 0.022,
    bevelSegments: 3,
    steps: 1,
    curveSegments: 20,
  });
  mesh.add(bag, flapGeometry, m.leatherLight, [0, 0, 0.18]);
  mesh.tube(
    bag,
    m.leatherDark,
    [
      [-0.35, 0.25, 0.26],
      [-0.2, 0.205, 0.275],
      [0, 0.195, 0.28],
      [0.2, 0.205, 0.275],
      [0.35, 0.25, 0.26],
    ],
    0.009,
    24,
    5,
  );

  // Two upper patch pockets and a wider lower compartment are visible from chase view.
  for (const side of [-1, 1]) {
    mesh.box(
      bag,
      m.leatherDark,
      [side * 0.19, 0.09, 0.244],
      [0.335, 0.26, 0.05],
      0.057,
    );
    mesh.box(
      bag,
      m.leatherLight,
      [side * 0.19, 0.1, 0.268],
      [0.31, 0.235, 0.058],
      0.05,
    );
    mesh.tube(
      bag,
      m.leather,
      [
        [side * 0.19 - 0.12, 0.19, 0.302],
        [side * 0.19, 0.175, 0.307],
        [side * 0.19 + 0.12, 0.19, 0.302],
      ],
      0.009,
      12,
      5,
    );
    mesh.box(
      bag,
      m.leather,
      [side * 0.437, -0.02, 0.065],
      [0.11, 0.27, 0.24],
      0.045,
    );
  }
  mesh.box(bag, m.leatherDark, [0, -0.23, 0.227], [0.81, 0.28, 0.095], 0.075);
  mesh.box(bag, m.leather, [0, -0.22, 0.258], [0.78, 0.25, 0.1], 0.069);
  mesh.tube(
    bag,
    m.stitch,
    [
      [-0.34, -0.13, 0.31],
      [0, -0.115, 0.32],
      [0.34, -0.13, 0.31],
    ],
    0.006,
    24,
    5,
  );
  mesh.tube(
    bag,
    m.leatherDark,
    [
      [-0.35, -0.33, 0.22],
      [-0.43, -0.2, 0.2],
      [-0.41, 0.28, 0.18],
      [-0.28, 0.46, 0.17],
      [0, 0.49, 0.17],
      [0.28, 0.46, 0.17],
      [0.41, 0.28, 0.18],
      [0.43, -0.2, 0.2],
      [0.35, -0.33, 0.22],
    ],
    0.009,
    48,
    5,
  );
  mesh.tube(
    bag,
    m.leatherDark,
    [
      [-0.12, 0.48, 0.07],
      [-0.12, 0.59, 0.06],
      [0.12, 0.59, 0.06],
      [0.12, 0.48, 0.07],
    ],
    0.024,
    20,
    6,
  );
  for (const side of [-1, 1]) {
    mesh.tube(
      spine,
      m.leatherDark,
      [
        [side * 0.2, 0.75, 0.23],
        [side * 0.25, 0.76, -0.03],
        [side * 0.27, 0.43, -0.32],
        [side * 0.25, 0.04, -0.17],
        [side * 0.24, -0.04, 0.24],
      ],
      0.037,
      24,
      6,
    );
    mesh.tube(
      spine,
      m.leatherLight,
      [
        [side * 0.2, 0.76, 0.24],
        [side * 0.25, 0.77, -0.03],
        [side * 0.28, 0.43, -0.325],
        [side * 0.26, 0.05, -0.17],
      ],
      0.023,
      22,
      5,
    );
    for (let i = 0; i < 9; i++) {
      mesh.ellipsoid(
        bag,
        m.stitch,
        [side * 0.397, -0.25 + i * 0.065, 0.23],
        [0.005, 0.01, 0.004],
      );
    }
  }
  addRigidOutlines(
    bag,
    m.bagInk,
    0.006,
    (object) =>
      (object.material === m.leather || object.material === m.leatherLight) &&
      (object.geometry.type === "RoundedBoxGeometry" ||
        object.geometry.type === "ExtrudeGeometry"),
  );
  return bag;
}

function createArms(parent, mesh, m) {
  return [-1, 1].map((side) => {
    const upper = new THREE.Group();
    const lower = new THREE.Group();
    const hand = new THREE.Group();
    parent.add(upper, lower, hand);
    // Unit-length segments are oriented/scaled between joints by update().
    const sleeve = ringSurface(
      12,
      32,
      (v, angle) => {
        const radius = 0.13 + Math.sin(v * Math.PI) * 0.032 - v * 0.012;
        const fold = Math.sin(angle * 5 + v) * 0.009;
        return [
          Math.cos(angle) * (radius + fold),
          0.02 + v * 0.78,
          Math.sin(angle) * (radius + fold),
        ];
      },
      true,
    );
    mesh.add(upper, sleeve, m.navy);
    mesh.ellipsoid(upper, m.skin, [0, 0.87, 0], [0.078, 0.17, 0.078]);
    mesh.ellipsoid(lower, m.skin, [0, 0.5, 0], [0.079, 0.54, 0.078]);
    mesh.ellipsoid(hand, m.skin, [0, 0, 0], [0.094, 0.075, 0.12]);
    for (let i = 0; i < 4; i++) {
      mesh.tube(
        hand,
        m.skin,
        [
          [-0.059 + i * 0.035, 0.005, -0.065],
          [-0.059 + i * 0.035, -0.044, -0.08],
          [-0.059 + i * 0.035, -0.054, -0.025],
        ],
        0.016,
        8,
        5,
      );
    }
    mesh.ellipsoid(
      hand,
      m.skin,
      [side * 0.075, 0.015, -0.015],
      [0.035, 0.035, 0.065],
    );
    return { side, upper, lower, hand };
  });
}

function createLegs(parent, mesh, m) {
  return [-1, 1].map((side) => {
    const thigh = new THREE.Group();
    const shin = new THREE.Group();
    const shoe = new THREE.Group();
    parent.add(thigh, shin, shoe);
    mesh.ellipsoid(thigh, m.navyDark, [0, 0.49, 0], [0.13, 0.53, 0.14]);
    mesh.ellipsoid(shin, m.skin, [0, 0.5, 0], [0.073, 0.52, 0.073]);
    mesh.ellipsoid(shoe, m.shoe, [0, -0.015, -0.035], [0.115, 0.09, 0.205]);
    mesh.ellipsoid(shoe, m.sole, [0, -0.083, -0.035], [0.112, 0.022, 0.2]);
    mesh.ellipsoid(shoe, m.skin, [0, 0.051, 0.035], [0.08, 0.021, 0.09]);
    return { side, thigh, shin, shoe };
  });
}

function createBroom(parent, mesh, m) {
  const frame = new THREE.Group();
  const brush = new THREE.Group();
  parent.add(frame);
  frame.add(brush);
  brush.position.set(0, 0.16, 1.35);
  mesh.tube(
    frame,
    m.wood,
    [
      [0, 0.54, -1.54],
      [0, 0.47, -0.5],
      [0, 0.3, 0.6],
      [0, 0.17, 1.58],
    ],
    0.045,
    36,
    10,
  );
  mesh.tube(
    frame,
    m.woodLight,
    [
      [0.021, 0.57, -1.53],
      [0.03, 0.49, -0.4],
      [0.025, 0.31, 0.7],
      [0.018, 0.2, 1.57],
    ],
    0.006,
    28,
    5,
  );
  const random = seededRandom(764);
  // Overlapping flat bundles fill the fan, with finer fibers only along the edge.
  // Every strand widens away from the binding and ends in an uneven sweeping tip.
  for (let i = 0; i < 72; i++) {
    const angle = random() * Math.PI * 2;
    const spread = Math.sqrt(random());
    const length = 2.25 + random() * 0.45;
    const x = Math.cos(angle) * spread;
    const y = Math.sin(angle) * spread;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x * 0.07, y * 0.05, 0),
      new THREE.Vector3(x * 0.19, y * 0.12 - 0.02, length * 0.3),
      new THREE.Vector3(x * 0.4, y * 0.21 - 0.23, length * 0.69),
      new THREE.Vector3(x * 0.54 + 0.035, y * 0.25 - 0.6, length),
    ]);
    const geometry = taperedBundle(curve, 0.04 + random() * 0.025);
    mesh.add(
      brush,
      geometry,
      [m.straw, m.straw, m.strawLight, m.strawDark][i % 4],
    );
  }
  for (let i = 0; i < 52; i++) {
    const angle = random() * Math.PI * 2;
    const spread = 0.7 + random() * 0.3;
    const length = 2.25 + random() * 0.52;
    const x = Math.cos(angle) * spread,
      y = Math.sin(angle) * spread;
    mesh.tube(
      brush,
      i % 3 ? m.straw : m.strawLight,
      [
        [x * 0.06, y * 0.045, 0.01],
        [x * 0.25, y * 0.15 - 0.035, length * 0.45],
        [x * 0.44, y * 0.23 - 0.34, length * 0.82],
        [x * 0.56 + 0.04, y * 0.26 - 0.61, length],
      ],
      0.004,
      13,
      3,
    );
  }
  for (let i = 0; i < 3; i++) {
    const binding = mesh.add(
      frame,
      new THREE.TorusGeometry(0.081 + i * 0.008, 0.012, 8, 24),
      m.leatherDark,
      [0, 0.17, 1.38 + i * 0.055],
    );
    binding.scale.y = 0.78;
  }

  return { frame, brush };
}

/** Curved, flattened straw sheaves; tapering avoids blunt cylindrical bristles. */
function taperedBundle(curve, width) {
  const rows = 18,
    sides = 5;
  const frames = curve.computeFrenetFrames(rows, false);
  const positions = [],
    uvs = [],
    indices = [];
  const point = new THREE.Vector3();
  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    const center = curve.getPointAt(v);
    const radius =
      width *
      (0.22 + Math.sin(v * Math.PI) * 0.85) *
      (1 - Math.pow(v, 12) * 0.92);
    for (let side = 0; side <= sides; side++) {
      const angle = (side / sides) * Math.PI * 2;
      point
        .copy(center)
        .addScaledVector(frames.normals[row], Math.cos(angle) * radius)
        .addScaledVector(frames.binormals[row], Math.sin(angle) * radius * 0.4);
      positions.push(point.x, point.y, point.z);
      uvs.push(side / sides, v);
      if (row < rows && side < sides) {
        const n = row * (sides + 1) + side;
        indices.push(
          n,
          n + 1,
          n + sides + 1,
          n + 1,
          n + sides + 2,
          n + sides + 1,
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

function createCat(parent, mesh, m) {
  const body = new THREE.Group();
  const tail = new THREE.Group();
  parent.add(body);
  body.position.set(0.13, 0.53, -1.3);
  body.add(tail);
  tail.position.set(0.05, 0.05, 0.17);
  mesh.ellipsoid(body, m.cat, [0, 0.13, 0], [0.14, 0.22, 0.2]);
  mesh.ellipsoid(body, m.cat, [0, 0.39, -0.065], [0.17, 0.17, 0.15]);
  for (const side of [-1, 1]) {
    const ear = mesh.add(body, new THREE.ConeGeometry(0.08, 0.23, 3), m.cat, [
      side * 0.115,
      0.56,
      -0.05,
    ]);
    ear.rotation.z = -side * 0.18;
    mesh.ellipsoid(
      body,
      m.catEar,
      [side * 0.113, 0.57, -0.097],
      [0.029, 0.068, 0.01],
    );
    mesh.ellipsoid(
      body,
      m.catEye,
      [side * 0.068, 0.4, -0.205],
      [0.042, 0.047, 0.012],
    );
    mesh.ellipsoid(
      body,
      m.eye,
      [side * 0.068, 0.4, -0.214],
      [0.012, 0.037, 0.006],
    );
    mesh.ellipsoid(
      body,
      m.cat,
      [side * 0.08, -0.04, -0.12],
      [0.042, 0.045, 0.08],
    );
  }
  mesh.tube(
    tail,
    m.cat,
    [
      [0, 0, 0],
      [0.18, 0.11, 0.12],
      [0.25, 0.28, 0.12],
      [0.19, 0.44, 0.08],
    ],
    0.029,
    24,
    7,
  );
  return { body, tail };
}

function fitSegment(object, start, end, direction) {
  direction.copy(end).sub(start);
  object.position.copy(start);
  object.scale.set(1, direction.length(), 1);
  object.quaternion.setFromUnitVectors(
    THREE.Object3D.DEFAULT_UP,
    direction.normalize(),
  );
}

/** Critically damped analytic spring, stable even after a dropped frame. */
function createSpring() {
  let value = 0;
  let velocity = 0;
  return {
    step(target, dt, frequency) {
      const error = value - target;
      const decay = Math.exp(-frequency * dt);
      const intermediate = velocity + frequency * error;
      value = target + (error + intermediate * dt) * decay;
      velocity = (velocity - frequency * intermediate * dt) * decay;
      return value;
    },
    reset() {
      value = velocity = 0;
    },
  };
}

function seededRandom(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function bakeRigidPart(parent) {
  const buckets = new Map();
  const originals = [];
  for (const child of parent.children) {
    if (!child.isMesh || child.userData.articulatedCloth) continue;
    child.updateMatrix();
    const geometry = child.geometry.clone().applyMatrix4(child.matrix);
    const unindexed = geometry.index ? geometry.toNonIndexed() : geometry;
    if (!buckets.has(child.material)) buckets.set(child.material, []);
    buckets.get(child.material).push(unindexed);
    originals.push(child);
  }
  for (const child of originals) parent.remove(child);
  for (const [material, pieces] of buckets) {
    const geometry = mergeGeometries(pieces);
    const object = new THREE.Mesh(geometry, material);
    object.castShadow = object.receiveShadow = !material.userData.outline;
    parent.add(object);
    for (const piece of pieces) piece.dispose();
  }
}

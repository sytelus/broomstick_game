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
  head.position.set(0, 1.06, -0.32);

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
    [0.31, 0.075, 0.23],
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
      shoulder.set(side * 0.355, 0.62, -0.19).applyMatrix4(spine.matrix);
      hand.set(side * 0.095, 0.49, -1.02 + side * 0.045);
      elbow.set(
        side * (0.48 + wind * 0.015),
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
      knee.set(side * 0.43, 0.23 + swing, -0.43);
      ankle.set(
        side * (0.43 + bank * side * 0.03),
        -0.38 + swing,
        0.27 + trail * 0.17 + bodyBank * side * 0.11,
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

    cloth.time.value = time;
    cloth.wind.value = wind;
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
      roughness: 0.83,
      metalness: 0,
      ...extras,
    });
  const clothNormal = createFabricNormal();
  return {
    navy: make("#244b7c", {
      normalMap: clothNormal,
      normalScale: new THREE.Vector2(0.14, 0.14),
    }),
    navyLight: make("#335e8f"),
    navyDark: make("#18365d"),
    skin: make("#efd0ad", { roughness: 0.69 }),
    hair: make("#2d2420", { roughness: 0.92 }),
    hairLight: make("#3a2c26", { roughness: 0.94 }),
    bow: make("#cf292d", { roughness: 0.7 }),
    bowDark: make("#9e202a"),
    leather: make("#bc844b"),
    leatherLight: make("#d2a064"),
    leatherDark: make("#825532"),
    stitch: make("#e4c48b"),
    brass: make("#c6a867", { metalness: 0.55, roughness: 0.4 }),
    eye: make("#241d25"),
    eyeWhite: make("#fff4df"),
    blush: make("#cb8b77"),
    shoe: make("#9b3540", { roughness: 0.62 }),
    sole: make("#4f3536"),
    wood: make("#765133"),
    woodLight: make("#b58c55"),
    straw: make("#cfa769"),
    strawLight: make("#e9c993"),
    strawDark: make("#a87e45"),
    cat: make("#20242a", { roughness: 0.8 }),
    catEar: make("#a2767e"),
    catEye: make("#e9dc9d", { emissive: "#b8b367", emissiveIntensity: 0.12 }),
  };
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
    skirt ? "courier-skirt-v2" : "courier-tunic-v2";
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
      float hem = ${skirt ? "1.0 - smoothstep(-0.28, 0.72, position.y)" : "1.0 - smoothstep(0.0, 0.65, position.y)"};
      float phase = uv.x * 31.4159 + uClothTime * 4.8 + position.z * 1.6;
      transformed.x += hem * (sin(phase) * (0.018 + uClothWind * 0.033) + uClothBank * 0.12);
      transformed.y += hem * sin(phase * 0.81 + 0.8) * (0.013 + uClothWind * 0.025);
      transformed.z += hem * (uClothTrail * ${skirt ? "0.16" : "0.025"} + sin(phase * 0.72) * 0.022);
    `,
    );
  };
  return material;
}

function createTunic(materials, uniforms) {
  const geometry = ringSurface(
    18,
    44,
    (v, angle) => {
      const radiusX = 0.28 + Math.sin(v * Math.PI * 0.78) * 0.095;
      const radiusZ = 0.22 + Math.sin(v * Math.PI) * 0.035;
      const fold = Math.sin(angle * 9 + v * 2.1) * (0.012 + (1 - v) * 0.013);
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
  const geometry = ringSurface(22, 56, (v, angle) => {
    const width = 0.31 + Math.sin(v * Math.PI * 0.6) * 0.25;
    const length = 0.26 + v * 0.49;
    const folds = Math.sin(angle * 9 + v * 2.8) * (0.018 + v * 0.036);
    const front = Math.max(0, -Math.sin(angle));
    const hemLift =
      Math.pow(v, 3) * (front * 0.14 + Math.sin(angle * 4 + 0.4) * 0.055);
    return [
      Math.cos(angle) * (width + folds),
      0.83 - v * 1.12 + hemLift,
      Math.sin(angle) * (length + folds) + 0.05 + v * 0.35,
    ];
  });
  const object = new THREE.Mesh(
    geometry,
    animatedClothMaterial(materials.navy, uniforms, true),
  );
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
  mesh.ellipsoid(head, m.skin, [0, -0.02, -0.025], [0.38, 0.41, 0.34]);
  mesh.ellipsoid(head, m.hair, [0, 0.12, 0.045], [0.44, 0.34, 0.39]);
  // A curved shell replaces the old stack of spherical locks at the back of the bob.
  const hairGeometry = ringSurface(10, 40, (v, a) => {
    const front = Math.max(0, -Math.sin(a));
    const radius = 0.37 + Math.sin(v * Math.PI) * 0.07;
    const y = 0.16 - v * (0.47 - Math.pow(front, 3) * 0.48);
    const locks = Math.sin(a * 15) * 0.014 * v;
    return [
      Math.cos(a) * (radius + locks),
      y,
      Math.sin(a) * (radius * 0.87 + locks) + 0.055,
    ];
  });
  mesh.add(head, hairGeometry, m.hair);
  for (let i = 0; i < 13; i++) {
    const a = 0.1 + (i / 12) * Math.PI * 0.94;
    mesh.tube(
      head,
      i % 4 ? m.hair : m.hairLight,
      [
        [Math.cos(a) * 0.32, 0.33, Math.sin(a) * 0.28],
        [Math.cos(a) * 0.425, 0.02, Math.sin(a) * 0.36 + 0.06],
        [Math.cos(a) * 0.36, -0.28, Math.sin(a) * 0.31 + 0.07],
      ],
      0.012,
      14,
      5,
    );
  }
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.105;
    const bang = mesh.ellipsoid(
      head,
      i % 3 ? m.hair : m.hairLight,
      [x, 0.23 - Math.abs(x) * 0.08, -0.28],
      [0.11, 0.12, 0.095],
    );
    bang.rotation.z = -0.2 + i * 0.045;
  }
  for (const side of [-1, 1]) {
    mesh.ellipsoid(head, m.skin, [side * 0.365, -0.045, 0], [0.065, 0.1, 0.06]);
    mesh.ellipsoid(
      head,
      m.eyeWhite,
      [side * 0.135, 0.015, -0.338],
      [0.058, 0.071, 0.017],
    );
    mesh.ellipsoid(
      head,
      m.eye,
      [side * 0.135, 0.011, -0.354],
      [0.032, 0.048, 0.01],
    );
    mesh.ellipsoid(
      head,
      m.eyeWhite,
      [side * 0.128, 0.028, -0.362],
      [0.009, 0.014, 0.006],
    );
    mesh.tube(
      head,
      m.hair,
      [
        [side * 0.095, 0.102, -0.333],
        [side * 0.15, 0.115, -0.332],
        [side * 0.19, 0.097, -0.32],
      ],
      0.009,
      8,
      4,
    );
    mesh.ellipsoid(
      head,
      m.blush,
      [side * 0.21, -0.1, -0.287],
      [0.055, 0.025, 0.008],
    );
  }
  mesh.ellipsoid(head, m.skin, [0, -0.074, -0.364], [0.038, 0.053, 0.052]);
  mesh.tube(
    head,
    m.blush,
    [
      [-0.052, -0.17, -0.326],
      [0, -0.177, -0.34],
      [0.052, -0.17, -0.326],
    ],
    0.008,
    10,
    5,
  );
  return [-1, 1].map((side) => {
    const lock = new THREE.Group();
    lock.position.set(side * 0.37, -0.12, 0.08);
    head.add(lock);
    mesh.ellipsoid(lock, m.hair, [0, -0.08, 0], [0.075, 0.15, 0.08]);
    return lock;
  });
}

function createBow(head, mesh, m) {
  const knot = new THREE.Group();
  knot.position.set(0, 0.41, 0.015);
  head.add(knot);
  const loops = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    knot.add(pivot);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(side * 0.1, 0.16, side * 0.31, 0.46, side * 0.46, 0.44);
    shape.bezierCurveTo(
      side * 0.55,
      0.42,
      side * 0.49,
      0.07,
      side * 0.34,
      -0.015,
    );
    shape.bezierCurveTo(side * 0.2, -0.05, side * 0.09, -0.025, 0, 0);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.025,
      bevelThickness: 0.022,
      curveSegments: 20,
    });
    mesh.add(pivot, geometry, m.bow, [0, 0, -0.025]);
    mesh.tube(
      pivot,
      m.bowDark,
      [
        [side * 0.055, 0.015, 0.065],
        [side * 0.22, 0.13, 0.065],
        [side * 0.36, 0.31, 0.055],
      ],
      0.009,
      16,
      5,
    );
    return pivot;
  });
  mesh.ellipsoid(knot, m.bowDark, [0, 0.03, 0], [0.1, 0.105, 0.085]);
  mesh.ellipsoid(knot, m.bow, [0, 0.04, 0.045], [0.075, 0.08, 0.07]);
  return { knot, left: loops[0], right: loops[1] };
}

function createBackpack(spine, mesh, m) {
  const bag = new THREE.Group();
  bag.position.set(0, 0.3, 0.28);
  spine.add(bag);
  mesh.box(bag, m.leatherDark, [0, 0.07, 0], [0.77, 0.88, 0.3], 0.14);
  mesh.box(bag, m.leather, [0, 0.07, 0.045], [0.75, 0.85, 0.31], 0.13);
  mesh.box(bag, m.leatherLight, [0, 0.41, 0.15], [0.77, 0.29, 0.33], 0.11);
  mesh.box(bag, m.leather, [0, -0.16, 0.26], [0.62, 0.26, 0.12], 0.055);
  mesh.tube(
    bag,
    m.leatherDark,
    [
      [-0.31, -0.28, 0.31],
      [0, -0.3, 0.325],
      [0.31, -0.28, 0.31],
    ],
    0.012,
    18,
  );
  mesh.tube(
    bag,
    m.stitch,
    [
      [-0.3, -0.055, 0.325],
      [0, -0.025, 0.335],
      [0.3, -0.055, 0.325],
    ],
    0.008,
    20,
  );
  mesh.tube(
    bag,
    m.leatherDark,
    [
      [-0.32, 0.31, 0.315],
      [0, 0.28, 0.34],
      [0.32, 0.31, 0.315],
    ],
    0.013,
    20,
  );
  mesh.tube(
    bag,
    m.leatherDark,
    [
      [-0.14, 0.53, 0.07],
      [-0.13, 0.64, 0.06],
      [0.13, 0.64, 0.06],
      [0.14, 0.53, 0.07],
    ],
    0.031,
    20,
  );
  mesh.box(bag, m.leatherDark, [0, 0.23, 0.335], [0.105, 0.28, 0.034], 0.015);
  mesh.box(bag, m.brass, [0, 0.16, 0.36], [0.14, 0.105, 0.022], 0.015);
  mesh.box(bag, m.leatherDark, [0, 0.163, 0.375], [0.08, 0.05, 0.012], 0.007);
  for (const side of [-1, 1]) {
    mesh.tube(
      spine,
      m.leatherDark,
      [
        [side * 0.2, 0.75, 0.27],
        [side * 0.31, 0.74, 0.02],
        [side * 0.35, 0.41, -0.35],
        [side * 0.3, 0.0, -0.05],
        [side * 0.24, -0.05, 0.27],
      ],
      0.043,
      24,
    );
    mesh.tube(
      spine,
      m.leatherLight,
      [
        [side * 0.2, 0.76, 0.28],
        [side * 0.32, 0.75, 0.03],
        [side * 0.36, 0.41, -0.34],
        [side * 0.31, 0.03, -0.04],
      ],
      0.027,
      22,
    );
    mesh.tube(
      bag,
      m.leatherDark,
      [
        [side * 0.34, -0.29, 0.19],
        [side * 0.36, 0.04, 0.21],
        [side * 0.3, 0.45, 0.19],
      ],
      0.009,
      20,
      5,
    );
    for (let i = 0; i < 12; i++) {
      mesh.ellipsoid(
        bag,
        m.stitch,
        [side * 0.337, -0.27 + i * 0.055, 0.235],
        [0.007, 0.012, 0.006],
      );
    }
    mesh.box(
      bag,
      m.leather,
      [side * 0.39, -0.04, 0.08],
      [0.11, 0.29, 0.21],
      0.04,
    );
  }
  return bag;
}

function createArms(parent, mesh, m) {
  return [-1, 1].map((side) => {
    const upper = new THREE.Group();
    const lower = new THREE.Group();
    const hand = new THREE.Group();
    parent.add(upper, lower, hand);
    // Unit-length segments are oriented/scaled between joints by update().
    mesh.ellipsoid(upper, m.navy, [0, 0.49, 0], [0.18, 0.55, 0.18]);
    mesh.ellipsoid(upper, m.navyLight, [0, 0.92, 0], [0.165, 0.08, 0.165]);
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
    mesh.ellipsoid(shoe, m.shoe, [0, -0.015, -0.035], [0.135, 0.1, 0.22]);
    mesh.ellipsoid(shoe, m.sole, [0, -0.083, -0.035], [0.13, 0.025, 0.215]);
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
  for (let i = 0; i < 180; i++) {
    const angle = random() * Math.PI * 2;
    const spread = Math.sqrt(random());
    const length = 1.7 + random() * 0.5;
    const points = [
      [Math.cos(angle) * 0.055, Math.sin(angle) * 0.045, 0],
      [
        Math.cos(angle) * spread * 0.28,
        Math.sin(angle) * spread * 0.2 - 0.02,
        length * 0.45,
      ],
      [
        Math.cos(angle) * spread * 0.39,
        Math.sin(angle) * spread * 0.26 - 0.12,
        length * 0.84,
      ],
      [
        Math.cos(angle) * spread * 0.43,
        Math.sin(angle) * spread * 0.28 - 0.17,
        length,
      ],
    ];
    mesh.tube(
      brush,
      [m.straw, m.strawLight, m.strawDark][i % 3],
      points,
      0.007 + random() * 0.008,
      9,
      3,
    );
  }
  for (let i = 0; i < 4; i++) {
    const binding = mesh.add(
      frame,
      new THREE.TorusGeometry(0.083 + i * 0.014, 0.014, 8, 24),
      m.leatherDark,
      [0, 0.17, 1.37 + i * 0.052],
    );
    binding.scale.y = 0.8;
  }
  return { frame, brush };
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
    object.castShadow = object.receiveShadow = true;
    parent.add(object);
    for (const piece of pieces) piece.dispose();
  }
}

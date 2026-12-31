import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sampleRiderMotion } from "./rider-motion.js";

/**
 * Authored, skinned courier with locally stored flight clips. The saddle is the
 * origin and forward is -Z. The flight controller owns this outer group's pose.
 * `ready` resolves only after the GLB, materials and clips have been attached.
 * See public/models/rider/README.md and tools/build-rider.py for editable sources.
 */
export function createRider() {
  const group = new THREE.Group();
  group.name = "Skinned broom courier";
  const props = createPropMaterials();
  const mesh = createMeshHelpers();
  const broom = createBroom(group, mesh, props);
  const cat = createCat(group, mesh, props);
  const catAnchor = cat.body.position.clone();
  for (const part of [broom.frame, broom.brush, cat.body, cat.tail]) bakeRigidPart(part);

  // Shape the existing straw fan into one sweeping mass rather than a straight
  // symmetric cone. This is an authoring transform, never a per-frame rebuild.
  for (const part of broom.brush.children) {
    if (!part.isMesh) continue;
    const position = part.geometry.attributes.position;
    const normal = part.geometry.attributes.normal;
    const bentNormal = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const z = position.getZ(i);
      const t = THREE.MathUtils.clamp(z / 2.75, 0, 1);
      position.setX(i, position.getX(i) - t * t * 0.32);
      position.setY(i, position.getY(i) - t * t * 0.13);
      // Rigid batching expands indices, so computeVertexNormals here would
      // split every smooth reed into flat triangle facets. Carry the original
      // normal through the bend's inverse-transpose Jacobian instead.
      const derivative = z > 0 && z < 2.75 ? t / 2.75 : 0;
      bentNormal.set(normal.getX(i), normal.getY(i), normal.getZ(i)
        + derivative * (.64 * normal.getX(i) + .26 * normal.getY(i))).normalize();
      normal.setXYZ(i, bentNormal.x, bentNormal.y, bentNormal.z);
    }
    part.geometry.computeBoundingSphere();
  }

  let mixer, bones = {}, actions = {}, character;
  const additiveBases = [];
  const ambientFill = { value: 0 };
  let disposed = false;
  let latestTime = 0;
  let latestInputs = {};
  const offset = new THREE.Quaternion();
  const rotation = new THREE.Euler();
  const riderFrame = new THREE.Quaternion();
  const localFrame = new THREE.Quaternion();
  const gripConstraints = [];

  function addRiderRotation(bone, x, y, z) {
    if (!bone) return;
    // Bone local axes differ throughout this exported rig. Convert the shared
    // rider-space airflow/lean into each bone's parent frame before applying it.
    bone.parent.getWorldQuaternion(localFrame).invert().multiply(riderFrame);
    offset.setFromEuler(rotation.set(x, y, z));
    offset.premultiply(localFrame).multiply(localFrame.invert());
    bone.quaternion.premultiply(offset);
    bone.updateWorldMatrix(false, true);
  }

  /** Absolute seconds make captures, time rewinds and chapter resets repeatable. */
  function update(time, inputs = {}) {
    latestTime = Number.isFinite(time) ? Math.max(0, time) : 0;
    latestInputs = inputs;
    const pose = sampleRiderMotion(latestTime, inputs);
    ambientFill.value = THREE.MathUtils.clamp(Number(inputs.ambientFill) || 0, 0, .25);

    if (mixer) {
      for (const [name, weight] of Object.entries(pose.weights)) actions[name]?.setEffectiveWeight(weight);
      // PropertyMixer may skip an unchanged sampled track. Restore the previous
      // unmodified pose first, including when paused at an identical timestamp.
      for (const entry of additiveBases) entry.bone.quaternion.copy(entry.quaternion);
      mixer.setTime(pose.clipTime);
      for (const entry of additiveBases) entry.quaternion.copy(entry.bone.quaternion);
      group.updateWorldMatrix(true, true);
      group.getWorldQuaternion(riderFrame);
      for (const grip of gripConstraints) grip.capture();
      const weights = group.userData.character.weights;
      group.userData.character.ambientFill = ambientFill.value;
      for (const name of ["Hover", "Cruise", "Boost"]) weights[name] = actions[name]?.getEffectiveWeight() ?? 0;
      for (const [name, angles] of Object.entries(pose.rotations)) addRiderRotation(bones[name], ...angles);
      // Tucking the chest must not drag the wrists off the broom. Solve both
      // elbows against the authored grips, retaining each sampled wrist angle.
      group.userData.character.gripError = Math.max(0, ...gripConstraints.map((grip) => grip.solve()));
      group.userData.character.motion = pose.response;
    }
    broom.brush.rotation.set(...pose.brushRotation);
    cat.body.position.set(catAnchor.x + pose.cat.position[0], catAnchor.y + pose.cat.position[1], catAnchor.z + pose.cat.position[2]);
    cat.body.rotation.set(...pose.cat.rotation);
    cat.body.scale.y = pose.cat.compression;
    cat.tail.rotation.set(...pose.cat.tailRotation);
    group.userData.motion = pose.response;
  }

  const ready = new GLTFLoader().loadAsync("/models/rider/courier.glb").then((gltf) => {
    if (disposed) {
      releaseResources(gltf.scene);
      return;
    }
    character = gltf.scene;
    character.name = "Authored courier character";
    const ramp = createToonRamp();
    const sourceMaterials = new Set();
    const outlines = [];
    character.traverse((object) => {
      if (object.isBone) bones[object.name] = object;
      if (!object.isMesh) return;
      const source = object.material;
      sourceMaterials.add(source);
      object.material = new THREE.MeshToonMaterial({
        name: source.name,
        color: source.color,
        vertexColors: !!object.geometry.attributes.color,
        gradientMap: ramp,
        side: THREE.DoubleSide,
        emissive: "#080b13",
        emissiveIntensity: .15,
      });
      object.material.shadowSide = THREE.DoubleSide;
      // Illustrated readability in dark chapters, not a GI approximation. The
      // albedo tint preserves painted navy/tan values instead of whitening them.
      object.material.onBeforeCompile = (shader) => {
        shader.uniforms.uRiderAmbient = ambientFill;
        // The source courier is illustrated over the physically lit world.
        // A small material-specific paint floor keeps face/canvas readable,
        // without turning the whole model into an unlit billboard.
        const paintFloor = source.name === "Warm skin" ? .10 : source.name === "Canvas" ? .035 : 0;
        shader.fragmentShader = `uniform float uRiderAmbient;\n${shader.fragmentShader}`
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
            totalEmissiveRadiance += diffuseColor.rgb * (uRiderAmbient + ${paintFloor.toFixed(3)});
          `);
      };
      object.material.customProgramCacheKey = () => `courier-painted-floor-v2-${source.name}`;
      object.castShadow = object.receiveShadow = true;
      // A nearby animated player should never disappear because a static bind
      // pose's bounding box excludes a fluttering hem or a leaning shoulder.
      object.frustumCulled = false;
      const outlineColor = {
        Navy_cloth: "#263650", Canvas: "#73502e", Chestnut_hair: "#251d18",
      }[object.name];
      if (outlineColor) outlines.push(createSkinnedOutline(object, outlineColor));
    });
    for (const outline of outlines) outline.parent.add(outline.mesh);
    for (const material of sourceMaterials) material.dispose();
    group.add(character);
    mixer = new THREE.AnimationMixer(character);
    for (const clip of gltf.animations) {
      const action = mixer.clipAction(clip).setLoop(THREE.LoopRepeat, Infinity);
      action.play();
      actions[clip.name] = action;
    }
    group.userData.character = {
      source: "/models/rider/courier.glb",
      bones: Object.keys(bones).length,
      clips: Object.keys(actions),
      weights: {},
    };
    // Include IK-modified arms as well as secondary bones in the base guard.
    for (const bone of Object.values(bones)) additiveBases.push({ bone, quaternion: bone.quaternion.clone() });
    for (const side of ["L", "R"]) {
      if (bones[`UpperArm${side}`] && bones[`Forearm${side}`] && bones[`Hand${side}`]) {
        gripConstraints.push(createGripConstraint(bones[`UpperArm${side}`], bones[`Forearm${side}`], bones[`Hand${side}`]));
      }
    }
    update(latestTime, latestInputs);
  });

  update(0);
  return {
    group, ready, update,
    dispose() {
      disposed = true;
      mixer?.stopAllAction();
      if (character) mixer?.uncacheRoot(character);
      releaseResources(group);
    },
  };
}

/** Analytic two-bone IK, with the authored elbow as its bend-plane hint. */
function createGripConstraint(upper, lower, hand) {
  const target = new THREE.Vector3();
  const shoulder = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const wrist = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const elbowTarget = new THREE.Vector3();
  const sourceDirection = new THREE.Vector3();
  const targetDirection = new THREE.Vector3();
  const targetRotation = new THREE.Quaternion();
  const parentRotation = new THREE.Quaternion();
  const inverseParentRotation = new THREE.Quaternion();
  const correction = new THREE.Quaternion();
  let upperLength = 0, lowerLength = 0;

  function aim(bone, child, destination) {
    bone.getWorldPosition(shoulder);
    child.getWorldPosition(wrist);
    sourceDirection.subVectors(wrist, shoulder).normalize();
    targetDirection.subVectors(destination, shoulder).normalize();
    correction.setFromUnitVectors(sourceDirection, targetDirection);
    bone.parent.getWorldQuaternion(parentRotation);
    inverseParentRotation.copy(parentRotation).invert();
    correction.premultiply(inverseParentRotation).multiply(parentRotation);
    bone.quaternion.premultiply(correction);
    bone.updateWorldMatrix(false, true);
  }

  return {
    capture() {
      upper.getWorldPosition(shoulder);
      lower.getWorldPosition(elbow);
      hand.getWorldPosition(target);
      hand.getWorldQuaternion(targetRotation);
      pole.subVectors(elbow, shoulder);
      upperLength = shoulder.distanceTo(elbow);
      lowerLength = elbow.distanceTo(target);
    },
    solve() {
      upper.getWorldPosition(shoulder);
      direction.subVectors(target, shoulder);
      const distance = THREE.MathUtils.clamp(direction.length(), Math.abs(upperLength - lowerLength) + .0001, upperLength + lowerLength - .0001);
      direction.normalize();
      pole.addScaledVector(direction, -pole.dot(direction));
      if (pole.lengthSq() < .000001) pole.set(1, 0, 0).addScaledVector(direction, -direction.x);
      pole.normalize();
      const along = (upperLength * upperLength - lowerLength * lowerLength + distance * distance) / (2 * distance);
      const height = Math.sqrt(Math.max(0, upperLength * upperLength - along * along));
      elbowTarget.copy(shoulder).addScaledVector(direction, along).addScaledVector(pole, height);
      aim(upper, lower, elbowTarget);
      aim(lower, hand, target);
      hand.parent.getWorldQuaternion(parentRotation).invert();
      hand.quaternion.copy(parentRotation).multiply(targetRotation);
      hand.updateWorldMatrix(false, true);
      return hand.getWorldPosition(wrist).distanceTo(target);
    },
  };
}

/** Feathered broad bands retain painted colors without glossy highlights. */
function createToonRamp() {
  const data = new Uint8Array(128 * 4);
  for (let i = 0; i < 128; i++) {
    const light = i / 127;
    const value = 255 * (.30
      + THREE.MathUtils.smoothstep(light, .26, .36) * .23
      + THREE.MathUtils.smoothstep(light, .50, .60) * .26
      + THREE.MathUtils.smoothstep(light, .75, .85) * .21);
    data.set([value, value, value, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, 128, 1);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** The outline shares the real skeleton, so its hem cannot lag behind the dress. */
function createSkinnedOutline(source, color) {
  const outline = source.clone(false);
  outline.name = `${source.name} ink edge`;
  outline.geometry = source.geometry.clone();
  const positions = outline.geometry.attributes.position;
  const normals = outline.geometry.attributes.normal;
  for (let i = 0; i < positions.count; i++) {
    positions.setXYZ(i,
      positions.getX(i) + normals.getX(i) * .0075,
      positions.getY(i) + normals.getY(i) * .0075,
      positions.getZ(i) + normals.getZ(i) * .0075);
  }
  outline.material = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  outline.castShadow = outline.receiveShadow = false;
  outline.frustumCulled = false;
  return { parent: source.parent, mesh: outline };
}

function releaseResources(root) {
  const resources = new Set();
  root.traverse((object) => {
    if (object.geometry) resources.add(object.geometry);
    if (object.skeleton) resources.add(object.skeleton);
    for (const material of [object.material].flat().filter(Boolean)) {
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
}

function createPropMaterials() {
  const make = (color, extras = {}) => new THREE.MeshStandardMaterial({
    color, roughness: .96, metalness: 0, envMapIntensity: .2, ...extras,
  });
  return {
    wood: make("#765133"), woodLight: make("#b58c55"),
    straw: make("#cca05c"), strawLight: make("#ddb371"), strawDark: make("#b28b50"),
    strawCore: make("#d9a55c", { vertexColors: true }),
    leatherDark: make("#805c38"), cat: make("#20242a"),
    catEar: make("#a2767e"), eye: make("#241d25"),
    catEye: make("#e9dc9d", { emissive: "#b8b367", emissiveIntensity: .12 }),
  };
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

function createBroom(parent, mesh, m) {
  const frame = new THREE.Group();
  const brush = new THREE.Group();
  parent.add(frame);
  frame.add(brush);
  brush.position.set(0, 0.16, 1.35);
  // Match the compact brush-to-rider proportion in the meadow follow shot.
  brush.scale.set(.74, .74, .70);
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
  // The silhouette comes from a full, sculpted straw envelope. Individual reeds
  // only break up its edge; dozens of detached fibers looked like a wire whisk.
  mesh.add(brush, strawEnvelope(), m.strawCore);
  for (let i = 0; i < 22; i++) {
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
    const geometry = taperedBundle(curve, 0.014 + random() * 0.008);
    mesh.add(
      brush,
      geometry,
      [m.straw, m.straw, m.strawLight, m.strawDark][i % 4],
    );
  }
  for (let i = 0; i < 22; i++) {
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

/** Closed, ribbed brush mass with a frayed fan end; no transparent cards. */
function strawEnvelope() {
  const rows = 36, sides = 144;
  const positions = [], colors = [], uvs = [], indices = [];
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const width = .065 + .47 * Math.sin(t * Math.PI * .52) ** 1.25;
    const depth = (.045 + .17 * Math.sin(t * Math.PI * .68))
      * (1 - .75 * THREE.MathUtils.smoothstep(t, .82, 1));
    for (let side = 0; side <= sides; side++) {
      const a = side / sides * Math.PI * 2;
      const rib = Math.sin(a * 29 + .22 * t) * .004 * Math.sin(t * Math.PI * .9);
      // Fine irregular cut lengths remain visible at the follow-camera scale;
      // the thin end keeps these teeth from becoming folded, chunky wedges.
      const fringe = Math.pow(t, 8) * (.13 * Math.sin(a * 17) + .035 * Math.sin(a * 31));
      positions.push(Math.cos(a) * (width + rib) + t * .035,
        Math.sin(a) * (depth + rib * .45) - .60 * t * t,
        2.47 * t + fringe);
      const ridge = .94 + .035 * Math.cos(a * 29 + .22 * t);
      const root = .72 + .28 * THREE.MathUtils.smoothstep(t, 0, .38);
      colors.push(root * ridge, root * ridge, root * ridge * .98);
      uvs.push(side / sides, t);
      if (row < rows && side < sides) {
        const n = row * (sides + 1) + side;
        indices.push(n, n + 1, n + sides + 1, n + 1, n + sides + 2, n + sides + 1);
      }
    }
  }
  const cap = positions.length / 3;
  positions.push(.035, -.60, 2.47);
  colors.push(.86, .86, .83);
  uvs.push(.5, 1);
  const end = rows * (sides + 1);
  for (let side = 0; side < sides; side++) indices.push(cap, end + side, end + side + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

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
  body.name = "Cat passenger";
  tail.name = "Cat balance tail";
  parent.add(body);
  // The reference passenger boards behind the rider, beside the straw binding.
  body.position.set(-.18, .34, .79);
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

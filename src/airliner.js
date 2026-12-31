import * as THREE from "three";
import { sampleAirlinerEncounter } from "./actor-motion.js";

const TAU = Math.PI * 2;
const EMPTY_OBSTACLES = [];

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.42,
    metalness: 0.22,
    ...options,
  });
}

function lathedBody(profile, segments = 48) {
  const curve = new THREE.SplineCurve(
    profile.map(([radius, z]) => new THREE.Vector2(radius, z)),
  );
  const geometry = new THREE.LatheGeometry(curve.getPoints(100), segments);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

function panelGeometry(points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(points.flat(), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

function roundedWindow() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.12, -0.23);
  shape.lineTo(0.12, -0.23);
  shape.quadraticCurveTo(0.21, -0.23, 0.21, -0.14);
  shape.lineTo(0.21, 0.14);
  shape.quadraticCurveTo(0.21, 0.23, 0.12, 0.23);
  shape.lineTo(-0.12, 0.23);
  shape.quadraticCurveTo(-0.21, 0.23, -0.21, 0.14);
  shape.lineTo(-0.21, -0.14);
  shape.quadraticCurveTo(-0.21, -0.23, -0.12, -0.23);
  return new THREE.ShapeGeometry(shape, 4);
}

// Airfoil sections create a rounded leading edge, thin trailing edge, and a
// swept, tapered planform. The final rising sections form a real winglet.
function wingGeometry(stations, thickness = 0.085) {
  const columns = 24,
    positions = [],
    colors = [],
    indices = [];
  const upper = new THREE.Color("#dfe5e7"),
    lower = new THREE.Color("#8c9fad");
  const tip = new THREE.Color("#315678");
  for (let surface = 0; surface < 2; surface++) {
    for (let row = 0; row < stations.length; row++) {
      const [x, y, leading, trailing] = stations[row],
        chord = trailing - leading;
      for (let column = 0; column <= columns; column++) {
        const u = column / columns;
        const foil =
          5 *
          thickness *
          chord *
          (0.2969 * Math.sqrt(u) -
            0.126 * u -
            0.3516 * u * u +
            0.2843 * u * u * u -
            0.1015 * u * u * u * u);
        const camber = Math.sin(u * Math.PI) * chord * 0.016;
        positions.push(
          x,
          y + camber + foil * (surface ? -0.72 : 1),
          leading + chord * u,
        );
        const tint = (surface ? lower : upper).clone();
        if (x > 27) tint.lerp(tip, Math.min(1, (x - 27) / 2.5));
        colors.push(tint.r, tint.g, tint.b);
        if (row < stations.length - 1 && column < columns) {
          const index =
            surface * stations.length * (columns + 1) +
            row * (columns + 1) +
            column;
          const next = index + columns + 1;
          if (surface)
            indices.push(index, next, index + 1, index + 1, next, next + 1);
          else indices.push(index, index + 1, next, index + 1, next + 1, next);
        }
      }
    }
  }
  const sideOffset = stations.length * (columns + 1);
  for (let row = 0; row < stations.length - 1; row++) {
    for (const column of [0, columns]) {
      const a = row * (columns + 1) + column,
        b = (row + 1) * (columns + 1) + column;
      indices.push(a, b, a + sideOffset, b, b + sideOffset, a + sideOffset);
    }
  }
  for (const row of [0, stations.length - 1])
    for (let column = 0; column < columns; column++) {
      const a = row * (columns + 1) + column;
      indices.push(
        a,
        a + sideOffset,
        a + 1,
        a + 1,
        a + sideOffset,
        a + sideOffset + 1,
      );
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

function addWingSeams(parent, stations, side, lineMaterial, thickness = 0.085) {
  const vertices = [];
  function point(station, u) {
    const [x, y, leading, trailing] = station,
      chord = trailing - leading;
    const foil =
      5 *
      thickness *
      chord *
      (0.2969 * Math.sqrt(u) -
        0.126 * u -
        0.3516 * u * u +
        0.2843 * u * u * u -
        0.1015 * u * u * u * u);
    return [
      side * x,
      y + Math.sin(u * Math.PI) * chord * 0.016 + foil + 0.025,
      leading + chord * u,
    ];
  }
  for (const u of [0.11, 0.67, 0.86])
    for (let row = 0; row < stations.length - 1; row++)
      vertices.push(...point(stations[row], u), ...point(stations[row + 1], u));
  for (const row of [1, 2, 3])
    for (let step = 0; step < 6; step++)
      vertices.push(
        ...point(stations[row], 0.64 + step * 0.06),
        ...point(stations[row], 0.7 + step * 0.06),
      );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  parent.add(new THREE.LineSegments(geometry, lineMaterial));
}

function createContrails() {
  const vertices = [],
    uvs = [],
    indices = [];
  const rows = 80;
  for (const side of [-1, 1]) {
    const base = vertices.length / 3;
    for (let row = 0; row <= rows; row++)
      for (const edge of [0, 1]) {
        vertices.push(side * 10.5, -2.6, -0.2 + row * 1.8);
        uvs.push(edge, row / rows);
      }
    for (let row = 0; row < rows; row++) {
      const i = base + row * 2;
      indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const shader = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uStrength: { value: 0.19 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; varying vec2 vUv;
      void main() {
        vUv=uv;
        vec3 center=position;
        center.x+=sin(uv.y*12.+uTime*.22)*uv.y*.65;
        center.y+=sin(uv.y*8.-uTime*.16)*uv.y*.35;
        vec3 world=(modelMatrix*vec4(center,1.)).xyz;
        vec3 direction=normalize((modelMatrix*vec4(0.,0.,1.,0.)).xyz);
        vec3 across=normalize(cross(cameraPosition-world,direction));
        world+=across*(uv.x-.5)*(.55+uv.y*5.4);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `uniform float uTime;uniform float uStrength;varying vec2 vUv;
      void main() {
        float edge=exp(-pow((vUv.x-.5)*2.,2.)*4.5)*(1.-smoothstep(.4,.5,abs(vUv.x-.5)));
        float wisps=.76+.24*sin(vUv.y*81.+sin(vUv.y*23.-uTime*.3)*2.);
        float alpha=edge*wisps*smoothstep(0.,.035,vUv.y)*pow(1.-vUv.y,1.25)*uStrength;
        if(alpha<.004)discard;
        gl_FragColor=vec4(vec3(.84,.9,.96),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, shader);
  mesh.name = "Thin fading engine contrails";
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

/** A generic unbranded twin-engine airliner, paced to the cloud chapter route. */
export function createAirliner() {
  const group = new THREE.Group();
  group.name = "Airliner above the cloud ocean";
  group.visible = false;
  const bodyMaterial = material("#ffffff", {
    vertexColors: true,
    roughness: 0.38,
  });
  const wingMaterial = material("#ffffff", {
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.42,
  });
  const paint = material("#dce3e6");
  const blue = material("#315678", { metalness: 0.3 });
  const metal = material("#aab9c3", { metalness: 0.85, roughness: 0.24 });
  const dark = material("#15232f", {
    metalness: 0.5,
    roughness: 0.44,
    side: THREE.DoubleSide,
  });
  const glass = material("#173b50", {
    metalness: 0.55,
    roughness: 0.13,
    side: THREE.DoubleSide,
  });
  const seamMaterial = new THREE.LineBasicMaterial({
    color: "#607787",
    transparent: true,
    opacity: 0.62,
  });
  const bodyProfile = [
    [0.02, -28],
    [0.45, -27.6],
    [1.15, -26.5],
    [1.85, -25],
    [2.45, -23],
    [2.72, -21],
    [2.8, -17],
    [2.8, 12],
    [2.65, 18],
    [1.9, 22],
    [0.9, 26],
    [0.12, 28],
  ];
  const body = lathedBody(bodyProfile);
  const bodyColors = [],
    top = new THREE.Color("#e2e8e9"),
    belly = new THREE.Color("#899dab");
  for (let i = 0; i < body.attributes.position.count; i++) {
    const tint = belly
      .clone()
      .lerp(
        top,
        THREE.MathUtils.smoothstep(body.attributes.position.getY(i), -1.6, 0.4),
      );
    bodyColors.push(tint.r, tint.g, tint.b);
  }
  body.setAttribute("color", new THREE.Float32BufferAttribute(bodyColors, 3));
  const fuselage = new THREE.Mesh(body, bodyMaterial);
  fuselage.name = "Rounded pressurized fuselage";
  fuselage.castShadow = fuselage.receiveShadow = true;
  group.add(fuselage);

  function radiusAt(z) {
    const end = bodyProfile.findIndex((point) => point[1] >= z);
    if (end <= 0) return bodyProfile[0][0];
    const a = bodyProfile[end - 1],
      b = bodyProfile[end];
    return THREE.MathUtils.lerp(a[0], b[0], (z - a[1]) / (b[1] - a[1]));
  }
  function cockpitPoint(angle, z) {
    const radius = radiusAt(z) + 0.04;
    return [Math.sin(angle) * radius, Math.cos(angle) * radius, z];
  }
  for (const side of [-1, 1])
    for (const [from, to, front, back] of [
      [0.055, 0.59, -25, -22.2],
      [0.64, 1.05, -23.4, -21.5],
    ]) {
      const window = new THREE.Mesh(
        panelGeometry([
          cockpitPoint(side * from, front),
          cockpitPoint(side * to, front),
          cockpitPoint(side * to, back),
          cockpitPoint(side * from, back),
        ]),
        glass,
      );
      window.name = "Faceted cockpit glazing";
      group.add(window);
    }
  const windowGeometry = roundedWindow(),
    windowPositions = [];
  for (const side of [-1, 1])
    for (let z = -18; z < 19; z += 0.78) {
      if ([-17.8, -5.4, 9.8, 18.5].some((door) => Math.abs(z - door) < 0.58))
        continue;
      windowPositions.push({ side, z });
    }
  const windows = new THREE.InstancedMesh(
    windowGeometry,
    glass,
    windowPositions.length,
  );
  const frames = new THREE.InstancedMesh(
    windowGeometry,
    metal,
    windowPositions.length,
  );
  const transform = new THREE.Object3D();
  windowPositions.forEach(({ side, z }, index) => {
    const radius = radiusAt(z),
      x = Math.sqrt(Math.max(0.1, radius * radius - 0.55 * 0.55));
    transform.position.set(side * (x + 0.024), 0.55, z);
    transform.rotation.set(0, (side * Math.PI) / 2, 0);
    transform.scale.set(1.2, 1.22, 1);
    transform.updateMatrix();
    frames.setMatrixAt(index, transform.matrix);
    transform.position.x = side * (x + 0.037);
    transform.scale.set(1, 1, 1);
    transform.updateMatrix();
    windows.setMatrixAt(index, transform.matrix);
  });
  frames.name = "Passenger window surrounds";
  windows.name = "Passenger glazing";
  group.add(frames, windows);
  for (const side of [-1, 1])
    for (const z of [-17.8, -5.4, 9.8, 18.5]) {
      const outline = [];
      for (const [dz, y] of [
        [-0.55, -0.8],
        [0.55, -0.8],
        [0.55, 1.6],
        [0.35, 1.86],
        [-0.35, 1.86],
        [-0.55, 1.6],
        [-0.55, -0.8],
      ]) {
        const radius = radiusAt(z + dz);
        outline.push(
          side * (Math.sqrt(Math.max(0.2, radius * radius - y * y)) + 0.03),
          y,
          z + dz,
        );
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(outline, 3),
      );
      group.add(new THREE.Line(geometry, seamMaterial));
    }

  const mainStations = [
    [2.2, -0.6, -9, 7],
    [6, -0.4, -7.5, 7.5],
    [12, 0, -3.8, 8.4],
    [21, 0.7, 1.7, 9.8],
    [28, 1.8, 7, 10.5],
    [30, 4, 8.5, 10.2],
  ];
  const wing = wingGeometry(mainStations);
  const tailStations = [
    [2, 1.4, 17, 25.5],
    [4, 1.5, 18.5, 26],
    [7.5, 1.8, 21, 27],
    [11, 2.4, 25, 28],
  ];
  const stabilizer = wingGeometry(tailStations, 0.065);
  const fairingGeometry = new THREE.SphereGeometry(1, 18, 10);
  for (const side of [-1, 1]) {
    const wingMesh = new THREE.Mesh(wing, wingMaterial);
    wingMesh.scale.x = side;
    wingMesh.castShadow = wingMesh.receiveShadow = true;
    group.add(wingMesh);
    const tail = new THREE.Mesh(stabilizer, wingMaterial);
    tail.scale.x = side;
    tail.castShadow = true;
    group.add(tail);
    addWingSeams(group, mainStations, side, seamMaterial);
    addWingSeams(group, tailStations, side, seamMaterial, 0.065);
    for (const [x, y, z] of [
      [6, -1.15, 6.5],
      [12, -0.75, 7.4],
      [19, -0.1, 8.5],
    ]) {
      const fairing = new THREE.Mesh(fairingGeometry, paint);
      fairing.position.set(side * x, y, z);
      fairing.scale.set(0.23, 0.22, 2.1);
      group.add(fairing);
    }
  }
  const finShape = new THREE.Shape();
  finShape.moveTo(-18, 1.5);
  finShape.lineTo(-23.2, 10);
  finShape.lineTo(-26.8, 10.2);
  finShape.lineTo(-25.9, 1.6);
  finShape.closePath();
  const finGeometry = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.48,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.12,
    bevelSegments: 2,
    steps: 1,
  });
  finGeometry.translate(0, 0, -0.24);
  finGeometry.rotateY(Math.PI / 2);
  const fin = new THREE.Mesh(finGeometry, blue);
  fin.castShadow = true;
  group.add(fin);
  for (const side of [-1, 1]) {
    const accent = new THREE.Mesh(
      panelGeometry([
        [side * 0.34, 4.1, 20.9],
        [side * 0.34, 8.9, 24.2],
        [side * 0.34, 7.6, 25.1],
        [side * 0.34, 3.2, 23.8],
      ]),
      metal,
    );
    group.add(accent);
  }

  const nacelleGeometry = lathedBody(
    [
      [1.35, -3.6],
      [1.65, -3.3],
      [1.75, -2.7],
      [1.7, 0.8],
      [1.42, 2.3],
      [0.88, 3.6],
    ],
    40,
  );
  const lipGeometry = new THREE.TorusGeometry(1.36, 0.13, 12, 40);
  const intakeGeometry = new THREE.CylinderGeometry(
    1.25,
    1.2,
    0.8,
    40,
    1,
    true,
  );
  intakeGeometry.rotateX(Math.PI / 2);
  const exhaustGeometry = new THREE.TorusGeometry(0.88, 0.08, 10, 32);
  const fanPositions = [],
    fanIndices = [];
  for (let blade = 0; blade < 36; blade++) {
    const angle = (blade / 36) * TAU,
      base = fanPositions.length / 3;
    for (const [radius, offset] of [
      [0.2, 0],
      [1.19, 0.15],
      [1.19, 0.25],
      [0.2, 0.1],
    ])
      fanPositions.push(
        Math.cos(angle + offset) * radius,
        Math.sin(angle + offset) * radius,
        0,
      );
    fanIndices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const fanGeometry = new THREE.BufferGeometry();
  fanGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(fanPositions, 3),
  );
  fanGeometry.setIndex(fanIndices);
  fanGeometry.computeVertexNormals();
  const fans = [];
  for (const side of [-1, 1]) {
    const engine = new THREE.Group();
    engine.position.set(side * 10.5, -2.6, -3.8);
    engine.name = "Turbofan nacelle and open intake";
    const shell = new THREE.Mesh(nacelleGeometry, paint);
    shell.castShadow = true;
    engine.add(shell);
    const lip = new THREE.Mesh(lipGeometry, metal);
    lip.position.z = -3.6;
    engine.add(lip);
    const inlet = new THREE.Mesh(intakeGeometry, dark);
    inlet.position.z = -3.2;
    engine.add(inlet);
    const fan = new THREE.Mesh(
      fanGeometry,
      material("#687f8c", {
        metalness: 0.85,
        roughness: 0.28,
        side: THREE.DoubleSide,
      }),
    );
    fan.position.z = -2.86;
    engine.add(fan);
    fans.push(fan);
    const spinner = new THREE.Mesh(
      new THREE.ConeGeometry(0.23, 0.65, 24),
      metal,
    );
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -3.04;
    engine.add(spinner);
    const exhaust = new THREE.Mesh(exhaustGeometry, dark);
    exhaust.position.z = 3.6;
    engine.add(exhaust);
    const plug = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.3, 24), metal);
    plug.rotation.x = Math.PI / 2;
    plug.position.z = 3.25;
    engine.add(plug);
    group.add(engine);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.48, 2.2, 3.8), paint);
    pylon.position.set(side * 10.5, -1.3, -2.9);
    pylon.rotation.x = -0.12;
    group.add(pylon);
  }
  const navGeometry = new THREE.SphereGeometry(0.12, 10, 6);
  for (const [side, color] of [
    [-1, "#ff553d"],
    [1, "#59e7c2"],
  ]) {
    const light = new THREE.Mesh(
      navGeometry,
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    );
    light.position.set(side * 30, 4, 9.5);
    group.add(light);
  }
  const beacon = new THREE.Mesh(
    navGeometry,
    new THREE.MeshBasicMaterial({ color: "#ff5943", toneMapped: false }),
  );
  beacon.position.set(0, 2.88, 1);
  group.add(beacon);
  const contrails = createContrails();
  group.add(contrails);

  const localBounds = [
    ["fuselage", [-2.9, -2.85, -28], [2.9, 2.85, 28]],
    ["left-wing", [-30, -1.25, -9], [-2.2, 4.2, 10.5]],
    ["right-wing", [2.2, -1.25, -9], [30, 4.2, 10.5]],
    ["tail-fin", [-0.45, 1.4, 17], [0.45, 10.4, 28]],
    ["left-stabilizer", [-11, 1, 17], [-2, 2.9, 28]],
    ["right-stabilizer", [2, 1, 17], [11, 2.9, 28]],
    ["left-engine", [-12.3, -4.4, -7.5], [-8.7, -0.8, -0.1]],
    ["right-engine", [8.7, -4.4, -7.5], [12.3, -0.8, -0.1]],
  ].map(([id, min, max]) => ({
    local: new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)),
    world: new THREE.Box3(),
    obstacle: {
      id: `airliner-${id}`,
      kind: "aircraft",
      dynamic: true,
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
    },
  }));
  const obstacles = localBounds.map((item) => item.obstacle);
  function update(time, dt, player, motion) {
    if (!Number.isFinite(player?.z)) {
      group.visible = false;
      return;
    }
    const travel = Math.max(0, 85 - player.z);
    const encounter = motion ? sampleAirlinerEncounter(motion.sourceTime) : null;
    group.visible = encounter ? encounter.visible : travel >= 50;
    if (!group.visible) return;
    const approach = THREE.MathUtils.smoothstep(travel, 55, 115);
    const passing = THREE.MathUtils.smoothstep(travel, 205, 340);
    group.position.set(
      THREE.MathUtils.lerp(110, 26, approach) + passing * 14,
      42.5 + Math.sin(travel * 0.012) * 1.3 + passing * 7,
      player.z + THREE.MathUtils.lerp(-68, -62, approach) - passing * 65,
    );
    if (encounter) {
      group.position.set(player.x + encounter.offset[0], player.y + encounter.offset[1], player.z + encounter.offset[2]);
    }
    group.rotation.set(
      Math.sin(time * 0.35) * 0.005,
      -0.035 - passing * 0.055,
      -0.035 + Math.sin(travel * 0.014) * 0.025,
    );
    for (const fan of fans) fan.rotation.z = -time * 13;
    beacon.visible = Math.sin(time * 7) > 0.35;
    contrails.material.uniforms.uTime.value = time;
    group.updateMatrixWorld(true);
    for (const item of localBounds) {
      item.world.copy(item.local).applyMatrix4(group.matrixWorld);
      for (const axis of ["x", "y", "z"]) {
        item.obstacle.min[axis] = item.world.min[axis];
        item.obstacle.max[axis] = item.world.max[axis];
      }
    }
  }
  function dispose() {
    const geometries = new Set(),
      materials = new Set();
    group.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const value of materials) value.dispose();
  }
  return {
    group,
    update,
    motionState: () => ({ visible: group.visible, position: group.position.toArray() }),
    getObstacles: () => (group.visible ? obstacles : EMPTY_OBSTACLES),
    dispose,
  };
}

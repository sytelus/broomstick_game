import * as THREE from "three";
import { createWetRoad } from "./wet-road.js";
import { createCityFireworks } from "./city-fireworks.js";
import {
  rand,
  obstacleBox,
  moveObstacle,
  mat,
  batcher,
  beam,
  surfaceMaterial,
  hullGeometry,
  puffField,
  sea,
} from "./chapter-utils.js";
import { createHarborCity } from "./harbor-city.js";

const V = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  M = new THREE.Matrix4(),
  S = new THREE.Vector3();

export function createCity(options = {}) {
  return options.variant === "race"
    ? createRaceCity(options)
    : createHarborCity(options);
}

function createRacePortal() {
  const r = rand(735);
  // A layered spiral tunnel, with thousands of fine sparks, closes the route.
  // Its center stays transparent so the rider can fly through without a wall.
  const portal = new THREE.Group();
  portal.name = "Golden spiral passage";
  portal.position.set(0, 14, -235);
  const portalUniforms = { uTime: { value: 0 }, uReveal: { value: 0 } };
  portal.visible = false;
  const portalMaterial = new THREE.ShaderMaterial({
    uniforms: portalUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: `varying vec2 vUv; void main() { vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime; uniform float uReveal;
      void main() {
        vec2 p=(vUv-.5)*2.; float radius=length(p); float angle=atan(p.y,p.x);
        float ring=exp(-pow((radius-.68)*5.,2.));
        float spiral=pow(max(0.,sin(angle*5.+radius*19.-uTime*2.)),5.);
        float fine=pow(max(0.,sin(angle*37.-radius*46.+uTime*3.)),22.);
        float alpha=ring*(spiral*.45+fine*.55)*smoothstep(.18,.34,radius)*(1.-smoothstep(.91,1.,radius));
        gl_FragColor=vec4(vec3(.95, .32+spiral*.08, .018+fine*.025),alpha*.82*uReveal);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  for (let layer = 0; layer < 6; layer++) {
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 32),
      portalMaterial,
    );
    disc.position.z = -layer * 3;
    disc.rotation.z = layer * 0.65;
    disc.scale.setScalar(1 - layer * 0.085);
    portal.add(disc);
  }
  const sparkPositions = [],
    sparkColors = [];
  for (let spark = 0; spark < 2600; spark++) {
    const angle = r() * Math.PI * 2,
      radius = 8 + Math.pow(r(), 2) * 9;
    sparkPositions.push(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      -r() * 12,
    );
    sparkColors.push(1, 0.3 + r() * 0.2, 0.02 + r() * 0.07);
  }
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(sparkPositions, 3),
  );
  sparkGeometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(sparkColors, 3),
  );
  const sparks = new THREE.Points(
    sparkGeometry,
    new THREE.PointsMaterial({
      color: "#ffd281",
      size: 0.07,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
  );
  portal.add(sparks);

  return {
    group: portal,
    update(time, player) {
      portalUniforms.uTime.value = time;
      const reveal = THREE.MathUtils.clamp(
        (-145 - (player?.z ?? 100)) / 40,
        0,
        1,
      );
      portalUniforms.uReveal.value = reveal;
      portal.visible = reveal > 0.001;
      sparks.material.opacity = reveal * 0.72;
      sparks.rotation.z = time * 0.16;
    },
    dispose() {
      portal.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
      });
      portalMaterial.dispose();
      sparks.material.dispose();
    },
  };
}

function createRaceCity(options = {}) {
  const variant = options.variant === "race" ? "race" : "city";
  const isRace = variant === "race";
  const group = new THREE.Group();
  group.name = isRace ? "Moonlit street race" : "Harbor skyline and fireworks";
  const obstacles = [];
  const b = batcher(group),
    r = rand(509),
    updateWater = sea(group, -1, true);
  const ground = surfaceMaterial("#71757b", "path", [28, 65]),
    road = mat("#292e3b", { roughness: 0.34, metalness: 0.2 }),
    stone = mat("#63667c");
  const facade = [
    surfaceMaterial("#bdc0c7", "cottage", [3, 5]),
    surfaceMaterial("#a9b5c5", "cottage", [3, 5]),
    surfaceMaterial("#d5cbc0", "cottage", [3, 5]),
    surfaceMaterial("#a3b5b9", "cottage", [3, 5]),
    surfaceMaterial("#bfb0ad", "cottage", [3, 5]),
  ];
  const roof = surfaceMaterial("#697084", "roof", [4, 4]),
    slate = surfaceMaterial("#5d7583", "roof", [4, 4]),
    brick = mat("#5d667f");
  const window = mat("#ffe5a0", {
    emissive: "#f7c264",
    emissiveIntensity: 2.2,
  });
  const windowDark = mat("#293a55"),
    trim = mat("#a4a5ac"),
    white = mat("#dcd9cc");
  const red = mat("#be5c61"),
    gold = mat("#dab86c", { emissive: "#b58135", emissiveIntensity: 0.3 });
  const black = mat("#232c40");
  b.add("box", ground, -43, -0.8, -70, 192, 1, 510);
  b.add("box", road, 0, -0.2, -70, 19, 0.15, 510);
  const wetRoad = createWetRoad(options);
  group.add(wetRoad.mesh);
  for (const x of [-10.5, 10.5])
    b.add("box", stone, x, -0.05, -70, 2.2, 0.35, 510);
  const roofSection = new THREE.Shape();
  roofSection.moveTo(-0.5, 0);
  roofSection.lineTo(-0.28, 0.8);
  roofSection.lineTo(0, 1);
  roofSection.lineTo(0.28, 0.8);
  roofSection.lineTo(0.5, 0);
  roofSection.closePath();
  const roofGeometry = new THREE.ExtrudeGeometry(roofSection, {
    depth: 1,
    bevelEnabled: false,
  });
  roofGeometry.translate(0, 0, -0.5);
  const roofRidge = mat("#9da0a5", { metalness: 0.55, roughness: 0.6 });
  // Densely lit European buildings, kept away from the flight corridor.
  for (let i = 0; i < 120; i++) {
    const side = i % 2 ? 1 : -1,
      row = Math.floor(i / 40),
      slot = Math.floor(i / 2) % 20;
    const x = side * (19 + row * 25 + r() * 5),
      z = 120 - slot * 22 + (row % 2) * 10;
    if (x > 45) continue;
    const width = 11 + r() * 6,
      depth = 13 + r() * 6,
      height = 12 + r() * 21 + row * 3;
    b.add(
      "box",
      facade[i % facade.length],
      x,
      height / 2,
      z,
      width,
      height,
      depth,
    );
    b.add("box", trim, x, height, z, width + 0.7, 0.55, depth + 0.7);
    obstacles.push(
      obstacleBox(
        `waterfront-building-${i}`,
        x,
        (height + 5) / 2,
        z,
        width + 1.1,
        height + 5,
        depth + 1.1,
      ),
    );
    b.add(
      roofGeometry,
      i % 2 ? roof : slate,
      x,
      height + 0.15,
      z,
      width + 1.1,
      4.7,
      depth + 1.1,
    );
    b.add("box", roofRidge, x, height + 4.9, z, 0.16, 0.12, depth + 1.2);
    for (const edge of [-1, 1]) {
      b.add(
        "box",
        trim,
        x + edge * width * 0.47,
        height * 0.5,
        z + depth * 0.505,
        0.4,
        height,
        0.24,
      );
      b.add(
        "cyl",
        roofRidge,
        x + edge * width * 0.51,
        height * 0.5,
        z - depth * 0.4,
        0.055,
        height,
        0.055,
      );
    }
    for (const dormer of [-1, 1]) {
      b.add(
        "box",
        facade[i % facade.length],
        x + dormer * width * 0.25,
        height + 1.5,
        z + depth * 0.4,
        2.4,
        2.5,
        2,
      );
      b.add(
        roofGeometry,
        roof,
        x + dormer * width * 0.25,
        height + 2.75,
        z + depth * 0.4,
        2.8,
        1,
        2.6,
      );
      b.add(
        "box",
        window,
        x + dormer * width * 0.25,
        height + 1.7,
        z + depth * 0.4 + 1.02,
        1.25,
        1.5,
        0.04,
      );
    }
    b.add(
      "box",
      brick,
      x + width * 0.22,
      height + 4,
      z + depth * 0.2,
      1.2,
      4,
      1.1,
    );
    for (let floor = 0; floor < Math.floor(height / 3.4); floor++) {
      for (let w = 0; w < 3; w++) {
        const yy = 2.2 + floor * 3.4,
          ox = (w - 1) * width * 0.27,
          oz = (w - 1) * depth * 0.27;
        b.add(
          "box",
          r() > 0.28 ? window : windowDark,
          x + ox,
          yy,
          z + depth / 2 + 0.04,
          width * 0.14,
          1.8,
          0.05,
        );
        b.add(
          "box",
          r() > 0.28 ? window : windowDark,
          x - side * (width / 2 + 0.04),
          yy,
          z + oz,
          0.05,
          1.8,
          depth * 0.14,
        );
        // Recesses, center mullions, shutters and balconies give the lit
        // windows scale at street level instead of a flat checkerboard facade.
        b.add("box", trim, x + ox, yy, z + depth / 2 + 0.09, 0.065, 1.86, 0.1);
        b.add(
          "box",
          trim,
          x + ox,
          yy + 0.14,
          z + depth / 2 + 0.09,
          width * 0.15,
          0.065,
          0.1,
        );
        b.add(
          "box",
          trim,
          x - side * (width / 2 + 0.09),
          yy,
          z + oz,
          0.1,
          1.86,
          0.065,
        );
        b.add(
          "box",
          trim,
          x - side * (width / 2 + 0.09),
          yy + 0.14,
          z + oz,
          0.1,
          0.065,
          depth * 0.15,
        );
        for (const shutter of [-1, 1]) {
          b.add(
            "box",
            slate,
            x + ox + shutter * width * 0.095,
            yy,
            z + depth / 2 + 0.1,
            width * 0.035,
            1.9,
            0.12,
          );
          b.add(
            "box",
            slate,
            x - side * (width / 2 + 0.1),
            yy,
            z + oz + shutter * depth * 0.095,
            0.12,
            1.9,
            depth * 0.035,
          );
        }
        if (floor > 0 && floor % 3 === 1) {
          b.add(
            "box",
            trim,
            x - side * (width / 2 + 0.48),
            yy - 1,
            z + oz,
            1.05,
            0.15,
            depth * 0.22,
          );
          b.add(
            "box",
            black,
            x - side * (width / 2 + 0.96),
            yy - 0.15,
            z + oz,
            0.07,
            0.07,
            depth * 0.22,
          );
          for (let rail = -2; rail <= 2; rail++)
            b.add(
              "box",
              black,
              x - side * (width / 2 + 0.96),
              yy - 0.55,
              z + oz + rail * depth * 0.048,
              0.035,
              0.8,
              0.035,
            );
        }
        b.add(
          "box",
          trim,
          x + ox,
          yy - 1,
          z + depth / 2 + 0.1,
          width * 0.18,
          0.12,
          0.2,
        );
      }
      if (floor % 2 === 0)
        b.add(
          "box",
          trim,
          x,
          3.2 + floor * 3.4,
          z,
          width + 0.2,
          0.16,
          depth + 0.2,
        );
    }
    b.add(
      "box",
      i % 3 ? red : gold,
      x - side * width * 0.51,
      3,
      z,
      0.7,
      0.3,
      depth * 0.55,
      0,
      0,
      side * -0.25,
    );
  }
  // A dense hillside skyline rises behind the historic waterfront, with
  // individually lit offices and setbacks rather than a single flat wall.
  const hillsideGeometry = new THREE.PlaneGeometry(260, 580, 35, 70);
  hillsideGeometry.rotateX(-Math.PI / 2);
  for (
    let vertex = 0;
    vertex < hillsideGeometry.attributes.position.count;
    vertex++
  ) {
    const x = hillsideGeometry.attributes.position.getX(vertex) - 170;
    const z = hillsideGeometry.attributes.position.getZ(vertex) - 70;
    hillsideGeometry.attributes.position.setXYZ(
      vertex,
      x,
      Math.max(0, (-x - 80) * 0.23) - 0.2,
      z,
    );
  }
  hillsideGeometry.computeVertexNormals();
  group.add(new THREE.Mesh(hillsideGeometry, ground));
  const towerFacade = [
    mat("#425060", { metalness: 0.35 }),
    mat("#53616a", { metalness: 0.3 }),
    mat("#716f76"),
  ];
  const officeLight = mat("#cadbe4", {
    emissive: "#a3c2de",
    emissiveIntensity: 1.25,
  });
  for (let tower = 0; tower < 100; tower++) {
    const x = -80 - r() * 150,
      z = 145 - r() * 540;
    const width = 11 + r() * 15,
      depth = 12 + r() * 16;
    const base = Math.max(0, (-x - 80) * 0.23),
      height = 22 + r() * 76;
    const material = towerFacade[tower % towerFacade.length];
    b.add("box", material, x, base + height * 0.5, z, width, height, depth);
    obstacles.push(
      obstacleBox(
        `skyline-tower-${tower}`,
        x,
        base + (height + 4) / 2,
        z,
        width,
        height + 4,
        depth,
      ),
    );
    b.add(
      "box",
      material,
      x,
      base + height + 2,
      z,
      width * 0.8,
      4,
      depth * 0.8,
    );
    for (let floor = 0; floor < height / 3.2; floor++) {
      for (let column = 0; column < Math.floor(width / 2.4); column++) {
        if (r() < 0.38) continue;
        const xx = x - width * 0.42 + column * 2.4;
        b.add(
          "box",
          r() > 0.55 ? officeLight : window,
          xx,
          base + 1.6 + floor * 3.2,
          z + depth * 0.501,
          1.3,
          1.45,
          0.05,
        );
      }
      for (let column = 0; column < Math.floor(depth / 2.5); column++) {
        if (r() < 0.43) continue;
        b.add(
          "box",
          r() > 0.55 ? officeLight : window,
          x + width * 0.501,
          base + 1.6 + floor * 3.2,
          z - depth * 0.4 + column * 2.5,
          0.05,
          1.45,
          1.3,
        );
      }
    }
    if (tower % 4 === 0)
      b.add("cyl", trim, x, base + height + 8, z, 0.1, 12, 0.1);
  }
  // Harbor promenade, mooring posts and golden lamps.
  b.add("box", stone, 48, -1, -65, 8, 3, 470);
  for (let z = 120; z > -290; z -= 13) {
    for (const x of [-10, 10, 49]) {
      b.add("cyl", black, x, 2.8, z, 0.09, 5.6, 0.09);
      b.add("box", black, x, 5.5, z, 0.7, 1, 0.7);
      b.add("box", window, x, 5.5, z, 0.5, 0.7, 0.5);
      b.add("cone", black, x, 6.2, z, 0.58, 0.5, 0.58, 0, Math.PI / 4);
      b.add("ball", matLightPool, x, 0.03, z, 2.6, 0.015, 3.5);
    }
    b.add("cyl", black, 51, 0.5, z, 0.14, 2.3, 0.14);
    b.add("box", black, 51, 1.4, z - 6.5, 0.1, 0.1, 13);
  }
  // Floodlights and layered crash barriers frame the racing line.
  const flood = mat("#f0f8ff", { emissive: "#d4eaff", emissiveIntensity: 4 });
  const safety = mat("#376c78", { metalness: 0.4, roughness: 0.45 });
  const lightPositions = [];
  for (let z = 130; z > -290; z -= 21) {
    for (const side of [-1, 1]) {
      for (const y of [0.7, 1.1, 1.5])
        b.add("box", trim, side * 9.6, y, z - 10.5, 0.18, 0.23, 21);
      b.add("box", safety, side * 10.15, 2.15, z - 10.5, 0.18, 1.1, 21);
      b.add("cyl", slate, side * 10.5, 7, z, 0.12, 14, 0.12);
      beam(b, slate, [side * 10.5, 14, z], [side * 7.5, 14.6, z], 0.14);
      b.add("box", flood, side * 7.5, 14.5, z, 1.6, 0.35, 1.1);
      lightPositions.push([side * 7.5, 14.4, z]);
      for (const dz of [0, -7, -14])
        b.add("cyl", trim, side * 9.7, 1.2, z + dz, 0.09, 2.4, 0.09);
    }
  }
  // A broad racing route: red/white kerbs and luminous gantries.
  for (let z = 145; z > -300; z -= 3)
    for (const x of [-8.7, 8.7]) {
      b.add(
        "box",
        Math.round(z / 3) % 2 ? red : white,
        x,
        0.05,
        z,
        0.8,
        0.15,
        3,
      );
    }
  for (let z = 120; z > -300; z -= 10)
    b.add("box", white, 0, -0.1, z, 0.12, 0.02, 3);
  for (const z of [54, -86, -220]) {
    const height = z === -220 ? 26 : 12;
    for (const x of [-9, 9]) {
      b.add("cyl", slate, x, height / 2, z, 0.17, height, 0.17);
      obstacles.push(
        obstacleBox(
          `gantry-post-${x}-${z}`,
          x,
          height / 2,
          z,
          0.45,
          height,
          0.45,
          "gantry",
        ),
      );
    }
    b.add("box", slate, 0, height, z, 18, 0.4, 0.5);
    b.add("box", gold, 0, height, z + 0.3, 7, 0.2, 0.05);
    obstacles.push(
      obstacleBox(`gantry-crossbar-${z}`, 0, height, z, 18, 0.6, 0.8, "gantry"),
    );
  }
  for (const side of [-1, 1]) {
    obstacles.push(
      obstacleBox(
        `race-barrier-${side}`,
        side * 9.7,
        1.4,
        -80,
        0.45,
        2.8,
        440,
        "barrier",
      ),
    );
  }
  if (isRace) {
    // Start boxes, rubbered-in braking lanes and a visible finish stripe make
    // the close-to-ground chapter read as a race rather than another flyover.
    for (let row = 0; row < 7; row++)
      for (const lane of [-1, 0, 1]) {
        const x = lane * 3.4,
          z = 115 - row * 8 - (lane + 1) * 2;
        b.add("box", white, x, -0.075, z, 2.5, 0.025, 0.11);
        for (const edge of [-1, 1])
          b.add(
            "box",
            white,
            x + edge * 1.25,
            -0.075,
            z + 0.8,
            0.1,
            0.025,
            1.7,
          );
      }
    for (let row = 0; row < 3; row++)
      for (let square = 0; square < 20; square++) {
        b.add(
          "box",
          (row + square) % 2 ? white : black,
          -8 + square * 0.8,
          -0.075,
          -228 + row * 0.8,
          0.8,
          0.025,
          0.8,
        );
      }
  }
  // Dense marina berths share hull geometry and instanced deck fittings.
  const yachtHull = hullGeometry(4.2, 15, 1.7);
  for (let pier = 0; pier < 12; pier++) {
    const z = 128 - pier * 36;
    b.add("box", stone, 103, -1, z, 105, 0.7, 3.4);
    for (let berth = 0; berth < 9; berth++)
      for (const side of [-1, 1]) {
        const x = 61 + berth * 10.5,
          zz = z + side * 10.5;
        const size = 0.65 + r() * 0.4;
        b.add(yachtHull, white, x, 0.55, zz, size, size, size);
        b.add("box", trim, x, 0.8, zz, 3.3 * size, 0.22, 10 * size);
        b.add("box", white, x, 1.65, zz + 0.8, 2.8 * size, 1.55, 5.5 * size);
        b.add("box", windowDark, x, 1.8, zz - 2.1, 2.4 * size, 0.75, 0.05);
        b.add("box", white, x, 2.7, zz + 1.1, 2.7 * size, 0.2, 5 * size);
        b.add("cyl", trim, x, 4.1, zz + 1.7, 0.025, 3.3, 0.025);
        for (const edge of [-1, 1])
          b.add(
            "box",
            window,
            x + edge * 1.42 * size,
            1.7,
            zz + 0.6,
            0.04,
            0.55,
            2.8 * size,
          );
        b.add("box", brick, x - 4.6, -0.7, zz, 0.8, 0.3, 18);
      }
    for (const x of [62, 93, 124, 154]) {
      b.add("cyl", trim, x, 2.8, z, 0.06, 6.6, 0.06);
      b.add("box", window, x, 6.1, z, 0.35, 0.6, 0.35);
      lightPositions.push([x, 6.1, z]);
    }
  }
  obstacles.push(obstacleBox("harbor-clock-tower", 37, 29, -168, 13, 58, 13));
  // A clock tower on the waterfront anchors the skyline.
  b.add("box", facade[2], 37, 21, -168, 10, 42, 10);
  b.add("box", trim, 37, 37, -168, 12, 0.6, 12);
  b.add(roofGeometry, roof, 37, 42, -168, 13, 12, 13);
  b.add("cyl", gold, 37, 55.8, -168, 0.15, 4, 0.15);
  b.add("cyl", window, 37, 36, -162.9, 2.5, 0.08, 2.5, Math.PI / 2);
  b.add("box", black, 37, 36.8, -162.8, 0.13, 1.8, 0.05);
  b.add("box", black, 37.65, 36, -162.8, 1.5, 0.13, 0.05);
  b.finish();

  const glows = puffField(lightPositions.length, "#e9eeff", 0.3);
  lightPositions.forEach((point, index) => {
    M.compose(V.set(...point), Q.identity(), S.set(3.2, 3.2, 1));
    glows.setMatrixAt(index, M);
  });
  group.add(glows);
  const cars = [],
    carBounds = [],
    tire = new THREE.CylinderGeometry(1, 1, 1, 24);
  const paints = [
    "#db303c",
    "#2fbfc0",
    "#e5c322",
    "#7c5dcc",
    "#dce3e8",
    "#ce6b25",
  ];
  const tailLight = mat("#ff3022", {
    emissive: "#ff1308",
    emissiveIntensity: 5,
  });
  for (let i = 0; i < (isRace ? 18 : 6); i++) {
    const car = new THREE.Group(),
      c = batcher(car);
    const paint = mat(paints[i % paints.length], {
      metalness: 0.55,
      roughness: 0.3,
    });
    c.add(
      hullGeometry(1.1, 4.1, 0.6),
      paint,
      0,
      0.82,
      -0.3,
      1,
      1,
      1,
      Math.PI,
      0,
      0,
    );
    c.add("box", paint, 0, 0.56, 0, 1.2, 0.4, 3.7);
    c.add("box", black, 0, 0.28, -0.2, 1.45, 0.13, 3.8);
    for (const side of [-1, 1]) {
      c.add("box", paint, side * 0.77, 0.66, 0.6, 0.6, 0.55, 1.7);
      c.add("box", black, side * 0.77, 0.83, -0.15, 0.5, 0.23, 0.1);
      c.add("box", paint, side * 1.25, 0.55, -2.1, 0.09, 0.44, 0.7);
      c.add("box", paint, side * 1.25, 1.17, 1.8, 0.1, 0.43, 0.8);
      beam(
        c,
        black,
        [side * 0.3, 0.45, -0.6],
        [side * 1.1, 0.44, -1.35],
        0.065,
      );
      beam(c, black, [side * 0.3, 0.45, 0.65], [side * 1.1, 0.44, 1.3], 0.065);
    }
    for (const z of [-2.3, -2.02])
      c.add("box", paint, 0, 0.48, z, 2.6, 0.09, 0.25);
    for (const y of [1.1, 1.28])
      c.add("box", paint, 0, y, 1.8, 2.5, 0.08, 0.65);
    c.add(
      new THREE.SphereGeometry(1, 16, 10),
      black,
      0,
      0.9,
      0.25,
      0.44,
      0.3,
      0.72,
    );
    c.add(
      new THREE.SphereGeometry(1, 16, 12),
      gold,
      0,
      1.08,
      0.28,
      0.24,
      0.25,
      0.24,
    );
    const halo = new THREE.TorusGeometry(0.38, 0.045, 6, 16, Math.PI);
    c.add(halo, black, 0, 1.05, -0.02, 1, 1, 1.35, Math.PI / 2);
    for (const x of [-1.1, 1.1])
      for (const z of [-1.35, 1.3]) {
        c.add(tire, black, x, 0.43, z, 0.47, 0.48, 0.47, 0, 0, Math.PI / 2);
        c.add(
          tire,
          slate,
          x * 1.23,
          0.43,
          z,
          0.23,
          0.025,
          0.23,
          0,
          0,
          Math.PI / 2,
        );
      }
    c.add("box", tailLight, 0, 0.7, 2.04, 0.2, 0.2, 0.06);
    c.finish();
    car.position.set(((i % 3) - 1) * 3.4, 0.15, 90 - i * 25);
    group.add(car);
    cars.push(car);
    const bounds = obstacleBox(
      `race-car-${i}`,
      car.position.x,
      0.9,
      car.position.z,
      3,
      1.6,
      5.3,
      "car",
    );
    bounds.dynamic = true;
    carBounds.push(bounds);
  }
  const balloons = [];
  for (let i = 0; i < 8; i++) {
    const balloon = new THREE.Group(),
      bb = batcher(balloon);
    const envelope = new THREE.SphereGeometry(1, 40, 28);
    const balloonColors = [];
    const primary = new THREE.Color(
      ["#c9757f", "#dbba83", "#82a2a8", "#a58ab0"][i % 4],
    );
    const pale = new THREE.Color(i % 2 ? "#e1d7bd" : "#d8bc85");
    for (
      let vertex = 0;
      vertex < envelope.attributes.position.count;
      vertex++
    ) {
      const x = envelope.attributes.position.getX(vertex),
        y = envelope.attributes.position.getY(vertex),
        z = envelope.attributes.position.getZ(vertex);
      const angle = Math.atan2(z, x),
        lower = y < -0.35 ? 1 - Math.pow((-y - 0.35) / 0.65, 1.25) * 0.66 : 1;
      const seam = 1 + Math.cos(angle * 12) * 0.025;
      envelope.attributes.position.setXYZ(
        vertex,
        x * 5.7 * lower * seam,
        y * 7.3,
        z * 5.7 * lower * seam,
      );
      const color =
        Math.floor((angle + Math.PI) / (Math.PI / 6)) % 2 ? primary : pale;
      balloonColors.push(color.r, color.g, color.b);
    }
    envelope.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(balloonColors, 3),
    );
    envelope.computeVertexNormals();
    bb.add(
      envelope,
      mat("#ffffff", { vertexColors: true, roughness: 1 }),
      0,
      0,
      0,
    );
    bb.add("box", brick, 0, -10, 0, 2.1, 1.6, 2.1);
    for (const x of [-0.8, 0.8])
      for (const z of [-0.8, 0.8])
        bb.add("cyl", gold, x, -8.6, z, 0.035, 2.5, 0.035);
    bb.add("ball", window, 0, -7.8, 0, 0.35, 0.6, 0.35);
    bb.finish();
    balloon.position.set(
      (i % 2 ? 1 : -1) * (35 + r() * 80),
      50 + r() * 40,
      80 - i * 47,
    );
    group.add(balloon);
    balloons.push({ group: balloon, y: balloon.position.y, p: r() * 6 });
  }
  const fireworks = createCityFireworks({ ...options, variant });
  group.add(fireworks.group);
  const portal = isRace ? createRacePortal() : null;
  if (portal) group.add(portal.group);
  const allObstacles = [...obstacles, ...carBounds];
  return {
    group,
    colliders: [],
    getObstacles: () => allObstacles,
    groundHeight: () => 0,
    setQuality(quality) {
      wetRoad.setQuality(quality);
      fireworks.setQuality(quality);
    },
    dispose() {
      wetRoad.dispose();
      fireworks.dispose();
      portal?.dispose();
    },
    motionState: () => ({ leadCar: cars[0]?.position.toArray() }),
    update(time, dt, player, motion) {
      const playerZ = Number.isFinite(player?.z) ? player.z : 85;
      const localTime = Math.max(0, time);
      updateWater(time);
      fireworks.update(localTime);
      portal?.update(localTime, player);
      cars.forEach((car, i) => {
        const speed = isRace ? 9.4 + (i % 6) * 1.05 : 7 + (i % 3) * 1.4;
        const phase = (localTime * 0.065 + i * 0.171) % 1;
        const change =
          THREE.MathUtils.smoothstep(phase, 0.12, 0.3) -
          THREE.MathUtils.smoothstep(phase, 0.64, 0.82);
        const lane = (i % 3) - 1,
          nextLane = ((i + 1) % 3) - 1;
        car.position.x = (lane + (nextLane - lane) * change) * 3.4;
        car.position.z =
          128 - ((localTime * speed + i * (isRace ? 23.4 : 67)) % 468);
        car.rotation.y =
          Math.sin(phase * Math.PI * 2) * (nextLane - lane) * 0.025;
        if (motion && isRace && i === 0) {
          const passing = THREE.MathUtils.smoothstep(motion.sourceTime, 150, 157);
          car.position.x = 3.2;
          car.position.z = playerZ - 9 + passing * 18;
          car.rotation.y = 0;
        }
        moveObstacle(
          carBounds[i],
          car.position.x,
          0.9,
          car.position.z,
          1.5,
          0.8,
          2.65,
        );
      });
      balloons.forEach((balloon) => {
        balloon.group.position.y =
          balloon.y + Math.sin(time * 0.28 + balloon.p) * 1.2;
        balloon.group.rotation.z = Math.sin(time * 0.15 + balloon.p) * 0.025;
      });
    },
  };
}

const matLightPool = new THREE.MeshBasicMaterial({
  color: "#d4b579",
  transparent: true,
  opacity: 0.12,
  depthWrite: false,
});

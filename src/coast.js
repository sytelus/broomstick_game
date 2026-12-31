import * as THREE from "three";
import { createFlightWake } from "./flight-wake.js";
import {
  rand,
  obstacleBox,
  orientedObstacle,
  mat,
  batcher,
  surfaceMaterial,
  makeSailboat,
} from "./chapter-utils.js";
import {
  cliffHeight,
  cliffEdge,
  plateauHeight,
  createChalkMaterial,
  createCliff,
  seaStackGeometry,
  createCoastWater,
} from "./coast-surfaces.js";
import {
  createLiner,
  createContainerShip,
  createDistantFreighter,
} from "./coast-vessels.js";

// Landmark coordinates are deliberately stable: campaign.js choreographs a high
// reveal, cliff dive, water skim, liner pass and climb over the cargo lane.
export const COAST_LANDMARKS = Object.freeze({
  liner: { x: 36, z: -88, yaw: -0.1, width: 31, height: 43, length: 120 },
  cargo: { x: 102, z: -222, yaw: 0.62, width: 23, height: 38, length: 125 },
});

function createVillage(group) {
  const b = batcher(group),
    random = rand(615);
  const plaster = ["#c5bcaa", "#b6b6a6", "#c0b0a2", "#d0c7b2", "#b6a797"].map(
    (color) => surfaceMaterial(color, "cottage", [1.5, 2]),
  );
  const roof = surfaceMaterial("#8a6251", "roof", [2, 3]),
    cream = mat("#d3cbbb"),
    shade = mat("#344548"),
    shutter = mat("#51645e"),
    rail = mat("#4b514e");
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.5, 0);
  roofShape.lineTo(0, 0.34);
  roofShape.lineTo(0.5, 0);
  roofShape.closePath();
  const roofGeometry = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1,
    bevelEnabled: false,
  });
  roofGeometry.translate(0, 0, -0.5);
  // Contiguous streets rise inland. The waterfront facade rhythm is shared by
  // whole blocks, with uneven cornices, shutters, inset windows and balconies.
  for (let tier = 0; tier < 3; tier++)
    for (let block = 0; block < 14; block++) {
      const z = -111 - block * 10.3 - tier * 2.5;
      const width = 7.4 + random() * 2.4,
        depth = 8.6 + random() * 1.1;
      const x = cliffEdge(z, cliffHeight(z)) - width / 2 - 1.1 - tier * 10;
      const base = plateauHeight(x, z) - 0.6;
      const floors = 3 + Math.floor(random() * 3),
        height = floors * 2.7;
      const wall = plaster[(block + tier * 2) % plaster.length];
      b.add("box", wall, x, base + height / 2, z, width, height, depth);
      b.add(
        "box",
        cream,
        x,
        base + height - 0.15,
        z,
        width + 0.22,
        0.32,
        depth + 0.28,
      );
      b.add(
        roofGeometry,
        roof,
        x,
        base + height,
        z,
        width + 0.7,
        width * 0.3,
        depth + 0.6,
      );
      b.add(
        "box",
        wall,
        x - width * 0.23,
        base + height + 1.15,
        z - 0.8,
        0.65,
        2.5,
        0.75,
      );
      for (let floor = 0; floor < floors; floor++)
        for (const offset of [-2.5, 0, 2.5]) {
          const y = base + 1.5 + floor * 2.7,
            face = x + width / 2 + 0.045;
          b.add("box", shade, face, y, z + offset, 0.07, 1.55, 1.05);
          b.add(
            "box",
            cream,
            face + 0.06,
            y + 0.8,
            z + offset,
            0.12,
            0.13,
            1.28,
          );
          b.add(
            "box",
            cream,
            face + 0.1,
            y - 0.8,
            z + offset,
            0.24,
            0.13,
            1.32,
          );
          for (const sign of [-1, 1])
            b.add(
              "box",
              shutter,
              face + 0.08,
              y,
              z + offset + sign * 0.72,
              0.09,
              1.55,
              0.34,
            );
          if (floor === 1 || (floor === 3 && block % 2 === 0)) {
            b.add(
              "box",
              cream,
              face + 0.45,
              y - 0.83,
              z + offset,
              0.95,
              0.16,
              1.6,
            );
            b.add(
              "box",
              rail,
              face + 0.91,
              y - 0.38,
              z + offset,
              0.035,
              0.035,
              1.6,
            );
            for (const dz of [-0.7, -0.35, 0, 0.35, 0.7])
              b.add(
                "box",
                rail,
                face + 0.91,
                y - 0.6,
                z + offset + dz,
                0.035,
                0.48,
                0.035,
              );
          }
        }
      for (let floor = 0; floor < floors; floor++)
        for (const dx of [-width * 0.27, width * 0.27]) {
          const y = base + 1.5 + floor * 2.7,
            zFace = z + depth / 2 + 0.045;
          b.add("box", shade, x + dx, y, zFace, 1.1, 1.55, 0.07);
          b.add("box", cream, x + dx, y - 0.82, zFace + 0.05, 1.4, 0.14, 0.25);
        }
    }
  // A modest bell tower anchors the skyline; the source shot is about the coast
  // and vessels, so this stays subordinate to the headland rather than a beacon.
  const x = -91,
    z = -187,
    base = plateauHeight(x, z);
  b.add("box", plaster[0], x, base + 11, z, 5, 22, 5);
  for (const side of [-1, 1])
    b.add("box", shade, x + side * 2.53, base + 18, z, 0.07, 3, 1.7);
  b.add("cone", roof, x, base + 23.9, z, 3.8, 4.2, 3.8, 0, Math.PI / 4);
  b.finish();
}

export function createCoast() {
  const group = new THREE.Group();
  group.name = "Fractured limestone coast, terraced town and shipping channel";
  const obstacles = [],
    chalk = createChalkMaterial();
  const updateWater = createCoastWater(group);
  createCliff(group, chalk);
  createVillage(group);
  // Separate eroded stacks make the dive read as a three-dimensional inlet.
  for (const [x, z, radius, height] of [
    [-57, -75, 5.5, 7],
    [-57, -127, 5.2, 20],
    [-60, -202, 8, 36],
    [-65, -238, 6.3, 24],
  ]) {
    const stack = new THREE.Mesh(
      seaStackGeometry(radius, height, z * 0.17),
      chalk,
    );
    stack.position.set(x, 0, z);
    stack.castShadow = stack.receiveShadow = true;
    group.add(stack);
    obstacles.push(
      obstacleBox(
        `coast-stack-${z}`,
        x,
        height / 2,
        z,
        radius * 2,
        height,
        radius * 2,
        "cliff",
      ),
    );
  }
  for (let z = 160; z > -400; z -= 12) {
    const height = Math.max(cliffHeight(z - 6), cliffHeight(z + 6)) + 4;
    const edge =
      Math.max(
        cliffEdge(z - 6, height),
        cliffEdge(z, height),
        cliffEdge(z + 6, height),
      ) + 1;
    obstacles.push(
      obstacleBox(
        `coastal-cliff-${z}`,
        (edge - 270) / 2,
        height / 2,
        z,
        edge + 270,
        height,
        12,
        "cliff",
      ),
    );
  }
  const boats = [],
    boatMaterials = {
      hull: mat("#344955"),
      white: mat("#e8e7da"),
      wood: surfaceMaterial("#a28b69", "bark", [1, 4]),
      sail: mat("#e8e4d5", { side: THREE.DoubleSide, roughness: 0.9 }),
    };
  for (const [x, z, size, yaw] of [
    [-14, 34, 0.95, 0.5],
    [-33, -39, 1.2, -0.5],
    [-24, -170, 1.05, 0.7],
    [30, -273, 1.4, -0.4],
    [90, -314, 1.2, 0.9],
  ]) {
    const boat = makeSailboat(null, x, z, size, yaw, boatMaterials);
    group.add(boat);
    boats.push(boat);
    obstacles.push(
      orientedObstacle(
        `coast-sailboat-${boats.length}`,
        x,
        size * 2.5,
        z,
        size * 1.2,
        size * 5,
        size * 3.9,
        yaw,
        "boat",
      ),
    );
  }
  const liner = createLiner(),
    cargo = createContainerShip(),
    distant = createDistantFreighter();
  group.add(liner, cargo, distant);
  for (const [name, vessel] of Object.entries(COAST_LANDMARKS))
    obstacles.push(
      orientedObstacle(
        `coast-${name}`,
        vessel.x,
        vessel.height / 2,
        vessel.z,
        vessel.width,
        vessel.height,
        vessel.length,
        vessel.yaw,
        "ship",
      ),
    );
  obstacles.push(
    orientedObstacle(
      "coast-distant-freighter",
      56,
      15,
      -360,
      24,
      30,
      178,
      1.32,
      "ship",
    ),
  );
  const flightWake = createFlightWake(group);
  return {
    group,
    colliders: [],
    obstacles,
    getObstacles: () => obstacles,
    groundHeight(x, z) {
      return x < cliffEdge(z, cliffHeight(z)) ? plateauHeight(x, z) : 0;
    },
    update(time, dt, player, motion) {
      updateWater(time);
      flightWake.update(time, player, motion?.animationSpeed);
      boats.forEach((boat, index) => {
        boat.position.y = 0.6 + Math.sin(time * 0.8 + index) * 0.13;
        boat.rotation.z = Math.sin(time * 0.65 + index) * 0.022;
      });
      liner.position.y = Math.sin(time * 0.25) * 0.06;
      cargo.position.y = Math.sin(time * 0.2 + 2) * 0.055;
    },
  };
}

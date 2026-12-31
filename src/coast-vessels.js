import * as THREE from "three";
import {
  batcher,
  mat,
  beam,
  hullGeometry,
  surfaceMaterial,
} from "./chapter-utils.js";
import { vesselGeometry } from "./coast-surfaces.js";

function roundedDeck(width, length, radius, height) {
  const shape = new THREE.Shape(),
    x = width / 2,
    z = length / 2,
    r = radius;
  shape.moveTo(-x + r, -z);
  shape.lineTo(x - r, -z);
  shape.quadraticCurveTo(x, -z, x, -z + r);
  shape.lineTo(x, z - r);
  shape.quadraticCurveTo(x, z, x - r, z);
  shape.lineTo(-x + r, z);
  shape.quadraticCurveTo(-x, z, -x, z - r);
  shape.lineTo(-x, -z + r);
  shape.quadraticCurveTo(-x, -z, -x + r, -z);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: .035,
    bevelSize: .045,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -height / 2, 0);
  return geometry;
}

function vesselName(text, width, height, color, italic = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 192;
  const context = canvas.getContext("2d");
  context.fillStyle = color;
  context.font = `${italic ? "italic " : ""}bold 118px Georgia`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, 384, 101, 735);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
}

export function createLiner() {
  const group = new THREE.Group();
  group.name = "Ocean liner — round transom and recessed balcony decks";
  const b = batcher(group);
  const white = mat("#e3e3d9", { roughness: 0.53 }),
    shade = mat("#69777a", { roughness: 0.7 });
  const blue = mat("#183648", { roughness: 0.6, metalness: 0.18 }),
    glass = mat("#476374", { roughness: 0.19, metalness: 0.45 });
  const rail = mat("#bbc6c4", { roughness: 0.5, metalness: 0.4 }),
    orange = mat("#bb563d", { roughness: 0.65 });
  const deck = surfaceMaterial("#a89b80", "bark", [6, 22]);
  b.add(vesselGeometry(27, 120, -1, 4.7, 0.83), blue, 0, 0, 0);
  b.add(vesselGeometry(27, 120, 4.7, 11.2, 0.97), white, 0, 0, 0);
  b.add(vesselGeometry(27.15, 120, 4.65, 4.85, 0.99), rail, 0, 0, 0);
  const porthole = new THREE.CircleGeometry(0.27, 12);
  porthole.rotateY(Math.PI / 2);
  // The hull's small portholes and unequal service windows give a readable scale
  // before the fine balcony grid becomes visible on the close starboard pass.
  for (const side of [-1, 1]) {
    for (let z = -34; z < 45; z += 3.3) {
      b.add(
        porthole,
        glass,
        side * 13.53,
        5.5,
        z,
        1,
        1,
        1,
        0,
        side < 0 ? Math.PI : 0,
      );
    }
    for (const y of [6.7, 8.15, 9.6]) {
      for (let z = -32; z < 44; z += 2.15) {
        // Smaller cabin windows and their inset sill give the hull the correct
        // passenger-deck scale at the close fly-by.
        b.add("box", shade, side * 13.555, y, z, .055, .71, .84);
        b.add("box", glass, side * 13.59, y + .035, z, .035, .55, .68);
        b.add("box", rail, side * 13.61, y - .36, z, .09, .035, .86);
      }
      b.add("box", rail, side * 13.565, y - .65, 5.5, .025, .026, 83);
    }
    b.add("box", blue, side * 13.56, 11.05, 1, 0.07, 0.35, 83);
  }
  // Aft transom is broad and round-shouldered, unlike the old two-pointed hull.
  const sternZ = 60.86;
  const sternSlope = -Math.atan(1.8 / 6.5);
  for (let x = -7.6; x <= 7.6; x += 3.8) {
    b.add("box", glass, x, 8.5, sternZ, 2.7, 1.7, 0.08, sternSlope);
    b.add("box", rail, x, 7.55, sternZ + 0.3, 2.8, 0.08, 0.1);
  }
  const sternName = vesselName("Astra", 6.2, 1.45, "#273740", true);
  sternName.position.set(0, 10.42, 60.32);
  sternName.rotation.x = sternSlope;
  group.add(sternName);
  for (const side of [-1, 1]) {
    const sideName = vesselName("Astra", 7.2, 1.5, "#273740", true);
    sideName.position.set(side * 13.56, 9.3, 25);
    sideName.rotation.y = (side * Math.PI) / 2;
    group.add(sideName);
  }
  // Seven repeated balcony decks, with actual recessed rooms, projecting floors
  // and open partitions. Strong horizontal bands survive distant viewpoints.
  for (let level = 0; level < 7; level++) {
    const y = 12.5 + level * 2.9;
    const width = 25.3 - Math.max(0, level - 4) * 1.2;
    const length = 97 - Math.max(0, level - 3) * 5.8;
    const center = -2 - Math.max(0, level - 3) * 1.1;
    b.add(
      roundedDeck(width - 1.25, length - 1.5, 1.8, 2.5),
      shade,
      0,
      y,
      center,
    );
    b.add(
      roundedDeck(width + 0.9, length + 0.8, 2.3, 0.24),
      white,
      0,
      y + 1.37,
      center,
    );
    b.add(
      roundedDeck(width + 0.35, length + 0.4, 2.1, 0.09),
      deck,
      0,
      y - 1.19,
      center,
    );
    for (const side of [-1, 1]) {
      const x = side * (width / 2 - 0.58),
        balcony = side * (width / 2 + 0.24);
      b.add("box", glass, x, y, center, 0.065, 1.72, length - 4.5);
      b.add("box", rail, balcony, y - 0.25, center, 0.065, 0.07, length - 4.3);
      b.add("box", rail, balcony, y + 0.12, center, 0.065, 0.065, length - 4.3);
      b.add("box", white, balcony, y + 0.52, center, 0.09, 0.095, length - 4.2);
      for (
        let z = center - length / 2 + 2.2;
        z < center + length / 2 - 2;
        z += 2.25
      ) {
        b.add("box", white, side * (width / 2 - 0.1), y, z, 1.12, 2.5, 0.1);
        b.add("box", rail, balcony, y - 0.17, z, 0.06, 1.35, 0.06);
      }
    }
    for (const end of [-1, 1]) {
      const z = center + end * (length / 2 - 0.5),
        balconyZ = z + end * 0.85;
      b.add("box", glass, 0, y, z, width - 3.4, 1.7, 0.065);
      for (const dy of [-0.25, 0.12, 0.52])
        b.add(
          "box",
          dy === 0.52 ? white : rail,
          0,
          y + dy,
          balconyZ,
          width - 3.2,
          0.07,
          0.08,
        );
      for (let x = -width / 2 + 2; x < width / 2 - 1.5; x += 2.05)
        b.add("box", white, x, y, z + end * 0.35, 0.1, 2.5, 1.2);
    }
  }
  // Forward bridge overhang with glazed wings, radar terraces and antennae.
  b.add(roundedDeck(31, 9, 1.2, 2.4), white, 0, 31.8, -36);
  b.add("box", glass, 0, 32, -40.54, 27.5, 1.3, 0.08);
  for (let x = -12; x <= 12; x += 2.2)
    b.add("box", white, x, 32, -40.62, 0.15, 1.7, 0.12);
  for (const side of [-1, 1])
    b.add("box", glass, side * 15.54, 32, -36, 0.08, 1.3, 6.7);
  b.add(roundedDeck(19, 54, 2, 1), white, 0, 33.4, -1);
  // An inset pool, timber sun decks and ventilation housings break the empty
  // white roof into recognizable outdoor passenger spaces in the aerial reveal.
  const pool = mat("#396f79", { roughness: 0.24, metalness: 0.2 });
  b.add(roundedDeck(10, 18, 2, 0.16), deck, 0, 34.0, -5);
  b.add(roundedDeck(6.5, 13, 1.7, 0.18), white, 0, 34.12, -5);
  b.add(roundedDeck(5.8, 12, 1.4, 0.1), pool, 0, 34.25, -5);
  for (const side of [-1, 1])
    for (let z = -12; z < 6; z += 3) {
      b.add("box", white, side * 7.4, 34.16, z, 1.3, 0.22, 2.1);
      b.add("box", shade, side * 7.4, 34.36, z - 0.6, 1.2, 0.12, 0.7, 0.3);
    }
  for (const x of [-5.5, 5.5])
    for (const z of [10, 23]) {
      b.add("box", white, x, 34.5, z, 2.2, 1.5, 3);
      for (let slot = -0.75; slot < 0.9; slot += 0.3)
        b.add("box", shade, x + slot, 35.27, z, 0.12, 0.04, 2.4);
    }
  // Sculpted elliptical funnel and capped exhaust ducts, not a square chimney.
  const funnel = new THREE.CylinderGeometry(1, 1, 1, 32);
  b.add(funnel, blue, 0, 37, 17, 3.6, 8.2, 5.2, 0, 0, -0.12);
  b.add(funnel, white, 0, 37.4, 17, 3.67, 2.15, 5.25, 0, 0, -0.12);
  b.add(funnel, blue, 0, 41.15, 17, 3.85, 0.5, 5.45, 0, 0, -0.12);
  for (const x of [-1.3, 1.3]) b.add("cyl", glass, x, 42.1, 17, 0.85, 1.8, 1.2);
  const dome = new THREE.SphereGeometry(1, 16, 12);
  for (const x of [-5, 5]) {
    b.add("cyl", white, x, 35.1, -17, 0.6, 2, 0.6);
    b.add(dome, white, x, 36.5, -17, 1.4, 1.4, 1.4);
  }
  b.add("cyl", white, 0, 38, -25, 0.13, 10, 0.13);
  for (const y of [36.5, 39, 41])
    b.add("box", white, 0, y, -25, 7 - (y - 36.5) * 0.7, 0.15, 0.2);
  for (const side of [-1, 1])
    for (let z = -28; z < 37; z += 9) {
      b.add(hullGeometry(2.2, 7.1, 0.95), orange, side * 14.2, 11.5, z);
      b.add(roundedDeck(1.9, 5.6, 0.7, 0.75), white, side * 14.2, 11.95, z);
      for (const dz of [-1.75, -.9, 0, .9, 1.75]) {
        b.add("box", glass, side * 15.17, 12.02, z + dz, .035, .35, .58);
        b.add("box", rail, side * 15.19, 11.8, z + dz, .06, .045, .7);
      }
      for (const dz of [-2.2, 2.2])
        beam(
          b,
          white,
          [side * 12.6, 14.1, z + dz],
          [side * 14.5, 12.6, z + dz],
          0.16,
        );
    }
  // Promenade rail posts along the long aft quarterdeck.
  for (const side of [-1, 1])
    for (let z = 45; z < 56; z += 1.5) {
      b.add("cyl", rail, side * 12.3, 11.75, z, 0.035, 1, 0.035);
      b.add("box", white, side * 12.3, 12.25, z, 0.07, 0.07, 1.5);
    }
  b.finish();
  // Floors, cabin cores and hull cast real shadows into the balcony recesses.
  // Tiny rail/window batches receive them without recapturing thousands of rods.
  group.traverse(object => {
    if (object.isMesh) object.castShadow = [white, shade, blue].includes(object.material);
  });
  group.position.set(36, 0, -88);
  group.rotation.y = -0.1;
  return group;
}

export function createContainerShip() {
  const group = new THREE.Group();
  group.name = "Container carrier — corrugated cargo, service deck and bridge";
  const b = batcher(group);
  const white = mat("#d8d9cf", { roughness: 0.6 }),
    navy = mat("#203948", { roughness: 0.7, metalness: 0.2 }),
    red = mat("#883c39", { roughness: 0.78 });
  const dark = mat("#26373c", { roughness: 0.4 }),
    rail = mat("#99a7a3", { metalness: 0.4, roughness: 0.6 });
  b.add(vesselGeometry(22, 125, -1, 2.3, 0.85), red, 0, 0, 0);
  b.add(vesselGeometry(22, 125, 2.3, 10.6, 0.95), navy, 0, 0, 0);
  const colors = ["#91584f", "#50636c", "#b2ad8f", "#5d776e", "#8a8780"].map(
    (color) => mat(color, { roughness: 0.79, metalness: 0.18 }),
  );
  for (let row = 0; row < 7; row++)
    for (let col = 0; col < 5; col++)
      for (let level = 0; level < 3 + (row % 3 === 0 ? 1 : 0); level++) {
        const x = (col - 2) * 3.8,
          y = 12.2 + level * 3.25,
          z = -40 + row * 11.6;
        const paint = colors[(row * 3 + col * 2 + level) % colors.length];
        b.add("box", paint, x, y, z, 3.55, 3.1, 11);
        // Corrugation has genuine grazing-angle relief, plus inset doors/end frames.
        for (const side of [-1, 1])
          for (let rib = 0; rib < 14; rib++)
            b.add(
              "box",
              paint,
              x + side * 1.8,
              y,
              z - 5.1 + rib * 0.79,
              0.08,
              2.9,
              0.1,
            );
        for (const end of [-1, 1]) {
          for (const dx of [-1.6, 0, 1.6])
            b.add("box", rail, x + dx, y, z + end * 5.53, 0.045, 2.95, 0.035);
          for (const dy of [-1.45, 1.45])
            b.add("box", paint, x, y + dy, z + end * 5.55, 3.5, 0.09, 0.12);
        }
      }
  for (let level = 0; level < 6; level++) {
    const y = 12 + level * 2.8,
      width = level === 5 ? 23 : 17;
    b.add("box", white, 0, y, 47, width, 2.7, 12);
    b.add("box", navy, 0, y + 1.37, 47, width + 0.5, 0.15, 12.7);
    for (const side of [-1, 1]) {
      b.add(
        "box",
        dark,
        side * (width / 2 + 0.03),
        y + 0.3,
        47,
        0.07,
        1.05,
        10.6,
      );
      b.add(
        "box",
        rail,
        side * (width / 2 + 0.5),
        y + 0.15,
        47,
        0.05,
        0.05,
        12.5,
      );
      for (let z = 42; z < 53; z += 2)
        b.add(
          "box",
          white,
          side * (width / 2 + 0.08),
          y + 0.3,
          z,
          0.12,
          1.2,
          0.15,
        );
    }
    for (const end of [-1, 1]) {
      b.add("box", dark, 0, y + 0.3, 47 + end * 6.04, width - 2, 1.05, 0.08);
      for (let x = -width / 2 + 1; x < width / 2; x += 2)
        b.add("box", white, x, y + 0.3, 47 + end * 6.1, 0.15, 1.2, 0.16);
    }
  }
  b.add("box", red, 0, 30.5, 50, 4.8, 8, 5.5);
  b.add("box", dark, 0, 34.6, 50, 5, 0.3, 5.7);
  b.add("cyl", white, 0, 33, 42, 0.12, 10, 0.12);
  b.add("box", white, 0, 36, 42, 8, 0.12, 0.18);
  for (const side of [-1, 1])
    for (let z = -47; z < 56; z += 2.4) {
      b.add("cyl", rail, side * 10.8, 11.3, z, 0.035, 1.1, 0.035);
      b.add("box", rail, side * 10.8, 11.85, z, 0.06, 0.06, 2.4);
    }
  for (const side of [-1, 1]) {
    const name = vesselName("Singularity", 13, 2.2, "#bfc9c9");
    name.position.set(side * 11.04, 7.9, -25);
    name.rotation.y = (side * Math.PI) / 2;
    group.add(name);
  }
  b.finish();
  group.position.set(102, 0, -222);
  group.rotation.y = 0.62;
  return group;
}

export function createDistantFreighter() {
  const group = new THREE.Group(),
    b = batcher(group),
    red = mat("#7b3939"),
    dark = mat("#27373d"),
    white = mat("#a9b2af");
  b.add(vesselGeometry(24, 178, -1, 5.5, 0.85), red, 0, 0, 0);
  b.add(vesselGeometry(24, 178, 5.5, 10.2, 0.98), dark, 0, 0, 0);
  b.add("box", white, 0, 18, 62, 19, 16, 17);
  for (let y = 13; y < 26; y += 3) b.add("box", dark, 0, y, 70.56, 16, 1, 0.08);
  for (let z = -59; z < 40; z += 25) b.add("box", dark, 0, 11, z, 17, 2, 20);
  b.finish();
  group.position.set(56, 0, -360);
  group.rotation.y = 1.32;
  group.name = "Distant bulk carrier";
  return group;
}

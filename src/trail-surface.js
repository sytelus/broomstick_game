import * as THREE from "three";
import { assetTexture, seededRandom } from "./vegetation.js";

/** A dirt lane with modeled wheel ruts, blended turf and irregular water pockets.
 * Texture detail is measured in metres so widening the trail does not stretch it.
 */
export function createTrailSurface(groundHeight) {
  const group = new THREE.Group();
  group.name = "Rutted earth and wet wheel tracks";
  const material = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: assetTexture("/assets/dirt-color.jpg"),
    normalMap: assetTexture("/assets/dirt-normal.jpg", [1, 1], false),
    roughnessMap: assetTexture("/assets/dirt-roughness.jpg", [1, 1], false),
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.94,
  });
  // Store the auxiliary map on the material so the world resource collector
  // also owns it; onBeforeCompile uniforms alone are not traversable later.
  material.trailGrassMap = assetTexture("/assets/ground-color.jpg");
  material.trailGrassMap.wrapS = material.trailGrassMap.wrapT = THREE.RepeatWrapping;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTrailGrass = { value: material.trailGrassMap };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vTrailPosition;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTrailPosition = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vTrailPosition;\nuniform sampler2D uTrailGrass;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        float laneX = vTrailPosition.x - sin(vTrailPosition.y * .024) * .35;
        float irregular = sin(vTrailPosition.y * 2.7 + laneX * 7.1) * .07
          + sin(vTrailPosition.y * .53 + laneX * 13.) * .1;
        float mineral = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
        vec3 earth = vec3(.105, .076, .045) + mineral * vec3(1.17, 1.03, .78);
        float rut = exp(-pow((abs(laneX) - 1.04) / .28, 2.));
        earth *= 1. - rut * .18;
        float spine = (1. - smoothstep(.16, .42, abs(laneX) + irregular))
          * smoothstep(-.65, .3, sin(vTrailPosition.y * .35));
        float edge = smoothstep(1.63, 2.12, abs(laneX) + irregular);
        vec3 turf = texture2D(uTrailGrass, vTrailPosition * .45).rgb;
        float turfDetail = dot(turf, vec3(.2126, .7152, .0722));
        turf = vec3(.018, .038, .012) + turfDetail * vec3(.5, .65, .3);
        diffuseColor.rgb = mix(earth, turf, max(spine, edge));
      `);
  };
  material.customProgramCacheKey = () => "rutted-turf-trail-v1";
  const geometry = new THREE.PlaneGeometry(4.25, 410, 32, 410);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const uvs = geometry.attributes.uv;
  for (let index = 0; index < positions.count; index++) {
    const z = positions.getZ(index) - 50;
    const localX = positions.getX(index);
    const variation = 1 + Math.sin(z * .11) * .055 + Math.cos(z * .71) * .025;
    const x = localX * variation + Math.sin(z * .024) * .35;
    const rut = Math.exp(-Math.pow((Math.abs(localX) - 1.04) / .3, 2)) * .045;
    const relief = Math.sin(z * 3.7 + x * 4.3) * Math.cos(z * 1.8 - x * 7) * .008;
    positions.setXYZ(index, x, groundHeight(x, z) + .026 - rut + relief, z);
    uvs.setXY(index, x * .38, z * .288);
  }
  geometry.computeVertexNormals();
  const trail = new THREE.Mesh(geometry, material);
  trail.receiveShadow = true;
  group.add(trail);

  const water = new THREE.MeshPhysicalMaterial({
    color: "#667778", roughness: .12, metalness: 0,
    clearcoat: 1, clearcoatRoughness: .07,
    transparent: true, opacity: .62, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1,
  });
  const random = seededRandom(680317);
  // The opening contains a longer right-hand puddle, with shorter interruptions
  // along both ruts. Irregular boundaries avoid repeated circular decals.
  const pockets = [{ z: 82.5, side: 1, length: 1.1, width: .27 }];
  for (let index = 0; index < 37; index++) pockets.push({
    z: -240 + random() * 375, side: index % 2 ? 1 : -1,
    length: .5 + random() * 1.8, width: .16 + random() * .14,
  });
  for (const { z, side, length, width } of pockets) {
    const shape = new THREE.Shape();
    for (let point = 0; point <= 24; point++) {
      const angle = point / 24 * Math.PI * 2;
      const boundary = .86 + Math.sin(angle * 5 + z) * .1 + Math.cos(angle * 3) * .06;
      const x = Math.cos(angle) * width * boundary;
      const y = Math.sin(angle) * length * boundary;
      if (point === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    const puddleGeometry = new THREE.ShapeGeometry(shape, 1);
    puddleGeometry.rotateX(-Math.PI / 2);
    const puddle = new THREE.Mesh(puddleGeometry, water);
    const x = side * 1.04 + Math.sin(z * .024) * .35;
    puddle.position.set(x, groundHeight(x, z) - .008, z);
    puddle.receiveShadow = true;
    group.add(puddle);
  }
  return group;
}

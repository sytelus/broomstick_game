import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const SPECIES = {
  maple: { directory: "sugar-maple", height: 17.571 },
  beech: { directory: "european-beech", height: 25.006 },
  chestnut: { directory: "horse-chestnut", height: 18.313 },
};
const bytes = new Map();
let loader;

/** Call once after the WebGLRenderer exists, before constructing model scenery. */
export function configureModelAssets(renderer) {
  if (loader) return;
  const textures = new KTX2Loader()
    .setTranscoderPath("/codecs/basis/")
    .setWorkerLimit(2)
    .detectSupport(renderer);
  loader = new GLTFLoader()
    .setKTX2Loader(textures)
    .setMeshoptDecoder(MeshoptDecoder);
}

async function loadModel(species, level) {
  if (!loader) throw new Error("Configure model assets before creating tree scenery.");
  const url = `/models/${SPECIES[species].directory}/lod${level}.glb`;
  if (!bytes.has(url)) {
    const request = new THREE.FileLoader().setResponseType("arraybuffer").loadAsync(url);
    bytes.set(url, request);
    request.catch(() => bytes.delete(url));
  }
  // Cache compressed bytes only. Every world owns the GPU resources created by
  // parsing its own buffer; evicting one chapter cannot invalidate another.
  const buffer = await bytes.get(url);
  return loader.parseAsync(buffer.slice(0), "/models/");
}

function texturesOf(material) {
  return Object.values(material).filter((value) => value?.isTexture);
}

function worldGeometry(object) {
  const geometry = object.geometry.clone();
  // Mesh quantization stores integer coordinates plus a node scale. Baking the
  // node matrix directly into an integer attribute would round every vertex.
  for (const name of ["position", "normal", "tangent"]) {
    const attribute = geometry.getAttribute(name);
    if (!attribute) continue;
    const values = new Float32Array(attribute.count * attribute.itemSize);
    for (let index = 0; index < attribute.count; index++)
      for (let component = 0; component < attribute.itemSize; component++)
        values[index * attribute.itemSize + component] = attribute.getComponent(index, component);
    geometry.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize));
  }
  return geometry.applyMatrix4(object.matrixWorld);
}

function disposeParsedScenes(scenes, retainedMaterials = new Set()) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  const retainedTextures = new Set([...retainedMaterials].flatMap(texturesOf));
  for (const scene of scenes) scene.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of [object.material].flat().filter(Boolean)) {
      if (retainedMaterials.has(material)) continue;
      materials.add(material);
      for (const texture of texturesOf(material))
        if (!retainedTextures.has(texture)) textures.add(texture);
    }
  });
  for (const collection of [geometries, materials, textures])
    for (const resource of collection) resource.dispose();
}

/** The model's authored branch weights also drive its depth and shadow passes. */
function addTreeWind(material, time, leafCanopy = false) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTreeTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 _wind;
        uniform float uTreeTime;
      `)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float worldPhase = instanceMatrix[3].x * .031 + instanceMatrix[3].z * .047;
        float branchPhase = _wind.g * 6.283185 + worldPhase;
        float sway = _wind.r * .15 * sin(uTreeTime * 1.15 + branchPhase);
        float flutter = _wind.b * .022 * sin(uTreeTime * 8.1 + branchPhase * 5.);
        transformed.x += sway + flutter;
        transformed.z += sway * .55 - flutter;
      `);
    if (leafCanopy) {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>
          attribute vec3 _canopyNormal;
          varying vec3 vTreeCanopyNormal;
        `)
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
          vTreeCanopyNormal = normalize(normalMatrix * mat3(instanceMatrix) * _canopyNormal);
        `);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec3 vTreeCanopyNormal;
        `)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          // Leaf sprays scatter light as a crown, not as opaque flat shelves.
          normal = normalize(mix(normal, normalize(vTreeCanopyNormal), .8));
        `);
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
        #include <map_fragment>
        // The atlas contains dark, saturated leaf color. Compress its
        // baked contrast and retain pigment variation before scene lighting;
        // otherwise that darkness is multiplied by vertex AO and canopy shade.
        float leafAlbedoLuminance = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
        vec3 balancedLeaf = mix(diffuseColor.rgb,
          leafAlbedoLuminance * vec3(.78, 1.04, .72), .38);
        diffuseColor.rgb = balancedLeaf * pow(max(leafAlbedoLuminance, .008), -.2);
      `);
      const directCall = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
      const wrappedLights = THREE.ShaderChunk.lights_fragment_begin.replaceAll(directCall, `${directCall}
        // directLight already contains the light's shadow visibility. This
        // small two-sided term preserves dapple and does not emit in darkness.
        reflectedLight.directDiffuse += directLight.color * material.diffuseColor * RECIPROCAL_PI
          * .22 * (1. - abs(dot(geometryNormal, directLight.direction)));
      `);
      shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", wrappedLights);
      shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_end>", `
        #include <lights_fragment_end>
        #if defined( RE_IndirectDiffuse )
          // A canopy receives diffuse sky light repeatedly between thin leaves.
          // Use the actual hemisphere / probe / environment irradiance, so this
          // contribution disappears with the lighting instead of glowing.
          float leafLuminance = dot(material.diffuseColor, vec3(.2126, .7152, .0722));
          vec3 scatteredLeaf = sqrt(max(leafLuminance, 0.)) * vec3(.28, .48, .56);
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * 1.65
            + irradiance * scatteredLeaf * (RECIPROCAL_PI * .45);
        #endif
      `);
    }
  };
  material.customProgramCacheKey = () => `authored-tree-wind-v4-${leafCanopy}`;
}

/** Adapt the authored leaf sprays without changing branches, UVs or density. */
function prepareLeafCanopy(geometry, material) {
  const positions = geometry.attributes.position;
  const wind = geometry.attributes._wind;
  if (wind) {
    // The author's blue wind weight separates a leaf's root (.35) and tip (1).
    // A small static curl breaks aligned card edges while keeping every root
    // on its twig. Baking it here makes display, depth and shadow silhouettes
    // identical, and keeps all LODs on the same deterministic deformation.
    for (let index = 0; index < positions.count; index++) {
      const x = positions.getX(index), y = positions.getY(index), z = positions.getZ(index);
      const tip = THREE.MathUtils.clamp((wind.getZ(index) - .35) / .65, 0, 1);
      const phase = x * 2.7 + z * 2.1 + wind.getY(index) * 17;
      const curl = .19 * (Math.sin(phase) * .65 + Math.cos(phase * .63) * .35);
      positions.setY(index, y + tip * tip * curl);
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  geometry.computeBoundingBox();
  const center = geometry.boundingBox.getCenter(new THREE.Vector3());
  const radius = geometry.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const normals = new Float32Array(positions.count * 3);
  const direction = new THREE.Vector3();
  for (let index = 0; index < positions.count; index++) {
    direction.fromBufferAttribute(positions, index).sub(center).divide(radius);
    direction.y = Math.max(0.12, direction.y * 0.65 + 0.2);
    direction.normalize().toArray(normals, index * 3);
  }
  geometry.setAttribute("_canopyNormal", new THREE.BufferAttribute(normals, 3));
  const colors = geometry.attributes.color;
  if (colors) {
    const values = new Float32Array(colors.count * colors.itemSize);
    for (let index = 0; index < colors.count; index++)
      for (let component = 0; component < colors.itemSize; component++)
        values[index * colors.itemSize + component] = component < 3
          ? 0.3 + colors.getComponent(index, component) * 0.7
          : colors.getComponent(index, component);
    geometry.setAttribute("color", new THREE.BufferAttribute(values, colors.itemSize));
  }
  material.normalScale?.multiplyScalar(.35);
  material.roughness = Math.max(0.78, material.roughness);
  // The source's 0.5 threshold loses fine leaves once their alpha mips shrink.
  // Use the same threshold in the visible and depth materials to retain crowns.
  material.alphaTest = 0.35;
}

function shadowMaterial(source, kind, time, hasWind) {
  const parameters = {
    map: source.map,
    alphaMap: source.alphaMap,
    alphaTest: source.alphaTest,
    side: THREE.DoubleSide,
  };
  const material = kind === "depth"
    ? new THREE.MeshDepthMaterial({ ...parameters, depthPacking: THREE.RGBADepthPacking })
    : new THREE.MeshDistanceMaterial(parameters);
  if (hasWind) addTreeWind(material, time);
  return material;
}

/**
 * Real, locally hosted tree models, instanced in 90 m longitudinal cells.
 * Positions are {x,z,height,species?,rotation?}; roots follow groundHeight.
 *
 * ready resolves after all meshopt decoding, KTX2 transcoding and attachment.
 * dispose cancels pending attachment and releases custom shadow materials.
 * The enclosing world's normal disposeWorld traversal owns attached meshes,
 * geometries, display materials and textures, including hidden LOD levels.
 */
export function createModelTreeField({
  positions,
  groundHeight,
  colliders = [],
  quality = "high",
}) {
  const group = new THREE.Group();
  group.name = "Authored maple, beech and chestnut woodland";
  group.userData.dynamic = true;
  const time = { value: 0 };
  const shadowMaterials = new Set();
  const cells = new Map();
  const transform = new THREE.Object3D();
  let disposed = false, attached = false, lastSelection = -Infinity;
  let currentQuality = quality;
  let playerPosition = { x: 0, y: 5, z: 85 };

  for (const [index, entry] of positions.entries()) {
    const species = entry.species || (index % 3 === 0 ? "beech" : "maple");
    const height = entry.height || SPECIES[species].height;
    const tree = {
      ...entry, species, height,
      y: groundHeight(entry.x, entry.z),
      scale: height / SPECIES[species].height,
      rotation: entry.rotation ?? index * 2.399,
    };
    const key = `${species}:${Math.floor(tree.z / 90)}`;
    if (!cells.has(key)) cells.set(key, { species, trees: [], levels: [] });
    cells.get(key).trees.push(tree);
    if (Math.abs(tree.x) < 120) colliders.push({
      x: tree.x, y: tree.y + height * 0.25, z: tree.z,
      radius: height * (species === "chestnut" ? 0.032 : 0.025),
    });
  }

  function selectLevels(force = false) {
    if (!attached || disposed) return;
    if (!force && time.value - lastSelection < 0.25) return;
    lastSelection = time.value;
    const near = currentQuality === "low" ? 0 : currentQuality === "balanced" ? 38 : 58;
    const middle = currentQuality === "low" ? 65 : 145;
    for (const cell of cells.values()) {
      const counts = [0, 0, 0];
      for (const tree of cell.trees) {
        const distance = Math.hypot(tree.x - playerPosition.x, tree.z - playerPosition.z);
        const level = distance < near ? 0 : distance < middle ? 1 : 2;
        const index = counts[level]++;
        transform.position.set(tree.x, tree.y, tree.z);
        transform.rotation.set(0, tree.rotation, 0);
        transform.scale.setScalar(tree.scale);
        transform.updateMatrix();
        for (const mesh of cell.levels[level]) mesh.setMatrixAt(index, transform.matrix);
      }
      for (let level = 0; level < 3; level++) for (const mesh of cell.levels[level]) {
        mesh.count = counts[level];
        mesh.visible = counts[level] > 0;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.castShadow = currentQuality !== "low" && level < 2;
        if (mesh.count) {
          mesh.computeBoundingBox();
          mesh.computeBoundingSphere();
          mesh.boundingSphere.radius += 0.5;
        }
      }
    }
  }

  const speciesUsed = [...new Set([...cells.values()].map((cell) => cell.species))];
  const requests = speciesUsed.flatMap((species) => [0, 1, 2].map((level) => ({ species, level })));
  const ready = (async () => {
    const results = await Promise.allSettled(requests.map(({ species, level }) => loadModel(species, level)));
    const scenes = results.filter((result) => result.status === "fulfilled").map((result) => result.value.scene);
    if (disposed) {
      disposeParsedScenes(scenes);
      return;
    }
    const failed = results.find((result) => result.status === "rejected");
    if (failed) {
      disposeParsedScenes(scenes);
      throw failed.reason;
    }
    const templates = new Map(), retainedMaterials = new Set();
    for (let index = 0; index < requests.length; index++) {
      const { species, level } = requests[index];
      const scene = results[index].value.scene;
      scene.updateMatrixWorld(true);
      const parts = [];
      scene.traverse((object) => {
        if (!object.isMesh || object.name.includes("autumn")) return;
        const geometry = worldGeometry(object);
        const material = object.material;
        // The GLBs use masked individual leaves, never sorted transparency.
        material.transparent = false;
        material.alphaToCoverage = material.alphaTest > 0;
        material.shadowSide = THREE.DoubleSide;
        material.envMapIntensity = 0.65;
        const hasWind = !!geometry.attributes._wind;
        const leafCanopy = material.name.includes("leaves");
        if (leafCanopy) prepareLeafCanopy(geometry, material);
        if (hasWind) addTreeWind(material, time, leafCanopy);
        retainedMaterials.add(material);
        const depth = shadowMaterial(material, "depth", time, hasWind);
        const distance = shadowMaterial(material, "distance", time, hasWind);
        shadowMaterials.add(depth);
        shadowMaterials.add(distance);
        parts.push({ geometry, material, depth, distance });
      });
      templates.set(`${species}:${level}`, parts);
    }
    for (const [key, cell] of cells) for (let level = 0; level < 3; level++) {
      cell.levels[level] = templates.get(`${cell.species}:${level}`).map((part) => {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, cell.trees.length);
        mesh.name = `${key} model LOD${level}`;
        mesh.count = 0;
        mesh.visible = false;
        mesh.receiveShadow = true;
        mesh.customDepthMaterial = part.depth;
        mesh.customDistanceMaterial = part.distance;
        group.add(mesh);
        return mesh;
      });
    }
    disposeParsedScenes(scenes, retainedMaterials);
    attached = true;
    selectLevels(true);
  })();

  return {
    group,
    ready,
    update(elapsed, _dt, player) {
      time.value = elapsed;
      if (player && Number.isFinite(player.z)) playerPosition = player;
      selectLevels();
    },
    setQuality(nextQuality) {
      currentQuality = nextQuality;
      selectLevels(true);
    },
    dispose() {
      disposed = true;
      for (const material of shadowMaterials) material.dispose();
      shadowMaterials.clear();
    },
  };
}

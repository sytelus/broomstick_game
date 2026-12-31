import * as THREE from "three";
import { rand } from "./chapter-utils.js";

/** Shared albedo/emission atlases keep a constant physical window pitch on
 * differently sized instances. Dark rooms retain glass, blinds and mullions. */
export function createCityFacades() {
  const textures = [];
  const palettes = [
    ["#273139", "#677077", "#b7cddd"],
    ["#33343c", "#555866", "#e9d2a5"],
    ["#51504e", "#777369", "#e5c998"],
    ["#343c43", "#65727a", "#b7d1d8"],
    ["#6b6254", "#a6977e", "#f2ce92"],
    ["#343238", "#777075", "#ecd8b0"],
  ];
  const materials = palettes.map(([wall, trim, tint], variant) => {
    const random = rand(821 + variant * 59);
    const albedo = document.createElement("canvas");
    const emission = document.createElement("canvas");
    albedo.width = emission.width = 512;
    albedo.height = emission.height = 1024;
    const c = albedo.getContext("2d"),
      e = emission.getContext("2d");
    c.fillStyle = wall;
    c.fillRect(0, 0, 512, 1024);
    e.fillStyle = "#000000";
    e.fillRect(0, 0, 512, 1024);
    for (let floor = 0; floor < 32; floor++) {
      const officeFloor = random() > 0.84;
      for (let column = 0; column < 16; column++) {
        const x = column * 32,
          y = floor * 32;
        const lit = random() > (officeFloor ? 0.2 : 0.59);
        const w = variant === 0 || variant === 3 ? 26 : 18;
        const h = variant === 0 ? 22 : 21;
        const wx = x + (32 - w) / 2,
          wy = y + 4;
        c.fillStyle = trim;
        c.fillRect(wx - 1, wy - 1, w + 2, h + 3);
        c.fillStyle = lit
          ? tint
          : ["#17212b", "#202b38", "#303b47"][Math.floor(random() * 3)];
        c.fillRect(wx, wy, w, h);
        if (lit) {
          e.globalAlpha = 0.35 + random() * 0.65;
          e.fillStyle = random() > 0.8 ? "#c5d9ed" : tint;
          e.fillRect(wx, wy, w, h);
          e.globalAlpha = 0.75;
          e.fillStyle = "#222831";
          if (random() > 0.45) e.fillRect(wx, wy, w, 2 + random() * 9);
          if (random() > 0.68) e.fillRect(wx + w * 0.2, wy + 12, 3, 8);
        }
        c.fillStyle = "rgba(6,12,20,.48)";
        c.fillRect(wx + w * 0.48, wy, 1, h);
        c.fillRect(wx, wy + h * 0.56, w, 1);
        e.globalAlpha = 1;
        e.fillStyle = "#000000";
        e.fillRect(wx + w * 0.48, wy, 1, h);
        e.fillRect(wx, wy + h * 0.56, w, 1);
        c.fillStyle = trim;
        c.fillRect(wx - 2, wy + h + 1, w + 4, 2);
      }
      c.fillStyle = "rgba(0,0,0,.2)";
      c.fillRect(0, floor * 32 + 30, 512, 2);
    }
    const map = new THREE.CanvasTexture(albedo);
    const emissiveMap = new THREE.CanvasTexture(emission);
    for (const texture of [map, emissiveMap]) {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8;
      textures.push(texture);
    }
    const material = new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: "#ffffff",
      emissiveIntensity: 1.25,
      roughness: 0.68,
      metalness: variant === 0 || variant === 3 ? 0.25 : 0.04,
    });
    material.name = `Harbor facade atlas ${variant}`;
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <common>",
        "#include <common>\nvarying float vFacadeWall;",
      );
      shader.vertexShader = shader.vertexShader.replace(
        "#include <uv_vertex>",
        `
        #include <uv_vertex>
        vec3 buildingSize = vec3(1.); vec2 buildingOffset = vec2(0.);
        #ifdef USE_INSTANCING
          buildingSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          buildingOffset = floor(instanceMatrix[3].xz * vec2(.19,.13)) / 16.;
        #endif
        float wallWidth = abs(normal.x) > .5 ? buildingSize.z : buildingSize.x;
        vec2 facadeUv = uv * vec2(wallWidth / 38.4, buildingSize.y / 96.) + buildingOffset;
        vMapUv = facadeUv; vEmissiveMapUv = facadeUv;
        vFacadeWall = 1. - abs(normal.y);
      `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <common>",
        "#include <common>\nvarying float vFacadeWall;",
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        "#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(.045,.055,.065), diffuseColor.rgb, vFacadeWall);",
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vFacadeWall;",
      );
    };
    material.customProgramCacheKey = () => "harbor-physical-window-pitch-v1";
    return material;
  });
  return {
    materials,
    dispose() {
      textures.forEach((t) => t.dispose());
    },
  };
}

import * as THREE from "three";
import { rand } from "./chapter-utils.js";

const COLUMNS = 16;
const FLOORS = 32;
const CELL = 64;
const WINDOW_PITCH = 2.4;
export const CITY_FLOOR_HEIGHT = 3.1;

/** Local, deterministic facade atlases. Each room has its own light level,
 * curtains, furniture and wall finish; the shader projects through the glazing
 * into a shallow box so interiors move behind stationary window frames. */
export function createCityFacades() {
  const textures = [];
  const palettes = [
    ["#526775", "#697b85", "#c3d5dd"],
    ["#68666a", "#9b9897", "#e5caa4"],
    ["#8b8376", "#a9a297", "#e9cca0"],
    ["#536b73", "#7e9396", "#bcd5cf"],
    ["#998c77", "#bbad95", "#e7c397"],
    ["#696974", "#9697a2", "#ded1b7"],
  ];
  const materials = palettes.map(([wall, trim, tint], variant) => {
    const random = rand(821 + variant * 59);
    const curtainWall = variant === 0 || variant === 3;
    const canvases = Array.from({ length: 3 }, () => {
      const canvas = document.createElement("canvas");
      canvas.width = COLUMNS * CELL;
      canvas.height = FLOORS * CELL;
      return canvas;
    });
    const [c, e, r] = canvases.map((canvas) => canvas.getContext("2d"));
    c.fillStyle = wall;
    c.fillRect(0, 0, canvases[0].width, canvases[0].height);
    e.fillStyle = "#000000";
    e.fillRect(0, 0, canvases[0].width, canvases[0].height);
    r.fillStyle = curtainWall ? "#777777" : "#d3d3d3";
    r.fillRect(0, 0, canvases[0].width, canvases[0].height);
    const windowWidth = curtainWall ? 55 : 42;
    const windowHeight = curtainWall ? 46 : 43;
    const inset = (CELL - windowWidth) / 2;
    for (let floor = 0; floor < FLOORS; floor++) {
      const officeFloor = random() > 0.78;
      for (let column = 0; column < COLUMNS; column++) {
        const x = column * CELL, y = floor * CELL;
        const wx = x + inset, wy = y + 7;
        const occupied = random() > (officeFloor ? 0.24 : 0.55);
        // A few dim apartments, some warmly occupied rooms, occasional offices.
        // No white rectangles: ceiling, back wall and furniture have separate values.
        const strength = occupied ? 0.19 + Math.pow(random(), 1.6) * 0.7 : 0.012 + random() * 0.027;
        const light = random() > 0.78 ? "#c1d5e5" : tint;
        c.fillStyle = trim;
        c.fillRect(wx - 2, wy - 2, windowWidth + 4, windowHeight + 4);
        c.fillStyle = "#192b3b";
        c.fillRect(wx, wy, windowWidth, windowHeight);
        const room = c.createLinearGradient(0, wy, 0, wy + windowHeight);
        room.addColorStop(0, occupied ? "#657277" : "#293e4c");
        room.addColorStop(0.18, occupied ? "#9b9685" : "#3d535f");
        room.addColorStop(0.7, occupied ? "#706b62" : "#243a48");
        room.addColorStop(1, "#213442");
        c.fillStyle = room;
        c.fillRect(wx + 1, wy + 1, windowWidth - 2, windowHeight - 2);
        const glow = e.createLinearGradient(0, wy, 0, wy + windowHeight);
        glow.addColorStop(0, "#101821");
        glow.addColorStop(0.14, light);
        glow.addColorStop(0.7, light);
        glow.addColorStop(1, "#263137");
        e.globalAlpha = strength;
        e.fillStyle = glow;
        e.fillRect(wx + 1, wy + 1, windowWidth - 2, windowHeight - 2);
        e.globalAlpha = 1;
        // Interior bulkheads, partition doors, sofas and task lamps. All shapes
        // remain behind the front mullions during the view-dependent projection.
        const doorX = wx + 5 + random() * (windowWidth - 17);
        for (const ctx of [c, e]) {
          ctx.fillStyle = ctx === c ? "#35414a" : "rgba(1,4,8,.46)";
          ctx.fillRect(doorX, wy + 13, 8, windowHeight - 16);
          ctx.fillRect(wx + 3, wy + windowHeight - 12, windowWidth * (0.34 + random() * 0.38), 8);
          ctx.fillStyle = ctx === c ? "#545858" : "rgba(2,5,8,.3)";
          ctx.fillRect(wx + 1, wy + windowHeight * 0.72, windowWidth - 2, 2);
        }
        if (occupied && random() > 0.5) {
          e.globalAlpha = strength * 0.85;
          e.fillStyle = "#fff1cf";
          e.fillRect(wx + windowWidth * 0.66, wy + 20, 4, 2);
          e.globalAlpha = 1;
        }
        // Uneven curtains and half lowered blinds distinguish neighboring rooms.
        const curtain = random();
        if (curtain > 0.5) {
          const curtainWidth = curtain > 0.88 ? windowWidth - 3 : 4 + random() * 13;
          for (const ctx of [c, e]) {
            ctx.fillStyle = ctx === c ? "rgba(164,158,141,.48)" : "rgba(4,8,13,.30)";
            ctx.fillRect(wx + 1, wy + 1, curtainWidth, windowHeight - 2);
            for (let fold = 3; fold < curtainWidth; fold += 4) {
              ctx.fillStyle = "rgba(7,14,21,.22)";
              ctx.fillRect(wx + fold, wy + 1, 1, windowHeight - 2);
            }
          }
        }
        if (random() > 0.68) {
          const blind = 3 + random() * 15;
          c.fillStyle = "#6c777b";
          c.fillRect(wx, wy, windowWidth, blind);
          e.fillStyle = "rgba(0,3,8,.65)";
          e.fillRect(wx, wy, windowWidth, blind);
          c.fillStyle = "rgba(9,19,28,.5)";
          for (let slat = 2; slat < blind; slat += 3) c.fillRect(wx, wy + slat, windowWidth, 1);
        }
        r.fillStyle = "#454545";
        r.fillRect(wx, wy, windowWidth, windowHeight);
        // Fixed metallic frames and a recessed sill stay on the front surface.
        c.fillStyle = "rgba(8,18,26,.85)";
        c.fillRect(wx - 1, wy - 1, windowWidth + 2, 2);
        c.fillRect(wx - 1, wy, 2, windowHeight);
        c.fillRect(wx, wy + windowHeight, windowWidth, 3);
        c.fillStyle = trim;
        c.fillRect(wx - 3, wy + windowHeight + 3, windowWidth + 6, 2);
        c.fillStyle = "rgba(11,21,29,.76)";
        c.fillRect(wx + windowWidth * 0.5 - 1, wy, 2, windowHeight);
        e.fillStyle = "#000000";
        e.fillRect(wx + windowWidth * 0.5 - 1, wy, 2, windowHeight);
        if (curtainWall) {
          c.fillRect(wx, wy + windowHeight * 0.67, windowWidth, 1);
          e.fillRect(wx, wy + windowHeight * 0.67, windowWidth, 1);
        }
      }
      c.fillStyle = "rgba(13,28,39,.42)";
      c.fillRect(0, floor * CELL + 62, canvases[0].width, 2);
      c.fillStyle = "rgba(201,205,202,.15)";
      c.fillRect(0, floor * CELL + 60, canvases[0].width, 1);
    }
    // Fine stone/glass weathering is a material-scale signal, not new geometry.
    for (let grain = 0; grain < 26000; grain++) {
      c.fillStyle = random() > 0.5 ? "rgba(219,223,213,.035)" : "rgba(3,16,27,.045)";
      c.fillRect(random() * canvases[0].width, random() * canvases[0].height, 1 + random() * 3, 1 + random() * 7);
    }
    // Roughness is identical per room: keep one 64px tile instead of retaining
    // six unnecessary 2048px roughness atlases in GPU memory.
    const roughnessTile = document.createElement("canvas");
    roughnessTile.width = roughnessTile.height = CELL;
    roughnessTile.getContext("2d").drawImage(canvases[2], 0, 0, CELL, CELL, 0, 0, CELL, CELL);
    canvases[2] = roughnessTile;
    const [map, emissiveMap, roughnessMap] = canvases.map((canvas, index) => {
      const texture = new THREE.CanvasTexture(canvas);
      if (index < 2) texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8;
      textures.push(texture);
      return texture;
    });
    const material = new THREE.MeshStandardMaterial({
      map, emissiveMap, roughnessMap, emissive: "#ffffff",
      emissiveIntensity: 1.85, roughness: 1,
      metalness: curtainWall ? 0.42 : 0.12,
    });
    material.name = `Recessed harbor interiors ${variant}`;
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
        varying float vFacadeWall;
        varying vec3 vRoomView;`);
      shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>", `
        #include <uv_vertex>
        vec3 buildingSize = vec3(1.); vec2 buildingOffset = vec2(0.);
        mat4 buildingMatrix = modelViewMatrix;
        #ifdef USE_INSTANCING
          buildingSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          buildingOffset = floor(instanceMatrix[3].xz * vec2(.19,.13)) / vec2(16.,32.);
          buildingMatrix = modelViewMatrix * instanceMatrix;
        #endif
        float wallWidth = abs(normal.x) > .5 ? buildingSize.z : buildingSize.x;
        vec2 facadeUv = uv * vec2(wallWidth / ${(COLUMNS * WINDOW_PITCH).toFixed(1)}, buildingSize.y / ${(FLOORS * CITY_FLOOR_HEIGHT).toFixed(1)}) + buildingOffset;
        vMapUv = facadeUv; vEmissiveMapUv = facadeUv; vRoughnessMapUv = facadeUv * vec2(16.,32.);
        vFacadeWall = 1. - abs(normal.y);
        vec3 wallTangent = normalize(cross(vec3(0.,1.,0.), normal) + vec3(0.,.0001,0.));
        vec3 roomEye = -(buildingMatrix * vec4(position,1.)).xyz;
        vRoomView = vec3(dot(roomEye,normalize(mat3(buildingMatrix)*wallTangent)),
          dot(roomEye,normalize(mat3(buildingMatrix)*vec3(0.,1.,0.))),
          dot(roomEye,normalize(mat3(buildingMatrix)*normal)));`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
        varying float vFacadeWall;
        varying vec3 vRoomView;`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
        vec2 facadeGrid = vec2(16.,32.);
        vec2 cell = fract(vMapUv * facadeGrid);
        vec2 windowLow = vec2(${(inset / CELL).toFixed(6)},${(1 - (7 + windowHeight) / CELL).toFixed(6)});
        vec2 windowSize = vec2(${(windowWidth / CELL).toFixed(6)},${(windowHeight / CELL).toFixed(6)});
        vec2 room = (cell - windowLow) / windowSize;
        float inRoom = step(.025,room.x)*step(.025,room.y)*step(room.x,.975)*step(room.y,.975)*vFacadeWall;
        float mullion = 1. - smoothstep(.014,.027,abs(room.x-.5));
        ${curtainWall ? "mullion = max(mullion, 1. - smoothstep(.008,.019,abs(room.y-.33)));" : ""}
        inRoom *= 1.-mullion;
        vec3 ray = normalize(vec3(-vRoomView.xy, -max(abs(vRoomView.z),.001)));
        ray.z *= 1.8;
        vec3 origin = vec3(room*2.-1.,1.);
        vec3 reciprocal = 1./(ray + vec3(.00001));
        vec3 distanceToWall = abs(reciprocal) - origin*reciprocal;
        float distanceToRoom = min(min(distanceToWall.x,distanceToWall.y),distanceToWall.z);
        vec3 hit = origin + ray * distanceToRoom;
        vec2 interior = clamp(hit.xy*.5+.5,vec2(.035),vec2(.965));
        vec2 roomSample = (floor(vMapUv * facadeGrid) + windowLow + interior * windowSize) / facadeGrid;
        float sideWall = smoothstep(.97,.999,max(abs(hit.x),abs(hit.y)));
        vec4 frontFacade = texture2D(map,vMapUv);
        vec4 backRoom = texture2D(map,roomSample);
        // Glazing retains blue reflected sky at grazing angles. Interior walls
        // darken toward the reveals while the frame remains sharply stationary.
        float grazing = pow(1.-abs(normalize(vRoomView).z),3.);
        backRoom.rgb = mix(backRoom.rgb * mix(1.,.55,sideWall),vec3(.13,.2,.28),.13+grazing*.38);
        diffuseColor *= mix(frontFacade,backRoom,inRoom);
        diffuseColor.rgb = mix(vec3(.12,.15,.18),diffuseColor.rgb,vFacadeWall);
      `);
      shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `
        vec3 interiorLight = texture2D(emissiveMap,roomSample).rgb;
        vec3 facadeLight = texture2D(emissiveMap,vEmissiveMapUv).rgb;
        totalEmissiveRadiance *= mix(facadeLight,interiorLight*mix(1.,.68,sideWall),inRoom) * vFacadeWall;
        totalEmissiveRadiance *= 1. - grazing * .45;
      `);
    };
    material.customProgramCacheKey = () => `harbor-recessed-room-v3-${variant}`;
    return material;
  });
  return { materials, dispose() { textures.forEach((texture) => texture.dispose()); } };
}

import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { surfaceMaterial, rand } from "./chapter-utils.js";
import { assetTexture } from "./vegetation.js";

// The shoreline is shared by render geometry, foam and collision. Its broad
// capes stay left of the flight corridor; only small ledges project beyond it.
export function cliffHeight(z) {
  const lowerHeadland = 1 / (1 + Math.exp((z + 105) * 0.075));
  return (
    48 + Math.sin(z * 0.021) * 10 + Math.sin(z * 0.063) * 3 - lowerHeadland * 16
  );
}
export function cliffEdge(z, y = 0) {
  const cape =
    -68 +
    Math.sin(z * 0.028) * 7 +
    Math.cos(z * 0.075) * 2 +
    17 * Math.exp(-Math.pow((z + 28) / 36, 2));
  // Unequal vertical fracture fans replace the old repeated 11.4 m columns.
  // Small undercut strata remain subordinate to the tall chalk escarpment.
  const phase = z * .093 + Math.sin(z * .031) * 1.7 + Math.sin(y * .021) * .22;
  const buttress = Math.pow(Math.abs(Math.sin(phase)), .7) * 2.15
    + Math.sin(z * .041 + y * .009) * .6;
  const bedding = y * .48 + Math.sin(z * .057) * .9;
  const ledge = Math.pow(Math.max(0, Math.sin(bedding)), 12) * .22;
  const joint = Math.exp(-Math.pow(Math.sin(phase + .17) * 9, 2)) * 1.05;
  return Math.min(-48.5, cape + buttress + ledge - joint
    + Math.sin(z * .53 + y * .11) * .16);
}
export function plateauHeight(x, z) {
  const rim = cliffHeight(z),
    inland = Math.max(0, cliffEdge(z, rim) - x);
  return (
    rim +
    Math.sin(inland * 0.027) * 5 +
    Math.sin(z * 0.08 + inland * 0.04) * Math.min(1, inland * 0.03) * 1.3
  );
}

const ROCK_NOISE = /* glsl */ `
float rockHash(vec3 p) { return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
float rockNoise(vec3 p) {
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(rockHash(i),rockHash(i+vec3(1,0,0)),f.x),mix(rockHash(i+vec3(0,1,0)),rockHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(rockHash(i+vec3(0,0,1)),rockHash(i+vec3(1,0,1)),f.x),mix(rockHash(i+vec3(0,1,1)),rockHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`;

export function createChalkMaterial() {
  // Real CC0 cliff scan; every channel shares an isotropic world projection.
  // The old grass scan was stretched ~5:1 by the cliff's normalized UV grid.
  const material = surfaceMaterial("#fffdfa", "coast-rock", [1, 1], {
    roughness: 0.96,
    roughnessMap: assetTexture(
      "/assets/coast-rock-roughness.jpg",
      [1, 1],
      false,
    ),
    flatShading: false,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  material.normalScale.set(0.48, 0.48);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying vec3 vRockWorld;\n${shader.vertexShader}`
      .replace(
        "#include <uv_vertex>",
        /* glsl */ `
        #include <uv_vertex>
        vec3 rockMappingPosition = (modelMatrix * vec4(position, 1.)).xyz;
        vec2 rockUv = rockMappingPosition.zy / 5.2;
        vMapUv = rockUv;
        vNormalMapUv = rockUv;
        vRoughnessMapUv = rockUv;
      `,
      )
      .replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvRockWorld = (modelMatrix * vec4(transformed, 1.)).xyz;",
      );
    shader.fragmentShader =
      `varying vec3 vRockWorld;\n${ROCK_NOISE}\n${shader.fragmentShader}`.replace(
        "#include <map_fragment>",
        /* glsl */ `
        #include <map_fragment>
        // Preserve the scan's cracks and mineral color; only broad weathering
        // and a dark wet foot are added to integrate it with the modeled coast.
        float stoneLuma = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(stoneLuma) * vec3(1.02,1.04,1.06), .68);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.60,.61,.60), .16);
        float exposurePatch = rockNoise(vRockWorld * .035);
        vec3 mineralTint = mix(vec3(.86,.90,.95), vec3(1.04,1.01,.96), exposurePatch);
        float wetFoot = mix(.48,1.,smoothstep(.2,6.5,vRockWorld.y));
        diffuseColor.rgb *= mineralTint * wetFoot;
      `,
      );
  };
  material.customProgramCacheKey = () => "coast-chalk-fractures-world5m-v7";
  return material;
}

export function createCliff(group, material) {
  // Dense *displaced* geology: discontinuous bed lips, vertical joints and broad
  // buttresses change silhouettes and shading instead of merely painting lines.
  const geometry = new THREE.PlaneGeometry(1, 1, 300, 170),
    colors = [];
  const position = geometry.attributes.position,
    uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const z = 170 - uv.getX(i) * 570;
    const y = -4 + uv.getY(i) * (cliffHeight(z) + 4);
    position.setXYZ(i, cliffEdge(z, y), y, z);
    const shade = 0.96 + Math.sin(z * 0.19 + y * 0.04) * 0.035;
    colors.push(shade, shade, shade);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const creased = toCreasedNormals(geometry, Math.PI * 0.42);
  geometry.dispose();
  const face = new THREE.Mesh(creased, material);
  face.name = "Fractured limestone headland";
  face.castShadow = face.receiveShadow = true;
  group.add(face);
  const top = new THREE.PlaneGeometry(190, 570, 44, 200);
  top.rotateX(-Math.PI / 2);
  for (let i = 0; i < top.attributes.position.count; i++) {
    const inland = 95 - top.attributes.position.getX(i),
      z = top.attributes.position.getZ(i) - 115;
    const x = cliffEdge(z, cliffHeight(z)) - inland;
    top.attributes.position.setXYZ(i, x, plateauHeight(x, z), z);
  }
  top.computeVertexNormals();
  const turf = surfaceMaterial("#afbb92", "ground", [24, 50], {
    roughness: 0.98,
  });
  const upper = new THREE.Mesh(top, turf);
  upper.receiveShadow = true;
  group.add(upper);
}

/** A closed, tapering rock stack with fractured ring contours, not scaled spheres. */
export function seaStackGeometry(radius, height, seed = 0) {
  const points = [],
    colors = [],
    indices = [],
    segments = 22,
    rings = 30;
  for (let row = 0; row <= rings; row++) {
    const y = -1.5 + (row / rings) * (height + 1.5);
    const taper = 0.72 + 0.28 * Math.sin(Math.PI * (row / rings) * 0.75);
    for (let col = 0; col < segments; col++) {
      const angle = (col / segments) * Math.PI * 2;
      const radial =
        radius *
        taper *
        (1 +
          Math.sin(angle * 5 + seed) * 0.1 +
          Math.sin(angle * 9 + row * 0.24 + seed) * 0.045);
      const ledge = Math.sin(Math.floor(y / 5.5) * 2.7 + seed) * 0.38;
      points.push(
        Math.cos(angle) * (radial + ledge),
        y + Math.sin(angle * 3 + seed) * Math.pow(row / rings, 6) * 1.4,
        Math.sin(angle) * (radial + ledge),
      );
      colors.push(0.9, 0.9, 0.9);
      if (row < rings) {
        const a = row * segments + col,
          b = row * segments + ((col + 1) % segments),
          c = a + segments,
          d = b + segments;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const top = points.length / 3;
  points.push(0, height, 0);
  colors.push(0.8, 0.8, 0.8);
  for (let col = 0; col < segments; col++)
    indices.push(
      top,
      rings * segments + ((col + 1) % segments),
      rings * segments + col,
    );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(points, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  // The photograph supplies microrelief; the geology shader uses world position.
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(
      points.flatMap((_, i) =>
        i % 3 === 0 ? [points[i + 2] / 9, points[i + 1] / 9] : [],
      ),
      2,
    ),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Asymmetric ship plan: full round transom aft and a raked, fine bow forward. */
export function vesselGeometry(beam, length, bottom, top, lowerScale = 0.84) {
  const vertices = [],
    indices = [],
    uv = [],
    sections = 80;
  function halfWidth(z) {
    const t = (z + length / 2) / length;
    if (t < 0.21) return beam * 0.5 * Math.pow(Math.max(0.005, t / 0.21), 0.62);
    if (t > 0.9)
      return (
        beam * 0.5 * Math.sqrt(Math.max(0.2, 1 - Math.pow((t - 0.9) / 0.14, 2)))
      );
    return beam * 0.5;
  }
  for (let ring = 0; ring < 2; ring++) {
    const height = ring ? top : bottom;
    for (let side = 0; side < 2; side++)
      for (let i = 0; i <= sections; i++) {
        const z =
          side === 0
            ? -length / 2 + (i / sections) * length
            : length / 2 - (i / sections) * length;
        const x =
          (side === 0 ? 1 : -1) * halfWidth(z) * (ring ? 1 : lowerScale);
        vertices.push(x, height, z + (ring ? 0 : length * 0.015));
        uv.push((i + side * sections) / (sections * 2), ring);
      }
  }
  const n = (sections + 1) * 2;
  for (let i = 0; i < n; i++) {
    let j = (i + 1) % n;
    indices.push(i, n + i, j, j, n + i, n + j);
  }
  const topCenter = vertices.length / 3;
  vertices.push(0, top, 0);
  uv.push(0.5, 0.5);
  for (let i = 0; i < n; i++) indices.push(topCenter, n + ((i + 1) % n), n + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Unlike the older shared water field, the wave directions span the full
// compass. A second rotated octave breaks long parallel highlight bands.
function createCoastNormals() {
  const size = 512,
    random = rand(7611),
    waves = [];
  for (let i = 0; i < 48; i++) {
    const frequency = 2 + Math.floor(random() * 24),
      angle = random() * Math.PI * 2;
    const kx = Math.round(Math.cos(angle) * frequency),
      kz = Math.round(Math.sin(angle) * frequency);
    waves.push({
      kx,
      kz,
      amplitude: 1 / Math.pow(frequency, 1.35),
      phase: random() * Math.PI * 2,
    });
  }
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let dx = 0,
        dz = 0,
        height = 0;
      for (const wave of waves) {
        const phase =
          ((wave.kx * x + wave.kz * y) / size) * Math.PI * 2 + wave.phase;
        const slope = Math.cos(phase) * wave.amplitude;
        dx += slope * wave.kx;
        dz += slope * wave.kz;
        height += Math.sin(phase) * wave.amplitude;
      }
      const normal = new THREE.Vector3(-dx * 0.19, 1, -dz * 0.19).normalize(),
        offset = (y * size + x) * 4;
      pixels[offset] = Math.round((normal.x * 0.5 + 0.5) * 255);
      pixels[offset + 1] = Math.round((normal.z * 0.5 + 0.5) * 255);
      pixels[offset + 2] = Math.round(
        THREE.MathUtils.clamp(0.5 + height * 0.55, 0, 1) * 255,
      );
      pixels[offset + 3] = 255;
    }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function createShorelineField() {
  // Sample the same geometry function instead of maintaining a second, drifting
  // GLSL coast equation. Nearest-filtered float data works without float-linear
  // extensions; 0.56 m alongshore samples are finer than the 0.9 m foam band.
  const width = 1024, values = new Float32Array(width);
  for (let i = 0; i < width; i++) values[i] = cliffEdge(170 - i / (width - 1) * 570, 0);
  const texture = new THREE.DataTexture(values, width, 1, THREE.RedFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createCoastWater(group) {
  const uniforms = {
    uSeaTime: { value: 0 },
    uSeaField: { value: createCoastNormals() },
    uShoreline: { value: createShorelineField() },
  };
  // The water shares the coast's HDR, direct sun and fog. Fine world-space
  // waves break reflections instead of painting unrelated broad white stripes.
  const material = new THREE.MeshStandardMaterial({
    color: "#125375", roughness: .24, metalness: .42, envMapIntensity: 1.15,
  });
  material.name = "Spectral coastal water with scene illumination";
  material.userData.ownedTextures = [uniforms.uSeaField.value, uniforms.uShoreline.value];
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform float uSeaTime; varying vec3 vSeaWorld;
${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       vec2 p = (modelMatrix * vec4(position,1.)).xz;
       transformed.y += sin(p.x*.13+p.y*.09+uSeaTime*.8)*.14
                      + sin(p.x*-.17+p.y*.19-uSeaTime*1.1)*.055;
       vSeaWorld = (modelMatrix * vec4(transformed,1.)).xyz;`,
    );
    shader.fragmentShader = `
      uniform float uSeaTime; uniform sampler2D uSeaField; uniform sampler2D uShoreline;
      varying vec3 vSeaWorld;
      mat2 seaTurn(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
      float seaNoise(vec2 p){return texture2D(uSeaField,p).b;}
      // Foam has its own non-periodic field. Reusing the repeating wave-height
      // tile produced visible checkerboard islands along the otherwise calm shore.
      float seaHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float seaValueNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(seaHash(i),seaHash(i+vec2(1,0)),f.x),
          mix(seaHash(i+vec2(0,1)),seaHash(i+vec2(1,1)),f.x),f.y);
      }
      float seaFoamNoise(vec2 p){
        return seaValueNoise(p)*.55+seaValueNoise(seaTurn(.73)*p*2.13+7.7)*.3
          +seaValueNoise(seaTurn(-.91)*p*4.37+17.2)*.15;
      }
      float vesselFoam(vec2 p,vec2 center,float yaw,float beam,float length){
        vec2 q=seaTurn(-yaw)*(p-center);float side=abs(q.x)-beam*.5;
        float noise=seaFoamNoise(q*.75+vec2(uSeaTime*.07,-uSeaTime*.14));
        float belt=exp(-pow((side-.65-noise*.55)/.7,2.))
          *smoothstep(-length*.55,-length*.43,q.y)*(1.-smoothstep(length*.48,length*.62,q.y));
        float aft=smoothstep(length*.38,length*.52,q.y)*(1.-smoothstep(length*.58,length*1.6,q.y));
        float spread=beam*.2+max(0.,q.y-length*.5)*.17;
        float churn=exp(-pow(q.x/max(1.,spread),2.))*aft;
        return (belt*.9+churn*.65)*smoothstep(.36,.75,noise*.7+seaFoamNoise(q*1.9-uSeaTime*.18)*.5);
      }
    ${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", `
      #include <normal_fragment_maps>
      vec2 p=vSeaWorld.xz;
      vec2 wind=vec2(uSeaTime*.006,-uSeaTime*.01);
      vec3 a=texture2D(uSeaField,p*.016+wind).rgb;
      vec3 b=texture2D(uSeaField,seaTurn(.71)*p*.071-wind*.74).rgb;
      vec3 c=texture2D(uSeaField,seaTurn(-.93)*p*.29+wind*1.7).rgb;
      float seaDistance=length(cameraPosition-vSeaWorld);
      float fine=1.-smoothstep(35.,180.,seaDistance);
      vec2 slope=(a.rg-.5)*.46+seaTurn(-.71)*(b.rg-.5)*.29
                +seaTurn(.93)*(c.rg-.5)*.13*fine;
      normal=normalize(mat3(viewMatrix)*normalize(vec3(slope.x,1.,slope.y)));
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <roughnessmap_fragment>", `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.20,.36,smoothstep(30.,260.,length(cameraPosition-vSeaWorld)));
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `
      #include <color_fragment>
      vec2 fp=vSeaWorld.xz;
      float nearCoast=texture2D(uShoreline,vec2(clamp((170.-fp.y)/570.,0.,1.),.5)).r;
      float shore=exp(-max(0.,fp.x-nearCoast)/17.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.14,.18),shore*.45);
      float foamNoise=seaFoamNoise(fp*.8+vec2(uSeaTime*.07,-uSeaTime*.12));
      float shoreline=exp(-pow((fp.x-nearCoast-1.6)/.9,2.))*smoothstep(.31,.65,foamNoise)
        *smoothstep(-400.,-395.,fp.y)*(1.-smoothstep(165.,170.,fp.y));
      float wake=vesselFoam(fp,vec2(36.,-88.),-.10,27.,120.)
                +vesselFoam(fp,vec2(102.,-222.),.62,22.,125.);
      float crest=smoothstep(.78,.96,seaFoamNoise(fp*.27-uSeaTime*.03))
                 *smoothstep(.61,.85,foamNoise)*.16;
      float foam=clamp(shoreline*.8+wake+crest,0.,.9);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.80,.81),foam);
    `);
  };
  material.customProgramCacheKey = () => "coastal-water-physical-spectrum-v3";
  const geometry = new THREE.PlaneGeometry(1800, 2100, 180, 210);
  geometry.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(geometry, material);
  water.receiveShadow = true;
  water.position.set(0, 0, -180);
  water.name = "Fine wave coastal sea with vessel foam";
  group.add(water);
  return time => { uniforms.uSeaTime.value = time; };
}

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
  // Broad angular buttresses have tall planar faces. Bed joints vary in height
  // along the shore, avoiding the continuous rounded "brick wall" silhouette.
  const column = z / 11.4 + Math.sin(y * 0.035 + z * 0.017) * 0.12;
  const along = ((column % 1) + 1) % 1;
  const buttress = (1 - Math.abs(along * 2 - 1)) * 3.7;
  const bedding =
    y / (6.7 + Math.sin(z * 0.071) * 1.2) + Math.sin(z * 0.039) * 0.23;
  const bed = ((bedding % 1) + 1) % 1;
  const ledge = bed < 0.13 ? 0.55 * (1 - bed / 0.13) : 0;
  const undercut =
    Math.sin(Math.floor(bedding) * 2.31 + Math.floor(z / 17) * 0.7) * 0.46;
  const joint = Math.exp(-Math.pow((along - 0.035) * 20, 2)) * 1.5;
  return Math.min(
    -48.5,
    cape +
      buttress +
      ledge +
      undercut -
      joint +
      Math.sin(z * 1.7 + y * 1.9) * 0.1,
  );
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
  const material = surfaceMaterial("#e8e7e2", "coast-rock", [1, 1], {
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
  material.normalScale.set(0.82, 0.82);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying vec3 vRockWorld;\n${shader.vertexShader}`
      .replace(
        "#include <uv_vertex>",
        /* glsl */ `
        #include <uv_vertex>
        vec3 rockMappingPosition = (modelMatrix * vec4(position, 1.)).xyz;
        vec2 rockUv = rockMappingPosition.zy / 8.;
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
        float exposurePatch = rockNoise(vRockWorld * .035);
        vec3 mineralTint = mix(vec3(.86,.90,.95), vec3(1.04,1.01,.96), exposurePatch);
        float wetFoot = mix(.48,1.,smoothstep(.2,6.5,vRockWorld.y));
        diffuseColor.rgb *= mineralTint * wetFoot;
      `,
      );
  };
  material.customProgramCacheKey = () => "coast-marble-cliff-scan-world8m-v6";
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
    const shade = 0.86 + Math.sin(z * 0.63 + Math.floor(y / 3.4) * 0.8) * 0.06;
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
  const size = 256,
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

export function createCoastWater(group) {
  const uniforms = {
    time: { value: 0 },
    normalField: { value: createCoastNormals() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
    uniform float time;varying vec3 vWorld;
    void main(){vec3 p=position;p.y+=sin(p.x*.045+p.z*.028+time*.7)*.17+sin(p.z*.082-p.x*.031-time*.9)*.065;vWorld=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}
  `,
    fragmentShader: /* glsl */ `
    uniform float time;uniform sampler2D normalField;varying vec3 vWorld;
    float n(vec2 p){return texture2D(normalField,p).b;}
    mat2 turn(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
    float shipWake(vec2 p,vec2 center,float yaw,float beam,float length){
      vec2 q=turn(-yaw)*(p-center);float side=abs(q.x)-beam*.5;
      float noise=n(q*.047+vec2(time*.009,-time*.014));
      float belt=exp(-pow((side-1.8-noise*2.)/2.3,2.))*smoothstep(-length*.55,-length*.43,q.y)*(1.-smoothstep(length*.48,length*.68,q.y));
      float aft=smoothstep(length*.38,length*.52,q.y)*(1.-smoothstep(length*.58,length*1.7,q.y));
      float spread=beam*.28+(q.y-length*.5)*.09;
      float churn=exp(-pow(q.x/max(1.,spread),2.))*aft;
      return (belt*.9+churn*.27)*smoothstep(.48,.70,noise*.6+n(q*.19+time*.018)*.5);
    }
    void main(){
      vec2 p=vWorld.xz,wind=vec2(time*.0017,-time*.0027);
      vec3 a=texture2D(normalField,p*.0043+wind).rgb;
      vec2 warped=p+(a.rg-.5)*8.;
      vec3 b=texture2D(normalField,turn(.61)*warped*.013-wind*.7).rgb;
      vec3 c=texture2D(normalField,turn(-.92)*warped*.047+wind*1.3).rgb;
      float distanceToEye=length(cameraPosition-vWorld);
      float detail=1.-smoothstep(70.,250.,distanceToEye)*.78;
      vec2 slope=(a.rg-.5)*.85+turn(-.61)*(b.rg-.5)*.50+turn(.92)*(c.rg-.5)*.25*detail;
      vec3 normal=normalize(vec3(slope.x,1.,slope.y));
      vec3 eye=normalize(cameraPosition-vWorld),reflected=reflect(-eye,normal);
      float grazing=1.-max(0.,dot(normal,eye));
      float fresnel=.035+.64*pow(grazing,4.5);
      float clouds=smoothstep(.40,.61,n(reflected.xz*.19+vec2(.15,.39))+n(reflected.xz*.49)*.23);
      vec3 sky=mix(vec3(.10,.205,.29),vec3(.44,.51,.54),clouds);
      float coast=min(-51.6,-68.+sin(p.y*.028)*7.+cos(p.y*.075)*2.+17.*exp(-pow((p.y+28.)/36.,2.)));
      float nearshore=exp(-max(0.,p.x-coast)/49.);
      vec3 base=mix(vec3(.006,.061,.108),vec3(.009,.136,.17),nearshore*.6);
      vec3 color=mix(base*(.91+a.b*.14),sky,fresnel);
      vec3 sun=normalize(vec3(-.45,.7,-.35));
      float glint=pow(max(0.,dot(reflect(-sun,normal),eye)),150.);
      color+=vec3(.90,.89,.73)*glint*.28;
      float coastFoam=exp(-pow((p.x-coast-3.1)/2.7,2.))*smoothstep(.40,.70,b.b*.65+c.b*.5);
      float wake=shipWake(p,vec2(36.,-88.),-.10,27.,120.)+shipWake(p,vec2(102.,-222.),.62,22.,125.);
      float whitecap=smoothstep(.86,.95,c.b)*smoothstep(.68,.80,b.b)*detail*.018;
      color=mix(color,vec3(.77,.86,.83),clamp(wake+coastFoam*.8+whitecap,0.,.9));
      color=mix(color,vec3(.22,.37,.44),smoothstep(400.,1200.,distanceToEye)*.5);
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
  });
  const geometry = new THREE.PlaneGeometry(1800, 2100, 180, 210);
  geometry.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(geometry, material);
  water.position.set(0, 0, -180);
  water.name = "Long-wave turquoise sea with vessel foam";
  group.add(water);
  return (time) => {
    uniforms.time.value = time;
  };
}

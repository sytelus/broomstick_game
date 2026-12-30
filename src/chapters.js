import * as THREE from 'three';

// All scenery is generated here. Repeated architecture, foliage and details share
// instanced draw calls, so each chapter can afford a dense, continuous horizon.
const V = new THREE.Vector3();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const M = new THREE.Matrix4();
const S = new THREE.Vector3();
const geos = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(1, 10, 7),
  ico: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 1, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  taper: new THREE.CylinderGeometry(.65, 1, 1, 9),
  wheel: new THREE.CylinderGeometry(1, 1, 1, 16),
};
function rand(seed) {
  let n = seed;
  return () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; };
}
function mat(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: .85, ...options });
}
function batcher(group) {
  const batches = new Map();
  function add(geo, material, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const geometry = typeof geo === 'string' ? geos[geo] : geo;
    const key = `${geometry.uuid}/${material.uuid}`;
    if (!batches.has(key)) batches.set(key, { geometry, material, transforms: [] });
    M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
    batches.get(key).transforms.push(M.clone());
  }
  return {
    add,
    finish() {
      for (const { geometry, material, transforms } of batches.values()) {
        const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
        transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
      batches.clear();
    },
  };
}
function terrain(group, base, color, seed, amplitude = 7, clearLane = false) {
  const r = rand(seed);
  const geo = new THREE.PlaneGeometry(420, 550, 70, 90);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const c = new THREE.Color(color);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i) - 60;
    const lane = clearLane ? Math.min(1, Math.abs(x) / 25) : 1;
    const h = base + lane * amplitude * (.5 * Math.sin(x * .035 + Math.cos(z * .025)) + .3 * Math.cos(z * .052) + .2 * Math.sin(x * .12 + z * .03));
    pos.setXYZ(i, x, h, z);
    const shade = .78 + r() * .26;
    colors.push(c.r * shade, c.g * shade, c.b * shade);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat(0xffffff, { vertexColors: true }));
  mesh.receiveShadow = true;
  group.add(mesh);
}
function conifer(b, x, y, z, size, trunk, leaf, r) {
  b.add('taper', trunk, x, y + size * .28, z, size * .045, size * .56, size * .045);
  for (let k = 0; k < 3; k++) {
    b.add('cone', leaf, x, y + size * (.44 + k * .2), z,
      size * (.26 - .055 * k), size * .48, size * (.26 - .055 * k), 0, r() * 6, 0);
  }
}
function sea(group, y, dark = false, width = 650, length = 750) {
  const geometry = new THREE.PlaneGeometry(width, length, 60, 80);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      deep: { value: new THREE.Color(dark ? '#142744' : '#208d98') },
      shallow: { value: new THREE.Color(dark ? '#486b8a' : '#7ad9ca') },
    },
    vertexShader: `varying vec3 world; uniform float uTime;
      void main(){ vec3 p=position; p.y+=sin(p.x*.085+uTime*.7)*.16+sin(p.z*.11+uTime*.8)*.12;
      world=(modelMatrix*vec4(p,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(world,1.); }`,
    fragmentShader: `varying vec3 world; uniform float uTime; uniform vec3 deep; uniform vec3 shallow;
      void main(){ float wave=sin(world.z*.65+sin(world.x*.13+uTime*.4)*2.+uTime)*.5+.5;
      float fine=sin(world.z*2.5+sin(world.x*.8)*4.+uTime*1.5)*.5+.5;
      float spark=pow(max(0.,wave),18.)*pow(max(0.,fine),5.);
      vec3 c=mix(deep,shallow,.14+wave*.18+spark*.45);
      float haze=smoothstep(170.,430.,distance(cameraPosition,world));
      c=mix(c,shallow,haze*.65); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, y, -65);
  group.add(mesh);
  return t => { material.uniforms.uTime.value = t; };
}
function bridgeArchGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-10, 0); shape.lineTo(-7.3, 0); shape.lineTo(-7.3, 23);
  shape.absarc(0, 23, 7.3, Math.PI, 0, true);
  shape.lineTo(7.3, 0); shape.lineTo(10, 0); shape.lineTo(10, 36); shape.lineTo(-10, 36); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.3, bevelEnabled: false, curveSegments: 14 });
  geo.translate(0, 0, -.65);
  return geo;
}
function railway() {
  const group = new THREE.Group(); group.name = 'Railway over the valley';
  const b = batcher(group), r = rand(101);
  const stone = mat('#b0a28b'), lightStone = mat('#cbbca1'), darkStone = mat('#786f60');
  const pine = mat('#3c665b'), fir = mat('#477568'), bark = mat('#655c45');
  const steel = mat('#454744', { metalness: .45 }), sleeper = mat('#64564b');
  terrain(group, -24, '#63816c', 14, 14);
  const archGeo = bridgeArchGeometry();
  for (let i = 0; i < 20; i++) {
    const z = 140 - i * 20;
    for (const x of [3.1, 12.9]) b.add(archGeo, stone, x, -16, z, 1, 1, 1, 0, Math.PI / 2);
    b.add('box', darkStone, 8, 17.5, z, 10.8, 2, 20);
    b.add('box', lightStone, 8, 19, z, 12, 1, 20);
    for (const x of [2.7, 13.3]) {
      b.add('box', lightStone, x, 20, z, .65, 1.8, 20);
      b.add('box', darkStone, x, 20.95, z, .85, .18, 20);
    }
    // Courses and keystones catch the light along both elevations.
    for (const x of [2.4, 13.6]) {
      b.add('box', lightStone, x, 18.1, z, .15, .3, 20);
      b.add('box', darkStone, x, 13, z, .15, .22, 20);
      b.add('box', lightStone, x, 11.2, z, .2, 2, .9);
    }
  }
  for (let z = -250; z < 150; z += 1.4) b.add('box', sleeper, 8, 19.62, z, 4.5, .22, .35);
  for (const x of [6.6, 9.4]) b.add('box', steel, x, 19.85, -50, .14, .2, 400);
  for (let i = 0; i < 500; i++) {
    const x = (r() - .5) * 340, z = r() * 520 - 300;
    conifer(b, x, -24 + Math.sin(x * .035) * 4, z, 8 + r() * 15, bark, i % 3 ? pine : fir, r);
  }
  // Hills enclosing the bridge, and the pale ribbon of river below.
  const hill = mat('#6d8473'), distant = mat('#7d9888');
  for (let i = 0; i < 18; i++) {
    const x = (i % 2 ? 1 : -1) * (100 + r() * 65);
    b.add('ball', i % 2 ? hill : distant, x, -20, 110 - i * 27, 40 + r() * 25, 22 + r() * 25, 45);
  }
  b.add('box', mat('#6aaba6', { roughness: .25 }), -14, -26, -70, 12, .2, 450, 0, -.08);
  b.finish();

  const train = new THREE.Group(); group.add(train); const t = batcher(train);
  const black = mat('#252b29'), blackGloss = mat('#303834', { metalness: .5, roughness: .42 });
  const green = mat('#315c50'), red = mat('#8e3e37'), brass = mat('#d4aa59', { metalness: .4 });
  const ivory = mat('#e0cda4'), glass = mat('#a7c8bf', { roughness: .2 });
  t.add('box', red, 0, .8, 0, 3.8, .55, 12);
  t.add('cyl', blackGloss, 0, 2, -2, 1.5, 7, 1.5, Math.PI / 2);
  t.add('cyl', black, 0, 2, -5.6, 1.55, .4, 1.55, Math.PI / 2);
  t.add('cyl', brass, 0, 2, -5.84, .5, .15, .5, Math.PI / 2);
  t.add('cyl', black, 0, 4, -4.3, .48, 2.4, .48);
  t.add('cyl', black, 0, 5.12, -4.3, .7, .3, .7);
  t.add('ball', brass, 0, 3.4, -.2, .5, .6, .5);
  t.add('box', green, 0, 2.5, 3.1, 3.8, 3.5, 3.8);
  t.add('box', black, 0, 4.35, 3.1, 4.4, .35, 4.4);
  for (const x of [-1.93, 1.93]) {
    t.add('box', glass, x, 3.2, 2.6, .05, 1.3, 1.9);
    t.add('box', brass, x, 1.7, 3, .06, .13, 3.7);
  }
  for (const z of [-3.7, -1, 1.7, 4]) for (const x of [-1.75, 1.75]) {
    t.add('wheel', black, x, .6, z, 1, .35, 1, 0, 0, Math.PI / 2);
    t.add('wheel', red, x * 1.13, .6, z, .7, .08, .7, 0, 0, Math.PI / 2);
    t.add('wheel', brass, x * 1.18, .6, z, .15, .1, .15, 0, 0, Math.PI / 2);
  }
  for (const x of [-2.1, 2.1]) t.add('box', steel, x, .5, -.9, .12, .16, 5.7);
  for (let car = 0; car < 4; car++) {
    const z = 11 + car * 10;
    t.add('box', black, 0, .7, z, 3.7, .5, 9.3);
    t.add('box', red, 0, 2.5, z, 3.5, 3.2, 8.8);
    t.add('box', ivory, 0, 3, z, 3.6, 1.5, 8.9);
    t.add('box', blackGloss, 0, 4.3, z, 3.9, .5, 9.3);
    for (let w = -3; w <= 3; w += 1.5) for (const x of [-1.82, 1.82]) {
      t.add('box', glass, x, 3, z + w, .06, 1.05, .98);
      t.add('box', red, x * 1.01, 1.85, z + w, .05, .08, 1);
    }
    for (const oz of [-2.8, 2.8]) for (const x of [-1.7, 1.7]) t.add('wheel', black, x, .5, z + oz, .7, .35, .7, 0, 0, Math.PI / 2);
  }
  t.finish(); train.position.set(8, 20.5, 43);
  const smoke = new THREE.InstancedMesh(geos.ball, mat('#e6e1ce', { transparent: true, opacity: .6, depthWrite: false }), 18);
  group.add(smoke);
  return { group, colliders: [], update(time) {
    train.position.z = 43 - (time * 3.1 % 360);
    for (let i = 0; i < 18; i++) {
      const age = (time * .8 + i / 18 * 6) % 6;
      const size = .8 + age * .65;
      M.compose(V.set(8 + Math.sin(age) * age * .2, 26 + age * 2.1, train.position.z - 4.3 + age * 4), Q.identity(), S.set(size, size * .8, size));
      smoke.setMatrixAt(i, M);
    }
    smoke.instanceMatrix.needsUpdate = true;
    smoke.computeBoundingSphere();
  } };
}

function forest() {
  const group = new THREE.Group(); group.name = 'The enchanted forest';
  const b = batcher(group), r = rand(207);
  const trunk = mat('#3b6263'), darkTrunk = mat('#294e54'), moss = mat('#53877a');
  const foliage = mat('#366f6d'), brightLeaves = mat('#4b8d79');
  const pink = mat('#e78dd0', { emissive: '#9d3b88', emissiveIntensity: .65 });
  const blue = mat('#77d2da', { emissive: '#279aac', emissiveIntensity: .5 });
  terrain(group, -.7, '#426e68', 43, 3, true);
  for (let i = 0; i < 170; i++) {
    const side = i % 2 ? 1 : -1, x = side * (13 + r() * 135), z = 140 - r() * 460;
    const height = 27 + r() * 29, radius = 1.5 + r() * 2.9;
    b.add('taper', i % 4 ? trunk : darkTrunk, x, height * .5 - 1, z, radius, height, radius, .02 * (r() - .5), 0, .06 * (r() - .5));
    b.add('taper', moss, x, 2, z, radius * 1.3, 4, radius * 1.3);
    for (let j = 0; j < 5; j++) {
      const a = j * Math.PI * .4 + r();
      b.add('taper', trunk, x + Math.cos(a) * radius * 1.1, .8, z + Math.sin(a) * radius * 1.1, radius * .45, 8, radius * .45, Math.sin(a) * .85, 0, Math.cos(a) * .85);
      b.add('taper', darkTrunk, x + Math.cos(a) * 4, height * .77, z + Math.sin(a) * 4, radius * .42, 14, radius * .42, Math.sin(a) * .65, 0, Math.cos(a) * .65);
      b.add('ico', j % 2 ? foliage : brightLeaves, x + Math.cos(a) * 6, height + r() * 4, z + Math.sin(a) * 6, 9 + r() * 4, 5 + r() * 5, 8 + r() * 6);
    }
  }
  // The shallow silver-green stream acts as a winding guide through the trees.
  const ribbon = new THREE.PlaneGeometry(12, 430, 8, 140);
  ribbon.rotateX(-Math.PI / 2);
  for (let i = 0; i < ribbon.attributes.position.count; i++) {
    const z = ribbon.attributes.position.getZ(i) - 60;
    ribbon.attributes.position.setXYZ(i, ribbon.attributes.position.getX(i) + Math.sin(z * .027) * 4, -.05, z);
  }
  ribbon.computeVertexNormals();
  group.add(new THREE.Mesh(ribbon, mat('#7da7a6', { roughness: .28, metalness: .25 })));
  for (let i = 0; i < 450; i++) {
    const z = r() * 410 - 270, side = i % 2 ? 1 : -1;
    const x = Math.sin(z * .027) * 4 + side * (6 + r() * 35);
    const h = .3 + r() * 1.5;
    b.add('ico', moss, x, .2, z, .8 + r() * 2, .5 + r(), .7 + r());
    if (i % 3 === 0) {
      b.add('cyl', darkTrunk, x, h / 2, z, .08, h, .08);
      b.add('ball', i % 2 ? pink : blue, x, h, z, .5, .2, .5);
    }
    if (i % 2 === 0) for (let j = 0; j < 4; j++) {
      b.add('cone', brightLeaves, x + j * .22, .7, z, .25, 1.5, .3, .35, j, .4);
    }
  }
  // Arching roots at the edge of the lane and floating flower petals.
  const rootGeo = new THREE.TorusGeometry(9, .4, 6, 20, Math.PI);
  for (let i = 0; i < 6; i++) b.add(rootGeo, moss, i % 2 ? 14 : -14, 0, 30 - i * 49, 1.1, 1.8, 1, 0, i % 2 ? -.3 : .3);
  b.finish();
  const count = 65;
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0,0);wingShape.bezierCurveTo(.12,.35,.53,.53,.5,.19);wingShape.bezierCurveTo(.5,.05,.32,0,.24,-.03);wingShape.bezierCurveTo(.52,-.18,.27,-.48,.07,-.25);wingShape.lineTo(0,0);
  const wings = new THREE.InstancedMesh(new THREE.ShapeGeometry(wingShape,7), new THREE.MeshBasicMaterial({ color: '#f4a1e4', side: THREE.DoubleSide, transparent: true, opacity: .87 }), count * 2);
  const fireflies = new THREE.InstancedMesh(geos.ball, new THREE.MeshBasicMaterial({ color: '#a8fff1' }), count);
  group.add(wings, fireflies);
  const insects = Array.from({ length: count }, () => ({ x: (r() - .5) * 28, y: 3 + r() * 19, z: r() * 360 - 240, p: r() * Math.PI * 2 }));
  return { group, colliders: [], update(time) {
    insects.forEach((v, i) => {
      const x = v.x + Math.sin(time * .5 + v.p) * 2.2, y = v.y + Math.sin(time + v.p), z = v.z + Math.cos(time * .3 + v.p) * 4;
      for (let j = 0; j < 2; j++) {
        const flap = Math.sin(time * 11 + v.p) * .8;
        M.compose(V.set(x, y, z), Q.setFromEuler(E.set(.2, (j ? -1 : 1) * (flap + .3), Math.sin(time + v.p) * .2)), S.set(j ? 1 : -1, 1, 1));
        wings.setMatrixAt(i * 2 + j, M);
      }
      const glow = .045 + (Math.sin(time * 2 + v.p) + 1) * .025;
      M.compose(V.set(v.x * 1.8, v.y * .65 + Math.sin(time * .5 + v.p), v.z), Q.identity(), S.setScalar(glow));
      fireflies.setMatrixAt(i, M);
    });
    wings.instanceMatrix.needsUpdate = true; fireflies.instanceMatrix.needsUpdate = true;
    wings.computeBoundingSphere(); fireflies.computeBoundingSphere();
  } };
}

function makeSailboat(b, x, z, size, yaw, materials, y = .55) {
  const boat = new THREE.Group();
  // Build in local coordinates so every mast and sail follows the hull heading.
  const local = batcher(boat);
  const { hull, white, wood, sail } = materials;
  local.add('ball', hull, 0, .1, 0, size * .52, size * .35, size * 1.8);
  local.add('box', white, 0, .25, 0, size * .8, size * .17, size * 2.5);
  local.add('cyl', wood, 0, size * 2, 0, .06 * size, size * 4.2, .06 * size);
  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, size * .65, 0, 0, size * 4, 0, 0, size * .65, size * 1.9], 3));
  sailGeo.computeVertexNormals();
  local.add(sailGeo, sail, .08, 0, 0);
  const frontSail = new THREE.BufferGeometry();
  frontSail.setAttribute('position', new THREE.Float32BufferAttribute([0, size * .7, -.2, 0, size * 3.8, -.2, 0, size * .7, -size * 1.7], 3));
  frontSail.computeVertexNormals();
  local.add(frontSail, sail, 0, 0, 0);
  local.finish(); boat.position.set(x, y, z); boat.rotation.y = yaw;
  return boat;
}
function ocean() {
  const group = new THREE.Group(); group.name = 'The open sea';
  const b = batcher(group), r = rand(313), updateWater = sea(group, 0);
  const chalk = mat('#e7e1c9'), chalkShadow = mat('#c5cdbb'), grass = mat('#88a77a');
  const white = mat('#f3efe0'), navy = mat('#284e5a'), red = mat('#b15443');
  const glass = mat('#436c75', { roughness: .3 }), wood = mat('#9e7853');
  // Tall sea cliffs on the left, with stratified ledges and grassy caps.
  for (let i = 0; i < 26; i++) {
    const z = 125 - i * 17, x = -95 - Math.sin(i * .43) * 13, h = 34 + r() * 20;
    b.add('ico', i % 2 ? chalk : chalkShadow, x, h * .38, z, 25 + r() * 12, h, 20);
    b.add('ball', grass, x - 3, h * 1.15, z, 26, 5, 21);
    b.add('box', chalk, x + 13, h * .25, z, 20, 1, 20);
    b.add('box', chalk, x + 11, h * .65, z, 17, 1, 19);
    b.add('ball', white, x + 26, .2, z, 9, .12, 12);
  }
  // Lighthouse beyond the first headland.
  b.add('cyl', white, -67, 48, -140, 3.4, 25, 3.4);
  b.add('cyl', red, -67, 48, -140, 3.5, 4, 3.5);
  b.add('cyl', navy, -67, 61, -140, 4.1, 1, 4.1);
  b.add('cyl', glass, -67, 63, -140, 2.7, 4, 2.7);
  b.add('cone', red, -67, 66, -140, 4, 3, 4);
  const materials = { hull: navy, white, wood, sail: mat('#fff3da', { side: THREE.DoubleSide }) };
  const boats = [];
  const placements = [[-25, 50, 1.5, .5], [28, 25, 2.2, -.55], [-32, -65, 2.4, .7], [17, -120, 1.7, -.2], [54, -190, 2.1, .9], [-22, -205, 1.2, -.5]];
  for (const [x, z, s, yaw] of placements) {
    const boat = makeSailboat(b, x, z, s, yaw, materials);
    group.add(boat); boats.push(boat);
    b.add('ball', white, x, .05, z + s * 4, s * .4, .035, s * 7, 0, yaw);
  }
  // A long, tiered ocean liner alongside the route.
  const liner = new THREE.Group(), l = batcher(liner);
  l.add('box', navy, 0, 1.7, 0, 12, 4, 57);
  l.add('ball', navy, 0, 1.7, -27, 6, 2.1, 10);
  l.add('box', red, 0, .2, 0, 12.1, .6, 58);
  l.add('box', white, 0, 4.5, 0, 12.4, 2, 55);
  for (let deck = 0; deck < 4; deck++) {
    const width = 10.6 - deck * 1.1, length = 43 - deck * 6;
    l.add('box', white, 0, 6 + deck * 2, 3 + deck, width, 1.8, length);
    l.add('box', chalk, 0, 7 + deck * 2, 3 + deck, width + .8, .18, length + 1);
    for (let z = -length / 2 + 4 + deck; z < length / 2 + 3; z += 2) for (const x of [-width / 2, width / 2]) {
      l.add('box', glass, x * 1.005, 6.2 + deck * 2, z, .06, .8, 1.1);
    }
  }
  l.add('cyl', red, 0, 15.4, 7, 2.1, 5, 2.1);
  l.add('cyl', navy, 0, 18, 7, 2.15, 1, 2.15);
  l.add('cyl', wood, 0, 14, -14, .16, 13, .16);
  for (const x of [-5.8, 5.8]) for (let z = -12; z < 20; z += 7) l.add('ball', white, x, 6.2, z, .8, .6, 2.2);
  l.finish(); liner.position.set(53, 0, -55); liner.rotation.y = -.12; group.add(liner);
  b.add('ball', white, 51, .05, -5, 4, .04, 26, 0, -.12);
  // Offshore rock needles and distant green islands.
  for (let i = 0; i < 13; i++) {
    const x = 110 + r() * 85, z = 50 - r() * 360;
    b.add('ico', chalkShadow, x, -6, z, 20 + r() * 26, 13 + r() * 20, 20);
    b.add('ico', grass, x, 7, z, 18 + r() * 20, 5, 17);
  }
  b.finish();
  return { group, colliders: [], update(time) {
    updateWater(time);
    boats.forEach((boat, i) => { boat.position.y = .6 + Math.sin(time * .8 + i) * .16; boat.rotation.z = Math.sin(time * .65 + i) * .035; });
    liner.position.y = Math.sin(time * .25) * .07;
  } };
}

function clouds() {
  const group = new THREE.Group(); group.name = 'Above the cloud sea';
  const b = batcher(group), r = rand(421);
  const white = mat('#f5e4e9'), blush = mat('#e3cbe3'), shade = mat('#bebad8');
  for (let i = 0; i < 310; i++) {
    const x = (r() - .5) * 460, z = r() * 620 - 360;
    const radius = 12 + r() * 18;
    const y = 1 + Math.sin(x * .023 + z * .016) * 7;
    b.add('ball', i % 4 === 0 ? blush : white, x, y, z, radius * 1.4, radius * .54, radius);
    b.add('ball', shade, x, y - 10, z, radius * 1.5, radius * .6, radius * 1.1);
  }
  const rock = mat('#8d90a8'), green = mat('#81a59c'), snow = mat('#f3e8ef');
  for (let i = 0; i < 10; i++) {
    const x = (i % 2 ? 1 : -1) * (60 + r() * 100), z = 80 - i * 34, s = 10 + r() * 15;
    b.add('cone', rock, x, 5, z, s, s * 3.7, s, 0, r() * 6);
    b.add('cone', snow, x, 5 + s * 1.27, z, s * .33, s * 1.2, s * .33, 0, r() * 6);
    b.add('ico', green, x, 13, z, s * .85, s * .25, s * .85);
  }
  // A few free-floating tufts at eye level add parallax and scale.
  for (let i = 0; i < 23; i++) {
    const x = (i % 2 ? 1 : -1) * (24 + r() * 130), z = r() * 450 - 270;
    b.add('ball', white, x, 34 + r() * 18, z, 9 + r() * 10, 3 + r() * 5, 7 + r() * 9);
    b.add('ball', blush, x + 7, 33 + r() * 12, z + 2, 8, 4, 7);
  }
  b.finish();
  return { group, colliders: [], update() {} };
}

function nightCity() {
  const group = new THREE.Group(); group.name = 'Moonlit harbor';
  const b = batcher(group), r = rand(509), updateWater = sea(group, -1, true);
  const ground = mat('#424a60'), road = mat('#303a50'), stone = mat('#63667c');
  const facade = [mat('#778092'), mat('#6d7892'), mat('#919297'), mat('#66778c'), mat('#8b8491')];
  const roof = mat('#454766'), slate = mat('#3c526a'), brick = mat('#5d667f');
  const window = mat('#ffe5a0', { emissive: '#f7c264', emissiveIntensity: 1.1 });
  const windowDark = mat('#293a55'), trim = mat('#a4a5ac'), white = mat('#dcd9cc');
  const red = mat('#be5c61'), gold = mat('#dab86c', { emissive: '#b58135', emissiveIntensity: .3 });
  const black = mat('#232c40');
  b.add('box', ground, -43, -.8, -70, 192, 1, 510);
  b.add('box', road, 0, -.2, -70, 19, .15, 510);
  for (const x of [-10.5, 10.5]) b.add('box', stone, x, -.05, -70, 2.2, .35, 510);
  // Densely lit European buildings, kept away from the flight corridor.
  for (let i = 0; i < 120; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 40), slot = Math.floor(i / 2) % 20;
    const x = side * (19 + row * 25 + r() * 5), z = 120 - slot * 22 + (row % 2) * 10;
    if (x > 45) continue;
    const width = 11 + r() * 6, depth = 13 + r() * 6, height = 12 + r() * 21 + row * 3;
    b.add('box', facade[i % facade.length], x, height / 2, z, width, height, depth);
    b.add('box', trim, x, height, z, width + .7, .55, depth + .7);
    b.add('cone', i % 2 ? roof : slate, x, height + 2.1, z, width * .76, 4.2, depth * .76, 0, Math.PI / 4);
    b.add('box', brick, x + width * .22, height + 4, z + depth * .2, 1.2, 4, 1.1);
    for (let floor = 0; floor < Math.floor(height / 3.4); floor++) {
      for (let w = 0; w < 3; w++) {
        const yy = 2.2 + floor * 3.4, ox = (w - 1) * width * .27, oz = (w - 1) * depth * .27;
        b.add('box', r() > .28 ? window : windowDark, x + ox, yy, z + depth / 2 + .04, width * .14, 1.8, .05);
        b.add('box', r() > .28 ? window : windowDark, x - side * (width / 2 + .04), yy, z + oz, .05, 1.8, depth * .14);
        b.add('box', trim, x + ox, yy - 1, z + depth / 2 + .1, width * .18, .12, .2);
      }
      if (floor % 2 === 0) b.add('box', trim, x, 3.2 + floor * 3.4, z, width + .2, .16, depth + .2);
    }
    b.add('box', i % 3 ? red : gold, x - side * width * .51, 3, z, .7, .3, depth * .55, 0, 0, side * -.25);
  }
  // Harbor promenade, mooring posts and golden lamps.
  b.add('box', stone, 48, -1, -65, 8, 3, 470);
  for (let z = 120; z > -290; z -= 13) {
    for (const x of [-10, 10, 49]) {
      b.add('cyl', black, x, 2.8, z, .09, 5.6, .09);
      b.add('box', black, x, 5.5, z, .7, 1, .7);
      b.add('box', window, x, 5.5, z, .5, .7, .5);
      b.add('cone', black, x, 6.2, z, .58, .5, .58, 0, Math.PI / 4);
      b.add('ball', matLightPool, x, .03, z, 2.6, .015, 3.5);
    }
    b.add('cyl', black, 51, .5, z, .14, 2.3, .14);
    b.add('box', black, 51, 1.4, z - 6.5, .1, .1, 13);
  }
  // A broad racing route: red/white kerbs, luminous gantries and four cars.
  for (let z = 145; z > -300; z -= 3) for (const x of [-8.7, 8.7]) {
    b.add('box', Math.round(z / 3) % 2 ? red : white, x, .05, z, .8, .15, 3);
  }
  for (let z = 120; z > -300; z -= 10) b.add('box', white, 0, -.1, z, .12, .02, 3);
  for (const z of [54, -86, -220]) {
    for (const x of [-9, 9]) b.add('cyl', slate, x, 6, z, .17, 12, .17);
    b.add('box', slate, 0, 12, z, 18, .4, .5);
    b.add('box', gold, 0, 12, z + .3, 7, .2, .05);
  }
  const yachtMaterials = { hull: white, white, wood: trim, sail: mat('#b3c4d9', { side: THREE.DoubleSide }) };
  for (let i = 0; i < 9; i++) {
    const z = 95 - i * 43, x = 68 + (i % 3) * 17;
    const yacht = makeSailboat(b, x, z, 1.8 + r(), -.3, yachtMaterials, -.4);
    group.add(yacht);
    b.add('box', brick, 59, -1, z + 7, 18, .4, 2.2);
  }
  // A clock tower on the waterfront anchors the skyline.
  b.add('box', facade[2], 37, 21, -168, 10, 42, 10);
  b.add('box', trim, 37, 37, -168, 12, .6, 12);
  b.add('cone', roof, 37, 48, -168, 9, 14, 9, 0, Math.PI / 4);
  b.add('cyl', gold, 37, 55.8, -168, .15, 4, .15);
  b.add('cyl', window, 37, 36, -162.9, 2.5, .08, 2.5, Math.PI / 2);
  b.add('box', black, 37, 36.8, -162.8, .13, 1.8, .05);
  b.add('box', black, 37.65, 36, -162.8, 1.5, .13, .05);
  b.finish();

  const cars = [];
  for (let i = 0; i < 5; i++) {
    const car = new THREE.Group(), c = batcher(car), paint = mat(['#e34a51', '#50b4bb', '#e8c451', '#8c80d0', '#e7e8e3'][i]);
    c.add('box', paint, 0, .55, 0, 1.1, .45, 3.6);
    c.add('box', paint, 0, .6, -2, 2.6, .15, .6);
    c.add('box', paint, 0, 1.05, 1.6, 2.5, .13, .8);
    c.add('ball', black, 0, .9, .35, .5, .38, .8);
    c.add('ball', gold, 0, 1.15, .35, .22, .25, .22);
    for (const x of [-1.1, 1.1]) for (const z of [-1.25, 1.2]) c.add('wheel', black, x, .42, z, .45, .4, .45, 0, 0, Math.PI / 2);
    c.finish(); car.position.set((i % 3 - 1) * 3.5, .15, 40 - i * 37); group.add(car); cars.push(car);
  }
  const balloons = [];
  const balloonColors = ['#c9757f', '#dbba83', '#82a2a8', '#a58ab0'];
  for (let i = 0; i < 8; i++) {
    const balloon = new THREE.Group(), bb = batcher(balloon);
    const cloth = mat(balloonColors[i % 4]);
    bb.add('ball', cloth, 0, 0, 0, 5.7, 7.3, 5.7);
    bb.add('cone', cloth, 0, -6, 0, 3.9, 5, 3.9, Math.PI);
    // Pale gores curve around the envelope.
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      bb.add('ball', i % 2 ? trim : gold, Math.cos(a) * 3.6, -.6, Math.sin(a) * 3.6, 1.5, 6.4, 1.5);
    }
    bb.add('box', brick, 0, -10, 0, 2.1, 1.6, 2.1);
    for (const x of [-.8, .8]) for (const z of [-.8, .8]) bb.add('cyl', gold, x, -8.6, z, .035, 2.5, .035);
    bb.add('ball', window, 0, -7.8, 0, .35, .6, .35);
    bb.finish(); balloon.position.set((i % 2 ? 1 : -1) * (35 + r() * 80), 50 + r() * 40, 80 - i * 47);
    group.add(balloon); balloons.push({ group: balloon, y: balloon.position.y, p: r() * 6 });
  }
  return { group, colliders: [], update(time) {
    updateWater(time);
    cars.forEach((car, i) => { car.position.z = 135 - ((time * (12 + i) + i * 71) % 440); });
    balloons.forEach(v => { v.group.position.y = v.y + Math.sin(time * .28 + v.p) * 1.2; v.group.rotation.z = Math.sin(time * .15 + v.p) * .025; });
  } };
}
const matLightPool = new THREE.MeshBasicMaterial({ color: '#d4b579', transparent: true, opacity: .12, depthWrite: false });

export function createChapter(index) {
  if (index === 1) return railway();
  if (index === 2) return forest();
  if (index === 3) return ocean();
  if (index === 4) return clouds();
  if (index === 5) return nightCity();
  return { group: new THREE.Group(), colliders: [], update() {} };
}

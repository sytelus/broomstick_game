import * as THREE from "three";

function randomSequence(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Reusable GPU fireworks: launching rockets, expanding shells and falling trails. */
export function createCityFireworks({
  variant = "city",
  quality = "balanced",
} = {}) {
  const random = randomSequence(variant === "race" ? 831 : 829);
  const shellCount = variant === "race" ? 8 : 6;
  const positions = [],
    velocities = [],
    phases = [],
    tails = [],
    kinds = [],
    colors = [];
  const palette = ["#ffd081", "#f38acf", "#92d5f2", "#ffb57a", "#d6b8fa"];
  function particle(origin, velocity, phase, tail, kind, color) {
    positions.push(...origin);
    velocities.push(...velocity);
    phases.push(phase);
    tails.push(tail);
    kinds.push(kind);
    colors.push(color.r, color.g, color.b);
  }
  for (let shell = 0; shell < shellCount; shell++) {
    const side = shell % 2 ? 1 : -1;
    const origin = [
      side * (42 + random() * 50),
      62 + random() * 37,
      58 - shell * 48,
    ];
    const phase = shell * 2.17 + random() * 0.65;
    const color = new THREE.Color(palette[shell % palette.length]);
    for (let spark = 0; spark < 160; spark++) {
      const vertical = random() * 2 - 1;
      const angle = random() * Math.PI * 2;
      const ring = Math.sqrt(1 - vertical * vertical);
      const speed = 12 + random() * 12;
      const direction = [
        Math.cos(angle) * ring * speed,
        vertical * speed,
        Math.sin(angle) * ring * speed,
      ];
      for (let tail = 0; tail < 4; tail++)
        particle(origin, direction, phase, tail * 0.065, 1, color);
    }
    for (let tail = 0; tail < 28; tail++) {
      particle(
        origin,
        [side * 1.8, 0, 0],
        phase,
        tail * 0.018,
        0,
        new THREE.Color("#ffe5a9"),
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute(
    "aVelocity",
    new THREE.Float32BufferAttribute(velocities, 3),
  );
  geometry.setAttribute("aPhase", new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute("aTail", new THREE.Float32BufferAttribute(tails, 1));
  geometry.setAttribute("aKind", new THREE.Float32BufferAttribute(kinds, 1));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSize: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    vertexShader: `
      attribute vec3 aVelocity;
      attribute float aPhase, aTail, aKind;
      uniform float uTime, uSize;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float cycle = mod(uTime + aPhase, 15.);
        vec3 p = position;
        float age = cycle - 1.8 - aTail;
        if (aKind > .5) {
          float distance = (1. - exp(-max(age,0.) * .42)) / .42;
          p += aVelocity * distance;
          p.y -= max(age,0.) * max(age,0.) * 2.2;
          vAlpha = step(0.,age) * (1. - step(4.2,age)) * pow(max(0.,1.-age/4.2),.85);
          vAlpha *= (.96 - aTail * 1.5) * (.76 + .24 * sin(age*24.+aPhase*13.));
        } else {
          float flight = cycle - aTail;
          float progress = clamp(flight/1.8,0.,1.);
          p.y = mix(2.,position.y,1.-pow(1.-progress,1.35));
          p.x += sin(progress*2.4) * aVelocity.x;
          vAlpha = step(0.,flight) * (1.-step(1.8,flight)) * (1.-aTail*1.6);
        }
        vColor = color;
        vec4 view = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp((aKind>.5 ? 2.6 : 3.0) * uSize * 280. / max(1.,-view.z),1.2,7.);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float radius = length(gl_PointCoord-.5)*2.;
        if (radius>1. || vAlpha<.005) discard;
        float glow = exp(-radius*radius*2.6);
        gl_FragColor = vec4(vColor * 1.8, glow*vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.name =
    variant === "race"
      ? "Race night fireworks"
      : "Harbor celebration fireworks";
  points.frustumCulled = false;
  const group = new THREE.Group();
  group.name = "Launching rockets and falling firework trails";
  group.add(points);
  const fullCount = positions.length / 3;
  function setQuality(nextQuality) {
    const fraction =
      nextQuality === "low" ? 0.5 : nextQuality === "balanced" ? 0.8 : 1;
    geometry.setDrawRange(0, Math.floor(fullCount * fraction));
    material.uniforms.uSize.value = nextQuality === "low" ? 0.85 : 1;
  }
  setQuality(quality);
  return {
    group,
    update(time) {
      material.uniforms.uTime.value = time;
    },
    setQuality,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

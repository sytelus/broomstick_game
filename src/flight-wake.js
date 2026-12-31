import * as THREE from "three";

/** A bounded water-skimming slipstream. No particles accumulate, so seeking
 * backward, pausing and revisiting the coast are deterministic and inexpensive.
 */
export function createFlightWake(parent) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, strength: { value: 0 } },
    vertexShader: `varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float time;uniform float strength;
      void main(){
        float behind=1.-vUv.y;
        float edge=abs(vUv.x-.5)*2.;
        float taper=smoothstep(0.,.08,behind)*(1.-smoothstep(.5,1.,behind));
        float wake=exp(-pow((edge-(.13+behind*.65))*18.,2.));
        float streak=pow(max(0.,sin(behind*105.-time*18.+sin(vUv.x*43.)*3.)),5.);
        float foam=(wake*.65+streak*.25*(1.-edge))*taper*strength;
        gl_FragColor=vec4(.77,.94,1.,foam);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8, 38), material);
  mesh.name = "Water skim slipstream";
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  parent.add(mesh);
  return {
    update(time, player, speed = 9.5) {
      if (!player) { mesh.visible = false; return; }
      const strength = (1 - THREE.MathUtils.smoothstep(player.y, 4, 13)) * THREE.MathUtils.smoothstep(speed, 7, 22);
      mesh.visible = strength > .01;
      mesh.position.set(player.x, .28, player.z + 20);
      material.uniforms.time.value = time;
      material.uniforms.strength.value = strength * .7;
    },
  };
}

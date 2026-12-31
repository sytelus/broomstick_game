import * as THREE from "three";
import { canvasTexture, seededRandom } from "./vegetation.js";

/** Grazing cattle, a visible landmark in the opening country flight. */
export function createPasture(groundHeight) {
  const group = new THREE.Group();
  group.name = "Grazing meadow cattle";
  const random = seededRandom(812);
  const pattern = canvasTexture(256, (ctx, size) => {
    ctx.fillStyle = "#e0d8c8";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#3a3029";
    for (let i = 0; i < 18; i++) {
      const x = random() * size, y = random() * size;
      ctx.beginPath();
      for (let j = 0; j <= 14; j++) {
        const angle = j / 14 * Math.PI * 2;
        const radius = 12 + random() * 19;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius * .8;
        if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }
  });
  const skin = new THREE.MeshStandardMaterial({ color: "#e4ddd0", map: pattern, roughness: .94 });
  const cream = new THREE.MeshStandardMaterial({ color: "#b9a48b", roughness: .9 });
  const hoof = new THREE.MeshStandardMaterial({ color: "#382c25", roughness: .85 });
  const nose = new THREE.MeshStandardMaterial({ color: "#9d7566", roughness: .95 });
  const eye = new THREE.MeshStandardMaterial({ color: "#171712", roughness: .4 });
  const ball = new THREE.SphereGeometry(1, 16, 10);
  const heads = [], tails = [], colliders = [];
  function ellipsoid(parent, material, position, scale) {
    const mesh = new THREE.Mesh(ball, material);
    mesh.position.set(...position); mesh.scale.set(...scale);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  }
  const placements = [[11,43,1.1], [17,29,-.6], [-13,-20,2.2], [-17,-33,1.8], [12,-88,.3], [20,-105,-.7]];
  for (const [index, [x, z, angle]] of placements.entries()) {
    const cow = new THREE.Group();
    const y = groundHeight(x, z);
    cow.position.set(x,y,z); cow.rotation.y = angle;
    cow.scale.setScalar(index === 1 ? .7 : 1);
    group.add(cow);
    ellipsoid(cow, skin, [0,1.23,0], [.6,.65,1.12]);
    ellipsoid(cow, skin, [0,1.48,-.73], [.47,.54,.46]);
    for (const side of [-1,1]) for (const end of [-1,1]) {
      ellipsoid(cow, skin, [side*.36,.56,end*.7], [.13,.53,.16]);
      ellipsoid(cow, hoof, [side*.36,.12,end*.7-.025], [.15,.13,.21]);
    }
    const head = new THREE.Group();
    head.userData.dynamic = true;
    head.position.set(0,1.52,-.9);
    cow.add(head);
    ellipsoid(head, skin, [0,-.05,-.29], [.28,.34,.46]);
    ellipsoid(head, nose, [0,-.17,-.66], [.26,.19,.15]);
    for (const side of [-1,1]) {
      const ear = ellipsoid(head, cream, [side*.34,.12,-.1], [.23,.06,.12]);
      ear.rotation.z = side*.25;
      ellipsoid(head, eye, [side*.25,.04,-.39], [.041,.05,.055]);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(.065,.25,8), cream);
      horn.position.set(side*.2,.3,-.04); horn.rotation.z = -side*.45; head.add(horn);
    }
    const tail = new THREE.Group();
    tail.userData.dynamic = true;
    tail.position.set(0,1.5,1.03);
    cow.add(tail);
    ellipsoid(tail, cream, [0,-.45,.06], [.035,.49,.035]);
    ellipsoid(tail, hoof, [0,-.88,.06], [.075,.15,.075]);
    heads.push(head); tails.push(tail);
    colliders.push({ x, y: y+1, z, radius: 1.1 });
  }
  return {
    group, colliders,
    update(time) {
      heads.forEach((head,index) => {
        head.rotation.x = -.6 + Math.sin(time*.45+index*1.7)*.38;
        head.rotation.y = Math.sin(time*.27+index)*.12;
        tails[index].rotation.z = Math.sin(time*1.5+index*2)*.18;
      });
    },
  };
}

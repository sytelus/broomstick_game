import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** A completely procedural broom courier, facing -Z. */
export function createRider() {
  const group = new THREE.Group();
  group.name = 'Broom courier';
  const rider = new THREE.Group();
  group.add(rider);
  const materials = {};
  const material = (name, color, extra = {}) => materials[name] ||= new THREE.MeshStandardMaterial({color, roughness:.86, metalness:0, ...extra});
  const navy = material('navy', '#24416d');
  const navyLight = material('navyLight', '#34578d');
  const navyDark = material('navyDark', '#182c4b');
  const skin = material('skin', '#f6d3b0');
  const hair = material('hair', '#292020');
  const hairLight = material('hairLight', '#3b2a28');
  const bowRed = material('bowRed', '#dc302e');
  const bowDark = material('bowDark', '#ae1c29');
  const leather = material('leather', '#bb793f');
  const leatherLight = material('leatherLight', '#d29a58');
  const leatherDark = material('leatherDark', '#80502c');
  const stitch = material('stitch', '#e8bb79');
  const shoeRed = material('shoeRed', '#922d3d');
  const wood = material('wood', '#705234');
  const straw = material('straw', '#d0a15c');
  const strawLight = material('strawLight', '#ebbf76');
  const strawDark = material('strawDark', '#ac7d3f');
  const outlineMat = new THREE.MeshBasicMaterial({color:'#17202a', side:THREE.BackSide});

  function add(geo, mat, position=[0,0,0], scale=null, parent=rider, outline=false) {
    const mesh = new THREE.Mesh(geo,mat);
    mesh.position.set(...position);
    if(scale) mesh.scale.set(...scale);
    mesh.castShadow=true; mesh.receiveShadow=true;
    parent.add(mesh);
    if(outline){
      const edge = new THREE.Mesh(geo,outlineMat);
      edge.scale.setScalar(1.025);
      mesh.add(edge);
    }
    return mesh;
  }
  const sphereGeo = new THREE.SphereGeometry(1,24,16);
  function ellipsoid(mat,pos,scale,parent=rider,outline=false){return add(sphereGeo,mat,pos,scale,parent,outline);}
  function roundBox(mat,pos,size,r=.1,parent=rider){return add(new RoundedBoxGeometry(...size,3,r),mat,pos,null,parent);}
  function tube(points,r,mat,parent=rider,segments=20){
    return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),segments,r,7,false),mat,[0,0,0],null,parent);
  }
  function taperedBetween(a,b,r1,r2,mat,parent=rider){
    const aa=new THREE.Vector3(...a),bb=new THREE.Vector3(...b),d=bb.clone().sub(aa);
    const mesh=add(new THREE.CylinderGeometry(r2,r1,d.length(),10),mat,[...aa.clone().add(bb).multiplyScalar(.5).toArray()],null,parent);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
    return mesh;
  }

  // One flowing cloth surface, sculpted in rings and softly animated along its hem.
  const rings=17, sides=36, vertices=[], indices=[];
  for(let j=0;j<=rings;j++){
    const v=j/rings;
    const y=.12+v*1.48;
    const radius=.31+.26*Math.pow(1-v,2)+.085*Math.exp(-Math.pow((v-.38)/.19,2));
    for(let i=0;i<=sides;i++){
      const a=i/sides*Math.PI*2;
      const fold=(.028+ .035*(1-v))*Math.sin(a*7+v*2);
      const r=radius+fold;
      vertices.push(Math.cos(a)*r,y+Math.sin(a*3+.5)*.085*Math.pow(1-v,3),Math.sin(a)*r*.78+.09+.16*(1-v));
      if(j<rings&&i<sides){const n=j*(sides+1)+i;indices.push(n,n+sides+1,n+1,n+1,n+sides+1,n+sides+2);}
    }
  }
  const dressGeometry = new THREE.BufferGeometry();
  dressGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  dressGeometry.setIndex(indices); dressGeometry.computeVertexNormals();
  const dress=add(dressGeometry,navy,[0,0,0],null,rider);
  const clothBase=new Float32Array(vertices);
  ellipsoid(navyDark,[0,.19,.20],[.51,.09,.42]);
  // The collar and a slim neck peek above the rounded shoulders.
  ellipsoid(navyLight,[0,1.57,.02],[.34,.12,.26]);
  add(new THREE.CylinderGeometry(.135,.15,.29,16),skin,[0,1.75,-.005]);
  ellipsoid(skin,[0,2.075,-.035],[.43,.43,.385],rider,true);
  // Bob haircut: a smooth crown with many individually tapered locks.
  ellipsoid(hair,[0,2.24,.035],[.51,.37,.445],rider,true);
  ellipsoid(hair,[0,2.07,.20],[.48,.28,.33]);
  for(let i=0;i<12;i++){
    const a=(i/11)*Math.PI;
    const x=Math.cos(a)*.455, z=Math.sin(a)*.32+.04;
    const lock=ellipsoid(i%4===0?hairLight:hair,[x,1.99,z],[.12,.22,.12]);
    lock.rotation.z=(x>.1?-.13:.13);
  }
  // Sweeping fringe on the front, away from the default chase camera.
  for(let i=0;i<7;i++){
    const x=(i-3)*.12;
    const lock=ellipsoid(i===1?hairLight:hair,[x,2.24-Math.abs(x)*.1,-.32],[.14,.21,.13]);
    lock.rotation.z=-.34+i*.055;
  }
  ellipsoid(skin,[-.418,2.02,-.005],[.08,.11,.065]);
  ellipsoid(skin,[.418,2.02,-.005],[.08,.11,.065]);
  // Small eyes and nose make the model equally readable from a side view.
  const eyeMat=material('eyes','#211e27');
  const white=material('white','#fff4da');
  [-1,1].forEach(s=>{
    ellipsoid(white,[s*.153,2.10,-.381],[.065,.083,.021]);
    ellipsoid(eyeMat,[s*.152,2.09,-.400],[.037,.059,.013]);
    ellipsoid(white,[s*.144,2.112,-.412],[.012,.018,.009]);
  });
  ellipsoid(skin,[0,2.01,-.416],[.044,.061,.055]);
  tube([[-.06,1.933,-.384],[0,1.92,-.396],[.06,1.933,-.384]],.009,material('smile','#b87868'),rider,8);

  // Large red fabric bow, with curved, padded loops.
  const bow=new THREE.Group(); bow.position.set(0,2.57,.035); rider.add(bow);
  function bowLoop(sign){
    const shape=new THREE.Shape();
    shape.moveTo(0,0);
    shape.bezierCurveTo(sign*.10,.12,sign*.23,.51,sign*.46,.55);
    shape.bezierCurveTo(sign*.56,.54,sign*.51,.08,sign*.35,-.015);
    shape.bezierCurveTo(sign*.21,-.06,sign*.12,-.025,0,0);
    const geo=new THREE.ExtrudeGeometry(shape,{depth:.10,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.035,bevelThickness:.025,curveSegments:16});
    const loop=add(geo,bowRed,[0,0,-.05],null,bow,true);
    loop.rotation.y=sign*.10;
    tube([[sign*.06,.02,.086],[sign*.20,.09,.09],[sign*.35,.31,.07]],.012,bowDark,bow,12);
    return loop;
  }
  const bowLeft=bowLoop(-1),bowRight=bowLoop(1);
  ellipsoid(bowDark,[0,.04,0],[.115,.12,.12],bow);
  ellipsoid(bowRed,[0,.055,.052],[.085,.095,.09],bow);
  const bowTail=ellipsoid(bowDark,[.17,-.075,.07],[.18,.066,.08],bow);
  bowTail.rotation.z=.4;

  // Oversize worn leather delivery bag, with rolled flap, piping and straps.
  const pack=new THREE.Group();pack.position.set(0,1.13,.455);pack.rotation.x=.08;rider.add(pack);
  roundBox(leatherDark,[0,.1,-.025],[.81,.94,.27],.15,pack);
  roundBox(leather,[0,.11,.035],[.78,.9,.31],.14,pack);
  roundBox(leatherLight,[0,.47,.12],[.8,.31,.32],.12,pack);
  roundBox(leather,[0,-.11,.225],[.66,.28,.115],.065,pack);
  tube([[-.32,-.21,.294],[0,-.25,.302],[.32,-.21,.294]],.014,leatherDark,pack);
  tube([[-.32,.01,.292],[0,.035,.308],[.32,.01,.292]],.011,stitch,pack);
  tube([[-.31,.38,.298],[0,.32,.317],[.31,.38,.298]],.013,leatherDark,pack);
  tube([[-.16,.59,.06],[-.15,.68,.04],[.15,.68,.04],[.16,.59,.06]],.036,leatherDark,pack);
  roundBox(leatherDark,[0,.30,.302],[.12,.31,.042],.018,pack);
  roundBox(material('brass','#d6b970',{metalness:.5,roughness:.5}),[0,.23,.332],[.16,.13,.018],.018,pack);
  roundBox(leatherDark,[0,.235,.345],[.095,.07,.02],.008,pack);
  [-1,1].forEach(s=>{
    tube([[s*.23,1.66,.38],[s*.33,1.66,.12],[s*.37,1.35,-.18],[s*.31,.86,.24],[s*.26,.80,.48]],.049,leatherDark);
    tube([[s*.23,1.67,.39],[s*.34,1.66,.13],[s*.38,1.35,-.17],[s*.32,.88,.25]],.033,leatherLight);
    for(let i=0;i<8;i++) ellipsoid(stitch,[s*.355,-.24+i*.085,.21],[.009,.018,.009],pack);
  });
  // Bag seams and two gentle worn patches.
  tube([[-.36,-.28,.19],[-.38,.13,.20],[-.32,.50,.19]],.01,leatherDark,pack);
  tube([[.36,-.28,.19],[.38,.13,.20],[.32,.50,.19]],.01,leatherDark,pack);
  ellipsoid(leatherLight,[-.17,.13,.195],[.15,.11,.01],pack);

  // Bent sleeves and forearms, both hands gathered around the broom handle.
  [-1,1].forEach(s=>{
    ellipsoid(navy,[s*.33,1.46,-.02],[.23,.27,.23]);
    tube([[s*.36,1.48,-.03],[s*.49,1.25,-.15],[s*.40,1.08,-.42]],.165,navy,rider,14);
    ellipsoid(navyLight,[s*.40,1.09,-.42],[.16,.15,.15]);
    tube([[s*.39,1.07,-.44],[s*.29,.91,-.59],[s*.15,.81,-.73]],.085,skin,rider,12);
    ellipsoid(skin,[s*.12,.80,-.74],[.11,.10,.13]);
    // The legs tuck back, with two red slippers visible under the blue hem.
    tube([[s*.29,.36,.10],[s*.38,.08,.33],[s*.38,-.10,.48]],.095,skin,rider,12);
    const shoe=ellipsoid(shoeRed,[s*.38,-.135,.51],[.15,.11,.255],rider,true);
    shoe.rotation.x=-.15;
    ellipsoid(material('sole','#422d32'),[s*.38,-.205,.51],[.145,.028,.24]);
  });

  // Curved wooden broom and individually tapered straw filaments.
  const broom=new THREE.Group();group.add(broom);
  tube([[0,.60,-1.38],[0,.44,-.4],[0,.27,.6],[0,.16,1.85]],.049,wood,broom,28);
  tube([[.018,.61,-1.36],[.025,.43,-.3],[.025,.27,.55]],.008,material('woodGrain','#b68b50'),broom,22);
  ellipsoid(straw,[0,.15,2.15],[.25,.22,.68],broom);
  const strawGroup=new THREE.Group(); strawGroup.position.set(0,.16,1.65);broom.add(strawGroup);
  let seed=426;
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<94;i++){
    const a=rand()*Math.PI*2,spread=Math.sqrt(rand()),len=1.45+rand()*.58;
    const root=[Math.cos(a)*.06,Math.sin(a)*.065,0];
    const mid=[Math.cos(a)*spread*.32,Math.sin(a)*spread*.24-.025,len*.46];
    const end=[Math.cos(a)*spread*.48,Math.sin(a)*spread*.31-.17,len];
    const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(...root),new THREE.Vector3(...mid),new THREE.Vector3(...end)]);
    const geo=new THREE.TubeGeometry(curve,8,.011+rand()*.012,3,false);
    add(geo,[straw,strawLight,strawDark][i%3],[0,0,0],null,strawGroup);
  }
  // Three twine loops hold the sheaf together.
  for(let i=0;i<3;i++){
    const binding=add(new THREE.TorusGeometry(.103+i*.014,.018,7,24),leatherDark,[0,.16,1.71+i*.07],null,broom);
    binding.scale.y=.85;
  }

  // A tiny passenger: upright ears, bright eyes and a curled tail.
  const cat=new THREE.Group();cat.position.set(.10,.55,-.90);rider.add(cat);
  const catBlack=material('catBlack','#20272e');
  ellipsoid(catBlack,[0,.15,0],[.16,.24,.23],cat);
  ellipsoid(catBlack,[0,.45,-.05],[.19,.18,.16],cat,true);
  [-1,1].forEach(s=>{
    const ear=add(new THREE.ConeGeometry(.095,.25,3),catBlack,[s*.12,.64,-.045],null,cat);
    ear.rotation.z=-s*.15;ear.rotation.y=.5;
    ellipsoid(material('catEar','#926572'),[s*.12,.65,-.095],[.033,.075,.012],cat);
    ellipsoid(material('catEyes','#e7d888',{emissive:'#827936',emissiveIntensity:.15}),[s*.075,.45,-.193],[.047,.053,.014],cat);
    ellipsoid(eyeMat,[s*.075,.45,-.205],[.014,.043,.007],cat);
    ellipsoid(catBlack,[s*.1,-.035,-.12],[.055,.055,.11],cat);
  });
  const catTail=tube([[.08,.15,.16],[.27,.18,.28],[.38,.40,.24],[.31,.55,.20]],.038,catBlack,cat,20);

  // Bake static details by material. This retains the fine silhouette while keeping
  // the courier to a small number of draw calls even on an integrated GPU.
  const articulated = new Set([dress, bowLeft, bowRight, catTail]);
  function batchStatic(parent){
    const buckets=new Map();
    const source=[];
    for(const mesh of [...parent.children]){
      if(!mesh.isMesh || articulated.has(mesh)) continue;
      mesh.updateMatrix();
      const pieces=[{mesh,matrix:mesh.matrix}];
      for(const child of mesh.children){
        if(child.isMesh){child.updateMatrix();pieces.push({mesh:child,matrix:new THREE.Matrix4().multiplyMatrices(mesh.matrix,child.matrix)});}
      }
      for(const piece of pieces){
        let geo=piece.mesh.geometry.clone();
        if(geo.index) geo=geo.toNonIndexed();
        geo.applyMatrix4(piece.matrix);
        const mat=piece.mesh.material;
        if(!buckets.has(mat))buckets.set(mat,[]);
        buckets.get(mat).push(geo);
      }
      source.push(mesh);
    }
    for(const mesh of source)parent.remove(mesh);
    for(const [mat,geometries] of buckets){
      const combined=mergeGeometries(geometries,false);
      const mesh=new THREE.Mesh(combined,mat);
      mesh.castShadow=mat!==outlineMat;mesh.receiveShadow=true;
      parent.add(mesh);
      for(const geo of geometries)geo.dispose();
    }
  }
  for(const parent of [rider,pack,bow,broom,strawGroup,cat])batchStatic(parent);

  let lastClothFrame=-1;
  function update(time, {bank=0,pitch=0,speed=0}={}){
    const breeze=Math.min(Math.abs(speed)/22,1.7);
    rider.rotation.z=-bank*.10+Math.sin(time*1.6)*.012;
    rider.rotation.x=pitch*.07-Math.min(breeze*.07,.10);
    rider.position.y=Math.sin(time*2.2)*.025;
    bow.rotation.z=Math.sin(time*3.6)*.035+breeze*Math.sin(time*7)*.024;
    bowLeft.rotation.y=-.1+Math.sin(time*6)*.04*breeze;
    bowRight.rotation.y=.1+Math.sin(time*6+.8)*.04*breeze;
    strawGroup.rotation.x=Math.sin(time*3.2)*.025+breeze*.035;
    strawGroup.rotation.y=Math.sin(time*2.8)*.025+bank*.08;
    catTail.rotation.z=Math.sin(time*1.9)*.09;
    pack.rotation.z=-bank*.04;
    // Lower-frequency geometry updates keep many simultaneous world objects cheap.
    const frame=Math.floor(time*30);
    if(frame!==lastClothFrame){
      lastClothFrame=frame;
      const positions=dressGeometry.attributes.position.array;
      for(let j=0;j<=rings;j++){
        const flutter=Math.pow(1-j/rings,2);
        for(let i=0;i<=sides;i++){
          const n=(j*(sides+1)+i)*3,a=i/sides*Math.PI*2;
          positions[n]=clothBase[n]+flutter*(Math.sin(a*3+time*4)*.035+bank*.045);
          positions[n+1]=clothBase[n+1]+flutter*Math.sin(time*5+a*4)*(.025+breeze*.025);
          positions[n+2]=clothBase[n+2]+flutter*(Math.sin(time*4+a*3)*.045+breeze*.055);
        }
      }
      dressGeometry.attributes.position.needsUpdate=true;
      dressGeometry.computeVertexNormals();
    }
  }
  return {group,update};
}

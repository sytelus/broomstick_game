import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A little countryside built entirely from geometry and hand-painted procedural textures.
export function createMeadow() {
  const group = new THREE.Group(); group.name = 'Wildflower valley';
  const colliders = [];
  let seed = 425716;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const range = (a,b) => a + random() * (b-a);
  const dummy = new THREE.Object3D(), tempColor = new THREE.Color();
  const mats = {};
  function mat(color, extra={}) { if(!Object.keys(extra).length){ if(!mats[color])mats[color]=new THREE.MeshStandardMaterial({color,roughness:.92});return mats[color];} return new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...extra }); }
  const bark=mat('#756650'), darkwood=mat('#666658'), wood=mat('#99917a'), cream=mat('#e7dfb6'), green=mat('#496b56'), dark=mat('#273c39'), roofmat=mat('#bc6745'), straw=mat('#c0ac5d');
  function mesh(geo, material, x=0,y=0,z=0, parent=group) { const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m; }
  function box(x,y,z,w,h,d, material, parent=group) {return mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);}
  function beam(a,b,r,material,parent=group) { const av=new THREE.Vector3(...a), bv=new THREE.Vector3(...b),delta=bv.clone().sub(av); const m=mesh(new THREE.CylinderGeometry(r*.82,r,delta.length(),6),material,0,0,0,parent);m.position.copy(av.add(bv).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return m; }
  function terrainY(x,z) {const f=THREE.MathUtils.smoothstep(Math.abs(x),7,40);return f*(Math.sin(x*.031+z*.017)*1.8+Math.cos(z*.028)*1.2+Math.max(0,Math.abs(x)-55)*.1);}
  function paintTexture(size, painter, repeatX=1,repeatY=1) {const c=document.createElement('canvas');c.width=c.height=size;painter(c.getContext('2d'),size);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeatX,repeatY);t.anisotropy=4;return t;}
  const grassTex=paintTexture(256,(ctx,s)=>{ctx.fillStyle='#617d40';ctx.fillRect(0,0,s,s);for(let i=0;i<19000;i++){ctx.fillStyle=['#83984d','#4e6b37','#8c9d58','#5c763e','#9ea860'][i%5];ctx.globalAlpha=range(.14,.5);ctx.fillRect(random()*s,random()*s,range(.5,3),range(.5,3));}ctx.globalAlpha=1;},55,75);
  const groundGeo=new THREE.PlaneGeometry(460,520,100,110);groundGeo.rotateX(-Math.PI/2);
  const gp=groundGeo.attributes.position;for(let i=0;i<gp.count;i++){const x=gp.getX(i),z=gp.getZ(i)-80;gp.setXYZ(i,x,terrainY(x,z)-.09,z);}groundGeo.computeVertexNormals();
  mesh(groundGeo,mat('#ffffff',{map:grassTex}),0,0,0).castShadow=false;
  const pathTex=paintTexture(256,(ctx,s)=>{ctx.fillStyle='#b5a17b';ctx.fillRect(0,0,s,s);for(let i=0;i<14000;i++){ctx.fillStyle=['#bbae8e','#958667','#dbcdad','#867c64'][i%4];ctx.globalAlpha=range(.12,.55);let x=random()*s;ctx.fillRect(x,random()*s,range(.3,2.8),range(.5,4));}ctx.globalAlpha=.18;ctx.fillStyle='#665c47';ctx.fillRect(35,0,20,s);ctx.fillRect(194,0,20,s);ctx.globalAlpha=.25;ctx.fillStyle='#6e8448';ctx.fillRect(104,0,44,s);ctx.globalAlpha=1;},1,68);
  const pathGeo=new THREE.PlaneGeometry(7.1,400,14,100);pathGeo.rotateX(-Math.PI/2);const pp=pathGeo.attributes.position;
  for(let i=0;i<pp.count;i++){let x=pp.getX(i),z=pp.getZ(i)-50;pp.setXYZ(i,x + Math.sin(z*.021)*.48, .01 + Math.sin(z*.12)*.018,z);}pathGeo.computeVertexNormals();
  mesh(pathGeo,mat('#ffffff',{map:pathTex}),0,0,0).castShadow=false;
  function instances(geo,material,list,shadow=false) {const m=new THREE.InstancedMesh(geo,material,list.length);for(let i=0;i<list.length;i++){let p=list[i];dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.rx||0,p.ry||0,p.rz||0);dummy.scale.set(p.sx||p.s||1,p.sy||p.s||1,p.sz||p.s||1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);if(p.color)m.setColorAt(i,tempColor.set(p.color));}m.castShadow=shadow;m.receiveShadow=true;m.instanceMatrix.needsUpdate=true;group.add(m);return m;}
  // Grass uses an uneven crossed fan; blades have taper and a sunlit tip.
  const grassP=[],grassC=[];
  for(let i=0;i<5;i++){const a=i*Math.PI*.72, ox=Math.cos(a)*.13,oz=Math.sin(a)*.13,h=range(.65,1.05),w=.035;const verts=[ox-w,0,oz,ox+w,0,oz,ox+.13,h,oz+.08];grassP.push(...verts);grassC.push(.48,.60,.25,.36,.49,.20,.72,.76,.40);}
  const grassGeo=new THREE.BufferGeometry();grassGeo.setAttribute('position',new THREE.Float32BufferAttribute(grassP,3));grassGeo.setAttribute('color',new THREE.Float32BufferAttribute(grassC,3));grassGeo.computeVertexNormals();
  const grasses=[];
  for(let i=0;i<42000;i++){const side=random()<.5?-1:1;const x=side*(3.2+Math.pow(random(),2.8)*88),z=range(-230,140);if(Math.abs(x+14)<5&&Math.abs(z-58)<6)continue;const scale=range(.40,1.15);grasses.push({x,y:terrainY(x,z),z,s:scale,ry:random()*6.28,color:new THREE.Color().setHSL(range(.20,.27),range(.26,.46),range(.43,.66))});}
  for(let i=0;i<2400;i++){let z=range(-230,140);grasses.push({x:range(-.3,.3)+Math.sin(z*.021)*.48,y:.02,z,s:range(.08,.3),ry:random()*6.28,color:new THREE.Color('#82935d')});}
  const grassWind={value:0};
  const grassMaterial=mat('#ffffff',{vertexColors:true,side:THREE.DoubleSide});
  grassMaterial.onBeforeCompile=shader=>{shader.uniforms.uMeadowTime=grassWind;shader.vertexShader='uniform float uMeadowTime;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed.x += sin(uMeadowTime*1.7 + instanceMatrix[3].x*.4 + instanceMatrix[3].z*.19) * transformed.y * .12;');};
  instances(grassGeo,grassMaterial,grasses);
  // Wildflowers are small, actual three-dimensional petal heads.
  function flowerGeo(type) {const parts=[];const stem=new THREE.CylinderGeometry(.012,.018,.75,3);stem.translate(0,.375,0);parts.push(stem);const petals=type===0?5:type===1?9:6;for(let j=0;j<petals;j++){const a=j/petals*Math.PI*2;let p=new THREE.SphereGeometry(type===0?.12:.07,5,2);p.scale(type===0?1.05:.65,.15,type===0?1:1.5);p.rotateY(a);p.translate(Math.sin(a)*(type===0?.09:.10),.76+Math.cos(j)*.012,Math.cos(a)*(type===0?.09:.10));parts.push(p);}let center=new THREE.SphereGeometry(type===0?.045:.042,5,2);center.scale(1,.45,1);center.translate(0,.78,0);parts.push(center);for(let p=0;p<parts.length;p++){let col=new THREE.Color(p===0?'#5f8145':p===parts.length-1?(type===0?'#292c24':'#e5b941'):type===0?'#e7472d':type===1?'#f5efcf':'#edc443');let arr=new Float32Array(parts[p].attributes.position.count*3);for(let k=0;k<arr.length;k+=3){arr[k]=col.r;arr[k+1]=col.g;arr[k+2]=col.b;}parts[p].setAttribute('color',new THREE.BufferAttribute(arr,3));}return mergeGeometries(parts);}
  const flowerMaterial=mat('#ffffff',{vertexColors:true,side:THREE.DoubleSide});
  for(let type=0;type<3;type++){let list=[];for(let i=0;i<1800;i++){let x=(random()<.5?-1:1)*(3.6+Math.pow(random(),2.2)*60),z=range(-230,140);if(Math.abs(x+14)<5&&Math.abs(z-58)<6)continue;list.push({x,y:terrainY(x,z),z,s:range(.55,1.5),ry:random()*6.28});}instances(flowerGeo(type),flowerMaterial,list);}
  // Worn pebbles in the two wheel ruts.
  const stones=[];for(let i=0;i<1800;i++){const x=range(-3.4,3.4),z=range(-230,140);stones.push({x,y:.035,z,sx:range(.035,.16),sy:range(.025,.08),sz:range(.04,.18),ry:random()*6.28,color:new THREE.Color().setHSL(.12,.1,range(.37,.68))});}instances(new THREE.IcosahedronGeometry(1,0),mat('#ffffff'),stones);
  // Hundreds of fence pieces share three draws.
  const posts=[],rails=[];
  for(const side of [-1,1])for(let z=-220;z<132;z+=4){let x=side*5.0;posts.push({x,y:.8,z,sx:.16,sy:1.8,sz:.18,rz:range(-.03,.03)});for(let y of [.54,1.16])rails.push({x,y,z:z+2,sx:.11,sy:.12,sz:4.1});}
  instances(new THREE.BoxGeometry(1,1,1),darkwood,posts,true);instances(new THREE.BoxGeometry(1,1,1),wood,rails,true);
  const wire=[];for(const side of [-1,1])for(let z=-220;z<132;z+=.65)wire.push({x:side*5,y:.75,z,sx:.012,sy:.85,sz:.012});instances(new THREE.BoxGeometry(1,1,1),mat('#777968'),wire);
  // Trees: clustered volume under a spray of tiny irregular leaves.
  const trunks=[],branches=[],crowns=[],leafSprays=[];
  const trees=[[-26,80,27],[-21,45,30],[24,60,28],[-18,8,23],[30,4,30],[-31,91,17],[-16,106,18],[25,94,18],[39,54,19],[-37,31,19],[-26,-4,18],[31,-40,17],[-25,-70,17],[26,-106,19],[-34,-137,19],[23,-175,18]];
  for(let i=0;i<80;i++){const side=random()<.5?-1:1;trees.push([side*range(45,155),range(-250,100),range(10,23)]);}
  const crownGeo=new THREE.SphereGeometry(1,12,8);const cp=crownGeo.attributes.position;for(let i=0;i<cp.count;i++){const f=range(.94,1.06);cp.setXYZ(i,cp.getX(i)*f,cp.getY(i)*f,cp.getZ(i)*f);}crownGeo.computeVertexNormals();
  const leafTex=paintTexture(128,(c,s)=>{
    c.clearRect(0,0,s,s);
    // A branch-sized leaf cluster gives each canopy card a broken, leafy edge.
    for(let i=0;i<22;i++){
      const a=i*2.399963, r=Math.sqrt((i+.5)/22)*s*.31;
      const x=s*.5+Math.cos(a)*r,y=s*.5+Math.sin(a)*r;
      c.fillStyle=['#ffffff','#e8edcf','#d9e3bd','#f2f4dc'][i%4];
      c.beginPath();c.ellipse(x,y,s*(.085+(i%3)*.009),s*(.039+(i%2)*.009),a+.35,0,Math.PI*2);c.fill();
    }
  });
  const sprayParts=[];for(let j=0;j<120;j++){const g=new THREE.PlaneGeometry(range(.6,.9),range(.5,.8));g.rotateX(range(-1.3,1.3));g.rotateY(random()*6.28);g.rotateZ(random()*6.28);g.translate(range(-1.1,1.1),range(-1.1,1.1),range(-1.1,1.1));sprayParts.push(g);}const sprayGeo=mergeGeometries(sprayParts);
  for(const [x,z,h] of trees){const y=terrainY(x,z);trunks.push({x,y:y+h*.32,z,sx:h*.026,sy:h*.64,sz:h*.026});colliders.push({x,y:y+h*.3,z,radius:h*.035});for(let j=0;j<8;j++){let a=j*2.4,r=range(.1,h*.22);let cx=x+Math.cos(a)*r,cz=z+Math.sin(a)*r,cy=y+h*(.67+random()*.25);const s=h*range(.13,.22);if(Math.abs(x)<42&&j<4)beam([x,y+h*.43,z],[cx,cy,cz],h*.014,bark);crowns.push({x:cx,y:cy,z:cz,sx:s*.85,sy:s*.72,sz:s*.85,color:new THREE.Color().setHSL(range(.22,.28),range(.20,.36),range(.25,.42))});leafSprays.push({x:cx,y:cy+s*.2,z:cz,s:s*.8,ry:random()*6.28,color:new THREE.Color().setHSL(range(.20,.28),range(.26,.42),range(.34,.51))});}}
  instances(new THREE.CylinderGeometry(.7,1,1,7),bark,trunks,true);instances(crownGeo,mat('#ffffff'),crowns,true);instances(sprayGeo,mat('#ffffff',{side:THREE.DoubleSide,map:leafTex,alphaTest:.5}),leafSprays,true);
  // A stone-and-plaster cottage with shutters, rafters and individually patterned roof tiles.
  const stoneTex=paintTexture(256,(c,s)=>{c.fillStyle='#c9c4a5';c.fillRect(0,0,s,s);for(let row=0;row<8;row++)for(let col=0;col<6;col++){let x=col*48+(row%2)*23,y=row*32;c.fillStyle=['#b0b19a','#ddd7b9','#bfc0a6','#c6c4aa'][(row*3+col)%4];c.fillRect(x+1,y+1,46,30);c.strokeStyle='rgba(79,78,61,.17)';c.strokeRect(x+2,y+2,44,28);}c.globalAlpha=.08;for(let i=0;i<4000;i++){c.fillStyle=random()<.5?'white':'black';c.fillRect(random()*s,random()*s,1,1);}c.globalAlpha=1;},3,2);
  const stoneMat=mat('#eee5c7',{map:stoneTex});
  function cottage(x,z,scale=1){const house=new THREE.Group();house.position.set(x,terrainY(x,z),z);house.scale.setScalar(scale);group.add(house);box(0,2.5,0,8,5,7,stoneMat,house);box(0,.2,0,8.4,.4,7.4,mat('#a1a28d'),house);
    const roofGeo=new THREE.BufferGeometry();roofGeo.setAttribute('position',new THREE.Float32BufferAttribute([-4.7,5,-4.3,0,8,-4.3,4.7,5,-4.3,-4.7,5,4.3,4.7,5,4.3,0,8,4.3],3));roofGeo.computeVertexNormals();mesh(roofGeo,cream,0,0,0,house);
    for(const side of [-1,1]){let r=box(side*2.35,6.5,0,5.57,.18,8.6,roofmat,house);r.rotation.z=-side*.567;}
    // Soft scalloped courses give the roof its familiar terracotta rhythm.
    const tileGeo=new THREE.CylinderGeometry(.13,.13,.48,6,1,true);tileGeo.rotateX(Math.PI/2);const tiles=[];for(let side of [-1,1])for(let row=0;row<15;row++)for(let col=0;col<19;col++){let xx=side*(.15+row*.31),yy=8-Math.abs(xx)*.639;let t=tileGeo.clone();t.rotateZ(-side*.567);t.translate(xx,yy+.10,-4.08+col*.44);tiles.push(t);}mesh(mergeGeometries(tiles),roofmat,0,0,0,house);
    for(let xx of [-3.85,3.85])box(xx,2.7,3.54,.16,4.7,.15,bark,house);box(0,4.8,3.58,8,.2,.18,bark,house);
    box(0,1.55,3.57,1.65,3.1,.16,dark,house);box(0,1.5,3.68,1.35,2.8,.1,mat('#7c694b'),house);for(let dx of [-.45,0,.45])box(dx,1.5,3.75,.025,2.7,.04,wood,house);mesh(new THREE.SphereGeometry(.07,6,5),mat('#c9af69'),.44,1.3,3.8,house);
    for(let xx of [-2.55,2.55]){box(xx,2.8,3.58,1.3,1.6,.12,dark,house);box(xx,2.8,3.69,.05,1.6,.1,cream,house);box(xx,2.8,3.69,1.3,.05,.1,cream,house);for(let side of [-1,1]){let shutter=box(xx+side*.95,2.8,3.65,.5,1.75,.12,green,house);for(let l=0;l<6;l++)box(xx+side*.95,2.15+l*.25,3.72,.47,.035,.03,mat('#2f5142'),house);}box(xx,1.88,3.78,1.7,.14,.42,wood,house);}
    box(-1.6,7.9,-1.4,.9,2.2,.9,stoneMat,house);box(-1.6,9.05,-1.4,1.1,.22,1.1,darkwood,house);
    colliders.push({x,y:3,z,radius:5*scale});return {house, chimney:new THREE.Vector3(x-1.6*scale,terrainY(x,z)+9.2*scale,z-1.4*scale)};
  }
  const mainHouse=cottage(-14,58);cottage(-22,-105,.8);cottage(23,-165,.68);
  // Puffs are translucent, gently drifting geometry rather than a fixed billboard.
  const smokeTex=paintTexture(128,(c,s)=>{c.clearRect(0,0,s,s);const g=c.createRadialGradient(s/2,s/2,s*.05,s/2,s/2,s*.5);g.addColorStop(0,'rgba(255,255,255,.6)');g.addColorStop(.5,'rgba(255,255,255,.3)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,s,s);});
  const smokePuffs=[];const smokeMat=new THREE.SpriteMaterial({map:smokeTex,color:'#e9ebdf',transparent:true,opacity:.5,depthWrite:false});for(let i=0;i<12;i++){let m=new THREE.Sprite(smokeMat);group.add(m);m.castShadow=false;m.userData.dynamic=true;smokePuffs.push(m);}
  // Windmill has tapered stonework, little windows and four open wooden sails.
  const mill=new THREE.Group();mill.position.set(22,terrainY(22,10),10);group.add(mill);mesh(new THREE.CylinderGeometry(2.25,3.5,13,12),stoneMat,0,6.5,0,mill);mesh(new THREE.ConeGeometry(3.3,3.8,12),roofmat,0,14.8,0,mill);box(0,1.6,3.2,1.5,3.2,.2,dark,mill);
  for(let y of [5,8.5,11])box(0,y,2.65,1,1.5,.2,dark,mill);
  const sails=new THREE.Group();sails.userData.dynamic=true;sails.position.set(0,11.1,3);mill.add(sails);mesh(new THREE.CylinderGeometry(.45,.45,.8,12),wood,0,0,0,sails).rotation.x=Math.PI/2;
  for(let k=0;k<4;k++){const blade=new THREE.Group();blade.rotation.z=k*Math.PI/2+.25;sails.add(blade);box(0,4,0,.14,8,.15,darkwood,blade);box(.75,4.3,0,1.55,5.7,.08,mat('#e1dab4'),blade);for(let y=1.4;y<7.3;y+=.6)box(.75,y,.07,1.8,.055,.08,darkwood,blade);for(let x of [.02,1.5])box(x,4.3,.07,.06,5.8,.09,darkwood,blade);}
  colliders.push({x:22,y:7,z:10,radius:4});
  // Laundry drapes along a narrow rope to the right of the lane.
  for(let x of [8.7,20]){beam([x,0,71],[x,3.9,71],.075,darkwood);}
  beam([8.7,3.85,71],[20,3.75,71],.014,darkwood);
  const clothes=[];const clothColors=['#e9e4c8','#ae3933','#4b7a9b','#e2bb48','#efead8'];
  for(let i=0;i<5;i++){let geo=new THREE.PlaneGeometry(i===4?2.4:1.4,i===4?2.5:2.15,6,7);geo.translate(0,-(i===4?2.5:2.15)/2,0);let m=mesh(geo,mat(clothColors[i],{side:THREE.DoubleSide}),9.7+i*2.1,3.73,71);m.userData.dynamic=true;m.userData.base=Float32Array.from(geo.attributes.position.array);clothes.push(m);for(let dx of [-.5,.5])box(m.position.x+dx,3.8,71,.055,.14,.08,bark);}
  // Golden hay rolls and the curved striping in their cut faces.
  const hayTex=paintTexture(128,(c,s)=>{c.fillStyle='#b6a15a';c.fillRect(0,0,s,s);for(let i=0;i<1800;i++){c.strokeStyle=['#ddc57a','#8e844e','#c7b16b'][i%3];c.beginPath();let x=random()*s,y=random()*s;c.moveTo(x,y);c.lineTo(x+range(-3,3),y+range(5,20));c.stroke();}},2,1);
  const haymat=mat('#eee1a4',{map:hayTex});for(const [x,z] of [[10,86],[17,49],[-10,77],[34,-29],[-19,-65],[11,-130],[37,96]]){const h=mesh(new THREE.CylinderGeometry(1.35,1.35,2.4,16),haymat,x,terrainY(x,z)+1.35,z);h.rotation.z=Math.PI/2;for(let j=0;j<6;j++){const tor=mesh(new THREE.TorusGeometry(.22+j*.19,.018,3,36),straw,x+1.21,terrainY(x,z)+1.35,z);tor.rotation.y=Math.PI/2;}}
  // Patches of lavender punctuate the yellow and scarlet wildflowers.
  const lav=[];for(let i=0;i<450;i++){let x=(random()<.5?-1:1)*range(5.5,18),z=range(-220,130);lav.push({x,y:terrainY(x,z)+.5,z,sx:.085,sy:range(.4,.85),sz:.085,ry:random()*6.28,color:new THREE.Color().setHSL(range(.68,.76),.28,range(.48,.67))});}instances(new THREE.IcosahedronGeometry(1,1),mat('#ffffff'),lav);
  // Cool distant mountain ridges close the horizon without forming a wall.
  for(let ridge=0;ridge<3;ridge++){const positions=[],cols=[];const depth=-260-ridge*50;for(let i=0;i<40;i++){let xa=-420+i*22,xb=xa+22;let ha=32+ridge*18+Math.sin(i*.67+ridge)*20+Math.sin(i*.23)*28,hb=32+ridge*18+Math.sin((i+1)*.67+ridge)*20+Math.sin((i+1)*.23)*28;positions.push(xa,-15,depth,xb,-15,depth,xa,ha,depth,xb,-15,depth,xb,hb,depth,xa,ha,depth);for(let k=0;k<6;k++){let c=new THREE.Color(['#678a83','#759696','#93b1b1'][ridge]);cols.push(c.r,c.g,c.b);}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.computeVertexNormals();mesh(g,mat('#ffffff',{vertexColors:true,side:THREE.DoubleSide}),0,0,0).castShadow=false;}
  // A few butterflies skim the nearest blossoms.
  const butterflies=[];for(let i=0;i<12;i++){const b=new THREE.Group();b.userData.dynamic=true;group.add(b);let wings=[];for(const side of [-1,1]){let w=mesh(new THREE.PlaneGeometry(.22,.3),new THREE.MeshBasicMaterial({color:i%2?'#f5d365':'#dbe0ed',side:THREE.DoubleSide}),side*.1,0,0,b);w.rotation.x=-Math.PI/2;wings.push(w);}butterflies.push({group:b,x:range(-14,14),z:range(40,105),phase:random()*6.28,wings});}
  function update(time,dt) {
    grassWind.value=time;
    sails.rotation.z=time*.15;
    smokePuffs.forEach((m,i)=>{let life=(time*.085+i/12)%1;m.position.copy(mainHouse.chimney);m.position.x+=life*3+Math.sin(time*.3+i)*.25;m.position.y+=life*11;m.scale.setScalar(2.2+life*7.4);});
    clothes.forEach((m,i)=>{let p=m.geometry.attributes.position,b=m.userData.base;for(let j=0;j<p.count;j++){const y=b[j*3+1],x=b[j*3];p.setZ(j,Math.sin(time*1.8+x*2+i*.8)*(-y)*.09+Math.sin(time*2.6+x*4)*(-y)*.025);}p.needsUpdate=true;});
    butterflies.forEach((b,i)=>{b.group.position.set(b.x+Math.sin(time*.6+b.phase)*2,1.4+Math.sin(time*1.3+b.phase)*.5,b.z+Math.cos(time*.7+b.phase)*1.5);b.group.rotation.y=time*.4+b.phase;b.wings[0].rotation.z=Math.sin(time*15+i)*.8;b.wings[1].rotation.z=-Math.sin(time*15+i)*.8;});
  }
  // Bake stationary details by material. Cottages and fences retain their detail
  // without making each tile or window frame a separate GPU draw.
  function bakeStatic(root) {
    root.updateMatrixWorld(true);
    const inverse=root.matrixWorld.clone().invert(), buckets=new Map(), originals=[];
    function visit(object){
      if(object!==root&&object.userData.dynamic)return;
      if(object.isMesh&&!object.isInstancedMesh){
        const key=object.material.uuid+'_'+object.castShadow;
        if(!buckets.has(key))buckets.set(key,{material:object.material,cast:object.castShadow,geos:[]});
        const geo=object.geometry.clone();geo.applyMatrix4(inverse.clone().multiply(object.matrixWorld));
        // These details do not use vertex colors. Keep a consistent attribute set.
        if(!object.material.vertexColors)geo.deleteAttribute('color');
        if(!geo.attributes.uv)geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*2),2));
        buckets.get(key).geos.push(geo.index?geo.toNonIndexed():geo);originals.push(object);
      }
      for(const child of object.children)visit(child);
    }
    visit(root);
    for(const object of originals)object.removeFromParent();
    for(const entry of buckets.values()){
      const material=entry.material;
      const geo=mergeGeometries(entry.geos);if(!geo)continue;
      const m=new THREE.Mesh(geo,material);m.castShadow=entry.cast;m.receiveShadow=true;root.add(m);
    }
  }
  bakeStatic(sails);bakeStatic(group);
  return {group,update,colliders,groundHeight:terrainY};
}

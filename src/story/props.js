import * as T from 'three';
import {canoe} from '../world/ilha-velha-oficios.js';

function piece(root,g,color,x,y,z){
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.84}));
 mesh.position.set(x,y,z);root.add(mesh);return mesh;
}
function box(root,color,x,y,z,w,h,d){
 return piece(root,new T.BoxGeometry(w,h,d),color,x,y,z);
}
export function table(){
 const root=new T.Group();
 root.name='Ilha Velha · Luau da Praia';
 // 1. Woven reed beach mat underneath the feast table (with colorful caiçara fringe stripes!)
 box(root,0xc9a86d,0,.018,0,4.6,.032,3.4);
 for(const sz of [-1.45,1.45])box(root,0x2e7d7b,0,.036,sz,4.55,.012,.22);
 for(const sz of [-1.18,1.18])box(root,0xc95a38,0,.036,sz,4.55,.012,.14);

 // 2. Sturdy driftwood feast table + handwoven runner
 for(const x of [-.92,.92])for(const z of [-.38,.38])box(root,0x5f3a22,x,.39,z,.10,.78,.10);
 for(const z of [-.38,.38])box(root,0x52311c,0,.22,z,1.76,.06,.07);
 for(let i=-2;i<=2;i++)box(root,i%2?0x9e6234:0x8c552b,0,.79,i*.21,2.35,.075,.205);
 box(root,0xb54b2f,0,.834,0,.52,.012,1.10);
 for(const sz of [-.52,.52])box(root,0xf0c154,0,.836,sz,.52,.013,.06);

 // 3. Dinnerware + iconic extra empty plate for Dona Zefa's missing husband
 for(const x of [-.74,0,.74])for(const z of [-.30,.30]){
  piece(root,new T.CylinderGeometry(.158,.109,.047,20),0xffedca,x,.862,z);
  const emptySeat=(x===.74&&z===.30);
  if(!emptySeat){
   piece(root,new T.CylinderGeometry(.126,.116,.014,16),0xd98a32,x,.890,z);
   piece(root,new T.SphereGeometry(.032,8,6),0x5a7f34,x+.04,.902,z-.03);
  }
  // Rustic clay mug & green coconut with straw
  piece(root,new T.CylinderGeometry(.046,.035,.105,12),emptySeat?0x8a7d6f:0x427477,x+.20,.892,z);
 }
 // Centerpiece bubbling clay moqueca pot + ladle
 piece(root,new T.CylinderGeometry(.19,.13,.19,20),0x7c341a,0,.94,0);
 piece(root,new T.CylinderGeometry(.168,.16,.016,20),0xee9a36,0,1.038,0);
 piece(root,new T.CylinderGeometry(.016,.016,.24,6),0x593920,.14,1.08,.04).rotation.z=-.62;
 // Fresh roasted fish platter on the side
 piece(root,new T.CylinderGeometry(.18,.15,.022,16),0xe8dfc8,-.62,.85,0).scale.set(1.35,1,.78);
 piece(root,new T.SphereGeometry(.072,10,8),0x9c8f78,-.62,.885,0).scale.set(1.85,.45,.62);
 // Tropical fruit bowl: bananas, ripe mangoes & green coconuts!
 for(let i=0;i<6;i++){
  piece(root,new T.SphereGeometry(.058,10,8),i%3===0?0x4f7d32:i%2?0xf9be38:0xe88d2c,.38+i*.085,.888,(i%2-.5)*.11);
 }
 for(const [cx,cz] of [[-.98,.30],[-1.02,-.24],[.98,-.26]]){
  piece(root,new T.SphereGeometry(.088,10,8),0x4f8430,cx,.91,cz);
  piece(root,new T.CylinderGeometry(.007,.007,.16,5),0xffe29e,cx+.02,1.01,cz).rotation.z=.28;
 }

 // 4. Four rustic wooden log stools tucked neatly around the luau table
 for(const [sx,sz] of [[-.72,-1.05],[.72,-1.05],[-.72,1.05],[.72,1.05]]){
  const seat=piece(root,new T.CylinderGeometry(.24,.26,.44,10),0x6e472c,sx,.22,sz);
  seat.castShadow=true;seat.receiveShadow=true;
  piece(root,new T.CylinderGeometry(.22,.22,.02,10),0x9c6d45,sx,.445,sz);
 }

 // 5. Four tall bamboo tiki torches framing the luau + flickering flames + festive bunting string!
 const corners=[[-2.15,-1.55],[2.15,-1.55],[2.15,1.55],[-2.15,1.55]];
 const flameMeshes=[];
 const flameOuterMat=new T.MeshBasicMaterial({color:0xff7b22,transparent:true,opacity:0.92,side:T.DoubleSide});
 const flameInnerMat=new T.MeshBasicMaterial({color:0xffe46b,transparent:true,opacity:0.96,side:T.DoubleSide});
 const buntingColors=[0xe85a3c,0xf4c145,0x3da399,0xf7e9d2,0xd97336];
 const buntingMats=buntingColors.map(hex=>new T.MeshStandardMaterial({color:hex,roughness:.85,side:T.DoubleSide}));
 const flagGeo=new T.ConeGeometry(.11,.24,3);
 for(let i=0;i<corners.length;i++){
  const [tx,tz]=corners[i];
  // Bamboo pole + woven oil cup
  const pole=piece(root,new T.CylinderGeometry(.045,.058,2.15,7),0xa38748,tx,1.075,tz);
  pole.castShadow=true;
  piece(root,new T.CylinderGeometry(.092,.058,.24,8),0x6e4f28,tx,2.08,tz);
  const f1=new T.Mesh(new T.ConeGeometry(.095,.34,6),flameOuterMat);
  f1.position.set(tx,2.34,tz);root.add(f1);
  const f2=new T.Mesh(new T.ConeGeometry(.052,.22,6),flameInnerMat);
  f2.position.set(tx,2.29,tz);root.add(f2);
  flameMeshes.push({f1,f2,phase:i*1.7});
  // Overhead twine & colorful woven festive pennants (bandeirinhas — shared materials!)
  const [nx,nz]=corners[(i+1)%corners.length];
  const segs=7;
  for(let s=0;s<segs;s++){
   const t=(s+.5)/segs;
   const sag=Math.sin(t*Math.PI)*.24;
   const bx=tx+(nx-tx)*t,bz=tz+(nz-tz)*t,by=1.96-sag;
   const yaw=Math.atan2(nx-tx,nz-tz);
   const flag=new T.Mesh(flagGeo,buntingMats[(i+s)%buntingMats.length]);
   flag.position.set(bx,by-.10,bz);
   flag.rotation.set(Math.PI,yaw,0);
   root.add(flag);
  }
 }
 // Warm torch fill light over the luau table & NPC faces (soft glow even at dawn/dusk!)
 const tl=new T.PointLight(0xffb45c,2.2,18,1.5);
 tl.position.set(0,2.25,-0.55);
 root.add(tl);
 root.userData.tick=(time,daylight=1)=>{
  const nightBoost=Math.max(0.28,Math.min(1.0,(1.15-daylight)*1.1));
  for(const {f1,f2,phase} of flameMeshes){
   const fl=0.84+0.18*Math.sin(time*11.5+phase)+0.10*Math.cos(time*19.2+phase*1.7);
   f1.scale.set(0.92+0.12*Math.sin(time*8+phase),fl,0.92+0.12*Math.cos(time*9+phase));
   f2.scale.set(1,0.88+0.16*Math.cos(time*14+phase),1);
  }
  tl.intensity=(4.8+0.65*Math.sin(time*9.2))*nightBoost;
 };
 return root;
}
export function reserveRod(){
 const g=new T.Group();
 piece(g,new T.CylinderGeometry(.005,.014,1.93,10),0x382612,0,.965,0);
 piece(g,new T.CylinderGeometry(.022,.022,.42,10),0xba7940,0,.21,0);
 piece(g,new T.CylinderGeometry(.077,.077,.09,16),0x32565b,0,.38,.078).rotation.z=Math.PI/2;
 g.rotation.z=.15;return g;
}
export function parcel(id){
 const g=new T.Group();
 if(id==='firmino')box(g,0xc58145,0,.06,0,.85,.12,.23);
 if(id==='zefa')piece(g,new T.SphereGeometry(.14,12,8),0xeee1c1,0,.125,0);
 if(id==='lourdes'){
  box(g,0x296e78,0,.06,0,.22,.12,.15);
  for(let i=-2;i<=2;i++)box(g,0xffffff,i*.036,.125,0,.022,.023,.12);
 }
 if(id==='marina')piece(g,new T.ConeGeometry(.106,.27,12),0xffbf98,0,.107,0).rotation.z=1.35;
 return g;
}
export function storyCanoe(boat){
 const root=new T.Group(),b={positions:[],colors:[],uv:[]};
 canoe(b,(_,x,y,z,w,h,d,c)=>box(root,c,x,y,-z,w,h,d),0,0,0x266161);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(b.positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(b.colors,3));geo.computeVertexNormals();
 root.add(new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})));
 const original=[];
 boat.model.traverse(o=>{if(o.isMesh&&o.visible)original.push(o)});
 boat.model.add(root);
 return active=>{root.visible=active;for(const mesh of original)mesh.visible=!active};
}

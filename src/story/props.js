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
 for(const x of [-.88,.88])for(const z of [-.34,.34])box(root,0x6b4229,x,.39,z,.09,.78,.09);
 for(let i=-2;i<=2;i++)box(root,0x995f32,0,.79,i*.205,2.2,.075,.2);
 box(root,0xaf4d31,0,.833,0,.47,.01,1.03);
 for(const x of [-.7,0,.7])for(const z of [-.3,.3]){
  piece(root,new T.CylinderGeometry(.158,.109,.047,24),0xffedca,x,.861,z);
  if(x!==.7||z!==.3)piece(root,new T.CylinderGeometry(.13,.12,.008,20),0xd68b38,x,.889,z);
  piece(root,new T.CylinderGeometry(.047,.035,.105,14),0x427477,x+.21,.89,z);
 }
 piece(root,new T.CylinderGeometry(.176,.125,.17,24),0x883e21,0,.93,0);
 piece(root,new T.CylinderGeometry(.155,.15,.012,24),0xe79839,0,1.017,0);
 for(let i=0;i<5;i++)piece(root,new T.SphereGeometry(.063,12,8),i%2?0xf9b735:0x9fbd47,.35+i*.1,.892,0);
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

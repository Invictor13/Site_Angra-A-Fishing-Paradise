import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculptBlock } from './ilha-velha-rochas.js';
import { frondTuft } from './granite-growth.js';
import { mound, seaFan, sponge } from './reef-garden.js';
import { ribbons } from './meadow.js';
import { bedHeight, bonfimEcology, bonfimEcologyWeight, habitatAtRoll } from './seabed-field.js';

const stones={
  Rocha_Litoral_Pico:{rx:1.42,ry:1.83,rz:1.08,seed:916,exponent:2.12,planeCount:10,strataAmp:.14,baseFlare:.36,topFlatten:.04,biasX:.26,fluteAmp:.055},
  Rocha_Litoral_Crista:{rx:1.66,ry:1.18,rz:1.02,seed:371,exponent:2.48,planeCount:8,strataAmp:.16,baseFlare:.28,topFlatten:.19,biasZ:-.21},
  Rocha_Litoral_Seixo:{rx:.42,ry:.24,rz:.32,seed:431,exponent:2.1,planeCount:5,strataAmp:.035,baseFlare:.08,topFlatten:.12},
  Rocha_Litoral_Bloco:{rx:1.02,ry:.72,rz:.76,seed:735,exponent:2.8,planeCount:9,strataAmp:.095,biasX:.12},
  Rocha_Litoral_Laje:{rx:1.27,ry:.38,rz:.89,seed:829,exponent:3.1,planeCount:8,strataAmp:.12,topFlatten:.45},
  Rocha_Litoral_Dobra:{rx:.87,ry:1.03,rz:.7,seed:546,exponent:2.9,planeCount:8,strataAmp:.14,biasZ:.22},
};

function rockGeometry(name,far){
  const geo=sculptBlock({...stones[name],detail:far?3:8,originDrop:.82});
  // Seat the solid body just under the same terrain triangle as its root.
  geo.computeBoundingBox();geo.computeBoundingSphere();return geo;
}

function stoneMaterial(){
  const material=new MeshStandardMaterial({name:'Rocha_Litoral',vertexColors:true,color:new Color(.46,.43,.36),roughness:.9});
  material.userData.coastalStone=true;
  return material;
}

// Sample the true shoulders of both rock LODs once. The attachment roots
// are slightly embedded in the lower of the two meshes, never floating when
// the distant silhouette replaces the near silhouette.
function coastalSockets(full,low){
  full.updateMatrixWorld(true);low.updateMatrixWorld(true);
  const box=full.geometry.boundingBox,ray=new Raycaster(),down=new Vector3(0,-1,0);
  const center=box.getCenter(new Vector3()),size=box.getSize(new Vector3());
  const sockets=[];
  for(const [u,v] of [[-.43,-.12],[.42,-.23],[-.18,.43],[.16,.12],[.08,-.53],[.51,.32],[-.5,.32],[0,.56]]){
    ray.set(new Vector3(center.x+u*size.x*.47,box.max.y+1,center.z+v*size.z*.47),down);
    const a=ray.intersectObject(full,false)[0],b=ray.intersectObject(low,false)[0];
    if(!a||!b)continue;
    const normal=(a.normal??a.face.normal).clone().normalize();
    if(normal.y<.14)continue;
    const point=a.point.clone();point.y=Math.min(a.point.y,b.point.y)-.026;
    sockets.push({point,normal});
  }
  // Stagger radial samples on two tiers. Both LODs must contain the root.
  if(/Pico|Crista/.test(full.name)){
    for(let i=0;i<16;i++){
      const a=i*2.4,dir=new Vector3(Math.cos(a),.24,Math.sin(a)).normalize();
      const origin=new Vector3(center.x,box.max.y*(.19+.36*(i%2)),center.z).addScaledVector(dir,4);
      ray.set(origin,dir.clone().negate());
      const hi=ray.intersectObject(full,false)[0],lo=ray.intersectObject(low,false)[0];
      if(!hi||!lo||Math.abs(hi.distance-lo.distance)>.19)continue;
      const normal=(hi.normal??hi.face.normal).clone().normalize();
      if(normal.y<-.08)continue;
      const point=ray.ray.at(Math.max(hi.distance,lo.distance)+.035,new Vector3());
      if(sockets.every(s=>s.point.distanceTo(point)>.39))sockets.push({point,normal});
    }
  }
  return sockets;
}

function spongeColony(far){
  const parts=[];
  for(const [x,z,h,r,a] of [[0,0,.82,1,.1],[-.19,.12,.51,.76,1.9],[.20,.10,.65,.86,-1.4],[.04,-.20,.37,.65,.7]]){
    const g=sponge(far?7:16);g.scale(r,h,r);g.rotateY(a);g.translate(x,0,z);parts.push(g);
  }
  const merged=mergeGeometries(parts);for(const g of parts)g.dispose();return merged;
}

function lobedCoral(far){
  const parts=[];
  for(const [x,z,y,r,h] of [[0,0,.16,.32,.25],[-.23,.06,.12,.22,.18],[.22,-.08,.15,.24,.24],[.13,.23,.10,.20,.15],[-.10,-.23,.08,.19,.14]]){
    const g=mound(far?8:18);g.scale(r,h,r*.87);g.translate(x,y,z);parts.push(g);
  }
  const merged=mergeGeometries(parts);for(const g of parts)g.dispose();return merged;
}

// Irregular layered plates with radial ribs and natural curled edges, rather
// than a stack of flat discs. The far version retains each plate silhouette.
function plateCoral(far){
  const xyz=[],colors=[],uv=[],indices=[],segments=far?13:36,rings=far?2:5;
  for(const [x,z,y,r,phase] of [[0,0,.06,.43,.3],[-.14,.05,.21,.32,2.1],[.13,-.09,.35,.26,4.1]]){
    const start=xyz.length/3;
    for(let row=0;row<=rings;row++)for(let col=0;col<=segments;col++){
      const t=.035+.965*row/rings,a=col/segments*Math.PI*2;
      const edge=1+.14*Math.sin(5*a+phase)+.075*Math.cos(9*a-phase);
      const radius=r*t*edge;
      const curl=t*t*(.13+.045*Math.sin(6*a+phase))+.018*t*Math.sin(15*a+phase);
      xyz.push(x+radius*Math.cos(a),y+curl,z+radius*Math.sin(a)*.88);
      const light=.49+.44*t+.075*Math.cos(15*a+phase)*t;
      colors.push(light,light*.95,light*.84);uv.push(col/segments,t);
      if(row===rings||col===segments)continue;
      const i=start+row*(segments+1)+col,b=i+segments+1;
      indices.push(i,i+1,b+1,i,b+1,b);
    }
  }
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new Float32BufferAttribute(colors,3));g.setAttribute('uv',new Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();return g;
}

// Shared silhouettes and materials, built once, not for each tile or camera.
export function installCoastalKit(templates,underwater){
  const add=(name,near,far,material)=>{
    underwater.shade(material);
    for(const [suffix,geo] of [['',near],['_LOD',far]]){
      geo.computeBoundingBox();geo.computeBoundingSphere();
      const mesh=new Mesh(geo,material);mesh.name=name+suffix;
      // Decorative algae and polyps never participate in the physics world.
      mesh.userData.decorative=!name.startsWith('Rocha_');
      templates.set(mesh.name,mesh);
    }
  };
  const stone=stoneMaterial();
  for(const name of Object.keys(stones)){
    add(name,rockGeometry(name,false),rockGeometry(name,true),stone);
    templates.get(name).userData.sockets=coastalSockets(templates.get(name),templates.get(name+'_LOD'));
  }
  for(const [name,red] of [['Alga_Litoral_Oliva',false],['Alga_Litoral_Rubra',true]]){
    const material=new MeshStandardMaterial({name:'Alga_Bonfim',vertexColors:true,side:DoubleSide,roughness:.72});
    add(name,frondTuft(red,false),frondTuft(red,true),material);
  }
  const brain=detail=>{const g=mound(detail);g.scale(.48,.29,.43);g.translate(0,.19,0);return g;};
  add('Coral_Litoral_Cerebro',brain(28),brain(12),new MeshStandardMaterial({name:'Coral_Cerebro',vertexColors:true,color:new Color(.8,.59,.34),roughness:.83}));
  add('Coral_Litoral_Esponja',spongeColony(false),spongeColony(true),new MeshStandardMaterial({name:'Coral_Esponja',vertexColors:true,side:DoubleSide,color:new Color(.74,.37,.16),roughness:.85}));
  add('Gorgonia_Litoral',seaFan(2),seaFan(2,true),new MeshStandardMaterial({name:'Gorgonia_Bonfim',vertexColors:true,side:DoubleSide,roughness:.8}));
  const leaf=(color)=>new MeshStandardMaterial({name:'Alga_Bonfim',vertexColors:true,side:DoubleSide,color:new Color(color),roughness:.65});
  add('Alga_Litoral_Capim',ribbons(false,10,7),ribbons(false,4,3),leaf(0xc1d18e));
  const sargaco=far=>{const g=frondTuft(true,far);g.scale(1.48,1.45,1.48);return g;};
  add('Alga_Litoral_Sargaco',sargaco(false),sargaco(true),leaf(0xc5a36a));
  const polyp=color=>new MeshStandardMaterial({name:'Coral_Lobado',vertexColors:true,side:DoubleSide,color:new Color(color),roughness:.79});
  add('Coral_Litoral_Lobado',lobedCoral(false),lobedCoral(true),polyp(0xb9a486));
  add('Coral_Litoral_Placa',plateCoral(false),plateCoral(true),polyp(0xbd9478));
}

export function coastalWeight(x,z){return bonfimEcologyWeight(x,z);}

// Sandy shallows -> isolated granite/seaweed -> offshore mixed reef.
// The seed grid is shared across tiles; colonies cannot change with camera state.
export function coastalPatch(x,z,depth,grade,draw){
  if(depth<.85||grade>1.15)return [];
  const eco=bonfimEcology(x,z,depth,grade);
  if(!eco)return [];
  const {weights:w,channel,cover,patch,strike,reefGate}=eco;
  const kind=channel>.73?'sand':habitatAtRoll(eco,draw(0));
  const result=[];
  const emit=(name,dx,dz,scale,solid=false,formation=null,attachments=null)=>{
    const u=x+dx,v=z+dz;
    // Leave the authored shelter's swimming lane clear.
    if(Math.hypot(u-10,v+23.75)<3.2)return;
    result.push({name,x:u,z:v,scale,solid,formation,attachments,kind});
  };
  const along=(u,v)=>[Math.cos(strike)*u-Math.sin(strike)*v,Math.sin(strike)*u+Math.cos(strike)*v];
  if(kind==='sand'){
    // Breezy protected coves remain mostly uninterrupted sediment.
    if(cover<.20||draw(1)>.27+.46*patch-.23*channel)return result;
    emit('Rocha_Litoral_Seixo',0,0,.35+.84*draw(2));
    if(draw(3)<.38){const a=draw(4)*Math.PI*2;emit('Rocha_Litoral_Seixo',Math.cos(a)*.67,Math.sin(a)*.67,.29+.3*draw(5));}
    if(depth>1.7&&channel<.42&&draw(6)<.15+.36*w.meadow)emit('Alga_Litoral_Capim',.46,-.58,.34+.27*draw(7));
    return result;
  }
  if(kind==='meadow'){
    if(cover<.23||channel>.62)return result;
    const count=Math.round(10+16*w.meadow+4*patch);
    for(let i=0;i<count;i++){
      const a=i*2.4+.33*draw(10+i),r=.26+.43*Math.sqrt(i);
      const [dx,dz]=along(Math.cos(a)*r,Math.sin(a)*r*.58);
      const name=i%7===0?'Alga_Litoral_Sargaco':i%5===0?'Alga_Litoral_Oliva':'Alga_Litoral_Capim';
      emit(name,dx,dz,.36+.46*draw(30+i),false,{shape:[1.12,.85,.86],strike});
    }
    return result;
  }
  // Exposed granite forms aligned ledges. Coral-rich ledges are the same
  // hard substrate, but with encrusting polyps on real rock shoulders.
  if(depth<1.65||channel>.55||cover<.24||draw(1)>.57+.36*patch)return result;
  const coral=kind==='reef'&&reefGate>.16;
  const choices=coral?['Coral_Litoral_Cerebro','Coral_Litoral_Lobado','Coral_Litoral_Placa','Coral_Litoral_Esponja','Gorgonia_Litoral','Alga_Litoral_Rubra']:
    ['Alga_Litoral_Oliva','Alga_Litoral_Sargaco','Alga_Litoral_Rubra'];
  const rocks=coral?2:(draw(2)<.59?2:1);
  for(let i=0;i<rocks;i++){
    const [dx,dz]=i?along((draw(3)<.5?-1:1)*(1.37+.38*draw(4)),.35*(draw(5)-.5)):[0,0];
    const name=coral?(i?'Rocha_Litoral_Crista':draw(7)<.73?'Rocha_Litoral_Pico':'Rocha_Litoral_Crista'):draw(7+i)<.44?'Rocha_Litoral_Laje':draw(9+i)<.48?'Rocha_Litoral_Bloco':'Rocha_Litoral_Dobra';
    const scale=(i?.66:.92)+(i?.30:.38)*draw(11+i);
    const growths=[];
    const n=coral?(i?10:17):(depth>2.2?(i?1:2):0);
    for(let j=0;j<n;j++){
      const selected=coral&&j>=8?['Coral_Litoral_Cerebro','Coral_Litoral_Esponja','Coral_Litoral_Cerebro','Alga_Litoral_Oliva','Gorgonia_Litoral','Coral_Litoral_Lobado'][(j+i)%6]:coral&&j===0?'Coral_Litoral_Cerebro':choices[Math.floor(draw(24+i*8+j)*choices.length)];
      const height=selected==='Gorgonia_Litoral'?.55+.30*draw(42+i*8+j):.38+.33*draw(42+i*8+j);
      growths.push({name:selected,socket:j,scale:height*(coral?1.22:1),turn:draw(58+i*8+j)});
    }
    emit(name,dx,dz,scale,true,{shape:coral?[1.06,1.03,1]:[1.10,.94,.91],strike:strike+.18*(draw(14+i)-.5)},growths);
  }
  // Fine rubble and soft fronds collect at the exposed foot, not on flat sand
  // throughout the biome. One or two smaller rocks outline the outcrop.
  for(let i=0;i<3;i++)if(draw(80+i)<.63){
    const a=i*2.4+draw(84+i),r=1.48+.58*draw(88+i);
    const [dx,dz]=along(Math.cos(a)*r,Math.sin(a)*r*.77);
    emit(i===1&&depth>2.4?'Alga_Litoral_Oliva':'Rocha_Litoral_Seixo',dx,dz,.30+.44*draw(92+i));
  }
  return result;
}

// A recognisable granite refuge with a free central channel for the garoupas.
export function coastalShelter(site){
  const group=new Group();group.name='Habitat_Costao';
  const rocks=new Group();rocks.name='Abrigo_Litoral';group.add(rocks);
  const stone=stoneMaterial();
  const bowl=[[-1.65,.12,'Rocha_Litoral_Dobra',1.19], [1.55,-.38,'Rocha_Litoral_Bloco',1.32], [0,-1.55,'Rocha_Litoral_Laje',1.18], [-2.46,-1.1,'Rocha_Litoral_Laje',.74], [2.3,.75,'Rocha_Litoral_Seixo',.95]];
  for(const [dx,dz,name,scale] of bowl){
    const x=site.x+dx,z=site.z+dz,ground=bedHeight(x,z);
    if(ground>-.8)continue;
    const g=rockGeometry(name,false),mesh=new Mesh(g,stone);
    mesh.name=name;mesh.position.set(x,ground-.06,z);mesh.rotation.y=dx*.74;
    mesh.scale.setScalar(Math.min(scale,(-ground-.38)/Math.max(.1,g.boundingBox.max.y)));
    rocks.add(mesh);
  }
  const leaves=new MeshStandardMaterial({name:'Alga_Bonfim',vertexColors:true,side:DoubleSide,color:0x84934f,roughness:.75});
  const redLeaves=new MeshStandardMaterial({name:'Alga_Bonfim',vertexColors:true,side:DoubleSide,color:0x97614a,roughness:.75});
  for(const [dx,dz,red,size] of [[-2.4,.65,false,.56],[2.35,-.8,true,.49],[-1.5,-2.35,false,.44]]){
    const x=site.x+dx,z=site.z+dz,y=bedHeight(x,z);
    if(y> -1.2)continue;
    const mesh=new Mesh(frondTuft(red,false),red?redLeaves:leaves);
    mesh.name='Alga_Litoral_Abrigo';mesh.position.set(x,y-.03,z);
    mesh.scale.setScalar(Math.min(size,(-y-.38)*.75));mesh.rotation.y=dx;
    group.add(mesh);
  }
  return {group,rocks};
}

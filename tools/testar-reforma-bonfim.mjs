import assert from 'node:assert/strict';
import { Matrix4, Vector3, Scene, Box3, PerspectiveCamera, Mesh } from 'three';
import { loadBonfim } from '../src/world/bonfim.js';
import { ProceduralSeabed } from '../src/world/procedural-seabed.js';
import { Underwater } from '../src/world/underwater.js';
import { coastalPatch, coastalShelter, coastalWeight } from '../src/world/coastal-reef.js';
import { DiveHabitats, sites } from '../src/world/dive-habitats.js';
import { bedHeight, bonfimEcology, bankCover } from '../src/world/seabed-field.js';
import { tourStations } from '../src/core/auto-tour.js';

async function test(){
  const scene=new Scene();
  const {model}=await loadBonfim(scene);
  model.traverse(o=>assert(!((o.name.startsWith('Recife')&&o.name.includes('afloramentos'))||o.name.startsWith('Veg_Algas_e_capim_marinho')),o.name));
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  const tours=tourStations.filter(station=>station.id==='bonfim-litoral'||station.id.startsWith('bonfim-bioma-'));
  assert.equal(tours.length,4);
  const camera=new PerspectiveCamera();
  for(const tour of tours)for(let t=0;t<20;t+=.1){
    tour.pose(camera,t,0);
    assert(camera.position.y<-.35&&camera.position.y>bedHeight(camera.position.x,camera.position.z)+.5,'tour clearance');
  }
  for(const [name,mesh] of bed.templates){
    if(!name.includes('_Litoral')||name.endsWith('_LOD'))continue;
    const low=bed.templates.get(name+'_LOD');
    assert(low,name+' LOD');
    assert(mesh.geometry.attributes.position.array.every(Number.isFinite),name);
    assert(mesh.geometry.index.count>low.geometry.index.count,name+' LOD simplification');
  }
  assert(coastalWeight(18,10)===1&&coastalWeight(90,0)===0);
  assert.equal(coastalPatch(18,10,.4,.1,()=>.5).length,0);
  const shelter=coastalShelter(sites.find(s=>s.id==='Costao'));
  assert(shelter.rocks.children.length>=3,'new shelter at the actual seabed');
  const bounds=new Box3().setFromObject(shelter.rocks);
  assert(bounds.max.y<-.25,'the refuge must be submerged');
  assert(bounds.max.x-bounds.min.x>2,'room between stones');
  const collision={islands:[]};
  const silver=bed.templates.get('Fauna_Prata');
  const habitats=new DiveHabitats(scene,bed.underwater,new Map([['Parati',new Mesh(silver.geometry,silver.material)]]),collision);
  await habitats.load();
  assert(habitats.model.getObjectByName('Abrigo_Litoral'));
  assert.equal(collision.islands.length,1);
  assert.equal(habitats.groups.reduce((n,g)=>n+g.fish.length,0),7);
  const matrix=new Matrix4(),position=new Vector3();
  let stone=0,coral=0,algae=0,solid=0,shallowCoral=0,attached=0,flanks=0;
  const snapshots=new Map();
  for(let z=-2;z<=1;z++)for(let x=-2;x<=1;x++){
    bed.build(x,z);const tile=bed.chunks.get(`${x},${z}`);
    for(const mesh of tile.children){
      if(!mesh.isInstancedMesh||mesh.name.endsWith('_LOD')||!mesh.name.includes('_Litoral'))continue;
      const kind=mesh.name.startsWith('Rocha')?'stone':mesh.name.startsWith('Alga')?'algae':'coral';
      if(kind==='stone')stone+=mesh.count;
      else if(kind==='algae')algae+=mesh.count;
      else coral+=mesh.count;
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);position.setFromMatrixPosition(matrix).add(tile.position);
        assert(position.y<-.7,mesh.name);
        const anchor=(tile.userData.coastAnchors??[]).find(a=>a.name===mesh.name&&a.point.distanceTo(position.clone().sub(tile.position))<.002);
        if(anchor){
          attached++;
          if(kind==='coral'&&anchor.normal.y<.65&&/Pico|Crista/.test(anchor.parent))flanks++;
          const local=anchor.point.clone().applyMatrix4(anchor.parentMatrix.clone().invert());
          const sockets=bed.templates.get(anchor.parent).userData.sockets;
          assert(sockets.some(socket=>socket.point.distanceTo(local)<.003),mesh.name+' actual rock socket');
          assert(anchor.normal.length()>.99);
        }else assert(Math.abs(position.y-bedHeight(position.x,position.z))<.4,mesh.name+' root');
        if(kind==='coral'&&(!anchor||anchor.parentMatrix.elements[13]+tile.position.y>-3.7))shallowCoral++;
        if(kind==='stone'&&Math.hypot(position.x,position.z)<25) snapshots.set(`${position.x},${position.z}`,mesh.name);
      }
    }
    for(const rock of tile.userData.rocks??[]){assert(rock.tree,'missing solid collider');solid++;}
  }
  assert(stone>20&&algae>5&&coral>5,`coastal ecology: ${stone}/${algae}/${coral}`);
  assert(snapshots.size>3,'some stones remain visible near the coast');
  assert(flanks>15,'colonies must cover steep rock faces');
  assert(attached>80,'rock-supported ecology');
  for(const [x,z,kind] of [[18,10,'sand'],[24,-28,'granite'],[44,-15,'reef'],[-28,24,'meadow']]){
    const eco=bonfimEcology(x,z,-bedHeight(x,z));
    assert.equal(eco.kind,kind,JSON.stringify(eco));
    assert(Math.abs(Object.values(eco.weights).reduce((a,b)=>a+b,0)-1)<1e-8);
  }
  assert.equal(shallowCoral,0,'new coral colonies must not crowd the shallows');
  console.log(`Bonfim: ${stone} modern stones, ${algae} algae, ${coral} coastal reef organisms, ${solid} solid placements; ${snapshots.size} stones near shore; ${attached} rock-supported growths`);
}
test().catch(error=>{console.error(error);process.exitCode=1;});

import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene} from 'three';
import {visibleWater,surfaceOceanVisibility,bonfimGrowth,bonfimModel} from '../src/world/coastal-ocean.js';
import {bedHeight} from '../src/world/seabed-field.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {Underwater} from '../src/world/underwater.js';
import {Wake} from '../src/world/wake.js';
import {tourStations} from '../src/core/auto-tour.js';

async function test(){
const sea=0;
assert.equal(surfaceOceanVisibility({x:18,y:2,z:10},sea,()=>-4),1);
assert.equal(surfaceOceanVisibility({x:18,y:12,z:10},sea,()=>-4),0);
assert.equal(surfaceOceanVisibility({x:450,y:2,z:800},sea,()=>-40),0);
assert.equal(surfaceOceanVisibility({x:1290,y:2,z:75},sea,()=>-40,()=>-3),1);
assert(bonfimGrowth(19,0,7)<bonfimGrowth(32,0,7));
assert(bonfimGrowth(40,0,1)<bonfimGrowth(40,0,7));
assert.equal(bonfimGrowth(47,0,8),1);

const scene=new Scene();
const ocean={seaLevel:0,time:0,wake:new Wake(),surface:()=>0,
  uniforms:{immersed:{value:0},surfaceVisibility:{value:1}}};
const bed=new ProceduralSeabed(scene,new Underwater(scene,ocean));
await bed.prepare();
for(const old of ['Rocha_Bloco','Rocha_Espigao','Rocha_Estrato','Rocha_Laje','Alga_Capim',
  'Alga_Leque','Coral_Roseta','Coral_Colonia','Coral_Tubos','Coral_Ramos','Coral_Placa','Gorgonia_Solar']){
  const modern=bonfimModel(old);
  assert.notEqual(modern,old);
  assert(bed.templates.has(modern),modern);
}

const camera=new PerspectiveCamera(64,1.6,.045,2400);
const tour=tourStations.find(station=>station.id==='oceano-continuo');
let above=false,below=false;
for(let t=0;t<24;t+=.1){
  tour.pose(camera,t,sea);
  above||=camera.position.y>1;
  below||=camera.position.y< -1;
  assert(camera.position.y>bedHeight(camera.position.x,camera.position.z)+.5);
}
assert(above&&below);
camera.position.set(18,2,10);
camera.lookAt(20,-3,10);
const visibility=surfaceOceanVisibility(camera.position,sea,bedHeight);
for(let i=0;i<10;i++){
  camera.updateMatrixWorld();
  assert.equal(bed.update(camera,false,i/60,1080,visibility),null);
}
assert(bed.group.visible,'surface view must include the real seabed');
assert(bed.chunks.size>0 && bed.chunks.size<=9);
assert(bed.life.visible.length>0 && bed.life.visible.length<=3);
assert(bed.chunks.size<9,'surface view must defer distant tiles');
const tiles=new Map(bed.chunks);
assert(visibleWater(camera,sea,()=>-2));
assert(!visibleWater(camera,sea,()=>.3),'dry beach');
camera.lookAt(18,8,9);
camera.updateMatrixWorld();
assert(!visibleWater(camera,sea,()=>-2),'sky cannot expose the bottom');
const queued=bed.pending.length;
for(let frame=0;frame<60;frame++)bed.update(camera,false,frame/60,1080,0);
assert.equal(bed.pending.length,queued);
assert.equal(bed.chunks.size,tiles.size);
assert(!bed.group.visible);
camera.lookAt(20,-3,10);
camera.updateMatrixWorld();
bed.life.coastFloor=()=>.15;
bed.update(camera,false,.99,1080,visibility);
for(const batch of bed.life.batches.values())assert.equal(batch.count,0,'no school on dry sand');
bed.life.coastFloor=undefined;
const floor=bed.relief.groundAt(19,10);

// Crossing does not clear, rebuild or swap the local physical world.
ocean.uniforms.immersed.value=1;
camera.position.y=-.5;
camera.lookAt(20,-3,10);
camera.updateMatrixWorld();
bed.update(camera,true,1,1080,visibility);
for(const [key,tile] of tiles)assert.equal(bed.chunks.get(key),tile);
assert.equal(bed.relief.groundAt(19,10),floor);
assert(bed.life.visible.length<=7);

ocean.uniforms.immersed.value=0;
camera.position.set(18,15,10);
bed.update(camera,false,2,1080,0);
assert(!bed.group.visible,'high cameras must not draw unnecessary sea life');
console.log('Ocean continuum: visibility, habitat kit, budgets and same-tile crossing OK');
}
test().catch(error=>{console.error(error);process.exitCode=1;});

import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera} from 'three';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {meadowPassage} from '../src/core/sand-review.js';
import {coastalMixture,bedHeight,meadowDensity,chunkSize} from '../src/world/seabed-field.js';

for(let i=0;i<=720;i++){
  const {x,y,z}=meadowPassage(i*Math.PI/360);
  assert(y-bedHeight(x,z)>.65 && y<-.5,'swim clearance');
  const {sand,reef,granite}=coastalMixture(x,z);
  assert(Math.abs(sand+reef+granite-1)<1e-6);
  assert(Math.min(sand,reef,granite)>=0);
}
for(let z=38;z<=72;z++){
  assert.equal(meadowDensity(-20,z),0);
  assert(Math.abs(meadowDensity(-22.001,z)-meadowDensity(-21.999,z))<.01);
}
const sea={baseSeaLevel:0,seaLevel:0,uniforms:{immersed:{value:1}}};
const scene=new Scene(),camera=new PerspectiveCamera();
const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
function sample(x,z){
  camera.position.set(x,bedHeight(x,z)+1,z);
  for(let i=0;i<10;i++){sea.seaLevel=.065*Math.cos(i);bed.update(camera,true,i*.05);}
  let edges=0;
  const worldRoots=new Set();
  const result=[];
  for(const tile of bed.chunks.values()){
    assert.equal(tile.position.y,sea.baseSeaLevel);
    const tx=tile.position.x/chunkSize,tz=tile.position.z/chunkSize;
    const geo=tile.children[0].geometry;
    const n=chunkSize+1;
    for(const [dx,dz] of [[1,0],[0,1]]){
      const next=bed.chunks.get((tx+dx)+','+(tz+dz));
      if(!next)continue;
      edges++;
      for(let t=0;t<n;t++){
        const b=dx?t*n:t,a=b+(dx?1:n)*chunkSize;
        for(const key of ['position','normal','color','habitat']){
          const left=geo.attributes[key],right=next.children[0].geometry.attributes[key];
          for(let j=0;j<3;j++){
            if(key==='position' && j!==1)continue;
            assert(Math.abs(left.array[3*a+j]-right.array[3*b+j])<1e-5,key+' seam at '+tx+','+tz);
          }
        }
      }
    }
    for(const batch of tile.children){
      const m=batch.userData.original?.matrices;
      if(!m||batch.userData.far)continue;
      for(let k=0;k<m.length;k+=16){
        const inside=m[k+12]>=0 && m[k+12]<chunkSize && m[k+14]>=0 && m[k+14]<chunkSize;
        if(!inside){
          const anchor=(tile.userData.coastAnchors??[]).find(a=>a.name===batch.name&&Math.hypot(a.point.x-m[k+12],a.point.y-m[k+13],a.point.z-m[k+14])<.002);
          assert(anchor, 'outside tile '+batch.name+' '+[tx,tz,m[k+12],m[k+13],m[k+14]].join(',')+' anchors '+(tile.userData.coastAnchors??[]).length);
          const parent=anchor.parentMatrix.elements;
          assert(parent[12]>=0&&parent[12]<chunkSize&&parent[14]>=0&&parent[14]<chunkSize);
        }
        const root=[batch.name,tile.position.x+m[k+12],m[k+13],tile.position.z+m[k+14]].map(v=>typeof v==='number'?v.toFixed(5):v).join('/');
        assert(!worldRoots.has(root),'duplicate world root');
        worldRoots.add(root);
        result.push([tx,tz,batch.name,m[k+12],m[k+14]].join('/'));
      }
    }
  }
  assert.equal(edges,12);
  return result.sort();
}
bed.prepare().then(()=>{
  const first=sample(-32,54);
  assert(first.length);
  sample(375,-370);
  sample(-400,285);
  assert.deepEqual(sample(-32,54),first);
}).catch(e=>{console.error(e);process.exitCode=1;});

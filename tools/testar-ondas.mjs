import assert from 'node:assert/strict';
import {Object3D, Vector3} from 'three';
import {Boat} from '../src/navigation/boat.js';
import {waveHeight} from '../src/world/waves.js';
import {coastalLift,createSplashPool} from '../src/world/breakers.js';
import {climates} from '../src/world/weather.js';

const port={moor:new Vector3(18,0,24),landing:new Vector3(18,0,23)};
for(const speed of [0,7.2]){
  let previous=0;
  for(const climate of ['Brisa','Chuva','Temporal']){
    const state=climates[climate][2];
    const u={seaState:{value:state},gust:{value:0}};
    const ocean={time:0,uniforms:u,surface(x,z){return waveHeight(x,z,this.time,state,u.gust.value)}};
    const boat=new Boat({boat:new Object3D()},[port],null,ocean);
    boat.speed=speed;
    boat.anchored=!speed;
    let sum=0, tilt=0, error=0;
    for(let i=0;i<7200;i++){
      ocean.time=i/60;
      u.gust.value=climate==='Temporal'?.5+.5*Math.sin(ocean.time):0;
      boat.position.z-=speed/60;
      boat.pose(1/60);
      const {rotation:r,position:p}=boat.model;
      sum+=p.y*p.y;
      error=Math.max(error,Math.abs(p.y-ocean.surface(p.x,p.z)));
      tilt=Math.max(tilt,Math.abs(r.x),Math.abs(r.z));
    }
    assert(sum>previous && tilt<=.35 && error<.4);
    previous=sum;
    console.log(climate,speed,'m/s RMS, inclinação máx, erro vertical máx',Math.sqrt(sum/7200),tilt,error);
    u.coastBounds={value:{x:0,y:2,z:2,w:2}};
    u.coastDistance={value:{image:{width:2,height:2,data:new Uint8Array([0,0,0,0])}}};
    assert.equal(coastalLift(u,4,0,0),0);
    assert(Number.isFinite(coastalLift(u,1,1,1)));
  }
}

// Sample a fixed coastal transect at 4.2 m, including quiet intervals between sets.
const coast={coastBounds:{value:{x:0,y:2,z:2,w:2}},coastDistance:{value:{image:{width:2,height:2,data:new Uint8Array(4).fill(134)}}},seaState:{value:0},gust:{value:.4}};
let lastPeak=-1;
for(const state of [.1,.55,1]){
  coast.seaState.value=state;
  let peak=0,previous=0;
  for(let i=0;i<3600;i++){
    const y=coastalLift(coast,1,1,i/60,0);
    assert(Number.isFinite(y)&&Math.abs(y)<1.65);
    if(i)assert(Math.abs(y-previous)<.06);
    peak=Math.max(peak,y);previous=y;
  }
  assert(peak>lastPeak);lastPeak=peak;
  console.log('Coastal peak',state,peak);
}

assert(lastPeak>1.25,'storm breaker must exceed the former low crest');
const pool=createSplashPool(new Object3D(),{},0);
pool.emit(new Vector3(8,.4,9),24,3);
const attrs=pool.points.geometry.attributes;
assert.equal(attrs.aLife.array.filter(x=>x===1).length,24);
const y0=attrs.position.getY(0);
pool.update(.05);
assert(attrs.position.getY(0)>y0&&attrs.aSize.getX(0)>0);
pool.update(1);
assert(!pool.points.visible);
coast.coastDistance.value.image.data.fill(0);
coast.seaState.value=.4;
const peaks=[];
let high=0;
for(let i=0;i<3600;i++){
 const lift=coastalLift(coast,1,1,i/60,0);
 if(lift>0)high=Math.max(high,lift);
 else if(high){peaks.push(high);high=0;}
}
assert(peaks.length>6&&Math.max(...peaks)-Math.min(...peaks)>.045,'variable beach run-up');
console.log('Run-up height range',Math.min(...peaks),Math.max(...peaks));

import {exposedImpacts} from '../src/world/coast-map.js';
// A buried boulder, a puddle and a genuinely exposed rock at the same datum.
const pixels=new Uint8Array(64*64*4).fill(255);
const area={x:-4,y:4,z:8,w:8},sites=[{x:0,z:0,pier:false}];
const exposed=()=>exposedImpacts(sites,pixels,64,64,area);
assert.equal(exposed().length,0);
for(let j=0;j<64;j++)for(let i=0;i<64;i++){
  if(Math.hypot(j-32,i-32)<6)pixels[4*(64*j+i)+1]=0;
}
assert.equal(exposed().length,0);
for(let i=32;i<64;i++)pixels[4*(64*32+i)+1]=0;
assert.equal(exposed().length,1);
assert(exposed()[0].dx>.95);

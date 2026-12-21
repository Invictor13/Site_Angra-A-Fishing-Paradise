import {Wake} from '../src/world/wake.js';
import {coastalLift} from '../src/world/breakers.js';
const u={seaState:{value:.9},gust:{value:.55},coastBounds:{value:{x:0,y:2,z:2,w:2}},coastDistance:{value:{image:{width:2,height:2,data:new Uint8Array([15,70,100,140])}}}};
for(const active of [false,true]){
 const wake=new Wake(), samples=[];
 if(active) for(let i=0;i<12;i++) wake.emit('entry',{x:i,z:0},i*.1,.8,.05);
 let sum=0;
 for(let pass=0;pass<11;pass++){
   const start=performance.now();
   for(let i=0;i<100000;i++){
     const x=i%200/100,t=1.2+i%2000/1000;
     sum+=coastalLift(u,x,1,t)+wake.heightAt(x,1,t);
   }
   if(pass>=2)samples.push(performance.now()-start);
 }
 console.log({active,medianMs:samples.sort((a,b)=>a-b)[4],sum});
}

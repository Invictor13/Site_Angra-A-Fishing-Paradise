import source from '../../modelos/Ambientes/ilha-velha/3-Topografia/rio.json';
import {MathUtils} from 'three';

// The river runs west here. Straight cross sections keep the widened
// banks from folding over one another at the two bends.
function basin(u,v,h,r){
  const t=(u-200)/27;
  const edge=Math.max(0,1-t*t);
  const blend=MathUtils.smoothstep(edge,0,.6);
  const width=r+edge*(15+1.8*Math.sin(u*.51)+1.3*Math.sin(u*.27));
  return [v+edge*(2.5+1.7*Math.sin(u*.22)),h+(6-h)*blend,width,blend];
}

export const riverRows=source.map(row=>{
  const [u,v,nx,nz,h,r,s]=row;
  if(u<=173 || u>=227)return row;
  const [center,level,width,blend]=basin(u,v,h,r);
  return [u,center,nx*(1-blend),nz+(-1-nz)*blend,level,width,s];
});

export function carveLake(grid,stride){
  for(let u=174;u<227;u+=2){
    const i=source.findIndex(row=>row[0]<=u);
    const a=source[i-1],b=source[i],t=(u-a[0])/(b[0]-a[0]);
    const at=k=>a[k]+(b[k]-a[k])*t;
    const [center,h,width,blend]=basin(u,at(1),at(4),at(5));
    for(let v=168;v<=246;v+=2){
      const k=(v/2+80)*stride+u/2+70;
      const d=Math.abs(v-center)/width;
      const floor=h+Math.max(-3.6,(d-.91)*6.5)+.17*Math.sin(v*.73+u*.3);
      const weight=blend*(1-MathUtils.smoothstep(d,1.06,1.62));
      grid[k]+=Math.round((floor*100-grid[k])*weight);
    }
  }
}

export function riverChart({origin,forward:f}){
  return riverRows.map(([u,v,,,level,r])=>({
    x:origin.x+(v-46)*f.x-(u-429)*f.z,
    z:origin.z+(v-46)*f.z+(u-429)*f.x,level,r
  }));
}

/**
 * Builds a fast world-space water surface & flow sampler for the Ilha Velha river
 * and Lago da Mata. Returns `{ level, width, dist, flowX, flowZ, speed, fall }`
 * when (x, z) lies inside the river/lake channel, or `null` otherwise.
 */
export function createRiverWaterSampler({origin,forward:f,sea=0}){
  const pts=new Array(riverRows.length);
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(let i=0;i<riverRows.length;i++){
    const [u,v,nx,nz,h,r]=riverRows[i];
    const x=origin.x+(v-46)*f.x-(u-429)*f.z;
    const z=origin.z+(v-46)*f.z+(u-429)*f.x;
    // Match visual channel width (r * 1.11 in ilha-velha-rio.js) with tiny bank margin
    const halfW=r*1.14;
    if(x-halfW<minX)minX=x-halfW;
    if(x+halfW>maxX)maxX=x+halfW;
    if(z-halfW<minZ)minZ=z-halfW;
    if(z+halfW>maxZ)maxZ=z+halfW;
    // Downstream tangent perpendicular to (nx, nz) — points toward the sea
    const prev=i>0?riverRows[i-1]:riverRows[i];
    const next=i<riverRows.length-1?riverRows[i+1]:riverRows[i];
    const du=next[0]-prev[0],dv=next[1]-prev[1];
    const len=Math.hypot(du,dv)||1;
    const tu=du/len,tv=dv/len;
    const flowX=tv*f.x-tu*f.z;
    const flowZ=tv*f.z+tu*f.x;
    const drop=Math.max(0,prev[4]-next[4]);
    const fall=Math.min(1,drop*1.5);
    // Stronger physical push in the spillway & rapids, calm in the widened Lago da Mata
    const calm=u>173 && u<227 ? 0.12 : 1.0;
    const speed=(0.38+fall*1.95)*calm;
    pts[i]={x,z,level:sea+h,halfW,flowX,flowZ,speed,fall,nx,nz};
  }
  const hit={level:sea,width:0,dist:0,flowX:0,flowZ:0,speed:0,fall:0,surge:0};
  const climate={rain:0,gust:0,surge:0};
  const sampler=(x,z)=>{
    if(x<minX || x>maxX || z<minZ || z>maxZ)return null;
    let best=null,bestRatio=1.0,bestD2=Infinity;
    for(let i=0;i<pts.length;i++){
      const p=pts[i];
      // Once the river reaches sea level at the mangrove mouth, let ocean.js own water height
      // so the player NEVER switches back and forth between two overlapping water planes!
      if(p.level<=sea+0.08)continue;
      const dx=x-p.x,dz=z-p.z;
      const d2=dx*dx+dz*dz;
      const maxD=p.halfW;
      if(d2>maxD*maxD)continue;
      const ratio=Math.sqrt(d2)/maxD;
      if(d2<bestD2 || (best===null && ratio<=1.0)){
        best=p;
        bestRatio=ratio;
        bestD2=d2;
      }
    }
    if(!best)return null;
    // Dynamic Serra do Mar weather response: dry spell (-0.06 m) -> heavy storm flood (+0.42 m)
    const floodShift=(-0.06+climate.surge*0.48)*Math.min(1,Math.max(0,(best.level-sea-0.08)/0.78));
    const flowBoost=1.0+climate.surge*1.15+climate.gust*0.18;
    hit.level=best.level+floodShift;
    hit.width=best.halfW;
    hit.dist=bestRatio;
    hit.flowX=best.flowX;
    hit.flowZ=best.flowZ;
    hit.speed=best.speed*(1-0.35*bestRatio)*flowBoost;
    hit.fall=best.fall;
    hit.surge=climate.surge;
    return hit;
  };
  sampler.setClimate=(rain=0,gust=0,surge=rain)=>{
    climate.rain=rain;
    climate.gust=gust;
    climate.surge=surge;
  };
  return sampler;
}

// Shared visibility and ecology policy for the coast. Distances are metres.
// Keep the same physical seabed on both sides of the waterline.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

// Match the maximum clear window in surface-optics. Probe the water plane
// in camera space, retaining a margin for waves and imminent entry.
export function visibleWater(camera,level,floor){
  const eye=camera.position, height=eye.y-level;
  if(height<.85 || !camera.isPerspectiveCamera)return true;
  const m=camera.matrixWorld.elements,p=camera.projectionMatrix.elements;
  for(let j=-4;j<=4;j++){
    const v=j*.25/p[5];
    for(let i=-5;i<=5;i++){
      const u=i*.2/p[0];
      const dy=m[9]-u*m[1]-v*m[5];
      if(dy<.10)continue;
      const t=height/dy;
      if(t*t*(1+u*u+v*v)>17*17)continue;
      const x=eye.x+t*(u*m[0]+v*m[4]-m[8]);
      const z=eye.z+t*(u*m[2]+v*m[6]-m[10]);
      if(floor(x,z)<level-.025)return true;
    }
  }
  return false;
}

export function surfaceOceanVisibility(eye,seaLevel,bedHeight,survey){
  const height=eye.y-seaLevel;
  const altitude=1-smooth(6,10,height);
  if(!altitude)return 0;
  // The pier and the original island coast have real authored bathymetry.
  const bonfim=1-smooth(70,100,Math.hypot(eye.x,eye.z));
  let shallow=0;
  for(const [dx,dz] of [[0,0],[-12,0],[12,0],[0,-12],[0,12]]){
    const x=eye.x+dx,z=eye.z+dz;
    const h=survey?.(x,z);
    const depth=h==null?-bedHeight(x,z):-h;
    if(depth>=0)shallow=Math.max(shallow,1-smooth(5,11,depth));
  }
  return altitude*Math.max(bonfim,shallow);
}

// Sparse coastal shelves; rich coral and kelp colonies establish farther out.
export function bonfimGrowth(x,z,depth,edge=0){
  const distance=Math.hypot(x,(z+5)*.79)+edge;
  return Math.min(smooth(1.4,6.5,depth),smooth(15,37,distance));
}

// Prefer the modern ocean kit over the old low-poly filler at Bonfim.
// The explicitly authored sites and their colliders are not moved.
export function bonfimModel(name){
  if(name==='Rocha_Seixo')return 'Rocha_Litoral_Seixo';
  if(/^Rocha_(Bloco|Espigao|Estrato|Laje)$/.test(name))return name==='Rocha_Espigao'?'Rocha_Dobra':'Rocha_Camada';
  if(/^Alga_(Capim|Fita|Oliva|Leque|Plumosa|Rubra|Pradaria|Carmesim)$/.test(name))return 'Alga_Oceano';
  if(/^Coral_(Roseta|Colonia|Tubos|Ramos|Placa)$/.test(name))return name==='Coral_Tubos'?'Coral_Esponja':name==='Coral_Ramos'?'Coral_Crista':'Coral_Terraço';
  if(name==='Gorgonia_Solar'||name==='Esponja_Lanterna')return name==='Gorgonia_Solar'?'Gorgonia_Bonfim':'Coral_Esponja';
  return name;
}
